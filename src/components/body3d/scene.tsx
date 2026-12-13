'use no memo';
/* eslint-disable react-hooks/immutability, react/no-unknown-property --
   3D scenes animate by changing three.js objects every frame (useFrame), which these
   React rules don't model; the props below are three.js properties, not DOM ones. */
// The 3D scene shared by the phone and web versions: the base figure, the muscles with a
// fibre texture (red in Anatomy view, coloured by load in Load view), gentle animation
// toward the chosen view, and taps on muscles.
import './polyfill';

import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, type MutableRefObject } from 'react';
import { DataTexture, RepeatWrapping, RGBAFormat, type Group, type Texture } from 'three';

import { ANATOMY_RED, FACING_ROT, focusOf, LOAD_COLORS, loadColor, MUSCLE_SHAPES, rotateY, type Vec3 } from './model';

export type SceneControl = {
  /** Body turn set by dragging (radians). */
  dragRot: number;
  dragging: boolean;
};

export type BodyView = 'load' | 'anatomy';

const BASE = LOAD_COLORS.base;

/** Muscle-fibre texture: fine lengthwise stripes with a little irregularity, drawn in code. */
function fibreTexture(): Texture {
  const w = 128;
  const h = 64;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const wobble = Math.sin(y * 0.35 + x * 0.05) * 0.4;
      const stripe = 0.5 + 0.5 * Math.sin((u * 40 + wobble) * Math.PI * 2);
      const grain = Math.abs((x * 73856093) ^ (y * 19349663)) % 17;
      const v = Math.min(255, Math.round(255 * (0.72 + 0.22 * stripe + grain * 0.004)));
      const i = (y * w + x) * 4;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  const t = new DataTexture(data, w, h, RGBAFormat);
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

// In Anatomy view the body underneath is a deep muscle red, so gaps read as muscle too.
const ANATOMY_BASE = '#5C1F1C';

function Part({
  pos,
  scale = [1, 1, 1],
  rotZ = 0,
  color = BASE,
  children,
}: {
  pos: Vec3;
  scale?: Vec3;
  rotZ?: number;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <mesh position={pos} scale={scale} rotation={[0, 0, rotZ]}>
      {children}
      <meshStandardMaterial color={color} roughness={0.85} metalness={0.05} />
    </mesh>
  );
}

function BaseFigure({ view }: { view: BodyView }) {
  const c = view === 'anatomy' ? ANATOMY_BASE : BASE;
  return (
    <group>
      <Part color={c} pos={[0, 1.66, 0]}>
        <sphereGeometry args={[0.11, 32, 24]} />
      </Part>
      <Part color={c} pos={[0, 1.54, 0]}>
        <cylinderGeometry args={[0.05, 0.055, 0.1, 20]} />
      </Part>
      <Part color={c} pos={[0, 1.22, 0]} scale={[1.25, 1, 0.72]}>
        <capsuleGeometry args={[0.17, 0.36, 12, 24]} />
      </Part>
      <Part color={c} pos={[0, 0.93, 0]} scale={[1.15, 0.8, 0.8]}>
        <sphereGeometry args={[0.16, 32, 24]} />
      </Part>
      {[1, -1].map((s) => (
        <group key={s}>
          <Part color={c} pos={[0.31 * s, 1.24, 0]} rotZ={0.15 * s}>
            <capsuleGeometry args={[0.05, 0.24, 8, 16]} />
          </Part>
          <Part color={c} pos={[0.36 * s, 0.96, 0]} rotZ={0.08 * s}>
            <capsuleGeometry args={[0.042, 0.24, 8, 16]} />
          </Part>
          <Part color={c} pos={[0.385 * s, 0.78, 0]}>
            <sphereGeometry args={[0.045, 16, 12]} />
          </Part>
          <Part color={c} pos={[0.1 * s, 0.62, 0]}>
            <capsuleGeometry args={[0.075, 0.36, 8, 16]} />
          </Part>
          <Part color={c} pos={[0.1 * s, 0.24, 0]}>
            <capsuleGeometry args={[0.055, 0.34, 8, 16]} />
          </Part>
          <Part color={c} pos={[0.1 * s, 0.03, 0.04]}>
            <boxGeometry args={[0.08, 0.05, 0.18]} />
          </Part>
        </group>
      ))}
    </group>
  );
}

export function BodyScene({
  load,
  selected,
  onSelect,
  control,
  view,
}: {
  load: Record<string, number>;
  selected: string | null;
  onSelect: (id: string) => void;
  control: MutableRefObject<SceneControl>;
  view: BodyView;
}) {
  const body = useRef<Group>(null);
  const { camera } = useThree();
  const shape = MUSCLE_SHAPES.find((m) => m.id === selected) ?? null;
  const lastSelected = useRef<string | null>(null);
  const fibres = useMemo(() => fibreTexture(), []);

  useFrame((_, dt) => {
    const g = body.current;
    if (!g) return;
    const ctl = control.current;
    const k = Math.min(1, dt * 5);

    // A new muscle was chosen: turn the body to face it (dragging afterwards takes over).
    if (shape && lastSelected.current !== shape.id) {
      ctl.dragRot = FACING_ROT[shape.facing];
      lastSelected.current = shape.id;
    }
    if (!shape) lastSelected.current = null;
    g.rotation.y += (ctl.dragRot - g.rotation.y) * (ctl.dragging ? 1 : k);

    // Camera: close up on the chosen muscle (closer for small ones), or the whole body.
    let target: Vec3 = [0, 0.95, 0];
    let eye: Vec3 = [0, 0.98, 2.75];
    if (shape) {
      const f = focusOf(shape);
      const p = rotateY(f.pos, g.rotation.y);
      target = [p[0], p[1], 0];
      eye = [p[0] * 1.1, p[1] + 0.04, f.distance];
    }
    camera.position.x += (eye[0] - camera.position.x) * k;
    camera.position.y += (eye[1] - camera.position.y) * k;
    camera.position.z += (eye[2] - camera.position.z) * k;
    camera.lookAt(target[0], target[1], target[2]);
  });

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[2, 3, 4]} intensity={1.8} />
      <directionalLight position={[-3, 2, -3]} intensity={0.7} />
      <group ref={body}>
        <BaseFigure view={view} />
        {MUSCLE_SHAPES.flatMap((m) => {
          const isSel = m.id === selected;
          const color = view === 'anatomy' ? ANATOMY_RED : loadColor(load[m.id]);
          return (m.pair ? [1, -1] : [1]).flatMap((side) =>
            m.pieces.map((p, i) => {
              const grow = isSel ? 1.08 : 1;
              const rot = p.rot ?? [0, 0, 0];
              return (
                <mesh
                  key={`${m.id}-${side}-${i}`}
                  position={[p.pos[0] * side, p.pos[1], p.pos[2]]}
                  scale={[p.scale[0] * grow, p.scale[1] * grow, p.scale[2] * grow]}
                  rotation={[rot[0], rot[1] * side, rot[2] * side]}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(m.id);
                  }}>
                  <sphereGeometry args={[1, 32, 24]} />
                  <meshStandardMaterial
                    color={color}
                    map={fibres}
                    bumpMap={fibres}
                    bumpScale={0.6}
                    emissive={color}
                    emissiveIntensity={isSel ? 0.55 : view === 'anatomy' ? 0.05 : 0.12}
                    roughness={0.5}
                    metalness={0.05}
                  />
                </mesh>
              );
            }),
          );
        })}
      </group>
    </>
  );
}
