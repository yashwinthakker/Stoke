'use no memo';
/* eslint-disable react-hooks/immutability, react/no-unknown-property --
   3D scenes animate by changing three.js objects every frame (useFrame), which these
   React rules don't model; the props below are three.js properties, not DOM ones. */
// The 3D scene shared by the phone and web versions: a translucent body lit at its edges,
// with the muscles lit on the skin itself, pixel by pixel, from a muscle mask baked by
// scripts/bake-body.py (colour by load, or all lit in Anatomy view; a darker seam between
// neighbouring muscles). A faint ring under the feet, gentle animation toward the chosen
// muscle or group, and taps on the skin pick the muscle under the finger.
import './polyfill';

import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, type MutableRefObject } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  NearestFilter,
  RedFormat,
  RGBAFormat,
  ShaderMaterial,
  UnsignedByteType,
  type Group,
} from 'three';

import { muscleDef } from '@/lib/muscles';

import {
  ANATOMY_GLOW,
  BODIES,
  FACING_ROT,
  focusOf,
  LOAD_COLORS,
  loadState,
  MUSCLE_SHAPES,
  rotateY,
  type BodySex,
  type LoadState,
  type MuscleShape,
  type Vec3,
} from './model';

export type SceneControl = {
  /** Body turn set by dragging (radians). */
  dragRot: number;
  dragging: boolean;
};

export type BodyView = 'load' | 'anatomy';

const RIM = '#DDE6DA'; // a quiet chalk edge
const FILL = '#5E7066';
const EMBER = '#F2E16B'; // the floor ring, in chalk yellow
// How strongly each state lights its muscles: fresh stays faint so loaded ones stand out.
const STRENGTH: Record<LoadState | 'anatomy', number> = { fresh: 0.3, working: 0.75, loaded: 1, anatomy: 0.55 };
const PULSE_SECONDS = 0.7;
const NOT_MUSCLE = 254;

/** Where to look for a whole group (chest, back...): the middle of its muscles on the side most of them face. */
function groupFocus(
  group: string,
  sex: BodySex,
): { facing: MuscleShape['facing']; pos: Vec3; distance: number } | null {
  const shapes = MUSCLE_SHAPES.filter((m) => muscleDef(m.id)?.group === group);
  if (!shapes.length) return null;
  const count = (f: MuscleShape['facing']) => shapes.filter((m) => m.facing === f).length;
  const facing = (['front', 'back', 'side'] as const).reduce((a, f) => (count(f) > count(a) ? f : a), 'front');
  const pts = shapes.filter((m) => m.facing === facing).map((m) => focusOf(m, sex).pos);
  const avg = (i: 0 | 1 | 2) => pts.reduce((a, p) => a + p[i], 0) / pts.length;
  const spread = Math.max(...pts.map((p) => Math.abs(p[1] - avg(1))));
  return { facing, pos: [0, avg(1), avg(2)], distance: Math.min(2.2, 1.35 + spread * 1.6) };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 to bytes, without relying on atob (not on every JS engine). */
function bytes(text: string): Uint8Array {
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const n =
      (B64.indexOf(text[i]) << 18) |
      (B64.indexOf(text[i + 1]) << 12) |
      ((B64.indexOf(text[i + 2]) & 63) << 6) |
      (B64.indexOf(text[i + 3]) & 63);
    if (o < out.length) out[o++] = (n >> 16) & 255;
    if (o < out.length) out[o++] = (n >> 8) & 255;
    if (o < out.length) out[o++] = n & 255;
  }
  return out;
}

/** The mask is stored as (value, run length) pairs. */
function unrle(data: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let o = 0;
  for (let i = 0; i + 1 < data.length; i += 2) {
    out.fill(data[i], o, o + data[i + 1]);
    o += data[i + 1];
  }
  return out;
}

