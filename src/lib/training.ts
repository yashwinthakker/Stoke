// Training: logging gym sessions, strength progress and the Muscle Load Index.
//
// Muscle Load Index (0-100 per muscle), as designed in the spec:
// - Each set adds reps x weight to the muscles it works: primary muscles count fully,
//   secondary muscles at half. Bodyweight moves use 60% of body weight (or 45 kg).
// - Load fades with a 36-hour half-life, so a hard session is mostly gone in 3-4 days.
//   Low WHOOP recovery slows the fade a little; high recovery speeds it up.
// - It is scored against your own hardest recent session for that muscle (at least a
//   per-muscle reference: 2,500 kg·reps for big muscles, 1,200 medium, 700 small),
//   so 100 means "as loaded as your hardest day".
// It is an estimate from what you log, not a measurement of muscle damage.
import { HELPER_CREDIT } from '@/lib/load-share';
import { MUSCLES, muscleDef } from '@/lib/muscles';
import { supabase } from '@/lib/supabase';
import { localToday } from '@/lib/whoop';
import { colors } from '@/theme/tokens';

export type Exercise = {
  id: string;
  name: string;
  primary_muscles: string[];
  secondary_muscles: string[];
  equipment: string | null;
  is_bodyweight: boolean;
  /** Set on exercises a person added themselves; null for Stoke's catalogue. */
  user_id?: string | null;
};

export type GymSet = {
  id?: string;
  exercise_id: string;
  set_number: number;
  reps: number | null;
  weight_kg: number | null;
};

export type Session = {
  id: string;
  started_at: string;
  day: string;
  name: string | null;
  notes: string | null;
  gym_sets: GymSet[];
};

export { MUSCLES, muscleLabel } from '@/lib/muscles';

const HALF_LIFE_HOURS = 36;

/** Estimated one-rep max (Epley). Only meaningful for 1-12 reps. */
export function e1rm(weight: number, reps: number): number {
  if (!weight || !reps) return 0;
  if (reps === 1) return weight;
  return weight * (1 + Math.min(reps, 12) / 30);
}

export function setLoad(set: GymSet, ex: Exercise | undefined, bodyWeightKg: number | null): number {
  if (!set.reps) return 0;
  const weight = set.weight_kg || (ex?.is_bodyweight ? 0.6 * (bodyWeightKg ?? 75) : 0);
  return set.reps * weight;
}

/** Load each muscle received in one session. */
export function sessionMuscleLoad(
  s: Session,
  exercises: Map<string, Exercise>,
  bodyWeightKg: number | null,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const set of s.gym_sets) {
    const ex = exercises.get(set.exercise_id);
    if (!ex) continue;
    const load = setLoad(set, ex, bodyWeightKg);
    for (const m of ex.primary_muscles) out[m] = (out[m] ?? 0) + load;
    for (const m of ex.secondary_muscles) out[m] = (out[m] ?? 0) + load * HELPER_CREDIT;
  }
  return out;
}

/** Muscle Load Index for every muscle, right now. */
export function muscleLoadIndex(
  sessions: Session[],
  exercises: Map<string, Exercise>,
  bodyWeightKg: number | null,
  recoveryPct: number | null,
  now = Date.now(),
): Record<string, number> {
  // Recovery nudges the fade: 33% recovery → slower (x0.8), 100% → faster (x1.15).
  const recoveryFactor = recoveryPct == null ? 1 : 0.65 + (recoveryPct / 100) * 0.5;
  const halfLife = HALF_LIFE_HOURS / recoveryFactor;

  const remaining: Record<string, number> = {};
  const hardest: Record<string, number> = {};
  for (const s of sessions) {
    const loads = sessionMuscleLoad(s, exercises, bodyWeightKg);
    const hours = Math.max(0, (now - Date.parse(s.started_at)) / 3_600_000);
    const fade = Math.pow(0.5, hours / halfLife);
    for (const [m, load] of Object.entries(loads)) {
      remaining[m] = (remaining[m] ?? 0) + load * fade;
      hardest[m] = Math.max(hardest[m] ?? 0, load);
    }
  }
  const index: Record<string, number> = {};
  for (const { id } of MUSCLES) {
    // Per-muscle reference (bigger muscles move more), personalised by your hardest session.
    const ref = Math.max(muscleDef(id)?.reference ?? 1200, hardest[id] ?? 0);
    index[id] = Math.min(100, Math.round((100 * (remaining[id] ?? 0)) / ref));
  }
  return index;
}

