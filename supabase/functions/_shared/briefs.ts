// Writing the coach's briefs, shared by the app's request (daily-brief), WHOOP's webhook and the
// morning schedule (morning-briefs):
//   day_summary  yesterday, finished: eaten vs target, final burn and balance, training, sleep
//   morning_plan today: recovery, targets, session, one food focus, days to the event
//   day_review   tonight's on-demand review (kept for the Review screen)
// Numbers are worked out here from the data; the AI only writes the words around them, so it
// can't misstate a figure. One of each per day is kept in coach_messages and reused.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.19.0/helpers/zod';
import { z } from 'npm:zod@4';

import { extraFuel, localMidnightUtc, pushText, summaryFigures, tzOffsetMinutes } from './brief-plan.ts';
import { buildData, fuelScore, localDate, streak } from './context.ts';
import { sendPush } from './push.ts';
import { admin } from './whoop.ts';

type Db = ReturnType<typeof admin>;
export type BriefKind = 'morning_plan' | 'day_review' | 'day_summary';

// The morning plan uses Sonnet (once a day, worth the extra quality); the others use Haiku.
const HAIKU = { id: 'claude-haiku-5-5', price: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 } };
const MODELS = {
  morning_plan: { id: 'claude-sonnet-5-5', price: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 } },
  day_review: HAIKU,
  day_summary: HAIKU,
} as const;
export const DAILY_AI_CALLS_PER_USER = 100; // shared safety cap across all AI features (about 3x a busy day)

const RULES = `Rules:
- Use only facts in DATA. Never invent a recovery score, calorie count, lift or meal. If data is missing, say what you can without it.
- Be specific and practical: name foods, timings, or the kind of session.
- Plain, warm English. No emoji, no headings, no exclamation marks.
- Never encourage eating far below target or skipping meals; treat over-eating neutrally.
- Wellness coaching, not medical advice.
- Steer every suggestion towards profile.goals (their own aims, in their own words); when a goal has a date, mention how far away it is only if it changes today's advice.`;

const PROMPTS: Record<BriefKind, string> = {
  morning_plan: `You are Stoke's coach (sports nutritionist and strength coach). Write this morning's plan for the person, based on last night's readiness (or WHOOP recovery) and sleep, their goal, pace and any upcoming event, their targets, recent training and muscle load in DATA.

Write short sentences, each 20 words or fewer (it is read on a phone at a glance):
- headline: tie today's readiness to what kind of day it should be (e.g. "Readiness is 68%, so a hard session is a go."). Call it "readiness" for Apple Health days and "recovery" for WHOOP days. Mention the % if DATA has it for today. At most 10 words. With no score today but scores on earlier days, use exactly: "No readiness yet. Keep today's session moderate." (or "recovery" for WHOOP). If no day in DATA has any readiness, recovery or HRV (an iPhone without a watch), never mention readiness: tie the headline to today's training and food instead.
- training: what to train today, or rest, consistent with recovery and recent sessions.
- fuel: the one food focus for today: when to put carbs and protein, named foods.

${RULES}`,
  day_review: `You are Stoke's coach, writing tonight's day review as a nutritionist and a trainer together, based on DATA (today's meals and totals against targets, load and readiness from Apple Health or WHOOP strain and recovery, today's training).

Write four short sentences, each under 25 words:
- nutrition_good: one specific thing that went well with food today.
- nutrition_fix: the single most useful fix, with a concrete food suggestion if they are short on protein or calories. If nothing needs fixing, say what to repeat tomorrow.
- training_good: one specific thing that went well with training or activity today, or recovery if they rested.
- training_watch: what to watch for tomorrow (load, sleep, recovery), concrete.
And tomorrow_focus: a 2-4 word name for tomorrow's training, e.g. "Upper pull", "Easy run", "Rest and mobility".

${RULES}`,
  day_summary: `You are Stoke's coach. Yesterday is over; DATA.yesterday has its final figures (food eaten against target, calories burned and the final balance, training done, and last night's sleep). Write the person's summary of yesterday, read first thing in the morning.

Write two short sentences, each 18 words or fewer:
- went_well: one specific thing that went well yesterday (food, protein, training, or sleep), using a figure from DATA.yesterday.
- fix_today: the one thing to do differently today, concrete (a named food, a time, or the session), never guilt.
If nothing was logged yesterday, went_well is about training or sleep if there is any, and fix_today suggests logging breakfast today.

${RULES}`,
};

const SCHEMAS = {
  morning_plan: z.object({
    headline: z.string().describe('At most 10 words'),
    training: z.string(),
    fuel: z.string(),
  }),
  day_review: z.object({
    nutrition_good: z.string(),
    nutrition_fix: z.string(),
    training_good: z.string(),
    training_watch: z.string(),
    tomorrow_focus: z.string(),
  }),
  day_summary: z.object({ went_well: z.string(), fix_today: z.string() }),
};

