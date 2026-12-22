// Chest and back in 3D: presses, flies, push-ups, dips, rows, pulldowns, pull-ups.
import { applyQuat, axisAngle, scale } from '@/lib/rig-ik';

import {
  add,
  axes,
  BODY,
  cam34,
  camSide,
  flatHand,
  hands,
  handsOnHips,
  move,
  neutralHang,
  overhandHang,
  pose,
  pressHand,
  shoulder,
  stance,
  STAND,
  torso,
  u,
  type Hand,
  type RigPose,
  type V3,
} from './helpers';
import type { Kit, RigMove } from './types';

const FEET = stance(0.13, -0.04, 8, [0.2, 0, 1]);

/** The middle of the two shoulder joints. */
const shoulders = (hips: V3, lean: number): V3 => torso(hips, lean, [0, BODY.shoulder[1], BODY.shoulder[2]]);

/** A bar pressed to lockout straight up (in the world) above the shoulders, hands `half` apart. */
function lockout(hips: V3, lean: number, half: number): V3 {
  const s = shoulders(hips, lean);
  const side = half - BODY.shoulder[0];
  return [0, s[1] + Math.sqrt(BODY.reach ** 2 - side ** 2) - 0.02, s[2]];
}

/** Both hands on a bar (or dumbbells in line with one) at `center`. */
const pressPair = (center: V3, half: number, lean: number, out = 0.6, tilt = 17) =>
  hands(pressHand(add(center, [half, 0, 0]), lean, out, tilt));

/** Feet planted either side of a bench, knees bent. */
const benchFeet = (hips: V3): RigPose['feet'] => ({
  l: { ankle: [0.28, BODY.ankle, hips[2] + 0.46], toe: [0.1, -0.44, 0.9], knee: [0.4, 0.85, 0.3] },
  r: { ankle: [-0.28, BODY.ankle, hips[2] + 0.46], toe: [-0.1, -0.44, 0.9], knee: [-0.4, 0.85, 0.3] },
});

/** A bench pad lying along the back for this lean, with a leg to the floor. */
function benchPad(hips: V3, lean: number, len = 1.25, from = -0.3): Kit[] {
  const c = torso(hips, lean, [0, from + len / 2, -0.15]);
  return [
    { k: 'box', at: c, size: [0.3, len, 0.07], tilt: -lean },
    { k: 'post', from: [0, 0, c[2]], to: c },
  ];
}
/** A seat block under the hips. */
const seat = (hips: V3, z = 0.05): Kit => ({
  k: 'box',
  at: [0, (hips[1] - 0.12) / 2, hips[2] + z],
  size: [0.32, hips[1] - 0.12, 0.38],
});

// --- the bench family -------------------------------------------------------------------------------

const FLAT: V3 = [0, 0.535, 0.28];
const INCLINE: V3 = [0, 0.56, 0.12];
const DECLINE: V3 = [0, 0.62, 0.3];

function lying(hips: V3, lean: number, h: { l: Hand; r: Hand }, feet = benchFeet(hips)): RigPose {
  return { hips, pitch: lean, flex: lean === -90 ? -4 : 0, head: 0, ...h, feet };
}

/** A barbell or pair of dumbbells pressed from the chest (`touch` up the torso) to lockout. */
function press(hips: V3, lean: number, half: number, touch: number, opts: { out?: number; bottomHalf?: number } = {}) {
  const top = lockout(hips, lean, half);
  const bottom = torso(hips, lean, [0, touch, 0.2]);
  const feet = lean < -95 ? DECLINE_FEET : benchFeet(hips);
  return [
    lying(hips, lean, pressPair(top, half, lean, opts.out), feet),
    lying(hips, lean, pressPair(bottom, opts.bottomHalf ?? half, lean, opts.out), feet),
  ];
}
const DECLINE_FEET: RigPose['feet'] = {
  l: { ankle: [0.12, 0.5, 0.74], toe: [0, -0.5, 0.86], knee: [0.1, 1, 0.2] },
  r: { ankle: [-0.12, 0.5, 0.74], toe: [0, -0.5, 0.86], knee: [-0.1, 1, 0.2] },
};

const flatKit = (extra: Kit[] = []): Kit[] => [{ k: 'box', at: [0, 0.215, -0.1], size: [0.3, 0.43, 1.25] }, ...extra];
const inclineKit = (extra: Kit[] = []): Kit[] => [...benchPad(INCLINE, -55, 0.95, -0.05), seat(INCLINE), ...extra];
const declineKit = (extra: Kit[] = []): Kit[] => [
  ...benchPad(DECLINE, -105, 1.3, -0.35),
  { k: 'box', at: [0, 0.44, 0.8], size: [0.45, 0.07, 0.07] },
  ...extra,
];