export function loadLevel(index: number): { label: string; color: string } {
  if (index >= 67) return { label: 'Loaded', color: colors.low };
  if (index >= 34) return { label: 'Working', color: colors.middling };
  if (index >= 10) return { label: 'Recovering', color: colors.good };
  return { label: 'Fresh', color: colors.raised };
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

export async function exerciseCatalogue(): Promise<Exercise[]> {
  const { data, error } = await supabase.from('exercises').select('*').order('name');
  if (error) throw new Error(error.message);
  return data as Exercise[];
}

const SESSION_SELECT = 'id, started_at, day, name, notes, gym_sets(id, exercise_id, set_number, reps, weight_kg)';

export async function recentSessions(days = 56): Promise<Session[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('gym_sessions')
    .select(SESSION_SELECT)
    .gte('started_at', since)
    .order('started_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Session[]).map((s) => ({
    ...s,
    gym_sets: [...s.gym_sets].sort((a, b) => a.set_number - b.set_number),
  }));
}

export async function getSession(id: string): Promise<Session | null> {
  const { data, error } = await supabase.from('gym_sessions').select(SESSION_SELECT).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Session | null) ?? null;
}

/** Saves a session (new or edited) with all its sets. */
export async function saveSession(
  session: { id?: string; name: string | null; started_at?: string; log_id?: string },
  sets: GymSet[],
): Promise<string> {
  let id = session.id;
  // Saving the same thing twice (Done tapped again after a dropped connection) keeps one workout.
  if (!id && session.log_id) {
    const { data: same } = await supabase.from('gym_sessions').select('id').eq('log_id', session.log_id).maybeSingle();
    if (same) return same.id as string;
  }
  if (!id) {
    const started = session.started_at ?? new Date().toISOString();
    const { data, error } = await supabase
      .from('gym_sessions')
      .insert({ name: session.name, started_at: started, day: localToday(), log_id: session.log_id ?? null })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    id = data.id as string;
  } else {
    const { error } = await supabase.from('gym_sessions').update({ name: session.name }).eq('id', id);
    if (error) throw new Error(error.message);
    await supabase.from('gym_sets').delete().eq('session_id', id);
  }
  const rows = sets
    .filter((s) => s.reps)
    .map((s) => ({
      session_id: id,
      exercise_id: s.exercise_id,
      set_number: s.set_number,
      reps: s.reps,
      weight_kg: s.weight_kg,
    }));
  if (rows.length) {
    const { error } = await supabase.from('gym_sets').insert(rows);
    if (error) throw new Error(error.message);
  }
  return id;
}

