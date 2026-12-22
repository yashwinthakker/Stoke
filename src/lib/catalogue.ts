// Stoke's exercise catalogue: each exercise's name and kit (exercise-list.ts) joined to how to do it
// (exercise-guide.ts). Screens read it to show every exercise, including ones the database doesn't
// have yet; logging still goes through the database's exercises.
import { GUIDE, type Guide } from '@/data/exercise-guide';
import { EXERCISE_LIST, type ListedExercise } from '@/data/exercise-list';
import { muscleDef, type GroupKey } from '@/lib/muscles';

export type CatalogueExercise = ListedExercise & Guide;

export const CATALOGUE: CatalogueExercise[] = EXERCISE_LIST.filter((e) => GUIDE[e.id]).map((e) => ({
  ...e,
  ...GUIDE[e.id],
}));

const BY_ID = new Map(CATALOGUE.map((e) => [e.id, e]));
export const catalogueEntry = (id: string): CatalogueExercise | undefined => BY_ID.get(id);

/** How much of an exercise's main work lands on a muscle group (0–1). */
export function focusOn(primary: string[], group: GroupKey): number {
  if (!primary.length) return 0;
  return primary.filter((m) => muscleDef(m)?.group === group).length / primary.length;
}

/**
 * Exercises for one muscle group: those whose main muscles include it, most focused first, then by name.
 * `extra` adds the person's own exercises (not in the catalogue) on the same terms.
 */
export function exercisesFor<T extends { id: string; name: string; primary: string[] }>(
  group: GroupKey,
  extra: T[] = [],
): (CatalogueExercise | T)[] {
  const own = extra.filter((e) => !BY_ID.has(e.id));
  return [...CATALOGUE, ...own]
    .filter((e) => focusOn(e.primary, group) > 0)
    .sort((a, b) => focusOn(b.primary, group) - focusOn(a.primary, group) || a.name.localeCompare(b.name));
}

/** Moves done for time or distance. Sets only hold reps and weight today, so their history can't fill yet. */
const TIMED = new Set([
  'plank',
  'side_plank',
  'hollow_hold',
  'wall_sit',
  'mountain_climber',
  'farmers_carry',
  'sandbag_carry',
  'sled_push',
  'sled_pull',
  'ski_erg',
  'rowing_erg',
  'assault_bike',
  'treadmill_run',
  'battle_ropes',
  'jump_rope',
  'burpee_broad_jump',
]);
export const isTimed = (id: string): boolean => TIMED.has(id);
