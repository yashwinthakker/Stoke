// How each exercise moves in 3D: keyframes for the rigged body (see src/components/rig/rig-pose.ts)
// and the kit around it. World space: metres, y up, the figure faces +z, its left side is +x.
// Positions are those of a coach's demonstration: hands exactly where the bar or handle is.
import type { Hand, RigPose } from '@/components/rig/rig-pose';
import { add, axisAngle, applyQuat, type V3 } from '@/lib/rig-ik';

import { ARMS } from './rig/arms';
import { CORE } from './rig/core';
import { LEGS } from './rig/legs';
import { UPPER } from './rig/upper';
import type { RigMove } from './rig/types';

export type { Kit, RigMove } from './rig/types';

// --- helpers ---------------------------------------------------------------------------------

/** A point on the torso, carried by the hips and the lean (pitch + flex) of the upper body. */
function onTorso(hips: V3, lean: number, offset: V3): V3 {
  return add(hips, applyQuat(axisAngle([1, 0, 0], lean), offset));
}
const L = (x: number): number => Math.abs(x);
const R = (x: number): number => -Math.abs(x);
/** A pair of grips on a bar running left to right. */
function bar(center: V3, half: number, h: Omit<Hand, 'grip' | 'elbow'> & { elbow: V3 }): { l: Hand; r: Hand } {
  return {
    l: { ...h, grip: [center[0] + L(half), center[1], center[2]], elbow: [L(h.elbow[0]), h.elbow[1], h.elbow[2]] },
    r: { ...h, grip: [center[0] + R(half), center[1], center[2]], elbow: [R(h.elbow[0]), h.elbow[1], h.elbow[2]] },
  };
}
/** Feet planted, a bit wider than the hips, toes turned out by `out` degrees. */
function stance(width: number, z = -0.06, out = 12, knee: V3 = [0.3, 0, 0.95]) {
  const toe = (s: 1 | -1): V3 => {
    const a = (out * Math.PI) / 180;
    return [s * Math.sin(a) * 0.9, -0.44, Math.cos(a) * 0.9];
  };
  return {
    l: { ankle: [width, 0.086, z] as V3, toe: toe(1), knee: [L(knee[0]), knee[1], knee[2]] as V3 },
    r: { ankle: [-width, 0.086, z] as V3, toe: toe(-1), knee: [R(knee[0]), knee[1], knee[2]] as V3 },
  };
}

// --- back squat ------------------------------------------------------------------------------

const SQUAT_FEET = stance(0.17, -0.06, 15, [0.35, 0, 0.94]);
function squatPose(hips: V3, pitch: number, flex: number, head: number): RigPose {
  // The bar rides on the upper back, just below the base of the neck.
  const barAt = onTorso(hips, pitch + flex, [0, 0.47, -0.1]);
  return {
    hips,
    pitch,
    flex,
    head,
    ...bar(barAt, 0.42, { dir: [0, 0.95, -0.3], palm: [0, 0.3, 0.95], elbow: [0.35, -0.7, -0.6], close: 0.95 }),
    feet: SQUAT_FEET,
  };
}

// --- bench press -----------------------------------------------------------------------------

const BENCH_HIPS: V3 = [0, 0.535, 0.28];
const BENCH_FEET = {
  l: { ankle: [0.28, 0.086, 0.74] as V3, toe: [0.1, -0.44, 0.9] as V3, knee: [0.4, 0.85, 0.3] as V3 },
  r: { ankle: [-0.28, 0.086, 0.74] as V3, toe: [-0.1, -0.44, 0.9] as V3, knee: [-0.4, 0.85, 0.3] as V3 },
};
function benchPose(barAt: V3): RigPose {
  return {
    hips: BENCH_HIPS,
    pitch: -90,
    flex: -4, // a small natural arch
    head: 0,
    ...bar(barAt, 0.4, { dir: [0, 0.3, -0.95], palm: [0, 0.95, 0.3], elbow: [0.6, -0.8, 0.1], close: 0.95 }),
    feet: BENCH_FEET,
  };
}

// --- lat pulldown ----------------------------------------------------------------------------

const PULLDOWN_HIPS: V3 = [0, 0.56, 0];
const PULLDOWN_FEET = {
  l: { ankle: [0.15, 0.086, 0.48] as V3, knee: [0.2, 0.6, 0.8] as V3 },
  r: { ankle: [-0.15, 0.086, 0.48] as V3, knee: [-0.2, 0.6, 0.8] as V3 },
};
function pulldownPose(barAt: V3, pitch: number, dir: V3, elbow: V3): RigPose {
  return {
    hips: PULLDOWN_HIPS,
    pitch,
    flex: 0,
    head: -5,
    ...bar(barAt, 0.42, { dir, palm: [0, 0, 1], elbow, close: 0.95 }),
    feet: PULLDOWN_FEET,
  };
}

