/* eslint-disable react/no-unknown-property -- three.js elements (lights, meshes) take three's props, not the DOM's */
// An exercise demonstrated in 3D: the rigged body looping through the move's keyframes, with the kit
// (bar, dumbbells, bench, cable) following the hands. Matte chalk on the board. Still on the key
// position when the phone asks for less motion.
import '@/components/body3d/polyfill'; // before anything that loads three (see polyfill.ts)
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import {
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Object3D,
} from 'three';

import { Canvas } from '@/components/body3d/canvas';
import { tintMuscles } from '@/components/rig/muscle-tint';
import { makeRig, type RigSex } from '@/components/rig/rig-model';
import { applyPose, blendPose, type RigPose } from '@/components/rig/rig-pose';
import type { Kit, RigMove } from '@/data/rig/types';
import { ease, type V3 } from '@/lib/rig-ik';
import { colors } from '@/theme/tokens';

const HOLD = 0.25; // seconds paused at each end of the rep

/** The pose at time `t` (seconds): there and back, easing in and out, pausing at each end. */
function poseAt(move: RigMove, t: number): RigPose {
  const n = move.frames.length;
  if (n === 1) return move.frames[0];
  const seg = move.pace ?? 1.4;
  const order = n === 2 ? [0, 1, 0] : [...move.frames.keys(), 0];
  const steps = order.length - 1;
  const cycle = steps * (seg + HOLD);
  const local = t % cycle;
  const i = Math.floor(local / (seg + HOLD));
  const u = Math.min(1, (local - i * (seg + HOLD)) / seg);
  return blendPose(move.frames[order[i]], move.frames[order[i + 1]], ease(u));
}

const kitMaterial = new MeshStandardMaterial({ color: colors.chalkDim, roughness: 0.9, metalness: 0.1 });
const padMaterial = new MeshStandardMaterial({ color: colors.frame, roughness: 1, metalness: 0 });
const plateMaterial = new MeshStandardMaterial({ color: '#3B4B43', roughness: 0.85, metalness: 0.1 });
const UP = new Vector3(0, 1, 0);

/** Puts a unit-height cylinder (along y) between two points. */
function span(obj: Object3D, a: Vector3, b: Vector3) {
  const d = b.clone().sub(a);
  obj.position.copy(a).add(b).multiplyScalar(0.5);
  obj.quaternion.copy(new Quaternion().setFromUnitVectors(UP, d.clone().normalize()));
  obj.scale.set(1, d.length(), 1);
}

const vec = (v: V3) => new Vector3(v[0], v[1], v[2]);

