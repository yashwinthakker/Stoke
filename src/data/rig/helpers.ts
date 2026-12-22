// Shared pieces for describing exercises in 3D: the body's measurements, where a point on the torso
// ends up when the body leans, grips (described for the left hand and mirrored), stances and cameras.
// World space: metres, y up, the figure faces +z, its left side is +x.
import type { Foot, Hand, RigPose } from '@/components/rig/rig-pose';
import { add, applyQuat, axisAngle, norm, sub, type V3 } from '@/lib/rig-ik';

import type { Kit, RigMove } from './types';

/** The rig's measurements (male body; the female body is close enough for the same keyframes). */
export const BODY = {
  /** Pelvis joint height standing with soft knees. */
  hipsStand: 0.94,
  /** Shoulder joint from the pelvis joint (left side; x flips for the right). */
  shoulder: [0.212, 0.506, -0.022] as V3,
  /** Shoulder joint to the middle of a grip with the arm straight. */
  reach: 0.57,
  /** Ankle height standing flat. */
  ankle: 0.086,
};

export const mirror = (v: V3): V3 => [-v[0], v[1], v[2]];

/** A point on the torso, carried by the hips and the upper body's lean (pitch + flex, degrees). */
export function torso(hips: V3, lean: number, offset: V3, twist = 0): V3 {
  const turned = twist ? applyQuat(axisAngle([0, 1, 0], twist), offset) : offset;
  return add(hips, applyQuat(axisAngle([1, 0, 0], lean), turned));
}

/** Where a shoulder joint is (side 1 left, -1 right) for these hips and lean. */
export function shoulder(hips: V3, lean: number, side: 1 | -1, twist = 0): V3 {
  const s = BODY.shoulder;
  return torso(hips, lean, [side * s[0], s[1], s[2]], twist);
}

/** Hips placed so a straight arm hanging from the shoulder reaches a grip (deadlifts, rows). */
export function hipsForHang(grip: V3, lean: number): V3 {
  const top: V3 = [BODY.shoulder[0], grip[1] + BODY.reach, grip[2]];
  const offset = applyQuat(axisAngle([1, 0, 0], lean), BODY.shoulder);
  return [0, top[1] - offset[1], top[2] - offset[2]];
}

/** Both hands from a left-hand description: the right is its mirror image across the body's middle (x = cx). */
export function hands(left: Hand, cx = 0): { l: Hand; r: Hand } {
  const g = left.grip;
  return {
    l: left,
    r: {
      ...left,
      grip: [2 * cx - g[0], g[1], g[2]],
      dir: mirror(left.dir),
      palm: mirror(left.palm),
      elbow: mirror(left.elbow),
    },
  };
}

/** Feet planted `width` from the middle, toes turned out by `out` degrees, knees tracking `knee`. */
export function stance(width: number, z = -0.06, out = 10, knee: V3 = [0.25, 0, 0.97], y = BODY.ankle) {
  const a = (out * Math.PI) / 180;
  const toe = (s: number): V3 => [s * Math.sin(a) * 0.9, -0.44, Math.cos(a) * 0.9];
  return {
    l: { ankle: [width, y, z] as V3, toe: toe(1), knee } as Foot,
    r: { ankle: [-width, y, z] as V3, toe: toe(-1), knee: mirror(knee) } as Foot,
  };
}

/** One foot each, for split stances: `front` foot forward at z, the other back. */
export function split(frontZ: number, backZ: number, backHeel: V3 = [0, -0.85, 0.5], width = 0.11) {
  return {
    l: { ankle: [width, BODY.ankle, frontZ] as V3, toe: [0.05, -0.44, 0.9] as V3, knee: [0.1, 0, 1] as V3 },
    r: { ankle: [-width, 0.11, backZ] as V3, toe: backHeel, knee: [-0.05, -0.3, 1] as V3 },
  };
}

/** The torso's axes for a lean (degrees): `up` towards the head, `front` out of the chest. */
export function axes(lean: number): { up: V3; front: V3; back: V3 } {
  const r = (lean * Math.PI) / 180;
  return {
    up: [0, Math.cos(r), Math.sin(r)],
    front: [0, -Math.sin(r), Math.cos(r)],
    back: [0, Math.sin(r), -Math.cos(r)],
  };
}

