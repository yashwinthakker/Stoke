// Demo data for design reviews in the web preview only: open the preview with ?demo
// and Today and the detail screens show 30 believable days instead of an empty account.
// Never active in the iPhone app or in a store build, and nothing is written anywhere.
import { Platform } from 'react-native';

import type { Meal } from '@/lib/meals';
import type { MetricDay } from '@/lib/metrics';
import { addDays, fuelScore } from '@/lib/progress';
import { todaysTargets, usualBefore, type Targets } from '@/lib/targets';
import type { Session } from '@/lib/training';
import type { DailyHealth } from '@/lib/whoop';

function detect(): boolean {
  if (!__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    if (new URLSearchParams(window.location.search).has('demo')) window.sessionStorage.setItem('stoke.demo', '1');
    return window.sessionStorage.getItem('stoke.demo') === '1';
  } catch {
    return false;
  }
}

export const DEMO = detect();

/** A repeatable wobble between 0 and 1 for day `i` and measure `k`. */
const wobble = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function demoHistory(from: string, to: string, base: Targets | null): MetricDay[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  // Active calories first: today is a big training day, the rest vary around ~600.
  const actives = days.map((day, i) => (day === to ? 900 : Math.round(380 + wobble(i, 13) * 480)));
  const activeRows = days.map((day, i) => ({ day, active: actives[i] }));
  return days.map((day, i) => {
    const isToday = day === to;
    const active = actives[i];
    const strain = Math.round(21 * (1 - Math.exp(-active / 900)) * 10) / 10;
    const t = base ? todaysTargets(base, active, usualBefore(day, activeRows)) : null;
    const skipped = !isToday && wobble(i, 2) < 0.15;
    const kcal = isToday ? 1210 : t ? Math.round(t.kcal * (0.82 + wobble(i, 3) * 0.32)) : 0;
    const protein = isToday ? 78 : t ? Math.round(t.protein * (0.62 + wobble(i, 4) * 0.45)) : 0;
    return {
      day,
      meals: skipped ? 0 : isToday ? 3 : 3 + Math.round(wobble(i, 5)),
      kcal: skipped ? 0 : kcal,
      protein: skipped ? 0 : protein,
      carbs: skipped ? 0 : Math.round((kcal * 0.45) / 4),
      fat: skipped ? 0 : Math.round((kcal * 0.28) / 9),
      targetKcal: t?.kcal ?? null,
      targetProtein: t?.protein ?? null,
      score: skipped ? null : fuelScore(kcal, protein, t?.kcal ?? null, t?.protein ?? null),
      // Today matches the health card, so every screen tells the same story.
      recovery: isToday ? 72 : Math.round(32 + wobble(i, 6) * 58),
      strain,
      sleepMinutes: isToday ? 442 : Math.round(345 + wobble(i, 7) * 165),
      kcalBurned: isToday ? null : Math.round(1950 + active + wobble(i, 8) * 150),
      active,
      extra: t?.bonus ?? 0,
      workouts: wobble(i, 9) > 0.45 ? 1 : 0,
      logged: !skipped,
      hrv: isToday ? 64 : Math.round(46 + wobble(i, 10) * 32),
      rhr: isToday ? 55 : Math.round(52 + wobble(i, 11) * 10),
      steps: isToday ? 6840 : Math.round(3800 + wobble(i, 12) * 9500),
    };
  });
}

export function demoLatest(today: string): DailyHealth {
  return {
    day: today,
    recovery_pct: 72,
    hrv_ms: 64,
    resting_hr: 55,
    strain: 13.3,
    kcal_burned: null,
    sleep_minutes: 442,
    sleep_performance_pct: 98,
    is_partial_day: true,
    source: 'apple',
    updated_at: new Date().toISOString(),
  };
}

const item = (id: string, name: string, kcal: number, p: number, c: number, f: number, pos = 0) => ({
  // Fibre roughly follows carbs in the demo meals.
  id,
  meal_id: id,
  name,
  portion: null,
  grams: null,
  kcal,
  protein_g: p,
  carbs_g: c,
  fat_g: f,
  fibre_g: Math.round(c * 0.12 * 10) / 10,
  confidence: 'high' as const,
  position: pos,
});

export function demoMeals(today: string): Meal[] {
  const at = (h: number, m: number) => {
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  const meal = (id: string, h: number, m: number, title: string, items: ReturnType<typeof item>[]): Meal => ({
    id,
    eaten_at: at(h, m),
    day: today,
    title,
    source: 'text',
    status: 'ready',
    photo_path: null,
    raw_input: null,
    food_items: items,
  });
  return [
    meal('d1', 8, 10, 'Eggs on toast, coffee', [item('d1', 'Eggs on toast', 420, 24, 32, 22)]),
    meal('d2', 13, 30, 'Dal, 2 rotis, salad', [item('d2', 'Dal with rotis', 580, 36, 82, 14)]),
    meal('d3', 16, 45, 'Greek yogurt, berries', [item('d3', 'Greek yogurt', 210, 18, 22, 5)]),
  ];
}

/** A few recent gym sessions, so the body shows fresh, working and loaded muscles in the demo. */
export function demoSessions(now: number = Date.now()): Session[] {
  const at = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000);
  const sets = (exercise_id: string, n: number, reps: number, weight_kg: number) =>
    Array.from({ length: n }, (_, i) => ({ exercise_id, set_number: i + 1, reps, weight_kg }));
  const session = (id: string, hoursAgo: number, name: string, gym_sets: Session['gym_sets']): Session => ({
    id,
    started_at: at(hoursAgo).toISOString(),
    day: at(hoursAgo).toLocaleDateString('en-CA'),
    name,
    notes: null,
    gym_sets,
  });
  return [
    session('demo-push', 20, 'Push', [...sets('bench_press', 5, 6, 80), ...sets('overhead_press', 4, 8, 45)]),
    session('demo-legs', 52, 'Legs', [...sets('back_squat', 4, 6, 100), ...sets('romanian_deadlift', 3, 8, 80)]),
    session('demo-pull', 100, 'Pull', [...sets('pull_up', 3, 8, 0), ...sets('barbell_row', 3, 10, 60)]),
  ];
}