function texture(
  data: Uint8Array,
  w: number,
  h: number,
  format: typeof RedFormat | typeof RGBAFormat,
  smooth: boolean,
) {
  const t = new DataTexture(data, w, h, format, UnsignedByteType);
  t.magFilter = smooth ? LinearFilter : NearestFilter;
  t.minFilter = smooth ? LinearFilter : NearestFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/** Everything one body needs: its mesh, its muscle mask, and a palette of one colour per piece. */
function bodyParts(sex: BodySex) {
  const b = BODIES[sex];
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(bytes(b.positions).buffer), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(bytes(b.normals).buffer), 3));
  g.setAttribute('uv', new BufferAttribute(new Uint16Array(bytes(b.uvs).buffer), 2, true));
  const raw = bytes(b.indices).buffer;
  g.setIndex(new BufferAttribute(b.index === 'Uint16Array' ? new Uint16Array(raw) : new Uint32Array(raw), 1));
  g.computeBoundingSphere();
  const mask = unrle(bytes(b.mask), b.maskSize * b.maskSize);
  const pieces = b.pieceMuscle.length;
  const palette = new Uint8Array(pieces * 4);
  return {
    geometry: g,
    mask,
    pieceMuscle: b.pieceMuscle,
    maskTex: texture(mask, b.maskSize, b.maskSize, RedFormat, false),
    glowTex: texture(bytes(b.glow), b.glowSize, b.glowSize, RedFormat, true),
    palette,
    paletteTex: texture(palette, pieces, 1, RGBAFormat, false),
    maskSize: b.maskSize,
  };
}

/** The body: bright at its edges, faint in the middle like light through glass, muscles lit on the skin. */
function skinMaterial(parts: ReturnType<typeof bodyParts>): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      rim: { value: new Color(RIM) },
      fill: { value: new Color(FILL) },
      maskTex: { value: parts.maskTex },
      glowTex: { value: parts.glowTex },
      paletteTex: { value: parts.paletteTex },
      pieces: { value: parts.pieceMuscle.length },
      texel: { value: 1 / parts.maskSize },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec2 vUv;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        vUv = uv;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 rim;
      uniform vec3 fill;
      uniform sampler2D maskTex;
      uniform sampler2D glowTex;
      uniform sampler2D paletteTex;
      uniform float pieces;
      uniform float texel;
      varying vec3 vNormal;
      varying vec3 vView;
      varying vec2 vUv;
      float pieceAt(vec2 at) { return floor(texture2D(maskTex, at).r * 255.0 + 0.5); }
      // Fine screen-space grain, so the body reads as chalk on the board rather than glass.
      float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 n = normalize(vNormal);
        float edge = pow(1.0 - max(dot(n, normalize(vView)), 0.0), 2.6);
        // Matte: soft light from above and in front, a quiet chalk edge, no shine.
        float lit = 0.3 + 0.7 * max(dot(n, normalize(vec3(-0.35, 0.65, 0.7))), 0.0);
        vec3 skin = fill * (0.18 + 0.32 * lit) + rim * edge * 0.35;
        float id = pieceAt(vUv);
        float k = 0.0;
        vec3 tone = vec3(0.0);
        if (id < ${NOT_MUSCLE - 0.5}) {
          vec4 p = texture2D(paletteTex, vec2((id + 0.5) / pieces, 0.5));
          tone = p.rgb;
          float glow = texture2D(glowTex, vUv).r * 255.0 / 253.0;
          // A darker line where this muscle meets another, or plain skin.
          float o = texel * 1.5;
          float seam = (pieceAt(vUv + vec2(o, 0.0)) != id || pieceAt(vUv - vec2(o, 0.0)) != id ||
                        pieceAt(vUv + vec2(0.0, o)) != id || pieceAt(vUv - vec2(0.0, o)) != id) ? 0.3 : 1.0;
          k = p.a * (0.35 + 0.65 * glow) * seam;
        }
        vec3 colour = skin * (1.0 - 0.6 * k) + tone * k * (0.55 + 0.45 * lit);
        colour *= 0.93 + 0.07 * grain(floor(gl_FragCoord.xy / 2.0));
        gl_FragColor = vec4(colour, min(1.0, 0.55 + 0.3 * edge + 0.45 * k));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
  });
}

