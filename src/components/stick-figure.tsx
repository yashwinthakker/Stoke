// A chalk stick figure doing an exercise, looping through its keyframes (src/data/exercise-moves.ts).
// The far arm and leg are drawn fainter so the movement reads in side view. Worked body parts can
// be tinted (Train's load colours). Still when the phone asks for less motion, and for thumbnails.
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import type { At, Move } from '@/data/exercise-moves';
import { blend, ease, solve, type Joints, type Pt } from '@/lib/stick-rig';
import { colors } from '@/theme/tokens';

export type Tint = { legs?: string; torso?: string; arms?: string };

const SEGMENT_MS = 1100;
const TICK_MS = 33;

function useReduceMotion(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  return still;
}

/** Joints at a point in the loop: frame i blending into the next. */
function jointsAt(move: Move, phase: number): Joints {
  const n = move.frames.length;
  if (n === 1) return solve(move.frames[0]);
  const order = n === 2 ? [0, 1, 0] : [...move.frames.keys(), 0];
  const seg = Math.floor(phase) % (order.length - 1);
  const u = ease(phase - Math.floor(phase));
  const a = move.frames[order[seg]];
  const b = move.frames[order[seg + 1]];
  if (a.root === b.root && a.view === b.view) return solve(blend(a, b, u));
  // Different anchors (a burpee): move the joints themselves.
  const ja = solve(a);
  const jb = solve(b);
  const out = {} as Joints;
  for (const k of Object.keys(ja) as (keyof Joints)[]) {
    out[k] = [ja[k][0] + (jb[k][0] - ja[k][0]) * u, ja[k][1] + (jb[k][1] - ja[k][1]) * u];
  }
  return out;
}

/** A cable: a line from a fixed anchor to a joint. */
function isCable(p: Move['props'][number]): boolean {
  return p.k === 'line' && (typeof p.from[0] === 'number') !== (typeof p.to[0] === 'number');
}

/** A cable tower or wall: a fixed line running most of the canvas height. */
function isTower(p: Move['props'][number]): boolean {
  return (
    p.k === 'line' &&
    typeof p.from[0] === 'number' &&
    typeof p.to[0] === 'number' &&
    Math.abs((p.from as Pt)[1] - (p.to as Pt)[1]) > 60
  );
}

/** A 4:3 view box around everything the move draws (all its keyframes), resting on the floor. */
function fitBox(move: Move, props: Move['props']): string {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const f of move.frames) {
    const j = solve(f);
    for (const k of Object.keys(j) as (keyof Joints)[]) {
      xs.push(j[k][0]);
      ys.push(j[k][1]);
    }
    for (const p of props) {
      const pts: At[] = p.k === 'line' ? [p.from, p.to] : p.k === 'rect' ? [[p.x, p.y], [p.x + p.w, p.y]] : [p.at];
      for (const at of pts) {
        const q = point(at, j);
        xs.push(q[0]);
        ys.push(q[1]);
      }
    }
  }
  const bottom = 116;
  let top = Math.min(...ys) - 9;
  let left = Math.min(...xs) - 8;
  let width = Math.max(...xs) + 8 - left;
  let height = bottom - top;
  if (width / height < 4 / 3) {
    const w = (height * 4) / 3;
    left -= (w - width) / 2;
    width = w;
  } else {
    height = (width * 3) / 4;
    top = bottom - height;
  }
  return `${left.toFixed(1)} ${top.toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}`;
}

function point(at: At, j: Joints): Pt {
  if (typeof at === 'string') return j[at];
  if (typeof at[0] === 'number') return at as Pt;
  const [name, d] = at as [keyof Joints, Pt];
  return [j[name][0] + d[0], j[name][1] + d[1]];
}

