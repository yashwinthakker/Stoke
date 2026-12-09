/**
 * A sample day, used until real WHOOP data and real meal logs are connected
 * (build phases 3 and 4). It matches the approved mockups exactly.
 * Totals are always calculated from the meals, never typed in.
 */

export type Meal = {
  id: string;
  time: string; // 24-hour "HH:MM", local time
  name: string;
  kcal: number;
  protein: number; // grams
  carbs: number;
  fat: number;
};

export type Day = {
  date: string; // ISO date, local
  recovery: number; // %
  strain: number;
  sleepMinutes: number;
  fuelScore: number; // 0-100, so far today
  streakDays: number;
  targets: { kcal: number; protein: number; carbs: number; fat: number; strainBonusKcal: number };
  meals: Meal[];
  nextIdea: string;
};

export const sampleDay: Day = {
  date: '2026-12-09',
  recovery: 68,
  strain: 12.4,
  sleepMinutes: 432,
  fuelScore: 74,
  streakDays: 23,
  targets: { kcal: 2450, protein: 160, carbs: 280, fat: 75, strainBonusKcal: 150 },
  meals: [
    { id: 'm1', time: '08:10', name: '2 eggs, toast, coffee', kcal: 420, protein: 24, carbs: 32, fat: 22 },
    { id: 'm2', time: '13:30', name: 'Dal, 2 rotis, salad', kcal: 610, protein: 26, carbs: 90, fat: 17 },
    { id: 'm3', time: '16:45', name: 'Greek yogurt, berries', kcal: 210, protein: 18, carbs: 22, fat: 5 },
  ],
  nextIdea: 'Paneer tikka wrap closes your protein gap',
};

export function totals(meals: Meal[]) {
  return meals.reduce(
    (t, m) => ({
      kcal: t.kcal + m.kcal,
      protein: t.protein + m.protein,
      carbs: t.carbs + m.carbs,
      fat: t.fat + m.fat,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-09" -> "Wed 9 Dec". Parsed as a calendar date, so time zones can't shift it. */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[weekday]} ${d} ${MONTHS[m - 1]}`;
}

/** 432 -> "7h 12m" */
export function sleepLabel(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