/** A fly: arms nearly straight, from over the chest out wide (dumbbells) — palms in at the top, up at the bottom. */
function fly(hips: V3, lean: number): RigPose[] {
  const s = shoulders(hips, lean);
  const { front, up } = axes(lean);
  const top = hands({
    grip: add(s, add(scale(front, 0.53), [0.07, 0, 0])),
    dir: front,
    palm: [-1, 0, 0],
    elbow: [1, 0, 0],
    close: 0.95,
  });
  const bottom = hands({
    grip: add(s, add(scale(front, 0.1), add(scale(up, 0.05), [0.62, 0, 0]))),
    dir: u([1, 0.25 * front[1], 0.25 * front[2]]),
    palm: front,
    elbow: u([0.2, -front[1], -front[2]]),
    close: 0.95,
  });
  return [lying(hips, lean, top), lying(hips, lean, bottom)];
}

// --- standing cable flies ------------------------------------------------------------------------------

const SPLIT = {
  l: { ankle: [0.12, BODY.ankle, 0.18] as V3, toe: [0.05, -0.44, 0.9] as V3, knee: [0.15, 0, 1] as V3 },
  r: { ankle: [-0.12, 0.11, -0.32] as V3, toe: [0, -0.85, 0.5] as V3, knee: [-0.1, -0.2, 1] as V3 },
};
const FLY_HIPS: V3 = [0, 0.92, -0.06];
/** Cable fly from pulleys at height `pulley`, hands meeting at height `meet` in front. */
function cableFly(pulley: number, meet: number): RigMove {
  const s = shoulders(FLY_HIPS, 12);
  const wide = hands({
    grip: [0.75, (pulley + s[1]) / 2, s[2] - 0.05],
    dir: u([1, (pulley - s[1]) * 0.8, 0.1]),
    palm: [0, 0, 1],
    elbow: [0.2, -0.6, -0.8],
    close: 0.9,
  });
  const together = hands({
    grip: [0.06, meet, s[2] + 0.5],
    dir: u([0.2, (meet - s[1]) * 1.2, 1]),
    palm: [-1, 0, 0],
    elbow: [0.9, -0.4, -0.2],
    close: 0.9,
  });
  return move(
    [pose(FLY_HIPS, 12, wide, SPLIT), pose(FLY_HIPS, 12, together, SPLIT)],
    [
      { k: 'post', from: [1.0, 0, -0.15], to: [1.0, 2.1, -0.15] },
      { k: 'post', from: [-1.0, 0, -0.15], to: [-1.0, 2.1, -0.15] },
      { k: 'grips' },
      { k: 'cable', from: 'l', to: [0.97, pulley, -0.15] },
      { k: 'cable', from: 'r', to: [-0.97, pulley, -0.15] },
    ],
    cam34([0, 1.1, 0], 1.25),
  );
}

// --- push-ups and planks ---------------------------------------------------------------------------------

/** A straight body from the ankles at `pitch`: hips sit a leg's length up the line. */
const fromAnkle = (ankle: V3, pitch: number): V3 => add(ankle, scale(axes(pitch).up, 0.87));
const ON_TOES = (ankle: V3): RigPose['feet'] => ({
  l: { ankle: add(ankle, [0.1, 0, 0]), toe: [0, -0.95, 0.3], knee: [0, -1, 0] },
  r: { ankle: add(ankle, [-0.1, 0, 0]), toe: [0, -0.95, 0.3], knee: [0, -1, 0] },
});
function pushUp(
  ankle: V3,
  topPitch: number,
  bottomPitch: number,
  hand: (z: number) => { l: Hand; r: Hand },
  topFlex = 0,
): RigPose[] {
  const top = fromAnkle(ankle, topPitch);
  const z = shoulder(top, topPitch, 1)[2];
  const at = (p: number, flex: number): RigPose => ({
    hips: fromAnkle(ankle, p),
    pitch: p,
    flex,
    head: 0,
    ...hand(z),
    feet: ON_TOES(ankle),
  });
  return [at(topPitch, topFlex), at(bottomPitch, 0)];
}
const floorHands =
  (y: number, half = 0.27) =>
  (z: number) =>
    hands(flatHand([half, y, z], [0, 0, 1], [0.55, 0.25, -0.8]));

// --- rows ------------------------------------------------------------------------------------------------