export class BriefError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

type Row = Record<string, unknown>;

/** Yesterday's figures from the database, in the person's own timezone. */
async function yesterdayData(db: Db, userId: string, today: string, timeZone: string) {
  const day = new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  // Yesterday from the person's own midnight to midnight.
  const offset = tzOffsetMinutes(timeZone);
  const start = localMidnightUtc(day, offset);
  const end = localMidnightUtc(today, offset);
  const from = new Date(Date.parse(`${day}T12:00:00Z`) - 28 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: profile }, { data: meals }, { data: health }, { data: gym }, { data: whoop }, { data: apple }] =
    await Promise.all([
      db.from('profiles').select('target_kcal, target_protein_g').eq('id', userId).maybeSingle(),
      db
        .from('meals')
        .select('status, food_items(kcal, protein_g)')
        .eq('user_id', userId)
        .eq('day', day)
        .eq('status', 'ready'),
      db
        .from('daily_health')
        .select('day, kcal_burned, active_kcal, strain, sleep_minutes')
        .eq('user_id', userId)
        .gte('day', from)
        .lte('day', today),
      db.from('gym_sessions').select('name, day').eq('user_id', userId).eq('day', day),
      db
        .from('whoop_workouts')
        .select('sport, started_at')
        .eq('user_id', userId)
        .gte('started_at', start)
        .lt('started_at', end),
      db
        .from('health_workouts')
        .select('activity, started_at')
        .eq('user_id', userId)
        .gte('started_at', start)
        .lt('started_at', end),
    ]);
  const rows = (health ?? []) as Row[];
  const activeOf = (r: Row | undefined): number | null => {
    if (!r) return null;
    if (r.active_kcal != null) return Number(r.active_kcal);
    const strain = Number(r.strain ?? 0);
    return strain > 0 ? -900 * Math.log(1 - Math.min(strain, 20.9) / 21) : null;
  };
  const dayRow = rows.find((r) => r.day === day);
  const past = rows
    .filter((r) => String(r.day) < day)
    .map(activeOf)
    .filter((v): v is number => v != null && v > 0);
  const bonus = extraFuel(activeOf(dayRow), past);
  const target = profile?.target_kcal ? Number(profile.target_kcal) + bonus : null;
  const trained = [
    ...((gym ?? []) as Row[]).map((s) => String(s.name || 'Gym session')),
    ...((whoop ?? []) as Row[]).map((w) => String(w.sport)),
    ...((apple ?? []) as Row[]).map((w) => String(w.activity)),
  ].slice(0, 4);
  return summaryFigures({
    day,
    foods: ((meals ?? []) as Row[]).flatMap((m) => (m.food_items as { kcal: number; protein_g: number }[]) ?? []),
    targetKcal: target,
    targetProtein: profile?.target_protein_g ? Number(profile.target_protein_g) : null,
    burned: dayRow?.kcal_burned != null ? Number(dayRow.kcal_burned) : null,
    trained,
    sleepMinutes: (rows.find((r) => r.day === today)?.sleep_minutes as number | null) ?? null,
  });
}

