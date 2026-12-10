// POST { message } → the coach's reply, grounded in the person's own data:
// goal and targets, today's meals, WHOOP recovery/strain/sleep, recent workouts.
// Saves both sides of the conversation to coach_messages.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';

import { admin, corsHeaders, env, json, userFromRequest } from '../_shared/whoop.ts';

const MODEL = 'claude-haiku-5-5';
const PRICE = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }; // USD per million tokens
const DAILY_AI_CALLS_PER_USER = 60;
const MAX_MESSAGE_CHARS = 1500;

// Fixed instructions, identical on every call so they can be cached.
const SYSTEM = `You are Fuel's coach: a sports nutritionist and strength coach in one, inside a food and training app that works with WHOOP.

Each message comes with a DATA block: the person's profile, targets, what they have eaten today, their WHOOP numbers and their recent training. It is the only source of facts about them.

Rules:
- Use only numbers that appear in DATA. Never invent or guess a recovery score, calorie count, weight, lift or past meal. If something you need is missing, say so in a few words and give the best general advice.
- Be specific and practical: name real foods with portions and rough macros, or a session with exercises, sets and reps.
- Keep answers short: usually 2 to 4 sentences or a short list, under 90 words, unless they ask for more detail. Don't restate all their numbers back to them; mention only the one or two that matter.
- Respect their diet type and allergies in every food suggestion. Lean on the kind of foods they already eat.
- For "what should I eat next", suggest one meal that fits the calories and protein they have left, with portion, kcal and protein, then one line on why.
- Check your arithmetic before answering: a meal's total must equal the sum of its parts, and never mention foods that aren't in your suggestion.
- Low recovery (under 34%): favour rest or easy movement, sleep and carbohydrate-rich recovery food. High recovery (67% and up): it is a good day for harder training.
- Never encourage eating far below target, skipping meals, or rapid weight loss. Treat over-eating days neutrally, with no guilt.
- You are a wellness coach, not a doctor. For symptoms, injuries, medication, pregnancy or eating-disorder concerns, suggest a doctor or registered dietitian.
- Write in plain, friendly English without headings. No emoji.`;

type Row = Record<string, unknown>;

function localDate(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function localTime(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  } catch {
    return new Date().toISOString().slice(11, 16);
  }
}

