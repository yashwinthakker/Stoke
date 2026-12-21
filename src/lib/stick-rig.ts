// The stick-figure engine behind every exercise animation. A pose is a set of bone angles (world
// space, in degrees: 0 points up, 90 points forward the way the figure faces, 180 down) plus one
// joint held in place (the root: feet on the floor, hands on a bar, hips on a bench). Solving a
// pose gives every joint's position; blending two poses gives the frames in between.
// Pure, so `npm test` runs it.

export const LEN = { torso: 30, head: 10, upper: 16, fore: 15, thigh: 22, shin: 21, foot: 7 } as const;
/** Half the shoulder and hip width, used in front view. */
const SH_W = 8;
const HIP_W = 5;

export type Pt = [number, number];
export type Pose = {
  /** The joint held still: near ankle, hips, near wrist, or the neck. */
  root: 'ankle' | 'hip' | 'wrist' | 'neck';
  at: Pt;
  /** Side view faces right; front view mirrors the far limbs. */
  view?: 'side' | 'front';
  torso: number;
  head?: number;
  upper: number;
  fore: number;
  thigh: number;
  shin: number;
  foot?: number;
  upper2?: number;
  fore2?: number;
  thigh2?: number;
  shin2?: number;
  foot2?: number;
  /** Shoulders lifted towards the ears (shrugs), in points. */
  shrug?: number;
};

export type Joints = Record<
  | 'hip'
  | 'neck'
  | 'head'
  | 'shoulder'
  | 'elbow'
  | 'wrist'
  | 'shoulder2'
  | 'elbow2'
  | 'wrist2'
  | 'hipN'
  | 'knee'
  | 'ankle'
  | 'toe'
  | 'hipF'
  | 'knee2'
  | 'ankle2'
  | 'toe2',
  Pt
>;

const rad = (deg: number) => (deg * Math.PI) / 180;
const dir = (deg: number): Pt => [Math.sin(rad(deg)), -Math.cos(rad(deg))];
const add = (p: Pt, len: number, deg: number): Pt => [p[0] + len * dir(deg)[0], p[1] + len * dir(deg)[1]];
const sub = (p: Pt, len: number, deg: number): Pt => add(p, -len, deg);
const shift = (p: Pt, v: Pt, k: number): Pt => [p[0] + v[0] * k, p[1] + v[1] * k];

export function solve(p: Pose): Joints {
  const front = p.view === 'front';
  const mirror = (a: number) => (front ? (360 - a) % 360 : a);
  const a = {
    torso: p.torso,
    head: p.head ?? p.torso,
    upper: p.upper,
    fore: p.fore,
    thigh: p.thigh,
    shin: p.shin,
    foot: p.foot ?? (front ? 180 : 90),
    upper2: p.upper2 ?? mirror(p.upper),
    fore2: p.fore2 ?? mirror(p.fore),
    thigh2: p.thigh2 ?? mirror(p.thigh),
    shin2: p.shin2 ?? mirror(p.shin),
    foot2: p.foot2 ?? mirror(p.foot ?? (front ? 180 : 90)),
  };
  // Across the body (towards the near side) in front view; nothing in side view.
  const across = front ? dir(a.torso + 90) : ([0, 0] as Pt);

  let hip: Pt;
  if (p.root === 'hip') hip = p.at;
  else if (p.root === 'neck') hip = sub(p.at, LEN.torso, a.torso);
  else if (p.root === 'ankle') {
    const ankle: Pt = front ? [p.at[0] + HIP_W, p.at[1]] : p.at;
    const hipN = sub(sub(ankle, LEN.shin, a.shin), LEN.thigh, a.thigh);
    hip = shift(hipN, across, -HIP_W);
  } else {
    const shoulder = sub(sub(p.at, LEN.fore, a.fore), LEN.upper, a.upper);
    hip = sub(shift(shoulder, across, -SH_W), LEN.torso, a.torso);
  }

  const neck = add(hip, LEN.torso, a.torso);
  const up = p.shrug ?? 0;
  const shoulder = shift([neck[0], neck[1] - up], across, SH_W);
  const shoulder2 = shift([neck[0], neck[1] - up], across, -SH_W);
  const elbow = add(shoulder, LEN.upper, a.upper);
  const elbow2 = add(shoulder2, LEN.upper, a.upper2);
  const hipN = shift(hip, across, HIP_W);
  const hipF = shift(hip, across, -HIP_W);
  const knee = add(hipN, LEN.thigh, a.thigh);
  const knee2 = add(hipF, LEN.thigh, a.thigh2);
  const ankle = add(knee, LEN.shin, a.shin);
  const ankle2 = add(knee2, LEN.shin, a.shin2);
  return {
    hip,
    neck,
    head: add(neck, LEN.head, a.head),
    shoulder,
    elbow,
    wrist: add(elbow, LEN.fore, a.fore),
    shoulder2,
    elbow2,
    wrist2: add(elbow2, LEN.fore, a.fore2),
    hipN,
    knee,
    ankle,
    toe: add(ankle, LEN.foot, a.foot),
    hipF,
    knee2,
    ankle2,
    toe2: add(ankle2, LEN.foot, a.foot2),
  };
}

const ANGLES = ['torso', 'head', 'upper', 'fore', 'thigh', 'shin', 'foot', 'upper2', 'fore2', 'thigh2', 'shin2', 'foot2'] as const;

/** The pose a share `t` of the way from a to b; each angle turns the short way round. */
export function blend(a: Pose, b: Pose, t: number): Pose {
  const out: Pose = { ...a, at: [a.at[0] + (b.at[0] - a.at[0]) * t, a.at[1] + (b.at[1] - a.at[1]) * t] };
  for (const k of ANGLES) {
    const x = a[k];
    const y = b[k];
    if (x == null && y == null) continue;
    const from = x ?? y!;
    const to = y ?? x!;
    const d = ((((to - from) % 360) + 540) % 360) - 180;
    out[k] = (from + d * t + 360) % 360;
  }
  if (a.shrug != null || b.shrug != null) out.shrug = (a.shrug ?? 0) + ((b.shrug ?? 0) - (a.shrug ?? 0)) * t;
  return out;
}

/** Slow at both ends, like a controlled rep. */
export const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;
