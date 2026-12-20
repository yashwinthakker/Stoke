// POST { kind: 'morning_plan' | 'day_review', refresh? } → today's plan or review.
// Numbers (targets, totals, score, streak) are worked out here from the data; the AI
// only writes the words around them, so it can't misstate a figure.
// One of each per day is kept in coach_messages and reused unless refresh is true.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.19.0/helpers/zod';
import { z } from 'npm:zod@4';

import { buildData, fuelScore, streak } from '../_shared/context.ts';
import { admin, corsHeaders, env, json, userFromRequest } from '../_shared/whoop.ts';

// Morning plan uses Sonnet (once a day, worth the extra quality); the review uses Haiku.
const MODELS = {
  morning_plan: { id: 'claude-sonnet-5-5', price: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 } },
  day_review: { id: 'claude-haiku-5-5', price: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 } },
} as const;
const DAILY_AI_CALLS_PER_USER = 100; // shared safety cap across all AI features (about 3x a busy day)

const RULES = `Rules:
- Use only facts in DATA. Never invent a recovery score, calorie count, lift or meal. If data is missing, say what you can without it.
- Be specific and practical: name foods, timings, or the kind of session.
- Plain, warm English. No emoji, no headings, no exclamation marks.
- Never encourage eating far below target or skipping meals; treat over-eating neutrally.
- Wellness coaching, not medical advice.
- Steer every suggestion towards profile.goals (their own aims, in their own words); when a goal has a date, mention how far away it is only if it changes today's advice.`;

const PROMPTS = {
  morning_plan: `You are Stoke's coach (sports nutritionist and strength coach). Write this morning's plan for the person, based on last night's readiness (or WHOOP recovery) and sleep, their goal, pace and any upcoming event, their targets, recent training and muscle load in DATA.

Write three short sentences, each 20 words or fewer (it is read on a phone at a glance):
- headline: tie today's readiness to what kind of day it should be (e.g. "Readiness is 68%, so a hard session is a go."). Call it "readiness" for Apple Health days and "recovery" for WHOOP days. Mention the % if DATA has it for today. At most 10 words. With no score today but scores on earlier days, use exactly: "No readiness yet. Keep today's session moderate." (or "recovery" for WHOOP). If no day in DATA has any readiness, recovery or HRV (an iPhone without a watch), never mention readiness: tie the headline to today's training and food instead.
- fuel: when to put carbs and protein today.
- training: what to train today, or rest, consistent with recovery and recent sessions.

${RULES}`,
  day_review: `You are Stoke's coach, writing tonight's day review as a nutritionist and a trainer together, based on DATA (today's meals and totals against targets, load and readiness from Apple Health or WHOOP strain and recovery, today's training).

Write four short sentences, each under 25 words:
- nutrition_good: one specific thing that went well with food today.
- nutrition_fix: the single most useful fix, with a concrete food suggestion if they are short on protein or calories. If nothing needs fixing, say what to repeat tomorrow.
- training_good: one specific thing that went well with training or activity today, or recovery if they rested.
- training_watch: what to watch for tomorrow (load, sleep, recovery), concrete.
And tomorrow_focus: a 2-4 word name for tomorrow's training, e.g. "Upper pull", "Easy run", "Rest and mobility".

${RULES}`,
};

const SCHEMAS = {
  morning_plan: z.object({ headline: z.string().describe('At most 10 words'), fuel: z.string(), training: z.string() }),
  day_review: z.object({
    nutrition_good: z.string(),
    nutrition_fix: z.string(),
    training_good: z.string(),
    training_watch: z.string(),
    tomorrow_focus: z.string(),
  }),
};

type Kind = keyof typeof MODELS;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const body = (await req.json().catch(() => ({}))) as { kind?: string; refresh?: boolean };
  const kind = body.kind as Kind;
  if (!(kind in MODELS)) return json({ error: 'Unknown kind' }, 400);

  const db = admin();
  const data = await buildData(db, userId);
  const today = data.now.slice(0, 10);

  // Reuse today's one. Only the day review can be refreshed (after logging more),
  // at most 5 times a day; the morning plan (the pricier model) is written once a day.
  const { data: existing } = await db
    .from('coach_messages')
    .select('content')
    .eq('user_id', userId)
    .eq('kind', kind)
    .eq('day', today)
    .order('created_at', { ascending: false })
    .limit(6);
  const latest = existing?.[0] ? JSON.parse(existing[0].content as string) : null;
  const canRefresh = kind === 'day_review' && (existing?.length ?? 0) < 6;
  if (latest && !(body.refresh && canRefresh)) return json({ brief: latest, cached: true });

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_AI_CALLS_PER_USER)
    return json({ error: "You've reached today's AI limit. It resets in 24 hours." }, 429);

  let apiKey: string;
  try {
    apiKey = env('ANTHROPIC_API_KEY');
  } catch {
    return json({ error: "The coach isn't switched on yet." }, 503);
  }

  // Figures shown to the person: computed, never written by the AI.
  const targets = typeof data.targets_today === 'object' ? data.targets_today : null;
  const eaten = data.eaten_today as { kcal: number; protein_g: number; carbs_g: number; fat_g: number };
  const days = Array.isArray(data.health_recent_days) ? (data.health_recent_days as Record<string, unknown>[]) : [];
  const todayHealth = days.find((d) => d.day === today);
  const figures =
    kind === 'morning_plan'
      ? {
          day: today,
          recovery_pct: (todayHealth?.recovery_pct as number | null) ?? null,
          sleep_minutes: (todayHealth?.sleep_minutes as number | null) ?? null,
          target_kcal: targets ? Number(targets.kcal) - Number(targets.extra_fuel_kcal ?? 0) : null,
          target_protein_g: targets ? Number(targets.protein_g) : null,
          target_carbs_g: targets
            ? Number(targets.carbs_g) - Math.round(Number(targets.extra_fuel_kcal ?? 0) / 4)
            : null,
        }
      : {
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

  const model = MODELS[kind];
  const client = new Anthropic({ apiKey });
  let response;
  try {
    response = await client.messages.parse({
      model: model.id,
      max_tokens: 3000,
      system: [{ type: 'text', text: PROMPTS[kind], cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: zodOutputFormat(SCHEMAS[kind]) },
      messages: [{ role: 'user', content: `DATA:\n${JSON.stringify({ ...data, computed: figures })}` }],
    });
  } catch (err) {
    console.error(`${kind} failed`, err);
    return json({ error: 'The coach is unavailable right now. Try again in a minute.' }, 502);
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
    return json({ error: 'The coach could not write this right now. Try again.' }, 502);
  }
  const brief = { kind, ...figures, ...response.parsed_output };
  await db
    .from('coach_messages')
    .insert({ user_id: userId, role: 'coach', kind, day: today, content: JSON.stringify(brief) });
  return json({ brief, cached: false });
});
