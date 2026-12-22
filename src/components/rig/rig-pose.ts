// Putting the rigged body into a pose. A pose says where the hips are and how they're tilted, how
// the spine bends, where each hand grips (and which way the fingers and palm face, and how closed
// the fingers are), and where each foot stands. The solver works out every bone: spine by rotation,
// arms and legs by two-bone IK, then hands, feet and fingers.
// World space: metres, y up, the figure faces +z, its left side is +x.
import { Euler, Quaternion, Vector3, type Bone } from 'three';

import { add, axisAngle, cross, frameDelta, lerp3, norm, scale, sub, twoBoneIK, type V3 } from '@/lib/rig-ik';
import type { Rig } from '@/components/rig/rig-model';

export type Hand = {
  /** Where the bar or handle sits in the palm. */
  grip: V3;
  /** Which way the fingers point. */
  dir: V3;
  /** Which way the palm faces. */
  palm: V3;
  /** Elbow hint: the direction the elbow points. */
  elbow: V3;
  /** 0 open hand, 1 closed around a bar. */
  close?: number;
};
export type Foot = { ankle: V3; toe?: V3; knee?: V3 };
export type RigPose = {
  hips: V3;
  /** Degrees: + tips the pelvis forward. */
  pitch?: number;
  yaw?: number;
  roll?: number;
  /** Degrees of spine bend on top of the pelvis: + forward (flexion), side to the left, twist to the left. */
  flex?: number;
  side?: number;
  twist?: number;
  /** Degrees: + chin down. */
  head?: number;
  /** Degrees the shoulders lift towards the ears (shrugs, upright rows). */
  shrug?: number;
  l: Hand;
  r: Hand;
  feet: { l: Foot; r: Foot };
};

const SPINE: [string, number][] = [
  ['spine_01', 0.34],
  ['spine_02', 0.67],
  ['spine_03', 1],
];
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const CURL = [55, 70, 45];

const q = (v: [number, number, number, number]) => new Quaternion(v[0], v[1], v[2], v[3]);
const tmpQ = new Quaternion();
const tmpV = new Vector3();
const v3 = (v: Vector3): V3 => [v.x, v.y, v.z];

function setWorldRot(b: Bone, world: Quaternion) {
  const parent = b.parent!.getWorldQuaternion(tmpQ);
  b.quaternion.copy(parent.invert().multiply(world));
  b.updateMatrixWorld(true);
}

function aim(rig: Rig, name: string, axis: V3, pole: V3) {
  const r = rig.rest.get(name)!;
  setWorldRot(rig.bone.get(name)!, q(frameDelta(r.axis, r.pole, axis, pole)).multiply(r.rot));
}

/** Rotates a bone (and so everything below it) further by `deg` about a world axis. */
function turn(b: Bone, axis: V3, deg: number) {
  const world = b.getWorldQuaternion(new Quaternion());
  setWorldRot(b, q(axisAngle(axis, deg)).multiply(world));
}

const deg = (d = 0) => (d * Math.PI) / 180;

