// Daily calorie and macro targets.
//
// 1. Resting burn (BMR) from the Mifflin-St Jeor formula.
// 2. Your usual daily burn: the average of WHOOP's calories burned over your last
//    complete days when there are at least 3, otherwise BMR x 1.4.
// 3. Adjusted for your goal, never below safe floors (guardrails: no rewards for
//    under-eating).
// 4. On hard days, a strain bonus on top: WHOOP strain above 10 earns extra food.
// Protein and fat are set per kg of body weight; carbs fill the rest.

export type Goal = 'lose_fat' | 'maintain' | 'build_muscle' | 'performance';
export type Sex = 'female' | 'male' | 'other';

export type Body = {
  goal: Goal;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
};

export type Targets = { kcal: number; protein: number; carbs: number; fat: number };

export const GOALS: { key: Goal; label: string; detail: string }[] = [
  { key: 'lose_fat', label: 'Lose fat', detail: 'A gentle, safe deficit that protects muscle' },
  { key: 'build_muscle', label: 'Build muscle', detail: 'A small surplus with high protein' },
  { key: 'performance', label: 'Perform better', detail: 'Fuel that matches your training load' },
  { key: 'maintain', label: 'Eat healthier', detail: 'Balanced meals at your maintenance level' },
];

const GOAL_FACTOR: Record<Goal, number> = { lose_fat: 0.8, maintain: 1, build_muscle: 1.1, performance: 1.05 };
const PROTEIN_PER_KG: Record<Goal, number> = { lose_fat: 2.0, maintain: 1.6, build_muscle: 1.8, performance: 1.8 };

export function bmr(b: Body, year = new Date().getFullYear()): number {
  const age = Math.max(16, year - b.birthYear);
  const s = b.sex === 'male' ? 5 : b.sex === 'female' ? -161 : -78;
  return 10 * b.weightKg + 6.25 * b.heightCm - 5 * age + s;
}

/** Usual daily burn: WHOOP's average over complete days if there are enough, else an estimate. */
export function usualBurn(b: Body, whoopDailyKcal: number[]): { kcal: number; fromWhoop: boolean } {
  const days = whoopDailyKcal.filter((k) => k > 800);
  if (days.length >= 3) return { kcal: days.reduce((a, k) => a + k, 0) / days.length, fromWhoop: true };
  return { kcal: bmr(b) * 1.4, fromWhoop: false };
}

/** Base targets for a normal day. */
export function baseTargets(b: Body, whoopDailyKcal: number[] = []): Targets & { fromWhoop: boolean } {
  const burn = usualBurn(b, whoopDailyKcal);
  const floor = Math.max(bmr(b), b.sex === 'male' ? 1500 : 1200);
  const kcal = Math.round(Math.max(floor, burn.kcal * GOAL_FACTOR[b.goal]) / 10) * 10;
  return { ...split(kcal, b), fromWhoop: burn.fromWhoop };
}

/** Extra kcal for a hard day: 50 kcal per strain point above 10, at most 600. */
export function strainBonus(strain: number | null | undefined): number {
  if (strain == null || strain <= 10) return 0;
  return Math.min(600, Math.round(((strain - 10) * 50) / 10) * 10);
}

/** Splits calories into protein, fat and carbs for this person. */
export function split(kcal: number, b: Pick<Body, 'goal' | 'weightKg'>): Targets {
  const protein = Math.round(PROTEIN_PER_KG[b.goal] * b.weightKg);
  const fat = Math.round(Math.max(0.8 * b.weightKg, (kcal * 0.2) / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, carbs, fat };
}

/** Today's targets: base plus the strain bonus, with the bonus going to carbs. */
export function todaysTargets(base: Targets, strain: number | null | undefined): Targets & { bonus: number } {
  const bonus = strainBonus(strain);
  return { ...base, kcal: base.kcal + bonus, carbs: base.carbs + Math.round(bonus / 4), bonus };
}
