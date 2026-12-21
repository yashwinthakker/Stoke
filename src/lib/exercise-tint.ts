// Which body parts of the stick figure an exercise works: green when fresh, orange when worked lately.
import type { Tint } from '@/components/stick-figure';
import { muscleDef, type GroupKey } from '@/lib/muscles';
import type { Exercise } from '@/lib/training';
import { colors } from '@/theme/tokens';

const REGION: Record<GroupKey, keyof Tint> = {
  legs: 'legs',
  chest: 'torso',
  back: 'torso',
  core: 'torso',
  shoulders: 'arms',
  arms: 'arms',
};

/** The worked body parts in the person's current load colours (fresh, working, loaded). */
export function tintFor(ex: Exercise, load: Record<string, number>): Tint {
  const tint: Tint = {};
  for (const m of ex.primary_muscles) {
    const group = muscleDef(m)?.group;
    if (!group) continue;
    const region = REGION[group];
    const worst = Math.max(
      load[m] ?? 0,
      ...ex.primary_muscles.filter((x) => muscleDef(x)?.group === group).map((x) => load[x] ?? 0),
    );
    // Fresh muscles in green; worked ones in the middling orange (never red: on a figure it reads as pain).
    tint[region] = worst >= 35 ? colors.middling : colors.good;
  }
  return tint;
}
