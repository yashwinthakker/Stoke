// The 3D body: a stylised figure with one or more shapes per muscle (mirrored left/right).
// Units are roughly metres; y is up and the body faces +z. Every shape's long axis is its
// local y (that's the way the fibre texture runs), then it is turned into place.
// Muscle ids and names come from src/lib/muscles.ts.
import { muscleLabel } from '@/lib/muscles';

export type Vec3 = [number, number, number];

/** One piece of a muscle: an ellipsoid at `pos` with radii `scale`, turned by `rot` (x, y, z). */
export type Piece = { pos: Vec3; scale: Vec3; rot?: Vec3 };

export type MuscleShape = {
  id: string;
  label: string;
  pieces: Piece[]; // right side (x >= 0) or centre
  pair: boolean; // mirror to the left side
  facing: 'front' | 'back' | 'side';
};

const shape = (id: string, facing: MuscleShape['facing'], pieces: Piece[], pair = true): MuscleShape => ({
  id,
  label: muscleLabel(id),
  pieces,
  pair,
  facing,
});

export const MUSCLE_SHAPES: MuscleShape[] = [
  // Chest
  shape('upper_chest', 'front', [{ pos: [0.09, 1.418, 0.116], scale: [0.03, 0.085, 0.032], rot: [0, 0, 1.33] }]),
  shape('lower_chest', 'front', [{ pos: [0.09, 1.35, 0.12], scale: [0.048, 0.095, 0.04], rot: [0, 0, 1.45] }]),
  // Core
  shape('abs', 'front', [
    { pos: [0.034, 1.255, 0.117], scale: [0.03, 0.034, 0.02] },
    { pos: [0.034, 1.175, 0.12], scale: [0.03, 0.036, 0.021] },
    { pos: [0.034, 1.095, 0.12], scale: [0.03, 0.036, 0.021] },
    { pos: [0.032, 1.005, 0.115], scale: [0.028, 0.048, 0.02] },
  ]),
  shape('obliques', 'side', [{ pos: [0.132, 1.1, 0.082], scale: [0.034, 0.11, 0.032], rot: [0, 0.55, 0.32] }]),
  shape('serratus', 'side', [
    { pos: [0.182, 1.3, 0.062], scale: [0.015, 0.034, 0.015], rot: [0, 0.6, -1.0] },
    { pos: [0.186, 1.255, 0.064], scale: [0.015, 0.034, 0.015], rot: [0, 0.6, -1.0] },
    { pos: [0.186, 1.21, 0.064], scale: [0.015, 0.032, 0.015], rot: [0, 0.6, -1.0] },
  ]),
  // Shoulders
  shape('front_delts', 'front', [{ pos: [0.232, 1.43, 0.046], scale: [0.045, 0.06, 0.042] }]),
  shape('side_delts', 'side', [{ pos: [0.262, 1.42, 0], scale: [0.04, 0.06, 0.048] }]),
  shape('rear_delts', 'back', [{ pos: [0.232, 1.43, -0.046], scale: [0.045, 0.06, 0.042] }]),
  // Arms
  shape('biceps_long', 'front', [{ pos: [0.324, 1.245, 0.032], scale: [0.021, 0.09, 0.029], rot: [0, 0, 0.15] }]),
  shape('biceps_short', 'front', [{ pos: [0.3, 1.238, 0.038], scale: [0.02, 0.084, 0.027], rot: [0, 0, 0.15] }]),
  shape('brachialis', 'side', [{ pos: [0.342, 1.165, 0.014], scale: [0.021, 0.052, 0.024], rot: [0, 0, 0.15] }]),
  shape('triceps_long', 'back', [{ pos: [0.298, 1.25, -0.036], scale: [0.023, 0.095, 0.029], rot: [0, 0, 0.15] }]),
  shape('triceps_lateral', 'back', [{ pos: [0.332, 1.262, -0.03], scale: [0.021, 0.085, 0.027], rot: [0, 0, 0.15] }]),
  shape('brachioradialis', 'front', [{ pos: [0.374, 1.03, 0.028], scale: [0.02, 0.08, 0.021], rot: [0, 0, 0.08] }]),
  shape('forearm_flexors', 'front', [{ pos: [0.35, 0.95, 0.028], scale: [0.023, 0.1, 0.021], rot: [0, 0, 0.08] }]),
  shape('forearm_extensors', 'back', [{ pos: [0.372, 0.95, -0.026], scale: [0.023, 0.1, 0.021], rot: [0, 0, 0.08] }]),
  // Back
  shape('traps', 'back', [{ pos: [0.075, 1.5, -0.066], scale: [0.03, 0.085, 0.03], rot: [0, 0, -1.2] }]),
  shape('mid_back', 'back', [{ pos: [0.062, 1.37, -0.112], scale: [0.032, 0.062, 0.024], rot: [0, 0, -0.35] }]),
  shape('lats', 'back', [{ pos: [0.124, 1.22, -0.1], scale: [0.058, 0.14, 0.033], rot: [0, 0, 0.25] }]),
  shape('lower_back', 'back', [{ pos: [0.044, 1.03, -0.108], scale: [0.03, 0.09, 0.026] }]),
  // Legs
  shape('glutes_max', 'back', [{ pos: [0.08, 0.88, -0.11], scale: [0.078, 0.085, 0.052] }]),
  shape('glutes_med', 'side', [{ pos: [0.15, 0.965, -0.055], scale: [0.04, 0.05, 0.04] }]),
  shape('quads_outer', 'front', [{ pos: [0.148, 0.64, 0.028], scale: [0.034, 0.16, 0.04] }]),
  shape('quads_middle', 'front', [{ pos: [0.103, 0.665, 0.07], scale: [0.033, 0.17, 0.034] }]),
  shape('quads_inner', 'front', [{ pos: [0.068, 0.5, 0.056], scale: [0.033, 0.07, 0.034] }]),
  shape('adductors', 'front', [{ pos: [0.044, 0.7, 0.018], scale: [0.03, 0.13, 0.034] }]),
  shape('hamstrings_outer', 'back', [{ pos: [0.127, 0.63, -0.05], scale: [0.031, 0.15, 0.039] }]),
  shape('hamstrings_inner', 'back', [{ pos: [0.074, 0.63, -0.05], scale: [0.03, 0.15, 0.039] }]),
  shape('calves', 'back', [
    { pos: [0.119, 0.32, -0.046], scale: [0.03, 0.08, 0.034] },
    { pos: [0.081, 0.32, -0.046], scale: [0.03, 0.082, 0.034] },
  ]),
  shape('soleus', 'back', [{ pos: [0.1, 0.19, -0.04], scale: [0.041, 0.07, 0.029] }]),
  shape('tibialis', 'front', [{ pos: [0.116, 0.26, 0.045], scale: [0.021, 0.12, 0.02] }]),
];