/** A bent-over row: arms hanging to the bar, then the bar pulled to the belly. */
function row(hips: V3, lean: number, half: number, grip: (g: V3, e?: V3) => Hand, touch = 0.2): RigPose[] {
  const s = shoulder(hips, lean, 1);
  const hang = hands(grip([half, s[1] - BODY.reach + 0.01, s[2]]));
  const pulled = hands(grip(add(torso(hips, lean, [0, touch, 0.22]), [half, 0, 0]), [0.25, 0.5, -0.8]));
  return [pose(hips, lean, hang, FEET, { head: -lean * 0.4 }), pose(hips, lean, pulled, FEET, { head: -lean * 0.4 })];
}

// --- pulldowns and pull-ups --------------------------------------------------------------------------------

const PULLDOWN_HIPS: V3 = [0, 0.56, 0];
const PULLDOWN_FEET: RigPose['feet'] = {
  l: { ankle: [0.15, BODY.ankle, 0.48], knee: [0.2, 0.6, 0.8] },
  r: { ankle: [-0.15, BODY.ankle, 0.48], knee: [-0.2, 0.6, 0.8] },
};
const pulldownKit = (handle: Kit[]): Kit[] => [
  { k: 'box', at: [0, 0.24, -0.02], size: [0.42, 0.48, 0.42] },
  { k: 'box', at: [0, 0.72, 0.4], size: [0.44, 0.09, 0.12] },
  { k: 'post', from: [0, 0, -0.32], to: [0, 2.45, -0.32] },
  { k: 'post', from: [0, 2.45, -0.32], to: [0, 2.45, 0.1] },
  ...handle,
];
const sitPull = (lean: number, h: { l: Hand; r: Hand }): RigPose => ({
  hips: PULLDOWN_HIPS,
  pitch: lean,
  flex: 0,
  head: -5,
  ...h,
  feet: PULLDOWN_FEET,
});

const BAR_Y = 2.25;
/** Hanging from a bar: straight arms at the bottom, chin over the bar at the top. */
function hangFrom(half: number, palm: V3, elbowTop: V3, knees = 0.12): RigPose[] {
  const side = half - BODY.shoulder[0];
  const low = BAR_Y - Math.sqrt(BODY.reach ** 2 - side ** 2) + 0.01;
  const at = (shoulderY: number, lean: number, elbow: V3, head: number): RigPose => {
    const hips: V3 = [0, shoulderY - BODY.shoulder[1], 0.03];
    return {
      hips,
      pitch: lean,
      flex: 0,
      head,
      ...hands({ grip: [half, BAR_Y, 0.02], dir: [0, 1, 0], palm, elbow, close: 0.95 }),
      feet: {
        l: { ankle: [0.08, hips[1] - 0.84, hips[2] - knees * 1.6], toe: [0, -0.8, 0.5], knee: [0.05, 0, 1] },
        r: { ankle: [-0.08, hips[1] - 0.84, hips[2] - knees * 1.6], toe: [0, -0.8, 0.5], knee: [-0.05, 0, 1] },
      },
    };
  };
  return [at(low, 0, [0.6, -0.2, 0.1], 0), at(BAR_Y - 0.12, -8, elbowTop, -12)];
}
const barKit = (extra: Kit[] = []): Kit[] => [
  { k: 'barbell', length: 1.4 },
  { k: 'post', from: [0.7, 0, 0.02], to: [0.7, BAR_Y, 0.02] },
  { k: 'post', from: [-0.7, 0, 0.02], to: [-0.7, BAR_Y, 0.02] },
  ...extra,
];

// --- one-arm dumbbell row ----------------------------------------------------------------------------------

const DB_ROW_HIPS: V3 = [0.04, 0.92, -0.18];
function dbRow(pulled: boolean): RigPose {
  const s = shoulder(DB_ROW_HIPS, 85, -1);
  return {
    hips: DB_ROW_HIPS,
    pitch: 85,
    flex: 0,
    head: -20,
    l: flatHand([0.22, 0.53, 0.36], [0, 0, 1], [0.6, 0.3, -0.5]),
    r: pulled
      ? { grip: [-0.22, 0.84, 0.02], dir: [0, -1, 0], palm: [1, 0, 0], elbow: [-0.2, 1, -0.6], close: 0.95 }
      : { grip: [s[0] - 0.02, s[1] - BODY.reach + 0.01, s[2]], dir: [0, -1, 0], palm: [1, 0, 0], elbow: [-0.2, 0, -1] },
    feet: {
      l: { ankle: [0.16, 0.58, -0.62], toe: [0, -0.3, -0.95], knee: [0.05, -1, 0.3] },
      r: { ankle: [-0.3, BODY.ankle, -0.1], toe: [-0.15, -0.44, 0.88], knee: [-0.25, 0, 1] },
    },
  };
}

