// The coach's quick check on targets someone sets by hand. Notes only: the person always
// has the final say and can save anyway. Each note carries a one-tap fix. Pure, so `npm test` runs it.

type Targets = { kcal: number; protein: number; carbs: number; fat: number };
type Person = { weightKg: number; floorKcal: number };
export type TargetNote = { text: string; fix?: { label: string; patch: Partial<Targets> } };

const n = (x: number) => Math.round(x).toLocaleString('en-US');

/** Calories the macros add up to (4 / 4 / 9 kcal a gram). */
export function kcalFrom(protein: number, carbs: number, fat: number): number {
  return Math.round(protein * 4 + carbs * 4 + fat * 9);
}

/** Carbs that fill the calories left after protein and fat. */
export function refillCarbs(kcal: number, protein: number, fat: number): number {
  return Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
}

/** Short notes, most important first; empty when the targets look sensible. */
export function checkTargets(t: Targets, p: Person): TargetNote[] {
  const notes: TargetNote[] = [];
  if (t.kcal < p.floorKcal) {
    notes.push({
      text: `Below your resting burn of ${n(p.floorKcal)} kcal. Fine for a day, not for weeks.`,
      fix: { label: `Use ${n(p.floorKcal)}`, patch: { kcal: p.floorKcal } },
    });
  }
  const fromMacros = kcalFrom(t.protein, t.carbs, t.fat);
  if (t.kcal > 0 && Math.abs(fromMacros - t.kcal) / t.kcal > 0.1) {
    notes.push({
      text: `Your macros add up to ${n(fromMacros)} kcal, not ${n(t.kcal)}.`,
      fix: { label: `Use ${n(fromMacros)} kcal`, patch: { kcal: fromMacros } },
    });
  }
  if (p.weightKg > 0) {
    const minProtein = Math.round(1.6 * p.weightKg);
    if (t.protein < minProtein)
      notes.push({
        text: `Protein is low for training: aim for at least ${n(minProtein)} g.`,
        fix: { label: `Use ${n(minProtein)} g`, patch: { protein: minProtein } },
      });
    const plenty = Math.round(2.2 * p.weightKg);
    if (t.protein > 3 * p.weightKg)
      notes.push({
        text: `More protein than you need: about ${n(plenty)} g is plenty.`,
        fix: { label: `Use ${n(plenty)} g`, patch: { protein: plenty } },
      });
    const minFat = Math.round(0.6 * p.weightKg);
    if (t.fat < minFat)
      notes.push({
        text: `Fat this low can affect hormones: keep at least ${n(minFat)} g.`,
        fix: { label: `Use ${n(minFat)} g`, patch: { fat: minFat } },
      });
  }
  return notes;
}