const ALL_MOVES: Record<string, RigMove> = {
  ...LEGS,
  ...UPPER,
  ...ARMS,
  ...CORE,
  back_squat: {
    frames: [squatPose([0, 0.95, -0.05], 4, 0, 0), squatPose([0, 0.56, -0.28], 32, 6, -10)],
    kit: [{ k: 'barbell', plates: true }],
    camera: { at: [2.1, 1.3, 2.5], look: [0, 0.85, -0.05] },
    still: 1,
    pace: 1.5,
  },
  bench_press: {
    frames: [benchPose([0, 1.03, -0.14]), benchPose([0, 0.72, 0.02])],
    kit: [
      { k: 'box', at: [0, 0.215, -0.1], size: [0.3, 0.43, 1.25] },
      { k: 'barbell', plates: true },
    ],
    camera: { at: [1.7, 1.55, 2.0], look: [0, 0.68, -0.12] },
    still: 1,
    pace: 1.4,
  },
  lat_pulldown: {
    frames: [
      pulldownPose([0, 1.98, 0.05], -6, [0, 1, 0], [0.7, -0.2, -0.6]),
      pulldownPose([0, 1.2, 0.2], -18, [0, 0.85, 0.5], [0.45, -0.85, -0.3]),
    ],
    kit: [
      { k: 'box', at: [0, 0.24, -0.02], size: [0.42, 0.48, 0.42] },
      { k: 'box', at: [0, 0.72, 0.4], size: [0.44, 0.09, 0.12] },
      { k: 'post', from: [0, 0, -0.32], to: [0, 2.45, -0.32] },
      { k: 'post', from: [0, 2.45, -0.32], to: [0, 2.45, 0.1] },
      { k: 'handle', width: 1.2 },
      { k: 'cable', from: 'handle', to: [0, 2.42, 0.1] },
    ],
    camera: { at: [2.2, 1.6, 2.4], look: [0, 1.15, 0.05] },
    still: 1,
    pace: 1.3,
  },
};

/**
 * Moves whose main muscles are mostly on the back of the body (lats, hamstrings, glutes, triceps…):
 * the demo looks from behind, so the tinted muscles can be seen. Lying and side-on moves keep their view.
 */
const FROM_BEHIND = new Set([
  'deadlift',
  'rack_pull',
  'romanian_deadlift',
  'db_rdl',
  'single_leg_rdl',
  'good_morning',
  'kettlebell_swing',
  'barbell_row',
  'pendlay_row',
  't_bar_row',
  'one_arm_db_row',
  'chest_supported_row',
  'seated_cable_row',
  'single_arm_cable_row',
  'machine_row',
  'lat_pulldown',
  'close_grip_pulldown',
  'single_arm_pulldown',
  'straight_arm_pulldown',
  'pull_up',
  'assisted_pull_up',
  'face_pull',
  'shrug',
  'back_extension',
  'reverse_fly',
  'y_raise',
  'triceps_pushdown',
  'rope_pushdown',
  'overhead_triceps_extension',
  'cable_overhead_extension',
  'triceps_kickback',
  'cable_kickback',
  'nordic_curl',
  'sled_pull',
  'ski_erg',
  'dip',
  'calf_raise',
  'jump_rope',
]);

/**
 * The camera moved round behind the figure: a front view is mirrored to the back; a side-on view swings
 * to a back three-quarter view (the same distance), so the back of the body faces the camera.
 */
function behind(c: RigMove['camera']): RigMove['camera'] {
  const dx = c.at[0] - c.look[0];
  const dz = c.at[2] - c.look[2];
  const r = Math.hypot(dx, dz);
  if (Math.abs(dz) < 0.4 * r) {
    return { at: [c.look[0] + Math.sign(dx || 1) * r * 0.6, c.at[1], c.look[2] - r * 0.8], look: c.look };
  }
  // Squarer behind than the front view's three-quarter angle, so both sides of the back show.
  return { at: [c.look[0] + dx * 0.45, c.at[1], c.look[2] - Math.hypot(dz, dx * 0.9)], look: c.look };
}

/**
 * Face-down floor moves (planks, push-ups, ab wheel): the worked muscles face the floor, so the camera
 * sits low at the side, just above the floor, looking along the body at the underside of the torso.
 */
const LOW = new Set([
  'plank',
  'push_up',
  'diamond_push_up',
  'decline_push_up',
  'incline_push_up',
  'mountain_climber',
  'ab_wheel',
]);
const low = (c: RigMove['camera']): RigMove['camera'] => ({
  at: [c.look[0] + 2.9, 0.2, c.look[2] + 1.35],
  look: [c.look[0], 0.27, c.look[2] + 0.2],
});

export const RIG_MOVES: Record<string, RigMove> = Object.fromEntries(
  Object.entries(ALL_MOVES).map(([id, m]) => [
    id,
    FROM_BEHIND.has(id) ? { ...m, camera: behind(m.camera) } : LOW.has(id) ? { ...m, camera: low(m.camera) } : m,
  ]),
);