export function applyPose(rig: Rig, p: RigPose) {
  // Back to the rest pose, so every frame starts clean.
  for (const [name, l] of rig.local) {
    const b = rig.bone.get(name)!;
    b.position.copy(l.pos);
    b.quaternion.copy(l.rot);
  }
  rig.root.updateMatrixWorld(true);

  // Hips: where they are and how they're tilted.
  const hipTurn = new Quaternion().setFromEuler(new Euler(deg(p.pitch), deg(p.yaw), deg(p.roll), 'YXZ'));
  const pelvis = rig.bone.get('pelvis')!;
  pelvis.position.copy(pelvis.parent!.worldToLocal(tmpV.set(p.hips[0], p.hips[1], p.hips[2])));
  setWorldRot(pelvis, hipTurn.clone().multiply(rig.rest.get('pelvis')!.rot));

  // Spine: the bend shared out from the lower back up, on top of the hips.
  for (const [name, share] of SPINE) {
    const bend = new Quaternion().setFromEuler(
      new Euler(deg((p.flex ?? 0) * share), deg((p.twist ?? 0) * share), deg((p.side ?? 0) * share), 'YXZ'),
    );
    setWorldRot(rig.bone.get(name)!, hipTurn.clone().multiply(bend).multiply(rig.rest.get(name)!.rot));
  }
  const top = rig.bone.get('spine_03')!.getWorldQuaternion(new Quaternion());
  const neckRest = rig.rest.get('neck_01')!.rot;
  const spineRest = rig.rest.get('spine_03')!.rot;
  // The neck follows the chest, plus half the head nod; the head gets the other half.
  const chest = top.clone().multiply(spineRest.clone().invert());
  setWorldRot(
    rig.bone.get('neck_01')!,
    chest
      .clone()
      .multiply(new Quaternion().setFromEuler(new Euler(deg((p.head ?? 0) / 2), 0, 0)))
      .multiply(neckRest),
  );
  const head = rig.bone.get('Head')!;
  turn(head, v3(new Vector3(1, 0, 0).applyQuaternion(chest)), (p.head ?? 0) / 2);

  // Shoulders lifted (shrug): each collarbone turns up about the chest's forward axis.
  if (p.shrug) {
    const forward = v3(new Vector3(0, 0, 1).applyQuaternion(chest));
    turn(rig.bone.get('clavicle_l')!, forward, -p.shrug);
    turn(rig.bone.get('clavicle_r')!, forward, p.shrug);
  }

  // Arms: wrist placed so the bar sits in the palm, then elbows by IK.
  for (const side of ['l', 'r'] as const) {
    const h = p[side];
    const dir = norm(h.dir);
    const palm = norm(h.palm);
    const wrist = sub(sub(h.grip, scale(dir, rig.length.hand * 0.75)), scale(palm, 0.03));
    const shoulder = v3(rig.bone.get(`upperarm_${side}`)!.getWorldPosition(new Vector3()));
    const { mid, end } = twoBoneIK(shoulder, wrist, rig.length.upper, rig.length.fore, h.elbow);
    aim(rig, `upperarm_${side}`, norm(sub(mid, shoulder)), h.elbow);
    aim(rig, `lowerarm_${side}`, norm(sub(end, mid)), h.elbow);
    aim(rig, `hand_${side}`, dir, palm);
    // Fingers close towards the palm; the thumb wraps the other way round the bar.
    const closeBy = h.close ?? 0.9;
    const curlAxis = norm(cross(dir, palm));
    for (const f of FINGERS) {
      CURL.forEach((a, i) => turn(rig.bone.get(`${f}_0${i + 1}_${side}`)!, curlAxis, a * closeBy));
    }
    turn(rig.bone.get(`thumb_02_${side}`)!, curlAxis, 35 * closeBy);
    turn(rig.bone.get(`thumb_03_${side}`)!, curlAxis, 40 * closeBy);
  }

  // Legs: knees by IK, then the foot flat (or pointed) along its toe direction.
  for (const side of ['l', 'r'] as const) {
    const f = p.feet[side];
    const hip = v3(rig.bone.get(`thigh_${side}`)!.getWorldPosition(new Vector3()));
    const knee = f.knee ?? [0, 0, 1];
    const { mid, end } = twoBoneIK(hip, f.ankle, rig.length.thigh, rig.length.shin, knee);
    aim(rig, `thigh_${side}`, norm(sub(mid, hip)), knee);
    aim(rig, `calf_${side}`, norm(sub(end, mid)), knee);
    const toe = norm(f.toe ?? [0, -0.44, 0.9]);
    aim(rig, `foot_${side}`, toe, norm(cross(cross(toe, [0, 1, 0]), toe)));
  }
}

/** The pose a share `t` of the way from a to b (directions blended, then made unit length). */
export function blendPose(a: RigPose, b: RigPose, t: number): RigPose {
  const n = (x = 0, y = 0) => x + (y - x) * t;
  const v = (x: V3, y: V3) => lerp3(x, y, t);
  const d = (x: V3, y: V3) => norm(lerp3(norm(x), norm(y), t));
  const hand = (x: Hand, y: Hand): Hand => ({
    grip: v(x.grip, y.grip),
    dir: d(x.dir, y.dir),
    palm: d(x.palm, y.palm),
    elbow: d(x.elbow, y.elbow),
    close: n(x.close ?? 0.9, y.close ?? 0.9),
  });
  const foot = (x: Foot, y: Foot): Foot => ({
    ankle: v(x.ankle, y.ankle),
    toe: d(x.toe ?? [0, -0.44, 0.9], y.toe ?? [0, -0.44, 0.9]),
    knee: d(x.knee ?? [0, 0, 1], y.knee ?? [0, 0, 1]),
  });
  return {
    hips: v(a.hips, b.hips),
    pitch: n(a.pitch, b.pitch),
    yaw: n(a.yaw, b.yaw),
    roll: n(a.roll, b.roll),
    flex: n(a.flex, b.flex),
    side: n(a.side, b.side),
    twist: n(a.twist, b.twist),
    head: n(a.head, b.head),
    shrug: n(a.shrug, b.shrug),
    l: hand(a.l, b.l),
    r: hand(a.r, b.r),
    feet: { l: foot(a.feet.l, b.feet.l), r: foot(a.feet.r, b.feet.r) },
  };
}

/** Mirror a left-side description to the right (x flips). */
export const mirror = (v: V3): V3 => [-v[0], v[1], v[2]];
export { add };
