// Day-by-day history for Progress: what you ate against your targets, WHOOP numbers,
// training, Fuel Score and streaks. Everything is calculated from your own logs.
import { supabase } from '@/lib/supabase';
import { activeFromStrain, todaysTargets, usualBefore, USUAL_WINDOW_DAYS, type Targets } from '@/lib/targets';
import { localToday } from '@/lib/whoop';

export type DaySummary = {
  day: string; // YYYY-MM-DD
  meals: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  targetKcal: number | null;
  targetProtein: number | null;
  score: number | null;
  recovery: number | null;
  strain: number | null;
  sleepMinutes: number | null;
  kcalBurned: number | null;
  /** Active calories (Apple Health), or worked back from WHOOP strain. */
  active: number | null;
  /** Extra fuel added to that day's target for unusual activity. */
  extra: number;
  workouts: number;
  logged: boolean;
};

/** The same Fuel Score as Today: protein and calorie progress, minus points for going well over. */
export function fuelScore(
  kcal: number,
  protein: number,
  targetKcal: number | null,
  targetProtein: number | null,
): number | null {
  if (!targetKcal || !targetProtein) return null;
  return Math.max(
    0,
    Math.round(
      50 * Math.min(1, protein / Math.max(1, targetProtein)) +
        50 * Math.min(1, kcal / targetKcal) -
        Math.max(0, kcal / targetKcal - 1.1) * 100,
    ),
  );
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Summaries for every day from `from` to `to` (inclusive), oldest first. */
export async function daySummaries(from: string, to: string, base: Targets | null): Promise<DaySummary[]> {
  const [meals, health, gym] = await Promise.all([
    supabase
      .from('meals')
      .select('day, status, food_items(kcal, protein_g, carbs_g, fat_g)')
      .gte('day', from)
      .lte('day', to),
    supabase
      .from('daily_health')
      .select('day, recovery_pct, strain, sleep_minutes, kcal_burned, active_kcal')
      .gte('day', addDays(from, -USUAL_WINDOW_DAYS))
      .lte('day', to),
    supabase.from('gym_sessions').select('day').gte('day', from).lte('day', to),
  ]);

  const byDay = new Map<string, DaySummary>();
  const blank = (day: string): DaySummary => ({
    day,
    meals: 0,
    kcal: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    targetKcal: null,
    targetProtein: null,
    score: null,
    recovery: null,
    strain: null,
    sleepMinutes: null,
    kcalBurned: null,
    active: null,
    extra: 0,
    workouts: 0,
    logged: false,
  });
  for (let d = from; d <= to; d = addDays(d, 1)) byDay.set(d, blank(d));

  for (const m of meals.data ?? []) {
    if (m.status !== 'ready') continue;
    const s = byDay.get(m.day as string);
    if (!s) continue;
    s.meals += 1;
    s.logged = true;
    for (const f of (m.food_items as { kcal: number; protein_g: number; carbs_g: number; fat_g: number }[]) ?? []) {
      s.kcal += Number(f.kcal);
      s.protein += Number(f.protein_g);
      s.carbs += Number(f.carbs_g);
      s.fat += Number(f.fat_g);
    }
  }
  // Active calories for the range and the 28 days before it, so every day's "usual" is the same
  // 28-day window whichever range is on screen.
  const activeRows = (health.data ?? []).map((h) => ({
    day: h.day as string,
    active:
      h.active_kcal != null ? Number(h.active_kcal) : activeFromStrain(h.strain == null ? null : Number(h.strain)),
  }));
  for (const h of health.data ?? []) {
    const s = byDay.get(h.day as string);
    if (!s) continue;
    s.recovery = h.recovery_pct as number | null;
    s.strain = h.strain == null ? null : Number(h.strain);
    s.sleepMinutes = h.sleep_minutes as number | null;
    s.kcalBurned = h.kcal_burned as number | null;
    s.active = h.active_kcal != null ? Number(h.active_kcal) : activeFromStrain(s.strain);
  }
  for (const g of gym.data ?? []) {
    const s = byDay.get(g.day as string);
    if (s) s.workouts += 1;
  }
  for (const s of byDay.values()) {
    if (base) {
      const t = todaysTargets(base, s.active, usualBefore(s.day, activeRows));
      s.extra = t.bonus;
      s.targetKcal = t.kcal;
      s.targetProtein = t.protein;
    }
    s.score = s.logged ? fuelScore(s.kcal, s.protein, s.targetKcal, s.targetProtein) : null;
  }
  return [...byDay.values()];
}

/** Current streak (ending today, or yesterday if today isn't logged yet) and the best streak in the range. */
export function streaks(days: DaySummary[], today = localToday()): { current: number; best: number } {
  const logged = new Set(days.filter((d) => d.logged).map((d) => d.day));
  let cursor = logged.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (logged.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  let best = 0;
  let run = 0;
  for (const d of days) {
    run = d.logged ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current) };
}

export type WeekStats = {
  daysLogged: number;
  avgKcal: number | null;
  avgProtein: number | null;
  avgScore: number | null;
  proteinHitDays: number; // days at 90%+ of protein target
  avgRecovery: number | null;
  avgSleep: number | null;
  workouts: number;
};

export function weekStats(days: DaySummary[]): WeekStats {
  const logged = days.filter((d) => d.logged);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const scores = logged.map((d) => d.score).filter((x): x is number => x != null);
  const rec = days.map((d) => d.recovery).filter((x): x is number => x != null);
  const sleep = days.map((d) => d.sleepMinutes).filter((x): x is number => x != null);
  return {
    daysLogged: logged.length,
    avgKcal: avg(logged.map((d) => d.kcal)),
    avgProtein: avg(logged.map((d) => d.protein)),
    avgScore: avg(scores),
    proteinHitDays: logged.filter((d) => d.targetProtein && d.protein >= 0.9 * d.targetProtein).length,
    avgRecovery: avg(rec),
    avgSleep: avg(sleep),
    workouts: days.reduce((n, d) => n + d.workouts, 0),
  };
}
