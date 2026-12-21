// POST { what: 'targets' | 'goals', before } → posts a coach message in the chat about the change.
// The app sends what things were before; the new values are read from the saved profile, so the
// message can't disagree with what was stored. The old → new line is worked out here; Haiku adds
// one or two sentences of analysis (pace, targets, anything off), using the same checks as the
// targets screen.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';

import { buildData } from '../_shared/context.ts';
import { checkTargets } from '../_shared/target-check.ts';
import { admin, corsHeaders, json, userFromRequest } from '../_shared/whoop.ts';

const MODEL = 'claude-haiku-5-5';
const PRICE = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const DAILY_AI_CALLS_PER_USER = 100;

const SYSTEM = `You are Stoke's coach (sports nutritionist and strength coach). The person has just changed their goals or their daily food targets. CHANGE shows exactly what changed; NOTES are automatic checks that found something off (may be empty); DATA is their profile.

Write one or two short sentences (40 words at most in total) of analysis: what the change means for their pace or progress towards their goals, and if NOTES has anything, the most important one in plain words. Never restate the numbers already in CHANGE. Plain, warm English, no emoji, no headings. They have the final say; never tell them they can't.`;

type Targets = { kcal: number; protein: number; carbs: number; fat: number };
type GoalsSnap = { titles: string[]; goal: string | null; pace: string | null; kcal?: number | null };

const n = (x: number) => Math.round(x).toLocaleString('en-US');
const WORDS: Record<string, string> = {
  lose_fat: 'lose fat',
  build_muscle: 'build',
  maintain: 'maintain',
  performance: 'perform',
  gentle: 'gentle',
  steady: 'steady',
  aggressive: 'faster',
};

function targetsLine(a: Targets, b: Targets): string | null {
  const parts: string[] = [];
  if (a.kcal !== b.kcal) parts.push(`${n(a.kcal)} → ${n(b.kcal)} kcal`);
  for (const [k, label] of [
    ['protein', 'protein'],
    ['carbs', 'carbs'],
    ['fat', 'fat'],
  ] as const) {
    if (a[k] !== b[k]) parts.push(`${label} ${n(a[k])} → ${n(b[k])} g`);
  }
  return parts.length ? `Targets changed: ${parts.join(', ')}.` : null;
}

function goalsLine(a: GoalsSnap, b: GoalsSnap): string | null {
  const parts: string[] = [];
  const added = b.titles.filter((t) => !a.titles.includes(t));
  const removed = a.titles.filter((t) => !b.titles.includes(t));
  if (added.length) parts.push(`added ${added.map((t) => `“${t}”`).join(', ')}`);
  if (removed.length) parts.push(`removed ${removed.map((t) => `“${t}”`).join(', ')}`);
  if (a.goal !== b.goal && b.goal) parts.push(`aim ${WORDS[a.goal ?? ''] ?? 'not set'} → ${WORDS[b.goal] ?? b.goal}`);
  else if (a.pace !== b.pace && b.pace) parts.push(`pace ${WORDS[a.pace ?? ''] ?? 'not set'} → ${WORDS[b.pace] ?? b.pace}`);
  if (a.kcal && b.kcal && Math.abs(a.kcal - b.kcal) >= 10) parts.push(`calories ${n(a.kcal)} → ${n(b.kcal)} a day`);
  return parts.length ? `Goals changed: ${parts.join('; ')}.` : null;
}

