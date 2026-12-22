// The rigged body as three.js objects: a SkinnedMesh on the baked 65-bone skeleton, plus what the pose
// solver needs to know about the rest pose (each bone's world position and rotation, the direction to
// its child, and the way its joint points).
import '@/components/body3d/polyfill'; // before anything that loads three (see polyfill.ts)
import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Uint32BufferAttribute,
  Vector3,
} from 'three';

import { BODY_RIG_FEMALE } from '@/components/rig/body-rig-female';
import { BODY_RIG_MALE } from '@/components/rig/body-rig-male';
import type { V3 } from '@/lib/rig-ik';
import { colors } from '@/theme/tokens';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function bytes(text: string): Uint8Array {
  const clean = text.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buf = 0;
  let bits = 0;
  let o = 0;
  for (let i = 0; i < clean.length; i++) {
    buf = (buf << 6) | B64.indexOf(clean[i]);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buf >> bits) & 0xff;
    }
  }
  return out;
}

/** The bones the solver moves, each with the child joint it points at and the way its joint faces. */
export const CHAIN: Record<string, { child: string | null; pole: V3 }> = {
  pelvis: { child: 'spine_01', pole: [0, 0, 1] },
  spine_01: { child: 'spine_02', pole: [0, 0, 1] },
  spine_02: { child: 'spine_03', pole: [0, 0, 1] },
  spine_03: { child: 'neck_01', pole: [0, 0, 1] },
  neck_01: { child: 'Head', pole: [0, 0, 1] },
  upperarm_l: { child: 'lowerarm_l', pole: [0, 0, -1] },
  lowerarm_l: { child: 'hand_l', pole: [0, 0, -1] },
  hand_l: { child: 'middle_01_l', pole: [0, -1, 0] },
  upperarm_r: { child: 'lowerarm_r', pole: [0, 0, -1] },
  lowerarm_r: { child: 'hand_r', pole: [0, 0, -1] },
  hand_r: { child: 'middle_01_r', pole: [0, -1, 0] },
  thigh_l: { child: 'calf_l', pole: [0, 0, 1] },
  calf_l: { child: 'foot_l', pole: [0, 0, 1] },
  foot_l: { child: 'ball_l', pole: [0, 1, 0] },
  thigh_r: { child: 'calf_r', pole: [0, 0, 1] },
  calf_r: { child: 'foot_r', pole: [0, 0, 1] },
  foot_r: { child: 'ball_r', pole: [0, 1, 0] },
};

export type Rig = {
  mesh: SkinnedMesh;
  root: Bone;
  bone: Map<string, Bone>;
  /** Rest pose, world space. */
  rest: Map<string, { pos: Vector3; rot: Quaternion; axis: V3; pole: V3 }>;
  /** Rest local transforms, to reset each frame. */
  local: Map<string, { pos: Vector3; rot: Quaternion }>;
  length: { upper: number; fore: number; thigh: number; shin: number; hand: number };
};

export type RigSex = 'male' | 'female';

const cache = new Map<RigSex, ReturnType<typeof readRig>>();
function readRig(sex: RigSex) {
  const d = sex === 'female' ? BODY_RIG_FEMALE : BODY_RIG_MALE;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(bytes(d.positions).buffer), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(bytes(d.normals).buffer), 3));
  g.setAttribute('skinIndex', new Uint16BufferAttribute(Uint16Array.from(bytes(d.joints)), 4));
  g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(bytes(d.weights)), 4, true));
  const raw = bytes(d.indices);
  g.setIndex(
    d.wide
      ? new Uint32BufferAttribute(new Uint32Array(raw.buffer), 1)
      : new Uint16BufferAttribute(new Uint16Array(raw.buffer), 1),
  );
  return { g, d, ibm: new Float32Array(bytes(d.inverseBind).buffer) };
}

/** A fresh, posable body (geometry is shared between bodies of the same sex). */
export function makeRig(sex: RigSex): Rig {
  if (!cache.has(sex)) cache.set(sex, readRig(sex));
  const { g, d, ibm } = cache.get(sex)!;
  const bones = d.bones.map((b) => {
    const bone = new Bone();
    bone.name = b.name;
    bone.position.set(b.t[0], b.t[1], b.t[2]);
    bone.quaternion.set(b.r[0], b.r[1], b.r[2], b.r[3]);
    bone.scale.set(b.s[0], b.s[1], b.s[2]);
    return bone;
  });
  let root = bones[0];
  d.bones.forEach((b, i) => (b.parent >= 0 ? bones[b.parent].add(bones[i]) : (root = bones[i])));
  const inverses = bones.map((_, i) => new Matrix4().fromArray(ibm, i * 16));
  const skeleton = new Skeleton(bones, inverses);

  // Matte chalk: no shine, so the shape reads from soft light alone.
  const material = new MeshStandardMaterial({ color: colors.chalkSoft, roughness: 0.95, metalness: 0 });
  const mesh = new SkinnedMesh(g, material);
  mesh.add(root);
  mesh.bind(skeleton);
  mesh.frustumCulled = false;
  mesh.updateMatrixWorld(true);

  const bone = new Map(bones.map((b) => [b.name, b]));
  const local = new Map(bones.map((b) => [b.name, { pos: b.position.clone(), rot: b.quaternion.clone() }]));
  const world = (n: string) => bone.get(n)!.getWorldPosition(new Vector3());
  const rest = new Map<string, { pos: Vector3; rot: Quaternion; axis: V3; pole: V3 }>();
  for (const [name, c] of Object.entries(CHAIN)) {
    const b = bone.get(name)!;
    const pos = world(name);
    const to = c.child ? world(c.child).sub(pos).normalize() : new Vector3(0, 1, 0);
    rest.set(name, { pos, rot: b.getWorldQuaternion(new Quaternion()), axis: [to.x, to.y, to.z], pole: c.pole });
  }
  const dist = (a: string, b: string) => world(a).distanceTo(world(b));
  return {
    mesh,
    root,
    bone,
    rest,
    local,
    length: {
      upper: dist('upperarm_l', 'lowerarm_l'),
      fore: dist('lowerarm_l', 'hand_l'),
      thigh: dist('thigh_l', 'calf_l'),
      shin: dist('calf_l', 'foot_l'),
      hand: dist('hand_l', 'middle_01_l'),
    },
  };
}
