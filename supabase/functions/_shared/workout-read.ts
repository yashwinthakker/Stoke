// The workout reader, shared by workout-parse (the app) and log-anything (chat and Siri).
// POST { text } → turns a spoken or typed workout ("incline dumbbell press, 3 sets of 10
// at 22.5, then landmine press 3 by 8 at 20") into exercises and sets with Claude Haiku.
// Exercises are matched to Stoke's catalogue and the person's own exercises. A move that
// isn't there comes back as a proposed new exercise with its muscles, for the person to
// confirm in the app; nothing is saved here.
import Anthropic from 'npm:@anthropic-ai/sdk@1.19.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.19.0/helpers/zod';
import { z } from 'npm:zod@4';

import { admin, env, json } from './whoop.ts';

const MODEL = 'claude-haiku-5-5';
// USD per million tokens for Claude Haiku 5.5.
const PRICE = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 };
const DAILY_AI_CALLS_PER_USER = 100; // shared safety cap across all AI features (about 3x a busy day)
export const MAX_CHARS = 1200;

// Stoke's muscles, the same ids as src/lib/muscles.ts (keep the two in step).
const MUSCLES: [string, string][] = [
  ['upper_chest', 'Upper chest'],
  ['lower_chest', 'Mid and lower chest'],
  ['serratus', 'Serratus'],
  ['front_delts', 'Front shoulders'],
  ['side_delts', 'Side shoulders'],
  ['rear_delts', 'Rear shoulders'],
  ['biceps_long', 'Biceps, long head'],
  ['biceps_short', 'Biceps, short head'],
  ['brachialis', 'Brachialis'],
  ['brachioradialis', 'Brachioradialis'],
  ['forearm_flexors', 'Forearm flexors'],
  ['forearm_extensors', 'Forearm extensors'],
  ['triceps_long', 'Triceps, long head'],
  ['triceps_lateral', 'Triceps, outer heads'],
  ['abs', 'Abs'],
  ['obliques', 'Obliques'],
  ['traps', 'Upper traps'],
  ['mid_back', 'Mid back (rhomboids)'],
  ['lats', 'Lats'],
  ['lower_back', 'Lower back'],
  ['glutes_max', 'Glutes'],
  ['glutes_med', 'Side glutes'],
  ['quads_outer', 'Quads, outer sweep'],
  ['quads_middle', 'Quads, middle'],
  ['quads_inner', 'Quads, teardrop'],
  ['adductors', 'Inner thighs'],
  ['hamstrings_outer', 'Hamstrings, outer'],
  ['hamstrings_inner', 'Hamstrings, inner'],
  ['calves', 'Calves'],
  ['soleus', 'Soleus'],
  ['tibialis', 'Shins'],
];
const MUSCLE_IDS = new Set(MUSCLES.map(([id]) => id));

const SetSchema = z.object({
  reps: z.number().nullable().describe('Reps in this set; null if not said'),
  weight_kg: z
    .number()
    .nullable()
    .describe(
      'Weight in kg as said (per dumbbell for dumbbell moves; extra weight for bodyweight moves); null if not said',
    ),
});

const ItemSchema = z.object({
  heard: z.string().describe('The words this item came from, as said'),
  exercise_id: z.string().nullable().describe('Id from the exercise list when it is the same movement; otherwise null'),
  new_exercise: z
    .object({
      name: z.string().describe('Clear gym name in title case, e.g. "Landmine press"'),
      primary_muscles: z.array(z.string()).describe('1 to 3 muscle ids that do most of the work'),
      secondary_muscles: z.array(z.string()).describe('Up to 5 muscle ids that assist'),
      equipment: z
        .string()
        .nullable()
        .describe('barbell, dumbbell, cable, machine, kettlebell, bodyweight, band or other'),
      is_bodyweight: z.boolean(),
    })
    .nullable()
    .describe('Only when exercise_id is null'),
  sets: z.array(SetSchema),
});

const ParseSchema = z.object({
  is_workout: z.boolean().describe('False if the text is not about exercises done in a workout'),
  items: z.array(ItemSchema),
  note: z.string().describe('One short sentence only if something was unclear (e.g. a missing weight), else empty'),
  weights_without_unit: z
    .boolean()
    .describe('True if any weight was said as a bare number with no kg, kilos, pounds or lbs'),
});

function system(catalogue: string): string {
  return `You turn what someone said or typed about their gym workout into exercises and sets for a training log.

Exercise list (id: name):
${catalogue}

Muscle ids (id: name):
${MUSCLES.map(([id, label]) => `${id}: ${label}`).join('\n')}

How to read it:
- Match each exercise to the list when it is the same movement, including common nicknames and shorthand (e.g. "DB incline" = incline dumbbell press, "RDL" = Romanian deadlift, "skull crushers" = lying triceps extension, "lat pull" = lat pulldown). Equipment matters: a barbell and a dumbbell version are different list items when both exist.
- Only if no list item is the same movement, set exercise_id to null and fill new_exercise with a clear name and the muscles it really works, using only the muscle ids above. Be conservative: 1 to 3 primary muscles, up to 5 secondary.
- Sets: "3 sets of 10 at 60" or "3 by 10 at 60" means three sets of 10 reps at 60 kg. "60, 70, 80 for 8, 6, 4" means one set per pair. "10, 8, 8 at 50" means three sets at 50 kg. If only sets and reps are said, leave weight null.
- Weights are kilograms unless they say pounds or lbs; convert pounds to kg (x 0.4536, one decimal). For dumbbells, keep the weight as said (one dumbbell). For bodyweight moves, weight is extra load only ("weighted pull-ups with 10" = 10), otherwise null.
- Distances and times are not reps: "row 1000 m", "run 1 km", "sled push 50 metres", "plank 60 seconds". Still return the exercise, but leave reps null for those sets and never put metres, seconds or minutes in reps.
- Never invent exercises, sets, reps or weights that were not said. Keep the order they were said in.
- Ignore filler like "today I did" or "and then". If the text is not about a workout at all, set is_workout to false and return no items.`;
}

