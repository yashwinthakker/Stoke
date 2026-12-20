// POST { text, today } → turns what someone says they're working towards ("lose 8 kg
// before my shaadi in March and get my VO2 max up") into a few goal cards with Claude
// Haiku. Nothing is saved here: the app shows the cards for the person to edit first.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.19.0/helpers/zod';
import { z } from 'npm:zod@4';

import { admin, corsHeaders, env, json, userFromRequest } from '../_shared/whoop.ts';

const MODEL = 'claude-haiku-5-5';
// USD per million tokens for Claude Haiku 5.5.
const PRICE = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const DAILY_AI_CALLS_PER_USER = 100; // shared safety cap across all AI features (about 3x a busy day)
const MAX_CHARS = 800;

// Keep in step with src/lib/goal-math.ts.
const KINDS = ['weight', 'event', 'performance', 'body', 'habit', 'health'] as const;
const MAX_GOALS = 6;
const MAX_TITLE = 60;

const GoalSchema = z.object({
  kind: z.enum(KINDS),
  title: z
    .string()
    .describe('Short card title in plain words, e.g. "Lose 8 kg", "Shaadi", "Raise VO2 max", "HYROX under 90 min"'),
  target: z
    .object({ value: z.number(), unit: z.string() })
    .nullable()
    .describe('Only when a number was said. Weight in kg, negative to lose. Times in minutes, distances in km.'),
  date: z.string().nullable().describe('YYYY-MM-DD only when a date or time frame was said; otherwise null'),
  note: z.string().nullable().describe('Rarely: a few words of detail they gave, e.g. "for the sangeet"'),
});

const ParseSchema = z.object({
  is_goal: z.boolean().describe('False if the text is not about health, body, food, fitness or training aims'),
  goals: z.array(GoalSchema),
  note: z
    .string()
    .describe(
      'Empty unless something they said could not be turned into a card. Never explain how a date or year was chosen.',
    ),
});

const SYSTEM = `You turn what a person says they are working towards into a short list of goal cards for a nutrition and training app.

Kinds:
- weight: a change in body weight ("lose 8 kg", "bulk 4 kilos"). target in kg, negative to lose.
- event: a dated occasion they are preparing for, in their own words ("shaadi", "sangeet", "Diwali", "my wedding", "beach holiday", "HYROX Barcelona"). Keep their word in the title.
- performance: a fitness result ("HYROX under 90 min", "5k under 25 min", "raise VO2 max", "deadlift 150 kg").
- body: how they want to look or feel ("get abs", "look lean", "tone up", "feel fitter").
- habit: a behaviour ("eat more protein", "stop late-night snacking", "train 4 days a week").
- health: a health marker ("lower resting heart rate", "better sleep", "lower cholesterol").

Rules:
- One card per distinct aim, at most 6, in the order said. A race is both an event (with its date) and, if a time is given, a performance goal.
- Resolve relative dates ("in 3 months", "by March", "next summer") to YYYY-MM-DD using today's date; a month alone means the 15th; never put a date in the past. A month or a yearly occasion (Diwali, Christmas, Eid, a birthday) that has passed this year means the next one; give its date when you know it. No date said: null.
- Convert pounds to kg (x 0.4536). Never invent numbers, dates or events that were not said.
- Titles are short, plain and in sentence case. Hindi or Hinglish words for occasions stay as said.
- If the text has nothing to do with health, body, food or training, set is_goal to false and return no goals.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const body = (await req.json().catch(() => ({}))) as { text?: string; today?: string };
  const said = (body.text ?? '').trim().slice(0, MAX_CHARS);
  if (!said) return json({ error: 'Say what you are working towards first.' }, 400);
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? '') ? body.today! : new Date().toISOString().slice(0, 10);

  const db = admin();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_AI_CALLS_PER_USER) {
    return json({ error: "You've reached today's AI limit. Add your goals by hand for now." }, 429);
  }

  let apiKey: string;
  try {
    apiKey = env('ANTHROPIC_API_KEY');
  } catch {
    return json({ error: "Goal reading isn't switched on yet. Add your goals by hand." }, 503);
  }

  const client = new Anthropic({ apiKey });
  let response;
  try {
    response = await client.messages.parse({
      model: MODEL,
      max_tokens: 1500,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: zodOutputFormat(ParseSchema) },
      messages: [{ role: 'user', content: `Today is ${today}.\n\nWhat they said:\n"${said}"` }],
    });
  } catch (err) {
    console.error('Claude call failed', err);
    // Counted with no cost, so failures show up next to successes.
    await db.from('ai_usage').insert({
      user_id: userId,
      feature: 'goal_parse_failed',
      model: MODEL,
      input_tokens: 0,
      cached_input_tokens: 0,
      output_tokens: 0,
      cost_usd: 0,
    });
    return json({ error: "Couldn't read that just now, so it's one card for now. Tap it to change it." }, 502);
  }
  const out = response.parsed_output;
  // Outcome in the feature name: goal_parse (read), goal_parse_refused (not a goal), goal_parse_unclear.
  const feature =
    response.stop_reason === 'refusal' || !out
      ? 'goal_parse_unclear'
      : !out.is_goal || !out.goals.length
        ? 'goal_parse_refused'
        : 'goal_parse';

  const u = response.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  await db.from('ai_usage').insert({
    user_id: userId,
    feature,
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

  // 400: the words weren't a goal, so the app asks them to reword rather than carrying on.
  // No usable answer from the AI: 502, so the app carries on with their words as one card.
  if (feature === 'goal_parse_unclear') {
    return json({ error: "Couldn't read that, so it's one card for now. Tap it to change it." }, 502);
  }
  if (feature === 'goal_parse_refused' || !out) {
    return json({ error: 'Tell Stoke about a health, food or training goal, e.g. "lose 5 kg by June".' }, 400);
  }

  // Same checks as cleanGoals in the app: known kinds, short titles, real numbers, future dates.
  const goals = out.goals.slice(0, MAX_GOALS).flatMap((g) => {
    const title = g.title.trim().slice(0, MAX_TITLE);
    if (!title || !KINDS.includes(g.kind)) return [];
    const goal: Record<string, unknown> = { kind: g.kind, title };
    if (g.target && Number.isFinite(g.target.value))
      goal.target = { value: g.target.value, unit: g.target.unit.slice(0, 12) };
    if (g.date && /^\d{4}-\d{2}-\d{2}$/.test(g.date) && g.date > today) goal.date = g.date;
    if (g.note?.trim()) goal.note = g.note.trim().slice(0, 120);
    return [goal];
  });
  return json({ goals, note: out.note.slice(0, 200) });
});
