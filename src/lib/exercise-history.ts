// One exercise over time, for the chart on its page: per day, the best set, the estimated
// one-rep max (Epley), the volume, and for bodyweight moves the reps. Pure, so `npm test` runs it.

type SetLike = { exercise_id: string; reps: number | null; weight_kg: number | null };
type SessionLike = { day: string; started_at: string; gym_sets: SetLike[] };

export type ExercisePoint = {
  day: string;
  /** Heaviest weight lifted that day (kg), or null for bodyweight. */
  best: number | null;
  /** Best estimated one-rep max that day: weight × (1 + reps / 30), reps capped at 12. */
  e1rm: number | null;
  /** Sets × reps × weight, added up (kg). */
  volume: number;
  bestReps: number;
  totalReps: number;
  /** The day's sets in words: "8 × 60, 6 × 65 kg" or "12, 10, 8 reps". */
  sets: string;
  /** The day's top set: the heaviest weight with its reps ("65 kg × 6"), or the most reps ("12 reps"). */
  top: string;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const num = (n: number) => String(round1(n));

export function exerciseHistory(sessions: SessionLike[], exerciseId: string): ExercisePoint[] {
  const byDay = new Map<string, SetLike[]>();
  for (const s of [...sessions].sort((a, b) => a.started_at.localeCompare(b.started_at))) {
    const sets = s.gym_sets.filter((x) => x.exercise_id === exerciseId && x.reps);
    if (!sets.length) continue;
    byDay.set(s.day, [...(byDay.get(s.day) ?? []), ...sets]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, sets]) => {
      const weighted = sets.filter((x) => x.weight_kg);
      const best = weighted.length ? Math.max(...weighted.map((x) => x.weight_kg!)) : null;
      const topSet = weighted.find((x) => x.weight_kg === best);
      const e1rm = weighted.length
        ? round1(Math.max(...weighted.map((x) => x.weight_kg! * (x.reps === 1 ? 1 : 1 + Math.min(x.reps!, 12) / 30))))
        : null;
      return {
        day,
        best,
        e1rm,
        volume: Math.round(sets.reduce((a, x) => a + x.reps! * (x.weight_kg ?? 0), 0)),
        bestReps: Math.max(...sets.map((x) => x.reps!)),
        totalReps: sets.reduce((a, x) => a + x.reps!, 0),
        sets: weighted.length
          ? `${sets.map((x) => `${x.reps} × ${num(x.weight_kg ?? 0)}`).join(', ')} kg`
          : `${sets.map((x) => x.reps).join(', ')} reps`,
        top: topSet ? `${num(topSet.weight_kg!)} kg × ${topSet.reps}` : `${Math.max(...sets.map((x) => x.reps!))} reps`,
      };
    });
}
