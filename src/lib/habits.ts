// Phase 1 of the coach learning you: eating habits worked out from what you log.
// Plain maths, no AI, so the numbers are always real. Needs 3 days with logged meals.
//
//   Meals a day      the typical number of eating times per logged day (logs within
//                    30 minutes of each other count as one meal, e.g. coffee + toast)
//   Meal times       the usual time of each of those meals
//   Usual meals      meals you've logged on 2 or more days, ready to re-log in one tap
//   Protein pattern  your average against target, and which meal is lowest
//
// Saved once a day to profiles.habits, where the coach reads it.

export type HabitMeal = {
  eaten_at: string; // ISO
  day: string; // YYYY-MM-DD
  title: string | null;
  food_items: {
    name: string;
    portion: string | null;
    grams: number | null;
    kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fibre_g: number | null;
    confidence: 'high' | 'medium' | 'low' | null;
  }[];
};

export type UsualMeal = {
  key: string;
  name: string;
  days: number; // how many different days it was logged
  slot: string; // Breakfast / Lunch / Snack / Dinner, where it's usually eaten
  kcal: number;
  items: HabitMeal['food_items'];
};

export type Habits = {
  days_logged: number;
  meals_per_day: number | null;
  meal_times: string[]; // HH:MM
  usual_meals: { name: string; days: number; slot: string; kcal: number }[];
  protein: { avg_g: number; target_g: number | null; days_hit: number; lowest_slot: string | null; lowest_slot_avg_g: number | null } | null;
};

export const MIN_DAYS = 3;
const MERGE_MIN = 30;

const minutes = (iso: string) => {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
};
const hhmm = (m: number) => {
  const r = Math.round(m / 10) * 10;
  return `${String(Math.floor(r / 60) % 24).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
};
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
export function slotOf(min: number): string {
  if (min < 11 * 60) return 'Breakfast';
  if (min < 16 * 60) return 'Lunch';
  if (min < 19 * 60) return 'Snack';
  return 'Dinner';
}

/** Same meal, written differently: lower case, no punctuation; untitled meals by their foods. */
export function mealKey(m: Pick<HabitMeal, 'title' | 'food_items'>): string {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (m.title && clean(m.title)) return clean(m.title);
  return m.food_items.map((f) => clean(f.name)).sort().join(' + ');
}

type Occasion = { min: number; protein: number; meals: HabitMeal[] };

/** Groups each day's logs into eating occasions (logs within 30 minutes are one meal). */
function occasionsByDay(meals: HabitMeal[]): Map<string, Occasion[]> {
  const byDay = new Map<string, HabitMeal[]>();
  for (const m of meals) byDay.set(m.day, [...(byDay.get(m.day) ?? []), m]);
  const out = new Map<string, Occasion[]>();
  for (const [day, list] of byDay) {
    const occ: Occasion[] = [];
    for (const m of [...list].sort((a, b) => Date.parse(a.eaten_at) - Date.parse(b.eaten_at))) {
      const min = minutes(m.eaten_at);
      const protein = m.food_items.reduce((t, f) => t + Number(f.protein_g), 0);
      const last = occ[occ.length - 1];
      if (last && min - last.min <= MERGE_MIN) {
        last.protein += protein;
        last.meals.push(m);
      } else occ.push({ min, protein, meals: [m] });
    }
    out.set(day, occ);
  }
  return out;
}

/** The usual time of each meal, for people who eat `n` times a day. */
function typicalTimes(days: Occasion[][], n: number): number[] {
  const exact = days.filter((d) => d.length === n);
  if (exact.length >= 2) return Array.from({ length: n }, (_, i) => median(exact.map((d) => d[i].min)));
  // Otherwise split all meal times into n even groups and take each group's middle.
  const all = days.flatMap((d) => d.map((o) => o.min)).sort((a, b) => a - b);
  return Array.from({ length: n }, (_, i) => {
    const part = all.slice(Math.floor((i * all.length) / n), Math.floor(((i + 1) * all.length) / n));
    return part.length ? median(part) : NaN;
  }).filter((x) => !Number.isNaN(x));
}

/** Meals logged on 2 or more different days, most frequent first. */
export function usualMeals(meals: HabitMeal[]): UsualMeal[] {
  const groups = new Map<string, HabitMeal[]>();
  for (const m of meals) {
    if (!m.food_items.length) continue;
    const k = mealKey(m);
    if (k) groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  const out: UsualMeal[] = [];
  for (const [key, list] of groups) {
    const days = new Set(list.map((m) => m.day)).size;
    if (days < 2) continue;
    const latest = [...list].sort((a, b) => Date.parse(b.eaten_at) - Date.parse(a.eaten_at))[0];
    const name = latest.title?.trim() || latest.food_items.map((f) => f.name).join(', ');
    out.push({
      key,
      name: name.slice(0, 40),
      days,
      slot: slotOf(median(list.map((m) => minutes(m.eaten_at)))),
      kcal: Math.round(latest.food_items.reduce((t, f) => t + Number(f.kcal), 0)),
      items: latest.food_items,
    });
  }
  return out.sort((a, b) => b.days - a.days).slice(0, 8);
}

export function learnHabits(meals: HabitMeal[], targetProtein: number | null): Habits {
  const byDay = occasionsByDay(meals);
  const days = [...byDay.values()].filter((d) => d.length > 0);
  const usual = usualMeals(meals).map(({ name, days: d, slot, kcal }) => ({ name, days: d, slot, kcal }));
  if (days.length < MIN_DAYS) {
    return { days_logged: days.length, meals_per_day: null, meal_times: [], usual_meals: usual, protein: null };
  }
  const n = Math.max(1, Math.min(8, Math.round(median(days.map((d) => d.length)))));
  const times = typicalTimes(days, n).map(hhmm);

  const dayProtein = days.map((d) => d.reduce((t, o) => t + o.protein, 0));
  const bySlot = new Map<string, number[]>();
  for (const d of days) {
    const slotTotals = new Map<string, number>();
    for (const o of d) slotTotals.set(slotOf(o.min), (slotTotals.get(slotOf(o.min)) ?? 0) + o.protein);
    for (const [s, p] of slotTotals) bySlot.set(s, [...(bySlot.get(s) ?? []), p]);
  }
  // Only meals eaten on at least half of the logged days count for "lowest".
  const regular = [...bySlot].filter(([, ps]) => ps.length >= days.length / 2 && ps.length >= 2);
  const lowest = regular.sort((a, b) => median(a[1]) - median(b[1]))[0];

  return {
    days_logged: days.length,
    meals_per_day: n,
    meal_times: times,
    usual_meals: usual,
    protein: {
      avg_g: Math.round(dayProtein.reduce((a, p) => a + p, 0) / dayProtein.length),
      target_g: targetProtein,
      days_hit: targetProtein ? dayProtein.filter((p) => p >= targetProtein * 0.9).length : 0,
      lowest_slot: lowest ? lowest[0] : null,
      lowest_slot_avg_g: lowest ? Math.round(median(lowest[1])) : null,
    },
  };
}