/** Resting burn (Mifflin-St Jeor), the floor the targets check compares calories with. */
function restingBurn(p: Record<string, unknown>): number {
  const w = Number(p.weight_kg ?? 0);
  const h = Number(p.height_cm ?? 0);
  const age = p.birth_year ? new Date().getFullYear() - Number(p.birth_year) : 30;
  if (!w || !h) return 1200;
  const s = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78;
  const bmr = 10 * w + 6.25 * h - 5 * age + s;
  return Math.max(Math.round(bmr / 10) * 10, p.sex === 'male' ? 1500 : 1200);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const body = (await req.json().catch(() => ({}))) as { what?: string; before?: Record<string, unknown> };
  if (body.what !== 'targets' && body.what !== 'goals') return json({ error: 'Unknown change' }, 400);
  const db = admin();
  const { data: p } = await db
    .from('profiles')
    .select('goal, goal_pace, goals, target_kcal, target_protein_g, target_carbs_g, target_fat_g, weight_kg, height_cm, sex, birth_year')
    .eq('id', userId)
    .maybeSingle();
  if (!p) return json({ error: 'No profile' }, 404);

  const now: Targets = {
    kcal: Number(p.target_kcal ?? 0),
    protein: Number(p.target_protein_g ?? 0),
    carbs: Number(p.target_carbs_g ?? 0),
    fat: Number(p.target_fat_g ?? 0),
  };
  let line: string | null;
  if (body.what === 'targets') {
    const b = body.before as Partial<Targets>;
    line = targetsLine(
      { kcal: Number(b?.kcal ?? 0), protein: Number(b?.protein ?? 0), carbs: Number(b?.carbs ?? 0), fat: Number(b?.fat ?? 0) },
      now,
    );
  } else {
    const b = body.before as Partial<GoalsSnap>;
    const titles = (Array.isArray(p.goals) ? p.goals : []).map((g: { title?: string }) => String(g.title ?? '')).filter(Boolean);
    line = goalsLine(
      {
        titles: (b?.titles ?? []).map(String),
        goal: (b?.goal as string) ?? null,
        pace: (b?.pace as string) ?? null,
        kcal: b?.kcal != null ? Number(b.kcal) : null,
      },
      { titles, goal: p.goal as string | null, pace: p.goal_pace as string | null, kcal: now.kcal || null },
    );
  }
  if (!line) return json({ message: null });

  const notes = now.kcal
    ? checkTargets(now, { weightKg: Number(p.weight_kg ?? 0), floorKcal: restingBurn(p) }).map((x) => x.text)
    : [];

  // Analysis: one Haiku call within the shared daily cap; the line alone is posted if it can't run.
  let analysis = '';
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since);
  if (apiKey && (count ?? 0) < DAILY_AI_CALLS_PER_USER) {
    try {
      const data = await buildData(db, userId);
      const client = new Anthropic({ apiKey });
      const r = await client.messages.create({
        model: MODEL,
        max_tokens: 400,
        system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
        output_config: { effort: 'low' },
        messages: [
          {
            role: 'user',
            content: `CHANGE:\n${line}\n\nNOTES:\n${notes.join('\n') || 'none'}\n\nDATA:\n${JSON.stringify(data.profile)}\nTargets now: ${JSON.stringify(now)}`,
          },
        ],
      });
      const u = r.usage;
      const cacheRead = u.cache_read_input_tokens ?? 0;
      const cacheWrite = u.cache_creation_input_tokens ?? 0;
      await db.from('ai_usage').insert({
        user_id: userId,
        feature: 'change_note',
        model: MODEL,
        input_tokens: u.input_tokens + cacheWrite,
        cached_input_tokens: cacheRead,
        output_tokens: u.output_tokens,
        cost_usd:
          (u.input_tokens * PRICE.input + cacheWrite * PRICE.cacheWrite + cacheRead * PRICE.cacheRead + u.output_tokens * PRICE.output) /
          1_000_000,
      });
      if (r.stop_reason !== 'refusal') {
        analysis = r.content
          .filter((x) => x.type === 'text')
          .map((x) => (x as { text: string }).text)
          .join('')
          .trim();
      }
    } catch (err) {
      console.error('change-note analysis failed', err);
    }
  }
  if (!analysis && notes.length) analysis = notes[0];

  const message = analysis ? `${line}\n\n${analysis}` : line;
  await db
    .from('coach_messages')
    .insert({ user_id: userId, role: 'coach', kind: 'chat', content: message, meta: { change: body.what } });
  return json({ message });
});