// --- seated cable row ----------------------------------------------------------------------------------------

const ROW_SEAT: V3 = [0, 0.36, -0.25];
const ROW_FEET: RigPose['feet'] = {
  l: { ankle: [0.14, 0.2, 0.42], toe: [0, 0.55, 0.83], knee: [0.15, 1, 0.1] },
  r: { ankle: [-0.14, 0.2, 0.42], toe: [0, 0.55, 0.83], knee: [-0.15, 1, 0.1] },
};
function seatedRow(lean: number, pulled: boolean, half = 0.06): RigPose {
  const s = shoulders(ROW_SEAT, lean);
  const grip: V3 = pulled
    ? add(torso(ROW_SEAT, lean, [0, 0.24, 0.2]), [half, 0, 0])
    : [half, s[1] - 0.12, s[2] + BODY.reach - 0.03];
  return {
    hips: ROW_SEAT,
    pitch: lean,
    flex: 0,
    head: 0,
    ...hands({
      grip,
      dir: [0, 0, 1],
      palm: [-1, 0, 0],
      elbow: pulled ? [0.15, -0.4, -1] : [0.2, -1, 0],
      close: 0.95,
    }),
    feet: ROW_FEET,
  };
}

// --- the batch ---------------------------------------------------------------------------------------------

/** Rotate a direction by a lean, for crossing arms over the chest and similar. */
const leaned = (lean: number, v: V3): V3 => applyQuat(axisAngle([1, 0, 0], lean), v);

