// POST { load, history } → today's suggested gym session, as structured data.
// The app sends its Muscle Load Index and a summary of recent sets; the back office adds
// the person's goal, readiness and load (Apple Health) or WHOOP recovery and strain, and the exercise catalogue.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.19.0/helpers/zod';
import { z } from 'npm:zod@4';

import { admin, corsHeaders, env, json, userFromRequest } from '../_shared/whoop.ts';

const MODEL = 'claude-haiku-5-5';
const PRICE = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const DAILY_AI_CALLS_PER_USER = 100; // shared safety cap across all AI features (about 3x a busy day)

const SYSTEM = `You are the strength coach in Stoke, a training and nutrition app that reads Apple Health. Plan one gym session for today.

You get: the person's goal, body weight, experience and training types, readiness and load (Apple Health; WHOOP recovery and strain for some), a Muscle Load Index per muscle (0 fresh to 100 as loaded as their hardest day), their recent sets, and the exercise catalogue with ids.

How to plan:
- Train muscles that are fresh (load under 35). Avoid muscles at 65 or more entirely; keep muscles at 35-64 to light secondary work.
- Recovery under 34%: a short, easy session (about 30 minutes, 3 exercises, moderate weights) and say so. Recovery 67% or more: a full session.
- 4 to 6 exercises, compound lifts first. Use only exercise ids from the catalogue.
- Progressive overload from their own history: if they hit all target reps last time, add 2.5 kg to upper-body lifts or 5 kg to lower-body lifts, or one rep for small or bodyweight moves; if they missed reps, hold. For exercises they have never logged, pick a conservative weight for their goal and body weight, or null if unsure, and mark it "New".
- "last" describes their most recent sets of that exercise exactly as given (e.g. "4 × 6 at 82.5 kg"), or "Not logged yet".
- "change" is one of: "+2.5 kg", "+5 kg", "+1 rep", "Hold", "New" (or a similar short label).
- "why" is 2 or 3 short phrases (under 45 characters each) based only on the data, e.g. "Back is fresh, last trained Sat".
- "fuel_tip" is one or two sentences on eating around this session for their goal.
- Name the session plainly, e.g. "Upper pull", "Legs and core", "Full body".
- Use only facts from the data. If there is no training history, plan a balanced beginner-friendly full-body session.
- Shape the session towards profile.goals when they set one (e.g. a HYROX or running goal favours conditioning and legs; "raise VO2 max" adds intervals; a fat-loss goal keeps strength work heavy to protect muscle).`;

function schemaFor(ids: [string, ...string[]]) {
  return z.object({
    name: z.string(),
    duration_min: z.number(),
    why: z.array(z.string()),
    exercises: z.array(
      z.object({
        exercise_id: z.enum(ids),
        sets: z.number(),
        reps: z.number(),
        weight_kg: z.number().nullable(),
        last: z.string(),
        change: z.string(),
      }),
    ),
    fuel_tip: z.string(),
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const body = (await req.json().catch(() => ({}))) as {
    load?: Record<string, number>;
    history?: string;
    today?: string;
  };
  const load = Object.fromEntries(
    Object.entries(body.load ?? {})
      .filter(([k, v]) => /^[a-z_]{2,20}$/.test(k) && typeof v === 'number')
      .map(([k, v]) => [k, Math.max(0, Math.min(100, Math.round(v)))]),
  );
  const history = String(body.history ?? '').slice(0, 4000);
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? '') ? body.today! : new Date().toISOString().slice(0, 10);

  const db = admin();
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
    return json({ error: "Workout suggestions aren't switched on yet." }, 503);
  }

  const [{ data: profile }, { data: health }, { data: recentWorkouts }, { data: catalogue }] = await Promise.all([
    db
      .from('profiles')
      .select(
        'goal, goal_text, goals, weight_kg, sex, birth_year, experience, training_types, training_days, event_name, event_date, coach_style',
      )
      .eq('id', userId)
      .maybeSingle(),
    db
      .from('daily_health')
      .select('day, source, recovery_pct, strain, sleep_minutes')
      .eq('user_id', userId)
      .order('day', { ascending: false })
      .limit(3),
    db
      .from('health_workouts')
      .select('activity, started_at, ended_at, kcal')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(5),
    db
      .from('exercises')
      .select('id, name, primary_muscles, secondary_muscles, equipment, is_bodyweight')
      // The shared catalogue plus this person's own exercises, never anyone else's.
      .or(`user_id.is.null,user_id.eq.${userId}`)
      .order('name'),
  ]);
  const ids = (catalogue ?? []).map((e) => e.id as string);
  if (!ids.length) return json({ error: 'The exercise list is empty.' }, 500);

  const data = {
    today,
    profile: profile ?? 'not set up',
    health_recent_days: health?.length ? health : 'no health data yet',
    workouts_recent: recentWorkouts ?? [],
    muscle_load_index: load,
    recent_sets: history || 'no gym sessions logged yet',
    catalogue: (catalogue ?? []).map(
      (e) =>
        `${e.id}: ${e.name} [${(e.primary_muscles as string[]).join(', ')}]${e.is_bodyweight ? ' bodyweight' : ''}`,
    ),
  };

  const client = new Anthropic({ apiKey });
  let response;
  try {
    response = await client.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: zodOutputFormat(schemaFor(ids as [string, ...string[]])) },
      messages: [{ role: 'user', content: `DATA:\n${JSON.stringify(data)}` }],
    });
  } catch (err) {
    console.error('Workout suggestion failed', err);
    return json({ error: 'Could not plan a session right now. Try again in a minute.' }, 502);
  }

  const u = response.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  await db.from('ai_usage').insert({
    user_id: userId,
    feature: 'workout_suggestion',
    model: MODEL,
    input_tokens: u.input_tokens + cacheWrite,
    cached_input_tokens: cacheRead,
    output_tokens: u.output_tokens,
    cost_usd:
      (u.input_tokens * PRICE.input +
        cacheWrite * PRICE.cacheWrite +
        cacheRead * PRICE.cacheRead +
        u.output_tokens * PRICE.output) /
      1_000_000,
  });

  const plan = response.parsed_output;
  if (response.stop_reason === 'refusal' || !plan || !plan.exercises.length) {
    return json({ error: 'Could not plan a session right now. Try again.' }, 502);
  }
  const clean = {
    ...plan,
    duration_min: Math.max(15, Math.min(120, Math.round(plan.duration_min))),
    why: plan.why.slice(0, 3),
    exercises: plan.exercises.slice(0, 7).map((e) => ({
      ...e,
      sets: Math.max(1, Math.min(8, Math.round(e.sets))),
      reps: Math.max(1, Math.min(30, Math.round(e.reps))),
      weight_kg: e.weight_kg == null ? null : Math.max(0, Math.round(e.weight_kg * 2) / 2),
    })),
  };
  await db.from('coach_messages').insert({
    user_id: userId,
    role: 'coach',
    kind: 'workout_suggestion',
    day: today,
    content: JSON.stringify(clean),
  });
  return json({ plan: clean });
});