/** The kit as three.js objects, and how to move the parts that follow the hands. */
function buildKit(kit: Kit[]) {
  const group = new Group();
  const follow: ((p: RigPose) => void)[] = [];
  for (const k of kit) {
    if (k.k === 'box') {
      const m = new Mesh(new BoxGeometry(k.size[0], k.size[1], k.size[2]), padMaterial);
      m.position.copy(vec(k.at));
      if (k.tilt) m.rotation.x = (-k.tilt * Math.PI) / 180;
      group.add(m);
    } else if (k.k === 'post') {
      const m = new Mesh(new CylinderGeometry(0.03, 0.03, 1, 12), kitMaterial);
      span(m, vec(k.from), vec(k.to));
      group.add(m);
    } else if (k.k === 'barbell' || k.k === 'handle') {
      const length = k.k === 'barbell' ? (k.length ?? 2.2) : k.width;
      const plateR = k.k === 'barbell' ? (k.plateR ?? 0.225) : 0;
      const at = length / 2 - 0.32;
      const shaft = new Mesh(new CylinderGeometry(0.014, 0.014, 1, 12), kitMaterial);
      const plates =
        k.k === 'barbell' && k.plates
          ? [-at, at].map(() => new Mesh(new CylinderGeometry(plateR, plateR, 1, 32), plateMaterial))
          : [];
      group.add(shaft, ...plates);
      follow.push((p) => {
        const l = vec(p.l.grip);
        const r = vec(p.r.grip);
        const mid = l.clone().add(r).multiplyScalar(0.5);
        const along = l.clone().sub(r).normalize();
        span(shaft, mid.clone().addScaledVector(along, -length / 2), mid.clone().addScaledVector(along, length / 2));
        [-at, at].forEach((x, i) => {
          if (!plates[i]) return;
          const c = mid.clone().addScaledVector(along, x);
          span(plates[i], c.clone().addScaledVector(along, -0.03), c.clone().addScaledVector(along, 0.03));
        });
      });
    } else if (k.k === 'dumbbells' || k.k === 'grips') {
      const sides = k.sides ?? (['l', 'r'] as const);
      const bells = sides.map(() => {
        const g = new Group();
        const handle = new Mesh(new CylinderGeometry(0.016, 0.016, 0.14, 10), kitMaterial);
        const ends = (k.k === 'grips' ? [] : [-0.09, 0.09]).map((y) => {
          const e = new Mesh(new CylinderGeometry(0.06, 0.06, 0.05, 20), plateMaterial);
          e.position.y = y;
          return e;
        });
        g.add(handle, ...ends);
        group.add(g);
        return g;
      });
      follow.push((p) => {
        sides.forEach((side, i) => {
          const h = p[side];
          // The handle runs across the palm, at right angles to the fingers.
          const across = vec(h.dir).cross(vec(h.palm)).normalize();
          bells[i].position.copy(vec(h.grip));
          bells[i].quaternion.copy(new Quaternion().setFromUnitVectors(UP, across));
        });
      });
    } else if (k.k === 'kettlebell') {
      const bell = new Group();
      const body = new Mesh(new SphereGeometry(0.1, 20, 16), plateMaterial);
      body.position.y = -0.13;
      const handle = new Mesh(new TorusGeometry(0.06, 0.012, 8, 20, Math.PI), kitMaterial);
      bell.add(body, handle);
      group.add(bell);
      follow.push((p) => {
        const at = k.side === 'both' ? vec(p.l.grip).add(vec(p.r.grip)).multiplyScalar(0.5) : vec(p[k.side].grip);
        bell.position.copy(at);
        // The bell hangs from the handle, along the forearm's line.
        const hang = k.hang
          ? vec(k.hang)
          : k.side === 'both'
            ? vec(p.l.dir).add(vec(p.r.dir)).normalize()
            : vec(p[k.side].dir);
        bell.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), hang));
      });
    } else if (k.k === 'ball' || k.k === 'sandbag' || k.k === 'wheel') {
      const mesh =
        k.k === 'ball'
          ? new Mesh(new SphereGeometry(k.r ?? 0.17, 24, 18), plateMaterial)
          : k.k === 'sandbag'
            ? new Mesh(new CapsuleGeometry(0.13, 0.42, 6, 14), padMaterial)
            : new Mesh(new CylinderGeometry(0.1, 0.1, 0.07, 28), plateMaterial);
      group.add(mesh);
      follow.push((p) => {
        const l = vec(p.l.grip);
        const r = vec(p.r.grip);
        const mid = l.clone().add(r).multiplyScalar(0.5);
        const along = l.clone().sub(r).normalize();
        if (k.k === 'ball') {
          // Held between the palms: the ball's centre sits between the hands.
          mesh.position.copy(mid);
        } else if (k.k === 'wheel') {
          mesh.position.copy(mid).add(new Vector3(0, -0.04, 0));
          mesh.quaternion.copy(new Quaternion().setFromUnitVectors(UP, along));
        } else {
          const on = (k as { on: string }).on;
          mesh.position.copy(mid).add(on === 'shoulders' ? new Vector3(0, -0.02, 0) : new Vector3(0, -0.06, 0));
          mesh.quaternion.copy(new Quaternion().setFromUnitVectors(UP, along));
        }
      });
    } else if (k.k === 'landmine') {
      const shaft = new Mesh(new CylinderGeometry(0.014, 0.014, 1, 12), kitMaterial);
      const plate = new Mesh(new CylinderGeometry(0.17, 0.17, 0.05, 28), plateMaterial);
      group.add(shaft, plate);
      follow.push((p) => {
        const hands = vec(p.l.grip).add(vec(p.r.grip)).multiplyScalar(0.5);
        const pivot = vec(k.pivot);
        const along = hands.clone().sub(pivot).normalize();
        const end = hands.clone().addScaledVector(along, 0.3);
        span(shaft, pivot, end);
        plate.position.copy(hands.clone().addScaledVector(along, 0.1));
        plate.quaternion.copy(new Quaternion().setFromUnitVectors(UP, along));
      });
    } else if (k.k === 'trapbar') {
      const parts = [0, 1, 2, 3].map(() => new Mesh(new CylinderGeometry(0.014, 0.014, 1, 10), kitMaterial));
      const plates = [0, 1].map(() => new Mesh(new CylinderGeometry(0.225, 0.225, 0.06, 32), plateMaterial));
      group.add(...parts, ...plates);
      follow.push((p) => {
        const l = vec(p.l.grip);
        const r = vec(p.r.grip);
        const f = new Vector3(0, 0, 0.28);
        // Two handles in the hands, joined front and back around the lifter.
        span(parts[0], l.clone().sub(f), l.clone().add(f));
        span(parts[1], r.clone().sub(f), r.clone().add(f));
        span(parts[2], l.clone().add(f), r.clone().add(f));
        span(parts[3], l.clone().sub(f), r.clone().sub(f));
        const along = l.clone().sub(r).normalize();
        plates[0].position.copy(l.clone().addScaledVector(along, 0.35));
        plates[1].position.copy(r.clone().addScaledVector(along, -0.35));
        plates.forEach((pl) => pl.quaternion.copy(new Quaternion().setFromUnitVectors(UP, along)));
      });
    } else if (k.k === 'ropes' || k.k === 'jumprope') {
      const SEGMENTS = 10;
      const ropes = (k.k === 'ropes' ? [0, 1] : [0]).map(() =>
        Array.from(
          { length: SEGMENTS },
          () =>
            new Mesh(
              new CylinderGeometry(k.k === 'ropes' ? 0.02 : 0.006, k.k === 'ropes' ? 0.02 : 0.006, 1, 6),
              padMaterial,
            ),
        ),
      );
      ropes.forEach((segs) => group.add(...segs));
      follow.push((p) => {
        // A gentle curve: from the start, sagging (or swinging) through a middle point, to the end.
        const curve = (a: Vector3, mid: Vector3, b: Vector3, segs: Mesh[]) => {
          const at = (t: number) =>
            a
              .clone()
              .multiplyScalar((1 - t) * (1 - t))
              .add(mid.clone().multiplyScalar(2 * t * (1 - t)))
              .add(b.clone().multiplyScalar(t * t));
          segs.forEach((m, i) => span(m, at(i / SEGMENTS), at((i + 1) / SEGMENTS)));
        };
        if (k.k === 'ropes') {
          (['l', 'r'] as const).forEach((side, i) => {
            const a = vec(p[side].grip);
            const b = vec(k.anchor).add(new Vector3(side === 'l' ? 0.15 : -0.15, 0, 0));
            const mid = a.clone().add(b).multiplyScalar(0.5);
            mid.y = 0.02;
            curve(a, mid, b, ropes[i]);
          });
        } else {
          const a = vec(p.l.grip);
          const b = vec(p.r.grip);
          const mid = a.clone().add(b).multiplyScalar(0.5);
          // The curve passes halfway between the hands and this point: just under the feet.
          mid.y = -a.y - 0.02;
          mid.z -= 0.05;
          curve(a, mid, b, ropes[0]);
        }
      });
    } else if (k.k === 'cable') {
      const line = new Mesh(new CylinderGeometry(0.005, 0.005, 1, 6), kitMaterial);
      group.add(line);
      follow.push((p) => {
        const from =
          k.from === 'handle'
            ? vec(p.l.grip).add(vec(p.r.grip)).multiplyScalar(0.5)
            : k.from === 'ankle_l' || k.from === 'ankle_r'
              ? vec(p.feet[k.from === 'ankle_l' ? 'l' : 'r'].ankle)
              : vec(p[k.from].grip);
        span(line, from, vec(k.to));
      });
    } else if (k.k === 'goblet') {
      const bell = new Group();
      const handle = new Mesh(new CylinderGeometry(0.016, 0.016, 0.16, 10), kitMaterial);
      handle.position.y = -0.1;
      const top = new Mesh(new CylinderGeometry(0.075, 0.075, 0.05, 22), plateMaterial);
      top.position.y = -0.005;
      const bottom = new Mesh(new CylinderGeometry(0.075, 0.075, 0.05, 22), plateMaterial);
      bottom.position.y = -0.2;
      bell.add(handle, top, bottom);
      group.add(bell);
      follow.push((p) => {
        // Upright, its top end in both palms; or (pullovers) hanging on along the arms.
        bell.position.copy(vec(p.l.grip).add(vec(p.r.grip)).multiplyScalar(0.5));
        if (k.along) {
          const along = vec(p.l.dir).add(vec(p.r.dir)).normalize();
          bell.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), along));
        }
      });
    } else if (k.k === 'footPlate') {
      const plate = new Mesh(new BoxGeometry(0.75, 0.03, 0.55), kitMaterial);
      group.add(plate);
      const n = vec(k.normal).normalize();
      plate.quaternion.copy(new Quaternion().setFromUnitVectors(UP, n));
      follow.push((p) => {
        const mid = vec(p.feet.l.ankle).add(vec(p.feet.r.ankle)).multiplyScalar(0.5);
        // The soles sit about an ankle's height from the joint, along the plate's normal.
        plate.position.copy(mid.addScaledVector(n, -0.1));
      });
    } else if (k.k === 'shinPad') {
      const pad = new Mesh(new CylinderGeometry(0.055, 0.055, 1, 18), padMaterial);
      group.add(pad);
      follow.push((p) => {
        const l = vec(p.feet.l.ankle);
        const r = vec(p.feet.r.ankle);
        // Just above the ankles, on the front of the shins (extension) or behind them (curl).
        const shin = vec(p.feet.l.knee ?? [0, 0, 1]);
        const off = new Vector3(0, 0.08, 0).addScaledVector(shin.normalize(), k.behind ? -0.07 : 0.07);
        const across = l.clone().sub(r).normalize();
        const mid = l.clone().add(r).multiplyScalar(0.5).add(off);
        span(pad, mid.clone().addScaledVector(across, -0.24), mid.clone().addScaledVector(across, 0.24));
      });
    }
  }
  return { group, follow };
}

