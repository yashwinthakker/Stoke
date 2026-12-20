// Daily calorie and macro targets.
//
// 1. Resting burn (BMR) from the Mifflin-St Jeor formula.
// 2. Your usual daily burn: the average of calories burned (Apple Health or WHOOP)
//    over your last complete days when there are at least 3; otherwise BMR times an
//    activity factor from your daily life and training days.
// 3. Adjusted for your goal and chosen pace, never below safe floors (guardrails:
//    no rewards for under-eating).
// 4. Extra fuel on unusually active days only: half of the active calories above your
//    own usual (see trainingExtra). Your usual activity is already inside step 2, so an
//    ordinary training day earns nothing extra; that keeps a fat-loss deficit intact.
// Protein and fat are set per kg of body weight; carbs fill the rest.

export type Goal = 'lose_fat' | 'maintain' | 'build_muscle' | 'performance';
export type Sex = 'female' | 'male' | 'other';
export type Pace = 'gentle' | 'steady' | 'aggressive';
export type Activity = 'desk' | 'mixed' | 'on_feet' | 'physical';

export type Body = {
  goal: Goal;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  pace?: Pace;
  activity?: Activity;
  trainingDays?: number;
};

export const PACES: { key: Pace; label: string; detail: Record<'lose_fat' | 'build_muscle', string> }[] = [
  { key: 'gentle', label: 'Gentle', detail: { lose_fat: 'About 0.25 kg a week', build_muscle: 'Lean, slow gain' } },
  { key: 'steady', label: 'Steady', detail: { lose_fat: 'About 0.5 kg a week', build_muscle: 'About 0.25 kg a week' } },
  {
    key: 'aggressive',
    label: 'Faster',
    detail: { lose_fat: 'Up to 0.75 kg a week', build_muscle: 'Faster gain, more fat' },
  },
];

export const ACTIVITIES: { key: Activity; label: string; detail: string }[] = [
  { key: 'desk', label: 'Mostly sitting', detail: 'Desk job, study, driving' },
  { key: 'mixed', label: 'Mixed', detail: 'Errands, short walks' },
  { key: 'on_feet', label: 'On your feet', detail: 'Teaching, retail, nursing' },
  { key: 'physical', label: 'Physical work', detail: 'Labour, trades, warehouse' },
];

export type Targets = { kcal: number; protein: number; carbs: number; fat: number };

export const GOALS: { key: Goal; label: string; detail: string }[] = [
  { key: 'lose_fat', label: 'Lose fat', detail: 'Small deficit, keep muscle' },
  { key: 'build_muscle', label: 'Build muscle', detail: 'Small surplus, high protein' },
  { key: 'performance', label: 'Perform better', detail: 'Match your training load' },
  { key: 'maintain', label: 'Eat healthier', detail: 'Maintenance calories' },
];

const GOAL_FACTOR: Record<Goal, number> = { lose_fat: 0.8, maintain: 1, build_muscle: 1.1, performance: 1.05 };
const PACE_FACTOR: Record<'lose_fat' | 'build_muscle', Record<Pace, number>> = {
  lose_fat: { gentle: 0.88, steady: 0.8, aggressive: 0.75 },
  build_muscle: { gentle: 1.05, steady: 1.1, aggressive: 1.15 },
};
const ACTIVITY_FACTOR: Record<Activity, number> = { desk: 1.3, mixed: 1.4, on_feet: 1.5, physical: 1.65 };

function goalFactor(b: Body): number {
  if ((b.goal === 'lose_fat' || b.goal === 'build_muscle') && b.pace) return PACE_FACTOR[b.goal][b.pace];
  return GOAL_FACTOR[b.goal];
}
const PROTEIN_PER_KG: Record<Goal, number> = { lose_fat: 2.0, maintain: 1.6, build_muscle: 1.8, performance: 1.8 };

export function bmr(b: Body, year = new Date().getFullYear()): number {
  const age = Math.max(16, year - b.birthYear);
  const s = b.sex === 'male' ? 5 : b.sex === 'female' ? -161 : -78;
  return 10 * b.weightKg + 6.25 * b.heightCm - 5 * age + s;
}