export async function deleteSession(id: string) {
  const { error } = await supabase.from('gym_sessions').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export type LiftProgress = {
  exercise: Exercise;
  best: number; // best estimated 1RM in the last 2 weeks of training
  before: number | null; // best estimated 1RM from 4-8 weeks ago
  lastSet: { weight: number; reps: number; day: string };
  history: { day: string; e1rm: number }[];
};

/** Per-exercise strength progress from logged sets (weighted lifts only). */
export function liftProgress(sessions: Session[], exercises: Map<string, Exercise>): LiftProgress[] {
  const byEx = new Map<string, { day: string; e1rm: number; weight: number; reps: number; at: number }[]>();
  for (const s of sessions) {
    for (const set of s.gym_sets) {
      if (!set.weight_kg || !set.reps) continue;
      const list = byEx.get(set.exercise_id) ?? [];
      list.push({
        day: s.day,
        e1rm: e1rm(set.weight_kg, set.reps),
        weight: set.weight_kg,
        reps: set.reps,
        at: Date.parse(s.started_at),
      });
      byEx.set(set.exercise_id, list);
    }
  }
  const now = Date.now();
  const out: LiftProgress[] = [];
  for (const [id, sets] of byEx) {
    const ex = exercises.get(id);
    if (!ex) continue;
    sets.sort((a, b) => a.at - b.at);
    const perDay = new Map<string, number>();
    for (const s of sets) perDay.set(s.day, Math.max(perDay.get(s.day) ?? 0, s.e1rm));
    const latestAt = sets[sets.length - 1].at;
    const recent = sets.filter((s) => s.at >= latestAt - 14 * 86_400_000);
    const older = sets.filter((s) => s.at <= now - 28 * 86_400_000 && s.at >= now - 56 * 86_400_000);
    const last = sets[sets.length - 1];
    out.push({
      exercise: ex,
      best: Math.max(...recent.map((s) => s.e1rm)),
      before: older.length ? Math.max(...older.map((s) => s.e1rm)) : null,
      lastSet: { weight: last.weight, reps: last.reps, day: last.day },
      history: [...perDay].map(([day, v]) => ({ day, e1rm: Math.round(v * 10) / 10 })),
    });
  }
  return out.sort((a, b) => b.history.length - a.history.length);
}

export type GroupStats = {
  load: number;
  weeklyVolume: number;
  volumeChangePct: number | null; // vs the same 7 days four weeks earlier
  lift: { name: string; best: number; changePct: number | null; series: number[] } | null;
};

/** Volume and best lift for a muscle group (muscles = the group's muscle ids). */
export function groupStats(
  muscles: string[],
  sessions: Session[],
  exercises: Map<string, Exercise>,
  loadIndex: Record<string, number>,
  bodyWeightKg: number | null,
  now = Date.now(),
): GroupStats {
  const inGroup = (ex: Exercise) => ex.primary_muscles.some((m) => muscles.includes(m));
  const volumeBetween = (fromDays: number, toDays: number) =>
    sessions
      .filter((s) => {
        const age = (now - Date.parse(s.started_at)) / 86_400_000;
        return age >= fromDays && age < toDays;
      })
      .reduce(
        (sum, s) =>
          sum +
          s.gym_sets.reduce((v, set) => {
            const ex = exercises.get(set.exercise_id);
            return ex && inGroup(ex) ? v + setLoad(set, ex, bodyWeightKg) : v;
          }, 0),
        0,
      );
  const thisWeek = volumeBetween(0, 7);
  const then = volumeBetween(28, 35);

  // The group's most-logged weighted lift, with its best estimated 1RM per week (8 weeks).
  const counts = new Map<string, number>();
  for (const s of sessions)
    for (const set of s.gym_sets) {
      const ex = exercises.get(set.exercise_id);
      if (ex && inGroup(ex) && set.weight_kg && set.reps) counts.set(ex.id, (counts.get(ex.id) ?? 0) + 1);
    }
  const topId = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  let lift: GroupStats['lift'] = null;
  if (topId) {
    const weekly: number[] = [];
    for (let w = 7; w >= 0; w--) {
      let best = 0;
      for (const s of sessions) {
        const age = (now - Date.parse(s.started_at)) / 86_400_000;
        if (age < w * 7 || age >= (w + 1) * 7) continue;
        for (const set of s.gym_sets)
          if (set.exercise_id === topId && set.weight_kg && set.reps)
            best = Math.max(best, e1rm(set.weight_kg, set.reps));
      }
      if (best) weekly.push(Math.round(best * 10) / 10);
    }
    const first = weekly[0];
    const last = weekly[weekly.length - 1];
    lift = {
      name: exercises.get(topId)!.name,
      best: last,
      changePct: weekly.length > 1 && first ? Math.round(((last - first) / first) * 100) : null,
      series: weekly,
    };
  }
  return {
    load: Math.max(0, ...muscles.map((m) => loadIndex[m] ?? 0)),
    weeklyVolume: Math.round(thisWeek),
    volumeChangePct: then > 0 ? Math.round(((thisWeek - then) / then) * 100) : null,
    lift,
  };
}

// ---------------------------------------------------------------------------
// AI suggested session
// ---------------------------------------------------------------------------

export type PlanExercise = {
  exercise_id: string;
  sets: number;
  reps: number;
  weight_kg: number | null;
  last: string;
  change: string;
};
export type Plan = { name: string; duration_min: number; why: string[]; exercises: PlanExercise[]; fuel_tip: string };

/** A short text summary of recent sets for the AI: one line per session. */
export function historySummary(sessions: Session[], exercises: Map<string, Exercise>, max = 10): string {
  return sessions
    .slice(0, max)
    .map((s) => {
      const groups = new Map<string, GymSet[]>();
      for (const set of s.gym_sets) groups.set(set.exercise_id, [...(groups.get(set.exercise_id) ?? []), set]);
      const parts = [...groups].map(([id, sets]) => {
        const reps = sets.map((x) => x.reps).join('/');
        const top = Math.max(...sets.map((x) => x.weight_kg ?? 0));
        return `${id} (${exercises.get(id)?.name ?? id}): ${sets.length} sets, reps ${reps}${top ? `, at ${top} kg` : ''}`;
      });
      return `${s.day}${s.name ? ` "${s.name}"` : ''}: ${parts.join('; ')}`;
    })
    .join('\n');
}

export async function latestPlan(day = localToday()): Promise<Plan | null> {
  const { data } = await supabase
    .from('coach_messages')
    .select('content')
    .eq('kind', 'workout_suggestion')
    .eq('day', day)
    .order('created_at', { ascending: false })
    .limit(1);
  try {
    return data?.[0] ? (JSON.parse(data[0].content as string) as Plan) : null;
  } catch {
    return null;
  }
}

export async function suggestWorkout(load: Record<string, number>, history: string): Promise<Plan> {
  const { data, error } = await supabase.functions.invoke('workout-suggest', {
    body: { load, history, today: localToday() },
  });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? 'Could not plan a session right now.');
  }
  return data.plan as Plan;
}