export type Muscles = { primary: string[]; secondary: string[] };

function Figure({ move, sex, still, muscles }: { move: RigMove; sex: RigSex; still: boolean; muscles?: Muscles }) {
  const rig = useMemo(() => makeRig(sex), [sex]);
  useEffect(() => {
    if (muscles) tintMuscles(rig.mesh, muscles.primary, muscles.secondary);
  }, [rig, muscles]);
  const kit = useMemo(() => buildKit(move.kit), [move]);
  const camera = useThree((s) => s.camera);
  const started = useRef(0);

  useEffect(() => {
    camera.position.set(move.camera.at[0], move.camera.at[1], move.camera.at[2]);
    camera.lookAt(move.camera.look[0], move.camera.look[1], move.camera.look[2]);
    started.current = Date.now();
  }, [camera, move]);

  useFrame(() => {
    const pose = still ? move.frames[move.still] : poseAt(move, (Date.now() - started.current) / 1000);
    applyPose(rig, pose);
    kit.follow.forEach((f) => f(pose));
  });

  return (
    <>
      <hemisphereLight args={[colors.chalk, colors.board, 0.9]} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.6} />
      <directionalLight position={[-3, 2, -2]} intensity={0.5} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[1.6, 48]} />
        <meshStandardMaterial color={colors.boxLine} roughness={1} />
      </mesh>
      <primitive object={rig.mesh} />
      <primitive object={kit.group} />
    </>
  );
}

/**
 * The 3D demonstration of one exercise. `muscles` tints the worked muscles; `frozen` shows only the still
 * frame (thumbnails); `capture` keeps the drawn image readable so it can be saved as a picture.
 */
export function ExerciseScene({
  move,
  sex = 'male',
  height = 300,
  muscles,
  frozen = false,
  capture = false,
}: {
  move: RigMove;
  sex?: RigSex;
  height?: number;
  muscles?: Muscles;
  frozen?: boolean;
  capture?: boolean;
}) {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);
  return (
    <View style={{ height }}>
      <Canvas
        camera={{ fov: 32, near: 0.05, far: 30 }}
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: capture }}>
        <Figure move={move} sex={sex} still={frozen || reduceMotion} muscles={muscles} />
      </Canvas>
    </View>
  );
}