export async function readWorkout(userId: string, said: string): Promise<Response> {
  const db = admin();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await db
    .from('ai_usage')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= DAILY_AI_CALLS_PER_USER) {
    return json({ error: "You've reached today's AI limit. Add exercises from the list for now." }, 429);
  }

  let apiKey: string;
  try {
    apiKey = env('ANTHROPIC_API_KEY');
  } catch {
    return json({ error: "Voice logging isn't switched on yet. Add exercises from the list." }, 503);
  }

  const [{ data: shared }, { data: mine }] = await Promise.all([
    db.from('exercises').select('id, name').is('user_id', null).order('name'),
    db.from('exercises').select('id, name').eq('user_id', userId).order('name'),
  ]);
  const known = new Set([...(shared ?? []), ...(mine ?? [])].map((e) => e.id as string));
  const catalogue = (shared ?? []).map((e) => `${e.id}: ${e.name}`).join('\n');
  const own = (mine ?? []).map((e) => `${e.id}: ${e.name}`).join('\n');

  const client = new Anthropic({ apiKey });
  let response;
  try {
    response = await client.messages.parse({
      model: MODEL,
      max_tokens: 3000,
      system: [{ type: 'text', text: system(catalogue), cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: zodOutputFormat(ParseSchema) },
      messages: [
        {
          role: 'user',
          content: [
            own ? `Their own exercises (also allowed as exercise_id):\n${own}` : null,
            `What they said:\n"${said}"`,
          ]
            .filter(Boolean)
            .join('\n\n'),
        },
      ],
    });
  } catch (err) {
    console.error('Claude call failed', err);
    return json({ error: 'Could not read that just now. Try again, or add exercises from the list.' }, 502);
  }

  const u = response.usage;
  const cacheRead = u.cache_read_input_tokens ?? 0;
  const cacheWrite = u.cache_creation_input_tokens ?? 0;
  await db.from('ai_usage').insert({
    user_id: userId,
    feature: 'workout_parse',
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

  const out = response.parsed_output;
  if (response.stop_reason === 'refusal' || !out) {
    return json({ error: 'Could not read that. Try saying it again, one exercise at a time.' }, 422);
  }
  if (!out.is_workout || !out.items.length) {
    return json({ error: 'That doesn\'t sound like a workout. Try: "bench press, 3 sets of 8 at 60".' }, 422);
  }

  // Check everything the model returned: only real ids, real muscles and sensible numbers.
  const muscles = (xs: string[], max: number) => [...new Set(xs.filter((m) => MUSCLE_IDS.has(m)))].slice(0, max);
  const num = (v: number | null, max: number) =>
    v == null || !Number.isFinite(v) || v < 0 ? null : Math.min(max, Math.round(v * 10) / 10);
  let distances = false;
  const missed: string[] = [];
  const items = out.items
    .map((it) => {
      // Over 100 "reps" is almost always a distance or a time, which the log can't hold yet.
      const sets = it.sets.slice(0, 12).map((s) => {
        const reps = s.reps == null ? null : Math.round(num(s.reps, 1000) ?? 0) || null;
        if (reps != null && reps > 100) distances = true;
        return { reps: reps != null && reps > 100 ? null : reps, weight_kg: num(s.weight_kg, 1000) };
      });
      if (it.exercise_id && known.has(it.exercise_id)) {
        return { heard: it.heard.slice(0, 200), exercise_id: it.exercise_id, new_exercise: null, sets };
      }
      const n = it.new_exercise;
      const primary = n ? muscles(n.primary_muscles, 3) : [];
      if (!n || !n.name.trim() || !primary.length) {
        missed.push(it.heard.slice(0, 80));
        return null;
      }
      const secondary = muscles(n.secondary_muscles, 5).filter((m) => !primary.includes(m));
      return {
        heard: it.heard.slice(0, 200),
        exercise_id: null,
        new_exercise: {
          name: n.name.trim().slice(0, 60),
          primary_muscles: primary,
          secondary_muscles: secondary,
          equipment: n.equipment?.slice(0, 30) ?? null,
          is_bodyweight: n.is_bodyweight,
        },
        sets,
      };
    })
    .filter(Boolean);

  if (!items.length) return json({ error: 'Could not match those exercises. Add them from the list instead.' }, 422);
  const notes = [
    out.note.slice(0, 200),
    distances ? "Distances and times aren't logged yet." : '',
    out.weights_without_unit && items.some((i) => i.sets.some((x) => x.weight_kg != null))
      ? "Read as kg. Say 'pounds' if not."
      : '',
  ].filter(Boolean);
  return json({ items, missed, note: notes.join(' ') });
}
