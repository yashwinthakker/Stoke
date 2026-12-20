// The 3D body's muscles: one or more soft lights per muscle (mirrored left/right).
// Units are metres; y is up and the body faces +z. The layout below is drawn on a reference
// figure; scripts/bake-body.py fits every piece to the real male and female bodies and
// stores the result with each body mesh, which is what the scene uses.
// Muscle ids and names come from src/lib/muscles.ts.
import { muscleLabel } from '@/lib/muscles';

import { BODY_FEMALE } from './body-mesh-female';
import { BODY_MALE } from './body-mesh-male';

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
    { pos: [0.036, 1.245, 0.118], scale: [0.03, 0.038, 0.02] },
    { pos: [0.035, 1.16, 0.12], scale: [0.03, 0.04, 0.02] },
    { pos: [0.034, 1.07, 0.118], scale: [0.029, 0.045, 0.02] },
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
  shape('traps', 'back', [
    { pos: [0.075, 1.5, -0.066], scale: [0.03, 0.085, 0.03], rot: [0, 0, -1.2] },
    { pos: [0.03, 1.41, -0.11], scale: [0.032, 0.085, 0.025] },
  ]),
  shape('mid_back', 'back', [{ pos: [0.062, 1.37, -0.112], scale: [0.032, 0.062, 0.024], rot: [0, 0, -0.35] }]),
  shape('lats', 'back', [{ pos: [0.124, 1.23, -0.1], scale: [0.064, 0.15, 0.03], rot: [0, 0, 0.42] }]),
  shape('lower_back', 'back', [{ pos: [0.044, 1.03, -0.108], scale: [0.03, 0.09, 0.026] }]),
  // Legs
  shape('glutes_max', 'back', [{ pos: [0.08, 0.875, -0.11], scale: [0.064, 0.098, 0.05], rot: [0, 0, -0.4] }]),
  shape('glutes_med', 'side', [{ pos: [0.15, 0.965, -0.055], scale: [0.04, 0.05, 0.04] }]),
  shape('quads_outer', 'front', [{ pos: [0.148, 0.64, 0.028], scale: [0.034, 0.16, 0.04] }]),
  shape('quads_middle', 'front', [{ pos: [0.103, 0.665, 0.07], scale: [0.033, 0.17, 0.034] }]),
  shape('quads_inner', 'front', [{ pos: [0.068, 0.5, 0.056], scale: [0.033, 0.07, 0.034] }]),
  shape('adductors', 'front', [{ pos: [0.055, 0.6, 0.02], scale: [0.026, 0.075, 0.028] }]),
  shape('hamstrings_outer', 'back', [{ pos: [0.127, 0.63, -0.05], scale: [0.031, 0.15, 0.039] }]),
  shape('hamstrings_inner', 'back', [{ pos: [0.074, 0.63, -0.05], scale: [0.03, 0.15, 0.039] }]),
  shape('calves', 'back', [
    { pos: [0.119, 0.32, -0.046], scale: [0.03, 0.08, 0.034] },
    { pos: [0.081, 0.32, -0.046], scale: [0.03, 0.082, 0.034] },
  ]),
  shape('soleus', 'back', [{ pos: [0.1, 0.19, -0.04], scale: [0.041, 0.07, 0.029] }]),
  shape('tibialis', 'front', [{ pos: [0.116, 0.26, 0.045], scale: [0.021, 0.12, 0.02] }]),
];

export type BodySex = 'male' | 'female';
export const BODIES = { male: BODY_MALE, female: BODY_FEMALE };

/** A muscle's pieces placed on the given body (right side; the scene mirrors pairs). */
export function fittedPieces(m: MuscleShape, sex: BodySex): Required<Piece>[] {
  const rows = BODIES[sex].muscles[m.id];
  return m.pieces.map((p, i) => {
    const rot = p.rot ?? [0, 0, 0];
    const r = rows?.[i];
    if (!r) return { pos: p.pos, scale: p.scale, rot };
    return {
      pos: [r[0], r[1], r[2]],
      scale: [p.scale[0] * r[3], p.scale[1] * r[3], p.scale[2] * r[3]],
      rot: [rot[0], rot[1], rot[2] + r[4]],
    };
  });
}

/** Body turn (radians around y) that brings each side to face the camera. */
export const FACING_ROT: Record<MuscleShape['facing'], number> = { front: 0, back: Math.PI, side: -Math.PI / 2 };

/** Where a point ends up after turning the body by `rot` around y. */
export function rotateY([x, y, z]: Vec3, rot: number): Vec3 {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [x * c + z * s, y, -x * s + z * c];
}

/** The middle of a muscle (first piece), and how close the camera should come for its size. */
export function focusOf(m: MuscleShape, sex: BodySex = 'male'): { pos: Vec3; distance: number } {
  const pieces = fittedPieces(m, sex);
  const p = pieces[0];
  const size = Math.max(...pieces.map((q) => Math.max(...q.scale)));
  return { pos: p.pos, distance: Math.min(1.6, Math.max(0.95, 0.75 + size * 6)) };
}

// Load colours (Chalkboard status colours): fresh green, working orange, loaded red. Yellow stays the brand's.
export const LOAD_COLORS = { fresh: '#7FD8A0', working: '#F5C07A', loaded: '#F28B82' };
/** Anatomy view: every muscle lit the same, so the layout reads on its own. */
export const ANATOMY_GLOW = '#CFD6CC';

export type LoadState = 'fresh' | 'working' | 'loaded';
export function loadState(index: number | undefined): LoadState {
  if (index == null) return 'fresh';
  if (index >= 65) return 'loaded';
  if (index >= 35) return 'working';
  return 'fresh';
}

export function loadColor(index: number | undefined): string {
  return LOAD_COLORS[loadState(index)];
}
