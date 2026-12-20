// Pure maths for Apple Health days: no phone APIs here, so it can be tested anywhere.
//
// Apple Health has no "recovery" or "strain" score, so Stoke works out its own:
//   Readiness (0-100): last night's HRV and resting heart rate against your own
//     30-day normal, plus how much of a 7.5-hour sleep you got. Needs 7 days of
//     history before it shows a number.
//   Load (0-21, like WHOOP strain): from active calories, so hard days still earn
//     more food. 300 kcal ≈ 6, 600 ≈ 10, 900 ≈ 13, 1,500 ≈ 17.

export type Interval = { start: number; end: number }; // epoch ms

/** YYYY-MM-DD in the phone's own time zone. */
export const dayKey = (d: Date) => d.toLocaleDateString('en-CA');

/** Joins overlapping intervals, so sleep recorded by two apps isn't counted twice. */
export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = [...list].filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/**
 * Minutes asleep per day. Sleep belongs to the day you wake up on: anything ending
 * after 6pm counts towards the next day (an early night), anything else to that day.
 */
export function sleepByWakeDay(asleep: Interval[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const i of mergeIntervals(asleep)) {
    const end = new Date(i.end);
    const wake = new Date(end);
    if (end.getHours() >= 18) wake.setDate(wake.getDate() + 1);
    const key = dayKey(wake);
    out.set(key, (out.get(key) ?? 0) + Math.round((i.end - i.start) / 60000));
  }
  return out;
}

const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};

export const SLEEP_NEED_MIN = 450;

/**
 * Readiness for one day from that day's HRV (ms), resting HR (bpm) and sleep (min),
 * against the previous days' values. Null until there are 7 days to compare with.
 */
export function readiness(
  today: { hrv: number | null; rhr: number | null; sleepMin: number | null },
  history: { hrv: number[]; rhr: number[] },
): number | null {
  const hrvHist = history.hrv.filter((x) => x > 0).map(Math.log);
  const rhrHist = history.rhr.filter((x) => x > 0);
  const hasHrv = today.hrv != null && today.hrv > 0 && hrvHist.length >= 7;
  const hasRhr = today.rhr != null && today.rhr > 0 && rhrHist.length >= 7;
  if (!hasHrv && !hasRhr) return null;
  let score = 55;
  if (hasHrv) score += 18 * ((Math.log(today.hrv!) - mean(hrvHist)) / Math.max(0.1, sd(hrvHist)));
  if (hasRhr) score -= 12 * ((today.rhr! - mean(rhrHist)) / Math.max(3, sd(rhrHist)));
  if (today.sleepMin != null && today.sleepMin > 0) score += 30 * (Math.min(1.1, today.sleepMin / SLEEP_NEED_MIN) - 0.85);
  return Math.round(Math.min(99, Math.max(5, score)));
}

/** Load on WHOOP's 0-21 scale, from active calories. */
export function loadFromActiveKcal(active: number | null): number | null {
  if (active == null || active <= 0) return null;
  return Math.round(21 * (1 - Math.exp(-active / 900)) * 10) / 10;
}

export type WorkoutLite = { id: string; start: number; end: number; kcal: number | null };

/**
 * Apple Health keeps every app's copy of a workout (Apple Watch, Strava, WHOOP...).
 * When two overlap by more than half of the shorter one, keep the one with more calories.
 */
export function dedupeWorkouts<T extends WorkoutLite>(list: T[]): T[] {
  const kept: T[] = [];
  for (const w of [...list].sort((a, b) => a.start - b.start)) {
    const clash = kept.findIndex((k) => {
      const overlap = Math.min(k.end, w.end) - Math.max(k.start, w.start);
      const shorter = Math.min(k.end - k.start, w.end - w.start);
      return shorter > 0 && overlap > shorter / 2;
    });
    if (clash < 0) kept.push(w);
    else if ((w.kcal ?? 0) > (kept[clash].kcal ?? 0)) kept[clash] = w;
  }
  return kept;
}

/** Converts an energy quantity to kcal. */
export function toKcal(q: { quantity: number; unit: string } | undefined | null): number | null {
  if (!q) return null;
  const u = q.unit.toLowerCase();
  if (u === 'kj') return Math.round(q.quantity / 4.184);
  return Math.round(q.quantity); // kcal / Cal
}

/** Converts a distance quantity to metres. */
export function toMetres(q: { quantity: number; unit: string } | undefined | null): number | null {
  if (!q) return null;
  const u = q.unit.toLowerCase();
  const f = u === 'km' ? 1000 : u === 'mi' ? 1609.344 : u === 'yd' ? 0.9144 : u === 'ft' ? 0.3048 : 1;
  return Math.round(q.quantity * f);
}