/** Usual daily burn: the measured average over complete days if there are enough, else an estimate. */
export function usualBurn(b: Body, measuredDailyKcal: number[]): { kcal: number; fromWhoop: boolean } {
  const days = measuredDailyKcal.filter((k) => k > 800);
  if (days.length >= 3) return { kcal: days.reduce((a, k) => a + k, 0) / days.length, fromWhoop: true };
  // No measurements yet: daily life plus about 2.5% per training day a week.
  const factor = (b.activity ? ACTIVITY_FACTOR[b.activity] : 1.4) + 0.025 * Math.min(7, b.trainingDays ?? 0);
  return { kcal: bmr(b) * factor, fromWhoop: false };
}

/** Base targets for a normal day. */
export function baseTargets(b: Body, measuredDailyKcal: number[] = []): Targets & { fromWhoop: boolean } {
  const burn = usualBurn(b, measuredDailyKcal);
  const floor = Math.max(bmr(b), b.sex === 'male' ? 1500 : 1200);
  const kcal = Math.round(Math.max(floor, burn.kcal * goalFactor(b)) / 10) * 10;
  return { ...split(kcal, b), fromWhoop: burn.fromWhoop };
}

/** Below this, extra fuel is noise and isn't shown. */
const MIN_EXTRA = 50;
const MAX_EXTRA = 600;
/** "Your usual activity" is always the 28 complete days before the day in question. */
export const USUAL_WINDOW_DAYS = 28;

/**
 * Extra kcal for an unusually active day: half of that day's active calories above your
 * usual (see usualBefore), in steps of 10, from 50 up to 600. No usual yet (under 3 days
 * of history) means no extra: the estimated target already allows for your training days.
 * Why half: your usual activity is already in your base target; watches tend to overcount
 * active calories; and eating back every calorie burned would erase a fat-loss deficit.
 */
export function trainingExtra(activeToday: number | null | undefined, usualActive: number | null | undefined): number {
  if (activeToday == null || activeToday <= 0 || usualActive == null || usualActive <= 0) return 0;
  const extra = Math.round(((activeToday - usualActive) * 0.5) / 10) * 10;
  return extra >= MIN_EXTRA ? Math.min(MAX_EXTRA, extra) : 0;
}

/** WHOOP gives strain, not active calories: undo Stoke's load formula (21 × (1 − e^(−active/900))). */
export function activeFromStrain(strain: number | null | undefined): number | null {
  if (strain == null || strain <= 0) return null;
  return Math.round(-900 * Math.log(1 - Math.min(strain, 20.9) / 21));
}

const shiftDay = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/**
 * Your usual active calories for `day`: the average over the 28 days before it that have
 * a value (today is never included, so a half-finished day can't drag it down). Null with
 * fewer than 3 such days. The app, the history screens and the coach all use this window.
 */
export function usualBefore(day: string, rows: { day: string; active: number | null }[]): number | null {
  const from = shiftDay(day, -USUAL_WINDOW_DAYS);
  const v = rows
    .filter((r) => r.day >= from && r.day < day && r.active != null && r.active > 0)
    .map((r) => r.active as number);
  return v.length >= 3 ? v.reduce((a, x) => a + x, 0) / v.length : null;
}

/** Splits calories into protein, fat and carbs for this person. */
export function split(kcal: number, b: Pick<Body, 'goal' | 'weightKg'>): Targets {
  const protein = Math.round(PROTEIN_PER_KG[b.goal] * b.weightKg);
  const fat = Math.round(Math.max(0.8 * b.weightKg, (kcal * 0.2) / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}

/** A day's targets: base plus any extra fuel, with the extra going to carbs. */
export function todaysTargets(
  base: Targets,
  activeToday: number | null | undefined,
  usual: number | null | undefined,
): Targets & { bonus: number } {
  const bonus = trainingExtra(activeToday, usual);
  return { ...base, kcal: base.kcal + bonus, carbs: base.carbs + Math.round(bonus / 4), bonus };
}