export function BodyScene({
  load,
  selected,
  focusGroup = null,
  onSelect,
  control,
  view,
  sex = 'male',
  tint,
}: {
  load: Record<string, number>;
  selected: string | null;
  /** A whole muscle group to zoom to (from the group chips), when no single muscle is chosen. */
  focusGroup?: string | null;
  onSelect: (id: string) => void;
  control: MutableRefObject<SceneControl>;
  view: BodyView;
  sex?: BodySex;
  /** Overrides the load colours: each muscle's colour and strength (0 = unlit), e.g. an exercise's shares. */
  tint?: (id: string) => { color: string; strength: number };
}) {
  const body = useRef<Group>(null);
  const { camera } = useThree();
  const shape = MUSCLE_SHAPES.find((m) => m.id === selected) ?? null;
  const lastSelected = useRef<string | null>(null);
  const group = !shape && focusGroup ? groupFocus(focusGroup, sex) : null;
  const pulse = useRef<{ id: string | null; t: number }>({ id: null, t: 0 });

  const parts = useMemo(() => bodyParts(sex), [sex]);
  const skin = useMemo(() => skinMaterial(parts), [parts]);

  /** One colour and strength per piece, for this view and load; the chosen muscle brighter by `swell`. */
  const paint = (swell: number) => {
    const c = new Color();
    parts.pieceMuscle.forEach((id, i) => {
      const state = view === 'anatomy' ? 'anatomy' : loadState(load[id]);
      const own = tint?.(id);
      c.set(own ? own.color : state === 'anatomy' ? ANATOMY_GLOW : LOAD_COLORS[state]);
      let k = own ? own.strength : STRENGTH[state];
      if (id === selected) {
        c.lerp(new Color('#FFFFFF'), 0.25);
        k = Math.min(1, k + 0.3 + 0.3 * swell);
      }
      parts.palette.set([c.r * 255, c.g * 255, c.b * 255, k * 255].map(Math.round), i * 4);
    });
    parts.paletteTex.needsUpdate = true;
  };
  paint(0);

  useFrame((_, dt) => {
    const g = body.current;
    if (!g) return;
    const ctl = control.current;
    const k = Math.min(1, dt * 5);

    // A new muscle was chosen: turn the body to face it (dragging afterwards takes over).
    const focusKey = shape ? shape.id : group ? `group:${focusGroup}` : null;
    if (focusKey && lastSelected.current !== focusKey) {
      ctl.dragRot = FACING_ROT[shape ? shape.facing : group!.facing];
      lastSelected.current = focusKey;
    }
    if (!focusKey) lastSelected.current = null;
    g.rotation.y += (ctl.dragRot - g.rotation.y) * (ctl.dragging ? 1 : k);

    // The chosen muscle brightens once, then settles.
    if (pulse.current.id !== selected) pulse.current = { id: selected, t: 0 };
    if (selected && pulse.current.t < PULSE_SECONDS) {
      pulse.current.t += dt;
      paint(Math.sin(Math.PI * Math.min(1, pulse.current.t / PULSE_SECONDS)));
    }

    // Camera: close up on the chosen muscle (closer for small ones), a group, or the whole body.
    let target: Vec3 = [0, 0.95, 0];
    let eye: Vec3 = [0, 0.98, 2.75];
    if (shape) {
      const f = focusOf(shape, sex);
      const p = rotateY(f.pos, g.rotation.y);
      target = [p[0], p[1], 0];
      eye = [p[0] * 1.1, p[1] + 0.04, f.distance];
    } else if (group) {
      const p = rotateY(group.pos, g.rotation.y);
      target = [p[0], p[1], 0];
      eye = [p[0], p[1] + 0.04, group.distance];
    }
    camera.position.x += (eye[0] - camera.position.x) * k;
    camera.position.y += (eye[1] - camera.position.y) * k;
    camera.position.z += (eye[2] - camera.position.z) * k;
    camera.lookAt(target[0], target[1], target[2]);
  });

  return (
    <>
      <group ref={body}>
        {/* Depth first, so the glow only shows the near side of the body. */}
        <mesh geometry={parts.geometry} renderOrder={0}>
          <meshBasicMaterial colorWrite={false} />
        </mesh>
        <mesh
          geometry={parts.geometry}
          material={skin}
          renderOrder={1}
          onClick={(e) => {
            // The muscle under the finger, read from the same mask the shader lights.
            if (!e.uv) return;
            const n = parts.maskSize;
            const x = Math.min(n - 1, Math.max(0, Math.floor(e.uv.x * n)));
            const y = Math.min(n - 1, Math.max(0, Math.floor(e.uv.y * n)));
            const piece = parts.mask[y * n + x];
            if (piece >= NOT_MUSCLE) return;
            e.stopPropagation();
            onSelect(parts.pieceMuscle[piece]);
          }}
        />
      </group>
      {/* A faint ember ring on the floor. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} renderOrder={1}>
        <ringGeometry args={[0.3, 0.36, 72]} />
        <meshBasicMaterial color={EMBER} transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} renderOrder={1}>
        <circleGeometry args={[0.3, 72]} />
        <meshBasicMaterial color={EMBER} transparent opacity={0.05} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </>
  );
}
