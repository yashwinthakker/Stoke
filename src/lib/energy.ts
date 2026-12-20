// Energy balance: what was eaten against what was burned. Pure, so `npm test` runs it.

export type Balance = { kcal: number; word: 'deficit' | 'surplus' | 'even' };

/** Eaten against burned; null until there's a burn to compare with. Within 50 kcal is even. */
export function balanceOf(eaten: number, burned: number | null): Balance | null {
  if (!burned || burned <= 0) return null;
  const diff = Math.round(burned - eaten);
  const kcal = Math.abs(diff);
  return { kcal, word: kcal <= 50 ? 'even' : diff > 0 ? 'deficit' : 'surplus' };
}

/**
 * Mid-day, a deficit "so far" mostly means "hasn't eaten yet". On pace is the honest number:
 * the balance the day ends at if they eat their target, with the resting burn still to come.
 */
export function onPace(p: {
  burnedSoFar: number | null;
  restingPerDay: number;
  dayLeft: number;
  target: number;
}): Balance | null {
  if (!p.burnedSoFar || p.burnedSoFar <= 0) return null;
  const endBurn = p.burnedSoFar + p.restingPerDay * Math.max(0, Math.min(1, p.dayLeft));
  return balanceOf(p.target, endBurn);
}
