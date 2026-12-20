// The muscles Stoke tracks: the ones gym-goers train separately, including the
// separate heads of the biceps, triceps, quads and calves. One list for the whole app:
// the exercise catalogue, the Muscle Load Index, the 3D body and the 2D map all use these ids.

export type GroupKey = 'chest' | 'shoulders' | 'arms' | 'core' | 'back' | 'legs';

export type MuscleDef = {
  id: string;
  label: string;
  /** What it does / which exercises hit it, in one line. */
  note: string;
  group: GroupKey;
  /** kg x reps that counts as a hard day for this muscle (bigger muscles move more). */
  reference: number;
};

const BIG = 2500;
const MID = 1200;
const SMALL = 700;

export const MUSCLES: MuscleDef[] = [
  { id: 'upper_chest', label: 'Upper chest', note: 'Incline presses and flyes', group: 'chest', reference: MID },
  {
    id: 'lower_chest',
    label: 'Mid and lower chest',
    note: 'Flat bench, dips, push-ups',
    group: 'chest',
    reference: BIG,
  },
  {
    id: 'serratus',
    label: 'Serratus',
    note: 'Side of the ribs; pressing and pulling overhead',
    group: 'core',
    reference: SMALL,
  },
  {
    id: 'front_delts',
    label: 'Front shoulders',
    note: 'Overhead and incline pressing',
    group: 'shoulders',
    reference: MID,
  },
  {
    id: 'side_delts',
    label: 'Side shoulders',
    note: 'Lateral raises; shoulder width',
    group: 'shoulders',
    reference: SMALL,
  },
  {
    id: 'rear_delts',
    label: 'Rear shoulders',
    note: 'Face pulls, rows, reverse flyes',
    group: 'shoulders',
    reference: SMALL,
  },
  {
    id: 'biceps_long',
    label: 'Biceps, long head',
    note: 'Outer biceps; incline curls stretch it most',
    group: 'arms',
    reference: MID,
  },
  {
    id: 'biceps_short',
    label: 'Biceps, short head',
    note: 'Inner biceps; preacher and close-grip curls',
    group: 'arms',
    reference: MID,
  },
  {
    id: 'brachialis',
    label: 'Brachialis',
    note: 'Under the biceps; hammer and reverse curls',
    group: 'arms',
    reference: SMALL,
  },
  {
    id: 'brachioradialis',
    label: 'Brachioradialis',
    note: 'Top of the forearm; hammer and reverse curls',
    group: 'arms',
    reference: SMALL,
  },
  {
    id: 'forearm_flexors',
    label: 'Forearm flexors',
    note: 'Grip; wrist curls, deadlifts, carries',
    group: 'arms',
    reference: SMALL,
  },
  {
    id: 'forearm_extensors',
    label: 'Forearm extensors',
    note: 'Back of the forearm; reverse curls',
    group: 'arms',
    reference: SMALL,
  },
  {
    id: 'triceps_long',
    label: 'Triceps, long head',
    note: 'Inner back of the arm; overhead extensions',
    group: 'arms',
    reference: MID,
  },
  {
    id: 'triceps_lateral',
    label: 'Triceps, outer heads',
    note: 'Horseshoe shape; pushdowns, close-grip pressing',
    group: 'arms',
    reference: MID,
  },
  { id: 'abs', label: 'Abs (six-pack)', note: 'Crunches, leg raises, planks', group: 'core', reference: SMALL },
  {
    id: 'obliques',
    label: 'Obliques',
    note: 'Sides of the waist (the "V"); twists, side planks, carries',
    group: 'core',
    reference: SMALL,
  },
  { id: 'traps', label: 'Upper traps', note: 'Shrugs, deadlifts, carries', group: 'back', reference: MID },
  { id: 'mid_back', label: 'Mid back (rhomboids)', note: 'Rows and face pulls', group: 'back', reference: BIG },
  { id: 'lats', label: 'Lats', note: 'Pull-ups, pulldowns, rows; back width', group: 'back', reference: BIG },
  { id: 'lower_back', label: 'Lower back', note: 'Deadlifts, squats, back extensions', group: 'back', reference: MID },
  { id: 'glutes_max', label: 'Glutes', note: 'Hip thrusts, squats, deadlifts', group: 'legs', reference: BIG },
  {
    id: 'glutes_med',
    label: 'Side glutes',
    note: 'Hip abduction, lunges, single-leg work',
    group: 'legs',
    reference: SMALL,
  },
  {
    id: 'quads_outer',
    label: 'Quads, outer sweep',
    note: 'Vastus lateralis; squats and leg press',
    group: 'legs',
    reference: BIG,
  },
  {
    id: 'quads_middle',
    label: 'Quads, middle',
    note: 'Rectus femoris; leg extensions, squats',
    group: 'legs',
    reference: MID,
  },
  {
    id: 'quads_inner',
    label: 'Quads, teardrop',
    note: 'Vastus medialis, above the knee; deep squats',
    group: 'legs',
    reference: MID,
  },
  {
    id: 'adductors',
    label: 'Inner thighs',
    note: 'Adductors; wide squats, adduction machine',
    group: 'legs',
    reference: MID,
  },
  {
    id: 'hamstrings_outer',
    label: 'Hamstrings, outer',
    note: 'Biceps femoris; Romanian deadlifts, curls',
    group: 'legs',
    reference: MID,
  },
  {
    id: 'hamstrings_inner',
    label: 'Hamstrings, inner',
    note: 'Semitendinosus; leg curls, Romanian deadlifts',
    group: 'legs',
    reference: MID,
  },
  {
    id: 'calves',
    label: 'Calves',
    note: 'Gastrocnemius; standing calf raises, running',
    group: 'legs',
    reference: MID,
  },
  { id: 'soleus', label: 'Soleus', note: 'Lower calf; seated calf raises', group: 'legs', reference: SMALL },
  { id: 'tibialis', label: 'Shins', note: 'Tibialis; tibialis raises, running', group: 'legs', reference: SMALL },
];

export const GROUPS: { key: GroupKey; label: string }[] = [
  { key: 'chest', label: 'Chest' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'arms', label: 'Arms' },
  { key: 'core', label: 'Core' },
  { key: 'back', label: 'Back' },
  { key: 'legs', label: 'Legs' },
];

const byId = new Map(MUSCLES.map((m) => [m.id, m]));
export const muscleDef = (id: string) => byId.get(id);
export const muscleLabel = (id: string) => byId.get(id)?.label ?? id;
export const musclesIn = (group: GroupKey) => MUSCLES.filter((m) => m.group === group).map((m) => m.id);

/**
 * Muscles as plain words for short lists: "upper chest, front shoulders, triceps".
 * Drops the head detail ("Triceps, outer heads" → "triceps") and repeats, and caps the count.
 */
export function plainMuscles(ids: string[], max = 4): string {
  const words = [
    ...new Set(
      ids.map((id) =>
        muscleLabel(id)
          .split(',')[0]
          .replace(/\s*\(.*\)/, '')
          .toLowerCase(),
      ),
    ),
  ].slice(0, max);
  const text = words.join(', ');
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}
