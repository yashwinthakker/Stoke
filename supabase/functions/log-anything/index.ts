// POST — log anything in one message, from the Coach chat or from Siri:
//   "had 3 eggs and toast, then chest: bench 3 by 8 at 60"
//
// { text, log_id, force? }  → splits it into food and training with Claude Haiku, reads each
//   part with the same readers the app uses (meal-read, workout-read) and saves them, all
//   tagged with log_id. A retry with the same log_id returns the first result instead of
//   saving again. Too vague ("did chest") → one question back; the caller sends the answer
//   with the earlier words. The same words again within 10 minutes → "Already logged…".
// { undo: log_id }          → removes what that message saved.
// { siri_key: true }        → makes this phone's Siri key (only its hash is kept).
//
// Who's asking: the person's sign-in (the app), or a Siri key (Siri runs without the app).
// The chat keeps both sides: the person's words, then the coach's question or confirmation.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.19.0/helpers/zod';
import { z } from 'npm:zod@4';

import { localDay, logReply, offsetMinutes, slotTime, workoutQuestion } from '../_shared/log-plan.ts';
import { estimateMeal } from '../_shared/meal-read.ts';
import { readWorkout } from '../_shared/workout-read.ts';
import { admin, corsHeaders, env, json, sha256, userFromRequest } from '../_shared/whoop.ts';

const MODEL = 'claude-haiku-5-5';
// USD per million tokens for Claude Haiku 5.5.
const PRICE = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const DAILY_AI_CALLS_PER_USER = 100; // shared safety cap across all AI features (about 3x a busy day)
const MAX_CHARS = 1500;
const REPEAT_MINUTES = 10;

const Slot = z.enum(['breakfast', 'lunch', 'snack', 'dinner']).nullable();
const When = z.enum(['today', 'yesterday']);

const SplitSchema = z.object({
  is_log: z.boolean().describe('True when they report food or drink they had, or training they did, to record it'),
  food: z
    .array(
      z.object({
        text: z.string().describe('One meal in their own words, with amounts ("2 rotis, dal and curd")'),
        slot: Slot.describe('breakfast, lunch, snack or dinner when they said which meal; else null'),
        when: When,
      }),
    )
    .describe('One entry per meal they mentioned; empty if none'),
  training: z
    .object({
      text: z.string().describe('The gym or strength part in their words, with sets, reps, weights'),
      when: When,
    })
    .nullable(),
  ask: z.string().nullable().describe('One short question when a part is too vague to log at all, else null'),
  question: z
    .string()
    .nullable()
    .describe(
      'A question they also asked the coach in the same message ("enough protein?"), in their words; else null',
    ),
  note: z.string().nullable().describe('Rarely: a few words, e.g. that runs and rides come from Apple Health or WHOOP'),
});

const SYSTEM = `You read a message sent to a food and training app and split it into what to log.

- is_log: true only when they report food or drink they had, or training they did, so it can be recorded ("had 3 eggs and toast", "log bench 3x8 at 60", "just did chest and ate a protein bar"). A plain question or chat ("what should I eat?", "is beer bad?") is not a log.
- food: one entry per meal, in their words with amounts and brands. "breakfast: oats, lunch: rice and chicken" is two entries with their slots. when: "yesterday" only if they said so.
- training: the gym or strength part in their words, keeping exercise names, sets, reps and weights. Runs, rides, swims, walks and classes are recorded by Apple Health or WHOOP: leave them out and say so in note.
- ask: only when a part is too vague to log even roughly: "did chest" or "trained legs" with no exercises → "Which exercises did you do, with sets and reps?"; "had lunch" with no foods → "What did you have for lunch?". Don't ask when it can be estimated ("2 rotis and dal", "a big bowl of pasta", "bench 3 sets of 8"). One question at most, about the vaguest part.
- question: if they also asked something ("had 3 eggs, is that enough protein?"), copy the question here.
- Never invent foods, exercises, numbers or meals that were not said.`;