/** Briefs that exist once a day; the unique index in the database enforces it. */
const ONCE_A_DAY: BriefKind[] = ['morning_plan', 'day_summary'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type BriefOpts = {
  /** The evening review only: write a fresh one (up to 5 a day). */
  refresh?: boolean;
  /** Who asked: the schedule, WHOOP's webhook, or the app. Kept on the brief for measuring. */
  source?: 'job' | 'whoop' | 'app';
  /** Written before the phone could sync Apple Health; may be rewritten once after it does. */
  provisional?: boolean;
  /** The app has just synced Apple Health: rewrite a provisional brief if last night's data is in. */
  fresh?: boolean;
};

type Saved = { id: string; content: string; meta: Record<string, unknown> | null; created_at: string };

/** Today's (or this kind's) brief: reused when already written, else written now and saved. */
export async function writeBrief(
  db: Db,
  userId: string,
  kind: BriefKind,
  opts: BriefOpts = {},
): Promise<{ brief: Record<string, unknown>; cached: boolean }> {
  const { data: prof } = await db.from('profiles').select('timezone').eq('id', userId).maybeSingle();
  const tz = (prof?.timezone as string) || 'UTC';
  const today = localDate(tz);
  const once = ONCE_A_DAY.includes(kind);

  const existing = async () => {
    const { data } = await db
      .from('coach_messages')
      .select('id, content, meta, created_at')
      .eq('user_id', userId)
      .eq('kind', kind)
      .eq('day', today)
      .order('created_at', { ascending: false })
      .limit(6);
    return (data ?? []) as Saved[];
  };

  // Check first (cheap); only build the coach's data when something has to be written.
  let rows = await existing();
  let claimed: string | null = null;
  for (let tries = 0; once && tries < 20; tries++) {
    const row = rows[0];
    if (!row) break;
    if (row.content) {
      const prov = row.meta?.provisional && !row.meta?.rewritten;
      if (!(opts.fresh && prov && (await lastNightIn(db, userId, today)))) {
        return { brief: JSON.parse(row.content), cached: true };
      }
      claimed = row.id; // rewrite this one in place
      break;
    }
    // Someone else is writing it right now: wait for theirs (a stale claim is cleared).
    if (Date.now() - Date.parse(row.created_at) > 120_000) {
      await db.from('coach_messages').delete().eq('id', row.id);
      rows = [];
      break;
    }
    await sleep(1500);
    rows = await existing();
  }
  if (!once) {
    const latest = rows[0]?.content ? JSON.parse(rows[0].content) : null;
    const canRefresh = kind === 'day_review' && rows.length < 6;
    if (latest && !(opts.refresh && canRefresh)) return { brief: latest, cached: true };
  }
  if (once && !claimed) {
    // Claim today's slot; if another caller got there first, wait for theirs.
    const { data: row, error } = await db
      .from('coach_messages')
      .insert({ user_id: userId, role: 'coach', kind, day: today, content: '', meta: { pending: true } })
      .select('id')
      .single();
    if (error) {
      if (error.code !== '23505') throw new BriefError('The coach is unavailable right now.', 502);
      for (let tries = 0; tries < 20; tries++) {
        await sleep(1500);
        const r = (await existing())[0];
        if (r?.content) return { brief: JSON.parse(r.content), cached: true };
      }
      throw new BriefError('The coach is still writing this. Try again in a minute.', 503);
    }
    claimed = row.id as string;
  }
  try {
    return await compose(db, userId, kind, today, claimed, opts);
  } catch (err) {
    // A claim that failed is released, so the next caller can try again.
    if (claimed && !rows[0]?.content) await db.from('coach_messages').delete().eq('id', claimed);
    throw err;
  }
}

/** Whether last night's sleep or recovery has reached the server (an Apple Health sync after 7:00). */
async function lastNightIn(db: Db, userId: string, today: string): Promise<boolean> {
  const { data } = await db
    .from('daily_health')
    .select('recovery_pct, sleep_minutes')
    .eq('user_id', userId)
    .eq('day', today)
    .maybeSingle();
  return data?.recovery_pct != null || data?.sleep_minutes != null;
}

/** Half of people get the morning plan from Haiku instead of Sonnet, to compare quality and cost. */
function morningModel(userId: string) {
  let h = 0;
  for (const c of userId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % 2 === 0 ? MODELS.morning_plan : HAIKU;
}

async function compose(
  db: Db,
  userId: string,
  kind: BriefKind,
  today: string,
  claimed: string | null,
  opts: BriefOpts,
): Promise<{ brief: Record<string, unknown>; cached: boolean }> {
  const data = await buildData(db, userId);
  const tz = String(data.now.match(/\(([^)]+)\)/)?.[1] ?? 'UTC');

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_AI_CALLS_PER_USER)
    throw new BriefError("You've reached today's AI limit. It resets in 24 hours.", 429);

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) throw new BriefError("The coach isn't switched on yet.", 503);

  // Figures shown to the person: computed, never written by the AI.
  const targets = typeof data.targets_today === 'object' ? data.targets_today : null;
  const eaten = data.eaten_today as { kcal: number; protein_g: number; carbs_g: number; fat_g: number };
  const days = Array.isArray(data.health_recent_days) ? (data.health_recent_days as Row[]) : [];
  const todayHealth = days.find((d) => d.day === today);
  const event = typeof data.profile === 'object' ? data.profile.training.event : null;
  let figures: Record<string, unknown>;
  let extra: Record<string, unknown> = {};
  if (kind === 'morning_plan') {
    figures = {
      day: today,
      recovery_pct: (todayHealth?.recovery_pct as number | null) ?? null,
      source: (todayHealth?.source as string | null) ?? null,
      sleep_minutes: (todayHealth?.sleep_minutes as number | null) ?? null,
      target_kcal: targets ? Number(targets.kcal) - Number(targets.extra_fuel_kcal ?? 0) : null,
      target_protein_g: targets ? Number(targets.protein_g) : null,
      target_carbs_g: targets ? Number(targets.carbs_g) - Math.round(Number(targets.extra_fuel_kcal ?? 0) / 4) : null,
      target_fat_g: targets ? Number(targets.fat_g) : null,
      event_name: event?.name ?? null,
      event_days: event?.days_to_go ?? null,
    };
  } else if (kind === 'day_summary') {
    figures = { ...(await yesterdayData(db, userId, today, tz)) };
    extra = { yesterday: figures };
  } else {
    figures = {
      day: today,
      eaten_kcal: eaten.kcal,
      target_kcal: targets ? Number(targets.kcal) : null,
      eaten_protein_g: eaten.protein_g,
      target_protein_g: targets ? Number(targets.protein_g) : null,
      strain: (todayHealth?.strain as number | null) ?? null,
      streak_days: await streak(db, userId, today),
      fuel_score: fuelScore(
        eaten.kcal,
        eaten.protein_g,
        targets ? Number(targets.kcal) : null,
        targets ? Number(targets.protein_g) : null,
      ),
    };
  }

  const model = kind === 'morning_plan' ? morningModel(userId) : MODELS[kind];
  const client = new Anthropic({ apiKey });
  let response;
  try {
    response = await client.messages.parse({
      model: model.id,
      max_tokens: 3000,
      system: [{ type: 'text', text: PROMPTS[kind], cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: zodOutputFormat(SCHEMAS[kind]) },
      messages: [{ role: 'user', content: `DATA:\n${JSON.stringify({ ...data, ...extra, computed: figures })}` }],
    });
  } catch (err) {
    console.error(`${kind} failed`, err);
    throw new BriefError('The coach is unavailable right now. Try again in a minute.', 502);
  }

  const u = response.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  const p = model.price;
  await db.from('ai_usage').insert({
    user_id: userId,
    feature: kind,
    model: model.id,
    input_tokens: u.input_tokens + cacheWrite,
    cached_input_tokens: cacheRead,
    output_tokens: u.output_tokens,
    cost_usd:
      (u.input_tokens * p.input + cacheWrite * p.cacheWrite + cacheRead * p.cacheRead + u.output_tokens * p.output) /
      1_000_000,
  });

  if (response.stop_reason === 'refusal' || !response.parsed_output) {
    throw new BriefError('The coach could not write this right now. Try again.', 502);
  }
  const brief = { kind, ...figures, ...response.parsed_output };
  const meta = {
    source: opts.source ?? 'app',
    model: model.id,
    ...(opts.provisional ? { provisional: true } : {}),
    ...(opts.fresh ? { rewritten: true } : {}),
  };
  if (claimed) {
    await db.from('coach_messages').update({ content: JSON.stringify(brief), meta }).eq('id', claimed);
  } else {
    await db
      .from('coach_messages')
      .insert({ user_id: userId, role: 'coach', kind, day: today, content: JSON.stringify(brief), meta });
  }
  return { brief, cached: false };
}