// ---------------------------------------------------------------------------
// Logging by voice or text
// ---------------------------------------------------------------------------

export type NewExercise = Pick<
  Exercise,
  'name' | 'primary_muscles' | 'secondary_muscles' | 'equipment' | 'is_bodyweight'
>;

/** One exercise as heard: matched to the list, or proposed as a new exercise to confirm. */
export type ParsedItem = {
  heard: string;
  exercise_id: string | null;
  new_exercise: NewExercise | null;
  sets: { reps: number | null; weight_kg: number | null }[];
};

/** Turns "bench 3 sets of 8 at 60, then landmine press 3 by 10 at 20" into exercises and sets. */
export async function parseWorkout(text: string): Promise<{ items: ParsedItem[]; missed: string[]; note: string }> {
  const { data, error } = await supabase.functions.invoke('workout-parse', { body: { text } });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? 'Could not read that just now. Try again.');
  }
  return { missed: [], ...(data as { items: ParsedItem[]; note: string; missed?: string[] }) };
}

/** Saves an exercise of your own (visible only to you) and returns it. */
export async function createExercise(ex: NewExercise): Promise<Exercise> {
  const slug = ex.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40);
  const id = `u_${slug || 'exercise'}_${Math.random().toString(36).slice(2, 8)}`;
  const { data: auth } = await supabase.auth.getUser();
  const row = { id, user_id: auth.user?.id, ...ex };
  const { data, error } = await supabase.from('exercises').insert(row).select('*').single();
  if (error) throw new Error(error.message);
  return data as Exercise;
}

