// The maths of the 3D exercise figures: a two-bone IK solver (shoulder → elbow → hand, hip → knee →
// ankle) and turning a bone so its axis and its "pole" (the way its joint points) end up where a pose
// asks. World space throughout: metres, y up, the figure faces +z. Pure, so `npm test` runs it.

export type V3 = [number, number, number];
/** A quaternion as [x, y, z, w]. */
export type Q = [number, number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: V3) => Math.sqrt(dot(a, a));
export const norm = (a: V3): V3 => {
  const l = len(a);
  return l > 1e-9 ? scale(a, 1 / l) : [0, 0, 0];
};
export const lerp3 = (a: V3, b: V3, t: number): V3 => add(a, scale(sub(b, a), t));

/** The part of `v` at right angles to unit vector `axis`, made unit length (or a fallback). */
function perpendicular(v: V3, axis: V3): V3 {
  const p = sub(v, scale(axis, dot(v, axis)));
  if (len(p) > 1e-6) return norm(p);
  // v lies along the axis: any right angle will do.
  const any: V3 = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return norm(sub(any, scale(axis, dot(any, axis))));
}

/**
 * Where the middle joint (elbow or knee) and the end (hand or ankle) go so the end reaches `target`,
 * bending towards `pole`. A target out of reach straightens the limb towards it; one too close is
 * pushed to the nearest reachable point.
 */
export function twoBoneIK(root: V3, target: V3, l1: number, l2: number, pole: V3): { mid: V3; end: V3 } {
  const toTarget = sub(target, root);
  const dir = norm(toTarget);
  const d = Math.min(Math.max(len(toTarget), Math.abs(l1 - l2) + 1e-6), l1 + l2);
  const end = add(root, scale(dir, d));
  // Law of cosines: how far along and how far out from the root-end line the middle joint sits.
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const bend = perpendicular(pole, dir);
  return { mid: add(add(root, scale(dir, along)), scale(bend, out)), end };
}

/** A rotation matrix's quaternion (columns x, y, z). */
function quatFromBasis(x: V3, y: V3, z: V3): Q {
  const [m00, m10, m20] = x;
  const [m01, m11, m21] = y;
  const [m02, m12, m22] = z;
  const tr = m00 + m11 + m22;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s];
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}

/** The frame a bone's axis and pole make (pole made perpendicular), as a quaternion. */
function frameQuat(axis: V3, pole: V3): Q {
  const y = norm(axis);
  const z = perpendicular(pole, y);
  return quatFromBasis(cross(y, z), y, z);
}

export const mulQ = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const conjQ = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];

/** The world rotation that turns a bone from (axis, pole) to (toAxis, toPole). */
export function frameDelta(axis: V3, pole: V3, toAxis: V3, toPole: V3): Q {
  return mulQ(frameQuat(toAxis, toPole), conjQ(frameQuat(axis, pole)));
}

/** A rotation about a unit axis by an angle in degrees. */
export function axisAngle(axis: V3, deg: number): Q {
  const a = (deg * Math.PI) / 360;
  const s = Math.sin(a);
  const n = norm(axis);
  return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a)];
}

export function applyQuat(q: Q, v: V3): V3 {
  const p = mulQ(mulQ(q, [v[0], v[1], v[2], 0]), conjQ(q));
  return [p[0], p[1], p[2]];
}

/** Slow at both ends, like a controlled rep. */
export const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;