type Saved = { log_id: string; meal_ids: string[]; session_id: string | null; added: string[]; missed: string[] };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const userId = await userFromRequest(req);
  if (!userId) return json({ error: 'Open Stoke and sign in first.' }, 401);
  const db = admin();
  const body = (await req.json().catch(() => ({}))) as {
    text?: string;
    /** Just this message, when `text` also carries earlier words (an answer to a question). */
    said?: string;
    log_id?: string;
    force?: boolean;
    undo?: string;
    siri_key?: boolean;
    source?: 'chat' | 'siri';
  };

  // A new Siri key for this phone (replaces any older one).
  if (body.siri_key) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const { error } = await db
      .from('siri_keys')
      .upsert({ user_id: userId, key_hash: await sha256(key), created_at: new Date().toISOString() });
    if (error) {
      console.error('Saving Siri key failed', error.message);
      return json({ error: "Couldn't turn on Siri. Try again later." }, 500);
    }
    return json({ key });
  }

  // Undo: remove what one message saved, and mark its confirmation.
  if (body.undo) {
    const logId = body.undo.slice(0, 64);
    await db.from('meals').delete().eq('user_id', userId).eq('log_id', logId);
    await db.from('gym_sessions').delete().eq('user_id', userId).eq('log_id', logId);
    const { data: msg } = await db
      .from('coach_messages')
      .select('id, meta')
      .eq('user_id', userId)
      .eq('meta->>log_id', logId)
      .maybeSingle();
    if (msg)
      await db
        .from('coach_messages')
        .update({ meta: { ...(msg.meta ?? {}), undone: true } })
        .eq('id', msg.id);
    return json({ ok: true });
  }

  const said = (body.text ?? '').trim().slice(0, MAX_CHARS);
  const logId = (body.log_id ?? '').slice(0, 64) || crypto.randomUUID();
  const source = body.source === 'siri' ? 'siri' : 'chat';
  if (!said) return json({ error: 'Say what you ate or trained first.' }, 400);

  // Already done (a retry after a dropped connection): send back the first answer.
  const { data: done } = await db
    .from('coach_messages')
    .select('content, meta')
    .eq('user_id', userId)
    .eq('meta->>log_id', logId)
    .maybeSingle();
  if (done) return json({ kind: 'logged', reply: done.content, say: done.meta?.say ?? done.content, ...done.meta });
  // Half-saved before a dropped connection: clear it, then log it again from the start.
  await db.from('meals').delete().eq('user_id', userId).eq('log_id', logId);
  await db.from('gym_sessions').delete().eq('user_id', userId).eq('log_id', logId);

  // The same words logged a few minutes ago (Siri repeated, or a double tap).
  if (!body.force) {
    const since = new Date(Date.now() - REPEAT_MINUTES * 60_000).toISOString();
    const { data: recent } = await db
      .from('coach_messages')
      .select('created_at, meta')
      .eq('user_id', userId)
      .eq('role', 'coach')
      .gte('created_at', since)
      .not('meta->>log_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(5);
    const same = (recent ?? []).find((m) => !m.meta?.undone && m.meta?.said === said.toLowerCase());
    if (same) {
      const { data: p } = await db.from('profiles').select('timezone').eq('id', userId).maybeSingle();
      const at = new Date(same.created_at).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: (p?.timezone as string) || 'UTC',
      });
      return json({ kind: 'repeat', question: `Already logged at ${at}. Log it again?` });
    }
  }

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_AI_CALLS_PER_USER) {
    return json({ error: "You've reached today's AI limit. Log it from the + button for now." }, 429);
  }
  let apiKey: string;
  try {
    apiKey = env('ANTHROPIC_API_KEY');
  } catch {
    return json({ error: "Logging by message isn't switched on yet. Use the + button." }, 503);
  }

  let response;
  try {
    response = await new Anthropic({ apiKey }).messages.parse({
      model: MODEL,
      max_tokens: 900,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: zodOutputFormat(SplitSchema) },
      messages: [{ role: 'user', content: `Message:\n"${said}"` }],
    });
  } catch (err) {
    console.error('Claude call failed', err);
    return json({ error: "Couldn't read that just now. Nothing was saved. Try again." }, 502);
  }
  const u = response.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  const out = response.parsed_output;
  await db.from('ai_usage').insert({
    user_id: userId,
    feature: !out ? 'log_unclear' : out.ask ? 'log_ask' : out.is_log ? 'log' : 'log_chat',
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
  if (response.stop_reason === 'refusal' || !out) {
    return json({ error: "Couldn't read that. Nothing was saved. Try saying it another way." }, 502);
  }
  if (!out.is_log && !out.ask) return json({ kind: 'chat' });

  const coach = (content: string, meta: Record<string, unknown> | null = null) =>
    db.from('coach_messages').insert({ user_id: userId, role: 'coach', kind: 'chat', content, meta });
  const newest = (body.said ?? '').trim().slice(0, MAX_CHARS) || said;
  await db.from('coach_messages').insert({ user_id: userId, role: 'user', kind: 'chat', content: newest });

  if (out.ask) {
    await coach(out.ask);
    return json({ kind: 'ask', question: out.ask });
  }

  // Training first: if it needs a question, nothing is saved yet.
  let workout: { items: any[]; missed: string[] } | null = null;
  if (out.training?.text) {
    const res = await readWorkout(userId, out.training.text.slice(0, 1200));
    const data = await res.json().catch(() => null);
    if (res.ok && data) workout = { items: data.items ?? [], missed: data.missed ?? [] };
    else workout = { items: [], missed: [] };
    const q = workoutQuestion(workout.items, workout.missed);
    if (q) {
      await coach(q);
      return json({ kind: 'ask', question: q });
    }
  }

  const { data: profile } = await db
    .from('profiles')
    .select('timezone, target_kcal, target_protein_g')
    .eq('id', userId)
    .maybeSingle();
  const now = new Date();
  const offset = offsetMinutes((profile?.timezone as string) || 'UTC', now);
  const saved: Saved = { log_id: logId, meal_ids: [], session_id: null, added: [], missed: workout?.missed ?? [] };
  const foods: { said: string; kcal: number | null; protein: number | null }[] = [];

  for (const f of out.food.slice(0, 4)) {
    const day = localDay(now, offset, f.when === 'yesterday' ? -1 : 0);
    const { data: meal, error } = await db
      .from('meals')
      .insert({
        user_id: userId,
        source: source === 'siri' ? 'siri' : 'text',
        raw_input: f.text.slice(0, 600),
        eaten_at: slotTime(day, f.slot, offset, now),
        day,
        status: 'estimating',
        log_id: logId,
      })
      .select('id')
      .single();
    if (error || !meal) continue;
    saved.meal_ids.push(meal.id);
    const read = await estimateMeal(userId, meal.id);
    let kcal: number | null = null;
    let protein: number | null = null;
    if (read.ok) {
      const { data: items } = await db.from('food_items').select('kcal, protein_g').eq('meal_id', meal.id);
      kcal = (items ?? []).reduce((a, i) => a + Number(i.kcal), 0);
      protein = (items ?? []).reduce((a, i) => a + Number(i.protein_g), 0);
    }
    foods.push({ said: f.text, kcal, protein });
  }

  const done_: { name: string; sets: number }[] = [];
  if (workout?.items.length) {
    const sets: { exercise_id: string; reps: number; weight_kg: number | null }[] = [];
    for (const item of workout.items) {
      let id: string | null = item.exercise_id;
      let name: string = item.heard;
      if (id) {
        const { data: ex } = await db.from('exercises').select('name').eq('id', id).maybeSingle();
        if (ex) name = ex.name;
      } else if (item.new_exercise) {
        // Not in the list: saved as their own exercise, flagged in the confirmation.
        const slug = String(item.new_exercise.name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '')
          .slice(0, 40);
        const newId = `u_${slug || 'exercise'}_${Math.random().toString(36).slice(2, 8)}`;
        const { error } = await db.from('exercises').insert({ id: newId, user_id: userId, ...item.new_exercise });
        if (!error) {
          id = newId;
          name = item.new_exercise.name;
          saved.added.push(name);
        }
      }
      if (!id) {
        saved.missed.push(item.heard);
        continue;
      }
      const real = (item.sets as { reps: number | null; weight_kg: number | null }[]).filter((s) => s.reps);
      real.forEach((s) => sets.push({ exercise_id: id!, reps: s.reps!, weight_kg: s.weight_kg }));
      done_.push({ name, sets: real.length });
    }
    if (sets.length) {
      const day = localDay(now, offset, out.training?.when === 'yesterday' ? -1 : 0);
      const { data: session } = await db
        .from('gym_sessions')
        .insert({
          user_id: userId,
          name: null,
          day,
          started_at: out.training?.when === 'yesterday' ? slotTime(day, 'snack', offset, now) : now.toISOString(),
          log_id: logId,
          source,
        })
        .select('id')
        .single();
      if (session) {
        saved.session_id = session.id;
        await db
          .from('gym_sets')
          .insert(sets.map((s, i) => ({ session_id: session.id, user_id: userId, set_number: i + 1, ...s })));
      }
    }
  }

  if (!saved.meal_ids.length && !saved.session_id) {
    const q = 'What did you eat or train?';
    await coach(q);
    return json({ kind: 'ask', question: q });
  }

  // What's left today, against their base targets (training extra isn't added here).
  let left: { kcal: number; protein: number } | null = null;
  if (profile?.target_kcal && profile?.target_protein_g) {
    const today = localDay(now, offset);
    const { data: eaten } = await db
      .from('food_items')
      .select('kcal, protein_g, meals!inner(day, status)')
      .eq('user_id', userId)
      .eq('meals.day', today)
      .eq('meals.status', 'ready');
    const k = (eaten ?? []).reduce((a, i) => a + Number(i.kcal), 0);
    const p = (eaten ?? []).reduce((a, i) => a + Number(i.protein_g), 0);
    left = { kcal: Number(profile.target_kcal) - k, protein: Number(profile.target_protein_g) - p };
  }
  const reply = logReply({ foods, workout: done_, added: saved.added, missed: saved.missed, left });
  if (out.note) reply.chat += `\n${out.note}`;
  await coach(reply.chat, { ...saved, said: said.toLowerCase(), say: reply.say });
  return json({ kind: 'logged', reply: reply.chat, say: reply.say, question: out.question, ...saved });
});