export const UPPER: Record<string, RigMove> = {
  // --- chest
  incline_bench_press: move(
    press(INCLINE, -55, 0.4, 0.4),
    inclineKit([{ k: 'barbell', plates: true }]),
    cam34([0, 0.95, -0.15]),
  ),
  decline_bench_press: move(
    press(DECLINE, -105, 0.4, 0.36),
    declineKit([{ k: 'barbell', plates: true }]),
    cam34([0, 0.6, 0]),
  ),
  close_grip_bench: move(
    press(FLAT, -90, 0.2, 0.32, { out: 0.25 }),
    flatKit([{ k: 'barbell', plates: true }]),
    cam34([0, 0.68, -0.12]),
  ),
  db_bench_press: move(
    press(FLAT, -90, 0.2, 0.3, { bottomHalf: 0.34 }),
    flatKit([{ k: 'dumbbells' }]),
    cam34([0, 0.68, -0.12]),
  ),
  incline_db_press: move(
    press(INCLINE, -55, 0.2, 0.38, { bottomHalf: 0.34 }),
    inclineKit([{ k: 'dumbbells' }]),
    cam34([0, 0.95, -0.15]),
  ),
  machine_chest_press: move(
    (() => {
      const hips: V3 = [0, 0.56, -0.12];
      const s = shoulders(hips, -8);
      const at = (z: number, half: number) =>
        hands({ grip: [half, s[1] - 0.08, z], dir: [0, 1, 0], palm: [0, 0, 1], elbow: [0.8, -0.6, -0.2], close: 0.95 });
      const feet = benchFeet([0, 0.56, -0.05]);
      return [
        pose(hips, -8, at(s[2] + 0.5, 0.24), feet, { head: 0 }),
        pose(hips, -8, at(s[2] + 0.12, 0.3), feet, { head: 0 }),
      ];
    })(),
    [seat([0, 0.56, -0.12]), { k: 'box', at: [0, 0.95, -0.36], size: [0.4, 0.7, 0.07], tilt: 8 }, { k: 'grips' }],
    cam34([0, 0.95, 0]),
  ),
  db_fly: move(fly(FLAT, -90), flatKit([{ k: 'dumbbells' }]), cam34([0, 0.68, -0.12])),
  incline_db_fly: move(fly(INCLINE, -55), inclineKit([{ k: 'dumbbells' }]), cam34([0, 0.95, -0.15])),
  cable_fly: cableFly(1.5, 1.25),
  high_to_low_fly: cableFly(2.05, 0.95),
  low_to_high_fly: cableFly(0.15, 1.45),
  pec_deck: move(
    (() => {
      const hips: V3 = [0, 0.56, -0.12];
      const s = shoulders(hips, -6);
      const wide = hands({
        grip: [0.6, s[1] - 0.05, s[2] + 0.05],
        dir: [0, 1, 0],
        palm: [0, 0, 1],
        elbow: [0.3, -1, -0.3],
        close: 0.9,
      });
      const shut = hands({
        grip: [0.1, s[1] - 0.05, s[2] + 0.45],
        dir: [0, 1, 0],
        palm: [-1, 0, 0],
        elbow: [1, -0.6, 0],
        close: 0.9,
      });
      const feet = benchFeet([0, 0.56, -0.05]);
      return [pose(hips, -6, wide, feet, { head: 0 }), pose(hips, -6, shut, feet, { head: 0 })];
    })(),
    [seat([0, 0.56, -0.12]), { k: 'box', at: [0, 0.95, -0.36], size: [0.4, 0.7, 0.07], tilt: 6 }, { k: 'grips' }],
    cam34([0, 0.95, 0]),
  ),
  push_up: move(pushUp([0, 0.1, -0.88], 70, 85, floorHands(0.03)), [], camSide([0, 0.35, 0.05], 1.1)),
  incline_push_up: move(
    pushUp([0, 0.1, -0.62], 49, 68, floorHands(0.47, 0.28)),
    [{ k: 'box', at: [0, 0.22, 0.42], size: [1.0, 0.44, 0.35] }],
    camSide([0, 0.6, 0.05], 1.15),
  ),
  decline_push_up: move(
    pushUp([0, 0.52, -0.96], 88, 101, floorHands(0.03)),
    [{ k: 'box', at: [0, 0.23, -1.0], size: [0.5, 0.46, 0.35] }],
    camSide([0, 0.45, -0.2], 1.15),
  ),
  diamond_push_up: move(
    pushUp([0, 0.1, -0.88], 70, 85, (z) =>
      hands({
        grip: [0.06, 0.03, z + 0.04],
        dir: u([-0.7, 0, 0.7]),
        palm: [0, -1, 0],
        elbow: [0.25, 0.2, -1],
        close: 0.1,
      }),
    ),
    [],
    cam34([0, 0.3, 0], 1.05),
  ),
  dip: move(
    (() => {
      const at = (shoulderY: number, lean: number, elbow: V3): RigPose => {
        const off = torso([0, 0, 0], lean, [0, BODY.shoulder[1], BODY.shoulder[2]]);
        const hips: V3 = [0, shoulderY - off[1], 0.02 - off[2]];
        return {
          hips,
          pitch: lean,
          flex: 0,
          head: -lean * 0.3,
          ...hands({ grip: [0.26, 1.3, 0], dir: [1, 0, 0], palm: [0, -1, 0], elbow, close: 0.9 }),
          feet: {
            l: { ankle: [0.07, hips[1] - 0.48, hips[2] - 0.38], toe: [0, -0.6, -0.8], knee: [0.05, 0, 1] },
            r: { ankle: [-0.07, hips[1] - 0.48, hips[2] - 0.38], toe: [0, -0.6, -0.8], knee: [-0.05, 0, 1] },
          },
        };
      };
      return [at(1.3 + 0.56, 10, [0.2, 0, -1]), at(1.3 + 0.26, 24, [0.15, 0.2, -1])];
    })(),
    [
      { k: 'post', from: [0.26, 1.3, -0.4], to: [0.26, 1.3, 0.4] },
      { k: 'post', from: [-0.26, 1.3, -0.4], to: [-0.26, 1.3, 0.4] },
      { k: 'post', from: [0.26, 0, 0.35], to: [0.26, 1.3, 0.35] },
      { k: 'post', from: [-0.26, 0, 0.35], to: [-0.26, 1.3, 0.35] },
    ],
    cam34([0, 1.3, 0], 1.25),
  ),

  // --- back
  barbell_row: move(
    row([0, 0.82, -0.22], 55, 0.25, overhandHang),
    [{ k: 'barbell', plates: true }],
    camSide([0, 0.8, 0]),
  ),
  pendlay_row: move(
    (() => {
      const lean = 82;
      const hips: V3 = [0, 0.8, -0.3];
      const floor = hands(overhandHang([0.27, 0.235, shoulder(hips, lean, 1)[2]]));
      const chest = hands(overhandHang(add(torso(hips, lean, [0, 0.34, 0.2]), [0.27, 0, 0]), [0.3, 0.5, -0.8]));
      return [pose(hips, lean, floor, FEET, { head: -30 }), pose(hips, lean, chest, FEET, { head: -30 })];
    })(),
    [{ k: 'barbell', plates: true }],
    camSide([0, 0.7, 0]),
    { pace: 1.1 },
  ),
  t_bar_row: move(
    row([0, 0.8, -0.24], 50, 0.07, (g, e) => ({ ...neutralHang(g, e ?? [0.2, 0, -1]) }), 0.28),
    [{ k: 'landmine', pivot: [0, 0.05, -1.25] }],
    cam34([0, 0.8, -0.1]),
  ),
  one_arm_db_row: move(
    [dbRow(false), dbRow(true)],
    [
      { k: 'box', at: [0.18, 0.25, -0.1], size: [0.4, 0.5, 1.2] },
      { k: 'dumbbells', sides: ['r'] },
    ],
    { at: [-2.2, 1.4, 2.1], look: [0, 0.75, 0] },
  ),
  chest_supported_row: move(
    (() => {
      const hips: V3 = [0, 0.74, -0.32];
      const s = shoulder(hips, 55, 1);
      const feet: RigPose['feet'] = {
        l: { ankle: [0.15, BODY.ankle, -0.6], toe: [0.05, -0.44, 0.9], knee: [0.2, 0, 1] },
        r: { ankle: [-0.15, BODY.ankle, -0.6], toe: [-0.05, -0.44, 0.9], knee: [-0.2, 0, 1] },
      };
      return [
        pose(hips, 55, hands(neutralHang([0.22, s[1] - BODY.reach + 0.01, s[2]])), feet, { head: -15 }),
        pose(hips, 55, hands(neutralHang(add(torso(hips, 55, [0, 0.2, 0.05]), [0.25, 0, 0]), [0.4, 0.3, -1])), feet, {
          head: -15,
        }),
      ];
    })(),
    [
      { k: 'box', at: torso([0, 0.74, -0.32], 55, [0, 0.32, 0.17]), size: [0.34, 0.8, 0.07], tilt: -55 },
      { k: 'post', from: [0, 0, 0.05], to: torso([0, 0.74, -0.32], 55, [0, 0.32, 0.17]) },
      { k: 'dumbbells' },
    ],
    cam34([0, 0.8, 0]),
  ),
  seated_cable_row: move(
    [seatedRow(22, false), seatedRow(-4, true)],
    [
      { k: 'box', at: [0, 0.14, -0.2], size: [0.36, 0.28, 0.7] },
      { k: 'box', at: [0, 0.22, 0.5], size: [0.5, 0.4, 0.05] },
      { k: 'post', from: [0, 0, 1.0], to: [0, 0.9, 1.0] },
      { k: 'handle', width: 0.14 },
      { k: 'cable', from: 'handle', to: [0, 0.5, 1.0] },
    ],
    camSide([0, 0.6, 0.15]),
  ),
  single_arm_cable_row: move(
    (() => {
      const hips: V3 = [0, 0.9, -0.08];
      const feet = SPLIT;
      const free = handsOnHips(hips, 15).l;
      const reach = (twist: number, r: Hand): RigPose => ({ ...pose(hips, 15, { l: free, r }, feet), twist });
      return [
        reach(-18, { grip: [-0.12, 1.08, 0.55], dir: [0, 0, 1], palm: [1, 0, 0], elbow: [-0.3, -1, 0], close: 0.95 }),
        reach(12, { grip: [-0.24, 1.0, 0.02], dir: [0, 0, 1], palm: [1, 0, 0], elbow: [-0.2, -0.3, -1], close: 0.95 }),
      ];
    })(),
    [
      { k: 'post', from: [-0.1, 0, 1.1], to: [-0.1, 2.0, 1.1] },
      { k: 'grips', sides: ['r'] },
      { k: 'cable', from: 'r', to: [-0.1, 1.05, 1.08] },
    ],
    { at: [-2.2, 1.6, 2.2], look: [0, 1.0, 0.2] },
  ),
  machine_row: move(
    (() => {
      const hips: V3 = [0, 0.56, -0.2];
      const s = shoulders(hips, 10);
      const at = (z: number, e: V3) =>
        hands({ grip: [0.2, s[1] - 0.1, z], dir: [0, 0, 1], palm: [-1, 0, 0], elbow: e, close: 0.95 });
      const feet = benchFeet([0, 0.56, -0.12]);
      return [
        pose(hips, 10, at(s[2] + 0.52, [0.3, -1, 0]), feet),
        pose(hips, 10, at(s[2] + 0.1, [0.3, -0.2, -1]), feet),
      ];
    })(),
    [
      seat([0, 0.56, -0.2]),
      { k: 'box', at: torso([0, 0.56, -0.2], 10, [0, 0.36, 0.2]), size: [0.34, 0.4, 0.07], tilt: -10 },
      { k: 'grips' },
    ],
    cam34([0, 0.95, 0]),
  ),
  inverted_row: move(
    (() => {
      const heel: V3 = [0, 0.09, 1.2];
      const at = (angle: number): RigPose => {
        const pitch = -(90 - angle);
        const hips = fromAnkle(heel, pitch);
        return {
          hips,
          pitch,
          flex: 0,
          head: 0,
          ...hands({ grip: [0.3, 0.95, 0.06], dir: [0, 1, 0], palm: [0, 0, 1], elbow: [0.5, -0.8, 0.3], close: 0.95 }),
          feet: {
            l: { ankle: add(heel, [0.1, 0, 0]), toe: [0, 0.6, 0.8], knee: [0, 1, 0] },
            r: { ankle: add(heel, [-0.1, 0, 0]), toe: [0, 0.6, 0.8], knee: [0, 1, 0] },
          },
        };
      };
      return [at(14), at(32)];
    })(),
    [
      { k: 'barbell', length: 1.4 },
      { k: 'post', from: [0.7, 0, 0.06], to: [0.7, 0.95, 0.06] },
      { k: 'post', from: [-0.7, 0, 0.06], to: [-0.7, 0.95, 0.06] },
    ],
    cam34([0, 0.5, 0.4], 1.15),
  ),
  close_grip_pulldown: move(
    [
      sitPull(
        -6,
        hands({ grip: [0.06, 1.98, 0.05], dir: [0, 1, 0], palm: [-1, 0, 0], elbow: [0.5, -0.2, -0.6], close: 0.95 }),
      ),
      sitPull(
        -20,
        hands({ grip: [0.06, 1.22, 0.24], dir: [0, 1, 0.3], palm: [-1, 0, 0], elbow: [0.2, -1, -0.3], close: 0.95 }),
      ),
    ],
    pulldownKit([
      { k: 'handle', width: 0.14 },
      { k: 'cable', from: 'handle', to: [0, 2.42, 0.1] },
    ]),
    cam34([0, 1.15, 0.05]),
  ),
  single_arm_pulldown: move(
    [
      sitPull(-4, {
        l: flatHand([0.18, 0.66, 0.3], [0, 0, 1], [0.6, 0.3, -1]),
        r: { grip: [-0.16, 1.98, 0.06], dir: [0, 1, 0], palm: [1, 0, 0], elbow: [-0.6, -0.2, -0.6], close: 0.95 },
      }),
      sitPull(-12, {
        l: flatHand([0.18, 0.66, 0.3], [0, 0, 1], [0.6, 0.3, -1]),
        r: { grip: [-0.24, 1.2, 0.12], dir: [0, 1, 0.2], palm: [1, 0, 0], elbow: [-0.4, -1, -0.3], close: 0.95 },
      }),
    ],
    pulldownKit([
      { k: 'grips', sides: ['r'] },
      { k: 'cable', from: 'r', to: [0, 2.42, 0.1] },
    ]),
    { at: [-2.2, 1.6, 2.4], look: [0, 1.15, 0.05] },
  ),
  straight_arm_pulldown: move(
    (() => {
      const hips: V3 = [0, 0.92, -0.15];
      const s = shoulder(hips, 30, 1);
      const arm = (d: V3): { l: Hand; r: Hand } =>
        hands({
          grip: [0.24, s[1] + d[1] * BODY.reach, s[2] + d[2] * BODY.reach],
          dir: d,
          palm: [0, -d[2], d[1]],
          elbow: [0.3, -0.5, -1],
          close: 0.95,
        });
      return [pose(hips, 30, arm(u([0, 0.5, 0.87])), FEET), pose(hips, 30, arm(u([0, -0.94, 0.34])), FEET)];
    })(),
    [
      { k: 'post', from: [0, 0, 0.95], to: [0, 2.1, 0.95] },
      { k: 'handle', width: 0.7 },
      { k: 'cable', from: 'handle', to: [0, 2.0, 0.92] },
    ],
    camSide([0, 1.1, 0.2]),
  ),
  pull_up: move(hangFrom(0.4, [0, 0, 1], [1, -1, 0.1]), barKit(), cam34([0, 1.6, 0], 1.35)),
  chin_up: move(hangFrom(0.17, [0, 0, -1], [0.3, -1, 0.6]), barKit(), cam34([0, 1.6, 0], 1.35)),
  assisted_pull_up: move(
    hangFrom(0.4, [0, 0, 1], [1, -1, 0.1]).map((f) => ({
      ...f,
      feet: {
        l: { ankle: [0.1, f.hips[1] - 0.44, f.hips[2] - 0.45], toe: [0, -0.2, -0.98], knee: [0.05, -1, 0.1] },
        r: { ankle: [-0.1, f.hips[1] - 0.44, f.hips[2] - 0.45], toe: [0, -0.2, -0.98], knee: [-0.05, -1, 0.1] },
      },
    })),
    barKit([{ k: 'footPlate', normal: [0, 1, 0] }]),
    cam34([0, 1.6, 0], 1.35),
  ),
  db_pullover: move(
    (() => {
      const s = shoulders(FLAT, -90);
      const at = (d: V3) =>
        hands({
          grip: add(s, add(scale(d, BODY.reach - 0.02), [0.04, 0, 0])),
          dir: d,
          palm: [-1, 0, 0],
          elbow: [1, 0.2, 0],
          close: 0.6,
        });
      return [lying(FLAT, -90, at([0, 1, 0])), lying(FLAT, -90, at(u([0, 0.15, -1])))];
    })(),
    flatKit([{ k: 'goblet', along: true }]),
    cam34([0, 0.68, -0.25]),
  ),
  face_pull: move(
    [
      pose(
        STAND,
        0,
        hands({ grip: [0.07, 1.58, 0.52], dir: [0, 0, 1], palm: [-1, 0, 0], elbow: [0.6, -0.6, -0.4], close: 0.9 }),
        FEET,
      ),
      pose(
        STAND,
        -4,
        hands({
          grip: [0.24, 1.66, 0.05],
          dir: u([0, 1, 0.2]),
          palm: u([0, -0.2, 1]),
          elbow: [1, 0.2, -0.3],
          close: 0.9,
        }),
        FEET,
      ),
    ],
    [
      { k: 'post', from: [0, 0, 1.05], to: [0, 2.1, 1.05] },
      { k: 'handle', width: 0.14 },
      { k: 'cable', from: 'handle', to: [0, 1.65, 1.02] },
    ],
    cam34([0, 1.3, 0.2]),
  ),
  shrug: move(
    [
      pose(STAND, 0, hands(neutralHang([0.24, BODY.hipsStand - 0.04 + BODY.shoulder[1] - BODY.reach, -0.04])), FEET),
      {
        ...pose(
          STAND,
          0,
          hands(neutralHang([0.24, BODY.hipsStand + 0.04 + BODY.shoulder[1] - BODY.reach, -0.04])),
          FEET,
        ),
        shrug: 14,
      },
    ],
    [{ k: 'dumbbells' }],
    cam34([0, 1.1, 0]),
  ),
  back_extension: move(
    (() => {
      const hips: V3 = [0, 0.95, -0.15];
      const feet: RigPose['feet'] = {
        l: { ankle: [0.1, 0.34, -0.76], toe: [0, -0.6, 0.8], knee: [0.05, -0.7, 0.7] },
        r: { ankle: [-0.1, 0.34, -0.76], toe: [0, -0.6, 0.8], knee: [-0.05, -0.7, 0.7] },
      };
      const crossed = (lean: number): { l: Hand; r: Hand } => ({
        l: {
          grip: torso(hips, lean, [-0.12, 0.38, 0.17]),
          dir: [-1, 0, 0],
          palm: leaned(lean, [0, 0, -1]),
          elbow: leaned(lean, [0.3, -1, 0.5]),
          close: 0.3,
        },
        r: {
          grip: torso(hips, lean, [0.12, 0.36, 0.19]),
          dir: [1, 0, 0],
          palm: leaned(lean, [0, 0, -1]),
          elbow: leaned(lean, [-0.3, -1, 0.5]),
          close: 0.3,
        },
      });
      return [pose(hips, 135, crossed(135), feet, { head: 0 }), pose(hips, 50, crossed(50), feet, { head: 0 })];
    })(),
    [
      { k: 'box', at: [0, 0.82, 0.0], size: [0.4, 0.08, 0.3], tilt: -45 },
      { k: 'box', at: [0, 0.28, -0.82], size: [0.4, 0.07, 0.07] },
      { k: 'post', from: [0, 0, -0.85], to: [0, 0.8, 0.0] },
    ],
    camSide([0, 0.85, 0], 1.05),
  ),
  superman: move(
    (() => {
      const hips: V3 = [0, 0.13, 0];
      const at = (lift: number, flex: number): RigPose => ({
        hips,
        pitch: 90,
        flex: -flex,
        head: -flex * 0.6,
        ...hands({
          grip: [0.22, 0.08 + lift, 1.06 - lift * 0.3],
          dir: [0, 0, 1],
          palm: [0, -1, 0],
          elbow: [0.3, -1, 0],
          close: 0.1,
        }),
        feet: {
          l: { ankle: [0.1, 0.1 + lift * 0.6, -0.86], toe: [0, -0.4, -0.9], knee: [0, -1, 0] },
          r: { ankle: [-0.1, 0.1 + lift * 0.6, -0.86], toe: [0, -0.4, -0.9], knee: [0, -1, 0] },
        },
      });
      return [at(0, 0), at(0.28, 22)];
    })(),
    [],
    cam34([0, 0.25, 0.3], 1.05),
  ),
};