/** Body turn (radians around y) that brings each side to face the camera. */
export const FACING_ROT: Record<MuscleShape['facing'], number> = { front: 0, back: Math.PI, side: -Math.PI / 2 };

/** Where a point ends up after turning the body by `rot` around y. */
export function rotateY([x, y, z]: Vec3, rot: number): Vec3 {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [x * c + z * s, y, -x * s + z * c];
}

/** The middle of a muscle (first piece), and how close the camera should come for its size. */
export function focusOf(m: MuscleShape): { pos: Vec3; distance: number } {
  const p = m.pieces[0];
  const size = Math.max(...m.pieces.map((q) => Math.max(...q.scale)));
  return { pos: p.pos, distance: Math.min(1.6, Math.max(0.95, 0.75 + size * 6)) };
}

// Load colours: slightly brighter than the 2D map's so they read under 3D lighting.
export const LOAD_COLORS = { fresh: '#2E8A5C', working: '#C98A22', loaded: '#E8504A', base: '#3B414B' };
/** Anatomy view: muscle red, as in anatomy atlases. */
export const ANATOMY_RED = '#B0312C';

export function loadColor(index: number | undefined): string {
  if (index == null) return LOAD_COLORS.fresh;
  if (index >= 65) return LOAD_COLORS.loaded;
  if (index >= 35) return LOAD_COLORS.working;
  return LOAD_COLORS.fresh;
}
