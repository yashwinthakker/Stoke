// Touching a chart: which day is under the finger. Pure, so `npm test` runs it.

/** The bar (each owns an equal slice) or the nearest point (spread edge to edge) under x. */
export function indexAt(x: number, width: number, n: number, kind: 'bars' | 'points'): number {
  if (n <= 1 || width <= 0) return 0;
  const i = kind === 'bars' ? Math.floor((x / width) * n) : Math.round((x / width) * (n - 1));
  return Math.max(0, Math.min(n - 1, i));
}

/** The closest index to `i` that has a value (ties go to the earlier day), or null when none do. */
export function nearestWithValue(values: (number | null | undefined)[], i: number): number | null {
  for (let d = 0; d < values.length; d++) {
    if (values[i - d] != null) return i - d;
    if (values[i + d] != null) return i + d;
  }
  return null;
}
