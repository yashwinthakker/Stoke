// Fibre: the meal reader estimates it for every food; this adds it up and sets the day's target.
// Pure, so `npm test` runs it.

/** Daily fibre target: 14 g per 1,000 kcal (the usual dietary guideline), never under 25 g. */
export function fibreTarget(kcal: number): number {
  return Math.max(25, Math.round((kcal / 1000) * 14));
}

/** Fibre eaten across foods; a food without an estimate counts as none. */
export function fibreEaten(items: { fibre_g: number | null }[]): number {
  return Math.round(items.reduce((a, f) => a + Number(f.fibre_g ?? 0), 0) * 10) / 10;
}