/**
 * The two morning briefs, yesterday first, written once a day. With `notify`, a newly written
 * plan sends one push (if the person has it on). Returns both, whether new or reused.
 */
export async function writeMorning(db: Db, userId: string, opts: BriefOpts & { notify?: boolean } = {}) {
  const { data: profile } = await db
    .from('profiles')
    .select('brief_push, onboarded_at, timezone')
    .eq('id', userId)
    .maybeSingle();
  const tz = (profile?.timezone as string) || 'UTC';
  const today = localDate(tz);
  const yesterday = new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const joined = profile?.onboarded_at
    ? new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(String(profile.onboarded_at)))
    : today;
  const write = { source: opts.source, provisional: opts.provisional, fresh: opts.fresh };
  // No summary of a day from before they joined.
  const summary =
    yesterday >= joined
      ? await writeBrief(db, userId, 'day_summary', write).catch((err) => {
          // Yesterday failing never blocks today's plan.
          console.error('day_summary failed', err);
          return null;
        })
      : null;
  const plan = await writeBrief(db, userId, 'morning_plan', write);
  if (opts.notify && !plan.cached && profile?.brief_push !== false) {
    const { title, body } = pushText(String(plan.brief.headline ?? ''));
    await sendPush(db, userId, { title, body, data: { url: '/coach?brief=1&from=push' } }).catch((err) =>
      console.error('push failed', err),
    );
  }
  return { summary: summary?.brief ?? null, plan: plan.brief };
}

/** The person's local date and hour now. */
export function localClock(timeZone: string | null): { day: string; hour: number } {
  const tz = timeZone || 'UTC';
  let hour = new Date().getUTCHours();
  try {
    hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date()));
  } catch {
    // Unknown timezone: UTC.
  }
  return { day: localDate(tz), hour: hour % 24 };
}