/** Changes the name or muscles of one of your own exercises. */
export async function updateExercise(id: string, patch: Partial<NewExercise>) {
  const { error } = await supabase.from('exercises').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

/**
 * Removes one of your own exercises. Ones already used in a logged workout stay (your
 * history points at them), so this returns false for those.
 */
export async function removeExercise(id: string): Promise<boolean> {
  const { error } = await supabase.from('exercises').delete().eq('id', id);
  if (!error) return true;
  if (error.code === '23503') return false; // still used by logged sets
  throw new Error(error.message);
}

/** Exercises you added yourself, newest first. */
export async function myExercises(): Promise<Exercise[]> {
  const { data, error } = await supabase
    .from('exercises')
    .select('*')
    .not('user_id', 'is', null)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data as Exercise[];
}

// ---------------------------------------------------------------------------
// One muscle in detail (3D body)
// ---------------------------------------------------------------------------

/** That muscle's load index at 9pm on each of the last `days` days (today: right now), oldest first. */
export function muscleLoadHistory(
  muscle: string,
  sessions: Session[],
  exercises: Map<string, Exercise>,
  bodyWeightKg: number | null,
  days = 28,
  now = Date.now(),
): { day: string; load: number }[] {
  const out: { day: string; load: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now - i * 86_400_000);
    if (i > 0) d.setHours(21, 0, 0, 0);
    const t = d.getTime();
    const before = sessions.filter((s) => Date.parse(s.started_at) <= t);
    out.push({
      day: d.toLocaleDateString('en-CA'),
      load: muscleLoadIndex(before, exercises, bodyWeightKg, null, t)[muscle] ?? 0,
    });
  }
  return out;
}

/** Hours until a muscle drops below the "working" line (35), at the current fade rate. */
export function hoursUntilFresh(index: number, recoveryPct: number | null): number {
  if (index < 35) return 0;
  const recoveryFactor = recoveryPct == null ? 1 : 0.65 + (recoveryPct / 100) * 0.5;
  return (36 / recoveryFactor) * Math.log2(index / 34);
}

/** Exercises in the last `days` days that worked this muscle, most sets first. */
export function recentExercisesFor(
  muscle: string,
  sessions: Session[],
  exercises: Map<string, Exercise>,
  days = 14,
  now = Date.now(),
) {
  const counts = new Map<string, { name: string; sets: number; primary: boolean }>();
  for (const s of sessions) {
    if (now - Date.parse(s.started_at) > days * 86_400_000) continue;
    for (const set of s.gym_sets) {
      const ex = exercises.get(set.exercise_id);
      if (!ex) continue;
      const primary = ex.primary_muscles.includes(muscle);
      if (!primary && !ex.secondary_muscles.includes(muscle)) continue;
      const c = counts.get(ex.id) ?? { name: ex.name, sets: 0, primary };
      c.sets += 1;
      counts.set(ex.id, c);
    }
  }
  return [...counts.values()].sort((a, b) => b.sets - a.sets);
}

// ---------------------------------------------------------------------------
// Trainer view: weekly sets per muscle, and which exercises build each muscle
// ---------------------------------------------------------------------------

/** Hard sets a muscle got in the last 7 days: a set counts 1 when it's a main muscle, 0.5 when it helps. */
export function weeklySets(
  muscle: string,
  sessions: Session[],
  exercises: Map<string, Exercise>,
  now = Date.now(),
): number {
  let sets = 0;
  for (const s of sessions) {
    if (now - Date.parse(s.started_at) > 7 * 86_400_000) continue;
    for (const set of s.gym_sets) {
      const ex = exercises.get(set.exercise_id);
      if (!ex || !set.reps) continue;
      if (ex.primary_muscles.includes(muscle)) sets += 1;
      else if (ex.secondary_muscles.includes(muscle)) sets += HELPER_CREDIT;
    }
  }
  return Math.round(sets * 2) / 2;
}

/** Common guideline: about 10 to 20 hard sets a week per muscle for growth (fewer for small helper muscles). */
export function setTarget(muscle: string): [number, number] {
  const small = [
    'serratus',
    'brachioradialis',
    'forearm_flexors',
    'forearm_extensors',
    'soleus',
    'tibialis',
    'glutes_med',
    'adductors',
  ];
  return small.includes(muscle) ? [4, 10] : [10, 20];
}

/** Exercises where this is a main muscle, most targeted first (fewest other main muscles). */
export function exercisesThatBuild(muscle: string, exercises: Exercise[]): Exercise[] {
  return exercises
    .filter((e) => e.primary_muscles.includes(muscle))
    .sort((a, b) => a.primary_muscles.length - b.primary_muscles.length || a.name.localeCompare(b.name));
}
