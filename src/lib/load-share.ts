// How an exercise's work is shared between muscles, as whole percentages. Main muscles count 1 and
// helpers half: the "fractional sets" way of counting training volume, which best fitted muscle growth
// in a meta-regression of 67 studies (Pelland et al., 2024, SportRxiv preprint). Like that work, it
// counts each muscle once: the heads of one muscle (the biceps' two, the quads' three) share its
// credit rather than each taking their own. The same half rule drives the Muscle Load Index, so an
// exercise page and Train agree. An estimate, not a measurement: no study measures how load splits.

/** What a helper muscle counts for, against 1 for a main muscle. */
export const HELPER_CREDIT = 0.5;

/** Muscle heads that belong to one muscle (or a muscle group counted as one for volume). */
const MUSCLE_OF: Record<string, string> = {
  upper_chest: 'chest',
  lower_chest: 'chest',
  front_delts: 'delts',
  side_delts: 'delts',
  rear_delts: 'delts',
  biceps_long: 'biceps',
  biceps_short: 'biceps',
  triceps_long: 'triceps',
  triceps_lateral: 'triceps',
  quads_outer: 'quads',
  quads_middle: 'quads',
  quads_inner: 'quads',
  hamstrings_outer: 'hamstrings',
  hamstrings_inner: 'hamstrings',
  calves: 'calves',
  soleus: 'calves',
};

/** Plain names for the muscles that have heads; others use their own label. */
export const MUSCLE_NAME: Record<string, string> = {
  chest: 'Chest',
  delts: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  calves: 'Calves',
};

export const muscleOf = (id: string): string => MUSCLE_OF[id] ?? id;

export type ShareRow = {
  /** The muscle (e.g. 'biceps') or, for one without heads, the muscle id itself (e.g. 'lats'). */
  key: string;
  /** The detailed muscle ids from the exercise that belong to it. */
  parts: string[];
  main: boolean;
  pct: number;
};

/** Each muscle's share, biggest first (main muscles before helpers, then in the order listed). */
export function loadShare(primary: string[], secondary: string[]): ShareRow[] {
  const rows = new Map<string, ShareRow>();
  const add = (id: string, main: boolean) => {
    const key = muscleOf(id);
    const row = rows.get(key) ?? { key, parts: [], main: false, pct: 0 };
    if (!row.parts.includes(id)) row.parts.push(id);
    row.main = row.main || main;
    rows.set(key, row);
  };
  primary.forEach((m) => add(m, true));
  secondary.forEach((m) => add(m, false));
  const list = [...rows.values()];
  const credit = (r: ShareRow) => (r.main ? 1 : HELPER_CREDIT);
  const total = list.reduce((t, r) => t + credit(r), 0);
  if (!total) return [];
  // Plain rounding, so equal credit always shows as the same number (the total may land at 99 or 101).
  list.forEach((r) => (r.pct = Math.round((100 * credit(r)) / total)));
  return list.sort((a, b) => Number(b.main) - Number(a.main));
}

/** Each detailed muscle id given its muscle's share: what the body map colours by. */
export function shareByPart(rows: ShareRow[]): Record<string, number> {
  return Object.fromEntries(rows.flatMap((r) => r.parts.map((p) => [p, r.pct])));
}