export function StickFigure({
  move,
  size = 160,
  animate = true,
  tint = {},
  thumb = false,
}: {
  move: Move;
  size?: number;
  animate?: boolean;
  tint?: Tint;
  /** A 64 × 48 list thumbnail: still, framed to the figure, on the same ground line as the others. */
  thumb?: boolean;
}) {
  const reduce = useReduceMotion();
  const moving = animate && !thumb && !reduce && move.frames.length > 1;
  // Small figures skip tall cable towers, which would only shrink the person.
  // Thumbnails also drop cables (a fixed anchor tied to a hand), which only widen the frame.
  const props =
    thumb || size < 120 ? move.props.filter((p) => !isTower(p) && !(thumb && isCable(p))) : move.props;
  const [phase, setPhase] = useState(0);
  const segments = move.frames.length === 2 ? 2 : move.frames.length;
  useEffect(() => {
    if (!moving) return;
    const started = Date.now();
    const id = setInterval(() => setPhase(((Date.now() - started) / SEGMENT_MS) % segments), TICK_MS);
    return () => clearInterval(id);
  }, [moving, segments]);

  const j = moving ? jointsAt(move, phase) : solve(move.frames[move.still ?? move.frames.length - 1]);
  const kit = colors.chalkDim;
  const faint = colors.dash;
  const chalk = colors.chalk;
  const bone = (a: Pt, b: Pt, c: string, w = 3.6, key?: string) => (
    <Line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={w} strokeLinecap="round" />
  );

  return (
    <Svg
      width={thumb ? 64 : size}
      height={thumb ? 48 : size}
      viewBox={thumb ? fitBox(move, props) : '0 0 120 120'}>
      <Line x1={4} x2={116} y1={112.5} y2={112.5} stroke={colors.rule} strokeWidth={1.5} />
      {props.map((p, i) => {
        if (p.k === 'rect') {
          return (
            <Rect
              key={i}
              x={p.x}
              y={p.y}
              width={p.w}
              height={p.h}
              rx={1.5}
              fill={colors.frame}
              stroke={kit}
              strokeWidth={1}
            />
          );
        }
        if (p.k === 'line') {
          const a = point(p.from, j);
          const b = point(p.to, j);
          return (
            <Line
              key={i}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              stroke={kit}
              strokeWidth={p.w ?? 1.5}
              strokeLinecap="round"
            />
          );
        }
        return null;
      })}
      {/* Far limbs first, fainter */}
      {bone(j.shoulder2, j.elbow2, tint.arms ? faint : faint, 3, 'u2')}
      {bone(j.elbow2, j.wrist2, faint, 3, 'f2')}
      {bone(j.hipF, j.knee2, faint, 3, 't2')}
      {bone(j.knee2, j.ankle2, faint, 3, 's2')}
      {bone(j.ankle2, j.toe2, faint, 2.5, 'p2')}
      {/* Body and near limbs */}
      {bone(j.hip, j.neck, tint.torso ?? chalk, 4.2, 'torso')}
      {bone(j.shoulder2, j.shoulder, chalk, 3, 'sh')}
      {bone(j.hipF, j.hipN, chalk, 3, 'hp')}
      <Circle cx={j.head[0]} cy={j.head[1]} r={6.5} stroke={chalk} strokeWidth={2.6} fill={colors.board} />
      {bone(j.hipN, j.knee, tint.legs ?? chalk, 3.6, 't')}
      {bone(j.knee, j.ankle, tint.legs ?? chalk, 3.6, 's')}
      {bone(j.ankle, j.toe, chalk, 3, 'p')}
      {bone(j.shoulder, j.elbow, tint.arms ?? chalk, 3.4, 'u')}
      {bone(j.elbow, j.wrist, tint.arms ?? chalk, 3.4, 'f')}
      {props.map((p, i) => {
        if (p.k === 'plate') {
          const c = point(p.at, j);
          return (
            <Circle
              key={`k${i}`}
              cx={c[0]}
              cy={c[1]}
              r={p.r ?? 7.5}
              fill={colors.frame}
              stroke={kit}
              strokeWidth={2}
            />
          );
        }
        if (p.k === 'db') {
          const c = point(p.at, j);
          return <Rect key={`k${i}`} x={c[0] - 5} y={c[1] - 2.5} width={10} height={5} rx={2} fill={kit} />;
        }
        if (p.k === 'kb') {
          const c = point(p.at, j);
          return <Circle key={`k${i}`} cx={c[0]} cy={c[1] + 5} r={5} fill={kit} />;
        }
        if (p.k === 'ball') {
          const c = point(p.at, j);
          return (
            <Circle
              key={`k${i}`}
              cx={c[0]}
              cy={c[1]}
              r={p.r ?? 6}
              fill={colors.frame}
              stroke={kit}
              strokeWidth={2}
            />
          );
        }
        return null;
      })}
    </Svg>
  );
}