/** Unit vector. */
export const u = (v: V3): V3 => norm(v);

/**
 * A pressing grip on a bar (bench, incline, overhead): fingers towards the head, palm out of the chest,
 * the wrist bent back `tilt` degrees. Elbows point out and back by `out` (0 tucked, 1 flared).
 */
export function pressHand(grip: V3, lean: number, out = 0.6, tilt = 17): Hand {
  const { up, front } = axes(lean + tilt);
  const b = axes(lean).back;
  return {
    grip,
    dir: up,
    palm: front,
    elbow: u([out, b[1] * 0.8 + 0.0001, b[2] * 0.8]),
    close: 0.95,
  };
}

// --- grips (left hand; `hands()` mirrors them) -------------------------------------------------------

/** Holding a bar or handles in front of the thighs, arms hanging: overhand, palm towards the body. */
export const overhandHang = (grip: V3, elbow: V3 = [0.25, 0, -1]): Hand => ({
  grip,
  dir: [0, -1, 0],
  palm: [0, 0, -1],
  elbow,
  close: 0.95,
});
/** Dumbbells or kettlebells at the sides, palms facing in. */
export const neutralHang = (grip: V3, elbow: V3 = [0, 0, -1]): Hand => ({
  grip,
  dir: [0, -1, 0],
  palm: [-1, 0, 0],
  elbow,
  close: 0.95,
});
/** A bar pressed or held above: palm forward (overhead) or up (lying), fingers towards the head. */
export const pressGrip = (grip: V3, dir: V3, palm: V3, elbow: V3): Hand => ({ grip, dir, palm, elbow, close: 0.95 });

/** The hand resting open on a surface (the free hand in one-arm moves, hands on the floor). */
export const flatHand = (grip: V3, dir: V3 = [0, 0, 1], elbow: V3 = [0.3, 0.2, -1], palm: V3 = [0, -1, 0]): Hand => ({
  grip,
  dir,
  palm,
  elbow,
  close: 0.1,
});

/** Hands resting on the hips or thighs. */
export const handsOnHips = (hips: V3, lean = 0): { l: Hand; r: Hand } =>
  hands({
    grip: torso(hips, lean, [0.2, 0.02, 0.02]),
    dir: [0, -1, 0.1],
    palm: [-1, 0, 0],
    elbow: [1, 0, -0.4],
    close: 0.4,
  });

// --- cameras ---------------------------------------------------------------------------------------------

/** Front three-quarter (the default): shows the face, the grip and depth. */
export const cam34 = (look: V3, dist = 1): RigMove['camera'] => ({
  at: add(look, [2.1 * dist, 0.5 * dist, 2.5 * dist]),
  look,
});
/** Side view: shows bar paths, hinge angles and depth. */
export const camSide = (look: V3, dist = 1): RigMove['camera'] => ({ at: add(look, [3.2 * dist, 0.35, 0.15]), look });
/** Back three-quarter: for moves best read from behind (rows, pull-ups). */
export const camBack = (look: V3, dist = 1): RigMove['camera'] => ({
  at: add(look, [2.0 * dist, 0.5 * dist, -2.6 * dist]),
  look,
});

/** A pose with the head following the lean a little (neck neutral on the spine). */
export function pose(
  hips: V3,
  lean: number,
  h: { l: Hand; r: Hand },
  feet: RigPose['feet'],
  extra: Partial<RigPose> = {},
): RigPose {
  return { hips, pitch: lean, flex: 0, head: -lean * 0.25, ...h, feet, ...extra };
}

/** Standing tall, feet under the hips. */
export const STAND: V3 = [0, BODY.hipsStand, -0.04];

export function move(
  frames: RigPose[],
  kit: Kit[],
  camera: RigMove['camera'],
  opts: { still?: number; pace?: number } = {},
): RigMove {
  return { frames, kit, camera, still: opts.still ?? frames.length - 1, pace: opts.pace ?? 1.4 };
}

export const dirTo = (from: V3, to: V3): V3 => norm(sub(to, from));
export { add, norm, sub };
export type { Foot, Hand, RigPose, V3 };