async function buildData(db: ReturnType<typeof admin>, userId: string) {
  const { data: profile } = await db
    .from('profiles')
    .select('goal, sex, birth_year, height_cm, weight_kg, diet_type, allergies, timezone, target_kcal, target_protein_g, target_carbs_g, target_fat_g')
    .eq('id', userId)
    .maybeSingle();
  const tz = (profile?.timezone as string) || 'UTC';
  const today = localDate(tz);

  const [meals, health, workouts, sessions] = await Promise.all([
    db
      .from('meals')
      .select('eaten_at, title, status, food_items(name, portion, kcal, protein_g, carbs_g, fat_g)')
      .eq('user_id', userId)
      .eq('day', today)
      .order('eaten_at'),
    db
      .from('daily_health')
      .select('day, recovery_pct, hrv_ms, resting_hr, strain, kcal_burned, sleep_minutes, is_partial_day')
      .eq('user_id', userId)
      .order('day', { ascending: false })
      .limit(7),
    db
      .from('whoop_workouts')
      .select('sport, started_at, strain, kcal')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(5),
    db
      .from('gym_sessions')
      .select('day, name, gym_sets(exercise_id, reps, weight_kg)')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(5),
  ]);

  const mealRows = (meals.data ?? []).filter((m: Row) => m.status === 'ready');
  const eaten = mealRows
    .flatMap((m: Row) => (m.food_items as Row[]) ?? [])
    .reduce(
      (t, f) => ({
        kcal: t.kcal + Number(f.kcal),
        protein_g: t.protein_g + Number(f.protein_g),
        carbs_g: t.carbs_g + Number(f.carbs_g),
        fat_g: t.fat_g + Number(f.fat_g),
      }),
      { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
    );

  const latest = (health.data ?? [])[0] as Row | undefined;
  const strain = latest && latest.day === today ? Number(latest.strain ?? 0) : 0;
  const bonus = strain > 10 ? Math.min(600, Math.round(((strain - 10) * 50) / 10) * 10) : 0;
  const targetKcal = profile?.target_kcal ? Number(profile.target_kcal) + bonus : null;

  return {
    now: `${today} ${localTime(tz)} (${tz})`,
    profile: profile
      ? {
          goal: profile.goal,
          sex: profile.sex,
          age: profile.birth_year ? new Date().getFullYear() - Number(profile.birth_year) : null,
          height_cm: profile.height_cm,
          weight_kg: profile.weight_kg,
          diet_type: profile.diet_type,
          allergies: profile.allergies,
        }
      : 'not set up yet',
    targets_today: targetKcal
      ? {
          kcal: targetKcal,
          strain_bonus_kcal: bonus,
          protein_g: profile?.target_protein_g,
          carbs_g: Number(profile?.target_carbs_g ?? 0) + Math.round(bonus / 4),
          fat_g: profile?.target_fat_g,
        }
      : 'no goal set yet',
    eaten_today: {
      ...Object.fromEntries(Object.entries(eaten).map(([k, v]) => [k, Math.round(v)])),
      meals: mealRows.map((m: Row) => ({
        time: String(m.eaten_at).slice(11, 16) + ' UTC',
        title: m.title,
        foods: ((m.food_items as Row[]) ?? []).map((f) => `${f.name} (${f.portion ?? '?'}, ${f.kcal} kcal, P${f.protein_g})`),
      })),
    },
    remaining_today: targetKcal
      ? {
          kcal: Math.round(targetKcal - eaten.kcal),
          protein_g: Math.round(Number(profile?.target_protein_g ?? 0) - eaten.protein_g),
        }
      : null,
    whoop_recent_days: (health.data ?? []).length ? health.data : 'WHOOP not connected or no data',
    whoop_recent_workouts: workouts.data ?? [],
    gym_sessions_recent: sessions.data ?? [],
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Please sign in first' }, 401);

  const { message } = (await req.json().catch(() => ({}))) as { message?: string };
  const text = message?.trim().slice(0, MAX_MESSAGE_CHARS);
  if (!text) return json({ error: 'Type a question first' }, 400);

  const db = admin();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_AI_CALLS_PER_USER) {
    return json({ error: "You've reached today's limit for the coach. It resets in 24 hours." }, 429);
  }

  let apiKey: string;
  try {
    apiKey = env('ANTHROPIC_API_KEY');
  } catch {
    return json({ error: "The coach isn't switched on yet." }, 503);
  }

  // Earlier chat, oldest first, so the coach can follow the conversation.
  const { data: history } = await db
    .from('coach_messages')
    .select('role, content')
    .eq('user_id', userId)
    .eq('kind', 'chat')
    .order('created_at', { ascending: false })
    .limit(12);
  const turns: Anthropic.MessageParam[] = [];
  for (const m of [...(history ?? [])].reverse()) {
    const role = m.role === 'coach' ? 'assistant' : 'user';
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.content = `${last.content}\n\n${m.content}`;
    else if (turns.length || role === 'user') turns.push({ role, content: m.content as string });
  }
  if (turns.length && turns[turns.length - 1].role === 'user') turns.pop(); // an unanswered question

  await db.from('coach_messages').insert({ user_id: userId, role: 'user', kind: 'chat', content: text });

  const data = await buildData(db, userId);
  const client = new Anthropic({ apiKey });
  let response;
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low' },
      messages: [...turns, { role: 'user', content: `DATA:\n${JSON.stringify(data)}\n\nMESSAGE:\n${text}` }],
    });
  } catch (err) {
    console.error('Coach call failed', err);
    return json({ error: 'The coach is unavailable right now. Try again in a minute.' }, 502);
  }

  const u = response.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  await db.from('ai_usage').insert({
    user_id: userId,
    feature: 'coach_chat',
    model: MODEL,
    input_tokens: u.input_tokens + cacheWrite,
    cached_input_tokens: cacheRead,
    output_tokens: u.output_tokens,
    cost_usd:
      (u.input_tokens * PRICE.input + cacheWrite * PRICE.cacheWrite + cacheRead * PRICE.cacheRead + u.output_tokens * PRICE.output) /
      1_000_000,
  });

  if (response.stop_reason === 'refusal') {
    return json({ error: "The coach can't help with that one." }, 422);
  }
  const reply = response.content
    .filter((b) => b.type === 'text')
    .map((b) => (b as { text: string }).text)
    .join('')
    .trim();
  if (!reply) return json({ error: 'The coach had nothing to say. Try rephrasing.' }, 502);

  await db.from('coach_messages').insert({ user_id: userId, role: 'coach', kind: 'chat', content: reply });
  return json({ reply });
});
