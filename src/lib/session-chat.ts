// Today's session as a checklist in the Coach chat: ticks, what "done" logs, ticks surviving the
// coach's edits, corrected sets, and which messages are about the session. Pure, so `npm test` runs it.

type PlanExercise = { exercise_id: string; sets: number; reps: number; weight_kg: number | null };
type PlanLike = { exercises: PlanExercise[] };
export type Ticks = Record<string, true>;
/** Sets corrected by a long-press: what was actually done. */
export type SetEdits = Record<string, { reps: number; weight_kg: number | null }>;

export const tickKey = (exerciseId: string, setNumber: number) => `${exerciseId}:${setNumber}`;

export function toggleTick(ticks: Ticks, key: string): Ticks {
  const next = { ...ticks };
  if (next[key]) delete next[key];
  else next[key] = true;
  return next;
}

/** The sets to log on "done": only the ticked ones, as corrected, else with the planned reps and weight. */
export function setsFromTicks(plan: PlanLike, ticks: Ticks, edits: SetEdits = {}) {
  const out: { exercise_id: string; set_number: number; reps: number; weight_kg: number | null }[] = [];
  for (const e of plan.exercises) {
    let n = 0;
    for (let s = 1; s <= e.sets; s++) {
      const key = tickKey(e.exercise_id, s);
      if (!ticks[key]) continue;
      n += 1;
      const done = edits[key];
      out.push({
        exercise_id: e.exercise_id,
        set_number: n,
        reps: done?.reps ?? e.reps,
        weight_kg: done ? done.weight_kg : e.weight_kg,
      });
    }
  }
  return out;
}

/**
 * Ticks still true after the coach edits the session: same exercise, a set number the new plan
 * still has, and the same reps and weight (a ticked set at the old weight isn't the new set).
 */
export function carryTicks(next: PlanLike, ticks: Ticks, before?: PlanLike): Ticks {
  const old = new Map((before?.exercises ?? []).map((e) => [e.exercise_id, e]));
  const out: Ticks = {};
  for (const e of next.exercises) {
    const was = old.get(e.exercise_id);
    if (before && (!was || was.reps !== e.reps || was.weight_kg !== e.weight_kg)) continue;
    for (let s = 1; s <= e.sets; s++) if (ticks[tickKey(e.exercise_id, s)]) out[tickKey(e.exercise_id, s)] = true;
  }
  return out;
}

/** The whole message is "done" (or "I'm done", "finished with the session", "done for today"). */
export function isDoneMessage(text: string): boolean {
  const t = text.trim().toLowerCase();
  return /^(i'?m |i am |all )?(done|finished)( for today| with (the |my )?(session|workout|gym))?[.!]*$/.test(t);
}

const EDIT =
  /\b(swap|replace|instead|skip|remove|drop|add (some|a|an|more)|make it|shorter|longer|easier|harder|lighter|heavier|less|hurts?|sore|injur\w*|tweak|change)\b|\b\d+\s?min(ute)?s?\b/;

/** Words asking to change today's session (used with namesSessionExercise to route to the coach). */
export function isSessionEdit(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (/^\w[\w\s-]* \d+\s?[x×]\s?\d+/.test(t)) return false; // "bench 3x8 at 60" is a log
  return EDIT.test(t);
}

/** Words too general to identify one exercise ("press", "cable"). */
const GENERIC = new Set(['press', 'curl', 'raise', 'cable', 'dumbbell', 'barbell', 'machine', 'with', 'the']);

/** Whether the message names one of the session's exercises ("swap bench for…", "drop the pulldown"). */
export function namesSessionExercise(text: string, names: string[]): boolean {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ')} `;
  return names.some((name) => {
    const n = name.toLowerCase();
    if (t.includes(` ${n} `)) return true;
    return n
      .split(/[\s-]+/)
      .filter((w) => w.length >= 4 && !GENERIC.has(w))
      .some((w) => new RegExp(`\\b${w}s?\\b`).test(t));
  });
}

/** A corrected set as typed: "8 × 60", "6x62.5", "10 at 55kg", or just reps ("12"). */
export function parseSetEdit(text: string): { reps: number; weight_kg: number | null } | null {
  const m = text
    .trim()
    .toLowerCase()
    .match(/^(\d{1,3})\s*(?:(?:x|×|\*|at|@)\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?)?$/);
  if (!m) return null;
  return { reps: Number(m[1]), weight_kg: m[2] ? Number(m[2].replace(',', '.')) : null };
}
