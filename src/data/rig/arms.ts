// Shoulders and arms in 3D: presses, raises, curls, extensions, wrist work.
import { scale } from '@/lib/rig-ik';

import {
  add,
  axes,
  BODY,
  cam34,
  camBack,
  camSide,
  flatHand,
  hands,
  handsOnHips,
  move,
  neutralHang,
  overhandHang,
  pose,
  shoulder,
  stance,
  STAND,
  sub,
  torso,
  u,
  type Hand,
  type RigPose,
  type V3,
} from './helpers';
import type { Kit, RigMove } from './types';

const FEET = stance(0.13, -0.04, 8, [0.2, 0, 1]);
const SPLIT: RigPose['feet'] = {
  l: { ankle: [0.12, BODY.ankle, 0.18], toe: [0.05, -0.44, 0.9], knee: [0.15, 0, 1] },
  r: { ankle: [-0.12, 0.11, -0.32], toe: [0, -0.85, 0.5], knee: [-0.1, -0.2, 1] },
};
const SEATED: V3 = [0, 0.56, -0.1];
const SEAT_FEET: RigPose['feet'] = {
  l: { ankle: [0.24, BODY.ankle, 0.38], toe: [0.1, -0.44, 0.9], knee: [0.3, 0.85, 0.4] },
  r: { ankle: [-0.24, BODY.ankle, 0.38], toe: [-0.1, -0.44, 0.9], knee: [-0.3, 0.85, 0.4] },
};
const seatKit = (hips: V3, back = true): Kit[] => [
  { k: 'box', at: [0, (hips[1] - 0.12) / 2, hips[2] + 0.02], size: [0.34, hips[1] - 0.12, 0.38] },
  ...(back ? [{ k: 'box', at: [0, hips[1] + 0.38, hips[2] - 0.22], size: [0.34, 0.75, 0.07] } as Kit] : []),
];

// --- curls -------------------------------------------------------------------------------------------------

type GripKind = 'under' | 'over' | 'neutral';
const FOREARM = 0.31;
/** The palm for a grip kind, with the forearm (and fingers) pointing along `f`. Left hand. */
function palmFor(kind: GripKind, f: V3): V3 {
  if (kind === 'neutral') return [-1, 0, 0];
  return kind === 'under' ? u([0, f[2], -f[1]]) : u([0, -f[2], f[1]]);
}
/** A left hand at the end of a forearm: shoulder → upper arm (`ua`) → forearm (`f`). */
function armEnd(s: V3, ua: V3, f: V3, kind: GripKind, elbow: V3, close = 0.95): Hand {
  const e = add(s, scale(u(ua), 0.251));
  return { grip: add(e, scale(u(f), FOREARM)), dir: u(f), palm: palmFor(kind, u(f)), elbow, close };
}

/** A standing curl: upper arms by the sides, forearms from hanging to up by the shoulders. */
function standingCurl(kind: GripKind, half = 0.04, lean = 0): RigPose[] {
  const s = add(shoulder(STAND, lean, 1), [half, 0, 0]);
  const ua: V3 = [0, -1, 0.05];
  const pole: V3 = [0.1, -0.3, -1];
  return [
    pose(STAND, lean, hands(armEnd(s, ua, [0, -1, 0.08], kind, pole)), FEET),
    pose(STAND, lean, hands(armEnd(s, ua, u([0, 0.86, 0.5]), kind, pole)), FEET),
  ];
}

// --- overhead pressing ---------------------------------------------------------------------------------------

/** The bar at the collarbones (front rack for a press) or locked out overhead. */
function ohp(hips: V3, top: boolean, half = 0.26): { l: Hand; r: Hand } {
  const s = shoulder(hips, 0, 1);
  if (!top) {
    return hands({
      grip: [half, s[1] + 0.03, s[2] + 0.16],
      dir: u([0, 0.95, -0.3]),
      palm: u([0, 0.3, 0.95]),
      elbow: [0.3, -1, 0.5],
      close: 0.95,
    });
  }
  const side = half - BODY.shoulder[0];
  return hands({
    grip: [half, s[1] + Math.sqrt(BODY.reach ** 2 - side ** 2) - 0.02, s[2] + 0.02],
    dir: u([0, 0.95, -0.3]),
    palm: u([0, 0.3, 0.95]),
    elbow: [1, 0, 0],
    close: 0.95,
  });
}
/** Dumbbells (or machine handles) at shoulder height, or pressed overhead; seated. */
function seatedPress(top: boolean, hips = SEATED, palm: V3 = [0, 0, 1]): { l: Hand; r: Hand } {
  const s = shoulder(hips, -4, 1);
  return hands(
    top
      ? { grip: [0.16, s[1] + BODY.reach - 0.04, s[2] + 0.02], dir: [0, 1, 0], palm, elbow: [1, 0, 0], close: 0.95 }
      : { grip: [0.32, s[1] + 0.08, s[2] + 0.06], dir: [0, 1, 0], palm, elbow: [1, -0.8, 0], close: 0.95 },
  );
}

// --- raises ---------------------------------------------------------------------------------------------------

function raiseTo(hips: V3, lean: number, d: V3, palm: V3, elbow: V3): Hand {
  const s = shoulder(hips, lean, 1);
  return { grip: add(s, scale(u(d), BODY.reach - 0.03)), dir: u(d), palm, elbow, close: 0.95 };
}

// --- the batch -------------------------------------------------------------------------------------------------

const PREACHER: V3 = [0, 0.6, -0.18];
const preacherArm = (f: V3): Hand => armEnd(shoulder(PREACHER, 18, 1), [0, -0.7, 0.7], f, 'under', [0.2, -1, -0.2]);

const CONC: V3 = [0, 0.56, -0.1];
function concentration(top: boolean): RigPose {
  const s = shoulder(CONC, 35, -1);
  const r: Hand = {
    ...armEnd(
      [-s[0], s[1], s[2]],
      [0.3, -1, 0.25],
      top ? u([-0.15, 0.85, -0.35]) : u([-0.05, -1, 0.08]),
      'under',
      [0.2, -0.3, -1],
    ),
  };
  const right: Hand = {
    ...r,
    grip: [-r.grip[0], r.grip[1], r.grip[2]],
    dir: [-r.dir[0], r.dir[1], r.dir[2]],
    palm: [-r.palm[0], r.palm[1], r.palm[2]],
    elbow: [-0.2, -0.3, -1],
  };
  return {
    ...pose(
      CONC,
      35,
      { l: flatHand([0.2, 0.6, 0.28], [0, 0, 1], [0.6, 0.3, -1]), r: right },
      {
        l: { ankle: [0.34, BODY.ankle, 0.38], toe: [0.2, -0.44, 0.88], knee: [0.45, 0.8, 0.4] },
        r: { ankle: [-0.34, BODY.ankle, 0.38], toe: [-0.2, -0.44, 0.88], knee: [-0.45, 0.8, 0.4] },
      },
    ),
    head: -20,
  };
}

const INCLINE: V3 = [0, 0.56, 0.12];
const PRONE: V3 = [0, 0.74, -0.32];
const PRONE_FEET: RigPose['feet'] = {
  l: { ankle: [0.15, BODY.ankle, -0.6], toe: [0.05, -0.44, 0.9], knee: [0.2, 0, 1] },
  r: { ankle: [-0.15, BODY.ankle, -0.6], toe: [-0.05, -0.44, 0.9], knee: [-0.2, 0, 1] },
};
const proneKit = (extra: Kit[]): Kit[] => [
  { k: 'box', at: torso(PRONE, 55, [0, 0.32, 0.17]), size: [0.34, 0.8, 0.07], tilt: -55 },
  { k: 'post', from: [0, 0, 0.05], to: torso(PRONE, 55, [0, 0.32, 0.17]) },
  ...extra,
];

const PUSHDOWN_HIPS: V3 = [0, 0.93, -0.06];
function pushdown(kind: GripKind, top: boolean, half: number): { l: Hand; r: Hand } {
  const s = add(shoulder(PUSHDOWN_HIPS, 10, 1), [half - BODY.shoulder[0], 0, 0]);
  const f: V3 = top ? u([0, 0.35, 1]) : u([0, -1, 0.2]);
  return hands(armEnd(s, [0, -1, 0.15], f, kind, [0.15, 0, -1]));
}
const pushdownKit = (handle: number): Kit[] => [
  { k: 'post', from: [0, 0, 0.55], to: [0, 2.1, 0.55] },
  { k: 'handle', width: handle },
  { k: 'cable', from: 'handle', to: [0, 2.0, 0.52] },
];

const FLAT: V3 = [0, 0.535, 0.28];
const flatBench: Kit = { k: 'box', at: [0, 0.215, -0.1], size: [0.3, 0.43, 1.25] };
const lyingOn = (h: { l: Hand; r: Hand }): RigPose => ({
  hips: FLAT,
  pitch: -90,
  flex: -4,
  head: 0,
  ...h,
  feet: {
    l: { ankle: [0.28, BODY.ankle, 0.74], toe: [0.1, -0.44, 0.9], knee: [0.4, 0.85, 0.3] },
    r: { ankle: [-0.28, BODY.ankle, 0.74], toe: [-0.1, -0.44, 0.9], knee: [-0.4, 0.85, 0.3] },
  },
});

/** Seated, forearms along the thighs, only the wrists moving. */
function wrist(palmUp: boolean, up: boolean): RigPose {
  const w: V3 = [0.12, 0.6, 0.47];
  const d = up ? u([0, 0.6, 0.8]) : u([0, -0.7, 0.7]);
  const palm = palmUp ? u([0, d[2], -d[1]]) : u([0, -d[2], d[1]]);
  return {
    ...pose(
      SEATED,
      30,
      hands({ grip: add(w, scale(d, 0.075)), dir: d, palm, elbow: [0.4, -1, -0.3], close: 0.95 }),
      SEAT_FEET,
    ),
    head: -20,
  };
}

export const ARMS: Record<string, RigMove> = {
  // --- shoulders
  overhead_press: move(
    [pose(STAND, 0, ohp(STAND, false), FEET, { head: -8 }), pose(STAND, 0, ohp(STAND, true), FEET)],
    [{ k: 'barbell', plates: true }],
    cam34([0, 1.25, 0], 1.2),
  ),
  push_press: move(
    [
      pose(STAND, 0, ohp(STAND, false), FEET, { head: -8 }),
      pose([0, 0.85, -0.07], 4, ohp([0, 0.85, -0.07], false), stance(0.13, -0.04, 8, [0.25, 0, 1]), { head: -8 }),
      pose(STAND, 0, ohp(STAND, true), FEET),
    ],
    [{ k: 'barbell', plates: true }],
    cam34([0, 1.25, 0], 1.2),
    { pace: 0.9 },
  ),
  db_shoulder_press: move(
    [
      pose(SEATED, -4, seatedPress(false), SEAT_FEET, { head: 0 }),
      pose(SEATED, -4, seatedPress(true), SEAT_FEET, { head: 0 }),
    ],
    [...seatKit(SEATED), { k: 'dumbbells' }],
    cam34([0, 1.1, 0], 1.15),
  ),
  arnold_press: move(
    [
      pose(
        SEATED,
        -4,
        hands({ grip: [0.13, 1.3, 0.12], dir: [0, 1, 0], palm: [0, 0, -1], elbow: [0.2, -1, 0.5], close: 0.95 }),
        SEAT_FEET,
        { head: 0 },
      ),
      pose(
        SEATED,
        -4,
        hands({ grip: [0.28, 1.36, 0.02], dir: [0, 1, 0], palm: [-1, 0, 0], elbow: [1, -0.6, 0.2], close: 0.95 }),
        SEAT_FEET,
        { head: 0 },
      ),
      pose(SEATED, -4, seatedPress(true), SEAT_FEET, { head: 0 }),
    ],
    [...seatKit(SEATED), { k: 'dumbbells' }],
    cam34([0, 1.1, 0], 1.15),
  ),
  machine_shoulder_press: move(
    [
      pose(SEATED, -4, seatedPress(false), SEAT_FEET, { head: 0 }),
      pose(SEATED, -4, seatedPress(true), SEAT_FEET, { head: 0 }),
    ],
    [
      ...seatKit(SEATED),
      { k: 'grips' },
      { k: 'post', from: [0.45, 0, -0.35], to: [0.45, 2.0, -0.35] },
      { k: 'post', from: [-0.45, 0, -0.35], to: [-0.45, 2.0, -0.35] },
    ],
    cam34([0, 1.1, 0], 1.15),
  ),
  landmine_press: move(
    [
      pose(
        [0, 0.92, -0.06],
        8,
        hands({
          grip: [0.05, 1.38, 0.16],
          dir: u([0, 0.9, 0.45]),
          palm: u([0, -0.45, 0.9]),
          elbow: [0.3, -1, 0],
          close: 0.9,
        }),
        SPLIT,
      ),
      pose(
        [0, 0.92, -0.04],
        14,
        hands({
          grip: [0.05, 1.74, 0.6],
          dir: u([0, 0.9, 0.45]),
          palm: u([0, -0.45, 0.9]),
          elbow: [0.4, -1, 0],
          close: 0.9,
        }),
        SPLIT,
      ),
    ],
    [{ k: 'landmine', pivot: [0, 0.05, 1.7] }],
    camSide([0, 1.1, 0.4], 1.2),
  ),
  lateral_raise: move(
    [
      pose(STAND, 0, hands(neutralHang([0.26, 0.88, 0.02])), FEET),
      pose(STAND, 0, hands(raiseTo(STAND, 0, [1, -0.05, 0.12], [0, -1, 0], [0, 0.5, -1])), FEET),
    ],
    [{ k: 'dumbbells' }],
    cam34([0, 1.15, 0], 1.15),
  ),
  cable_lateral_raise: move(
    [
      pose(STAND, 0, { l: neutralHang([0.18, 0.9, 0.1]), r: handsOnHips(STAND).r }, FEET),
      pose(
        STAND,
        0,
        { l: raiseTo(STAND, 0, [1, -0.05, 0.12], [0, -1, 0], [0, 0.5, -1]), r: handsOnHips(STAND).r },
        FEET,
      ),
    ],
    [
      { k: 'post', from: [-0.45, 0, 0.1], to: [-0.45, 2.0, 0.1] },
      { k: 'grips', sides: ['l'] },
      { k: 'cable', from: 'l', to: [-0.42, 0.15, 0.1] },
    ],
    cam34([0, 1.15, 0], 1.15),
  ),
  front_raise: move(
    [
      pose(STAND, 0, hands(overhandHang([0.16, 0.88, 0.06])), FEET),
      pose(STAND, 0, hands(raiseTo(STAND, 0, [0.04, -0.03, 1], [0, -1, 0], [0.3, -0.2, -1])), FEET),
    ],
    [{ k: 'dumbbells' }],
    camSide([0, 1.15, 0.2], 1.15),
  ),
  upright_row: move(
    [
      pose(STAND, 0, hands(overhandHang([0.14, 0.88, 0.07])), FEET),
      {
        ...pose(
          STAND,
          0,
          hands({
            grip: [0.12, 1.33, 0.12],
            dir: u([-0.5, -0.85, 0]),
            palm: [0, 0, -1],
            elbow: [1, 0.6, -0.2],
            close: 0.95,
          }),
          FEET,
        ),
        shrug: 6,
      },
    ],
    [{ k: 'barbell', plates: true, plateR: 0.17 }],
    cam34([0, 1.15, 0], 1.15),
  ),
  reverse_fly: move(
    (() => {
      const hips: V3 = [0, 0.86, -0.28];
      const s = shoulder(hips, 75, 1);
      return [
        pose(hips, 75, hands(neutralHang([0.22, s[1] - BODY.reach + 0.03, s[2]], [0.4, 0, -1])), FEET, { head: -25 }),
        pose(hips, 75, hands(raiseTo(hips, 75, [1, 0.05, 0.05], [0, -1, 0], [0, 0.5, -1])), FEET, { head: -25 }),
      ];
    })(),
    [{ k: 'dumbbells' }],
    cam34([0, 0.95, 0], 1.15),
  ),
  cable_rear_delt_fly: move(
    [
      pose(
        STAND,
        0,
        hands({ grip: [-0.08, 1.42, 0.5], dir: [0, 0, 1], palm: [-1, 0, 0], elbow: [1, 0, 0], close: 0.9 }),
        FEET,
      ),
      pose(STAND, 0, hands(raiseTo(STAND, 0, [1, 0, -0.05], [0, 0, 1], [0, 0.4, -1])), FEET),
    ],
    [
      { k: 'post', from: [0.8, 0, 0.9], to: [0.8, 2.0, 0.9] },
      { k: 'post', from: [-0.8, 0, 0.9], to: [-0.8, 2.0, 0.9] },
      { k: 'grips' },
      { k: 'cable', from: 'l', to: [-0.78, 1.45, 0.88] },
      { k: 'cable', from: 'r', to: [0.78, 1.45, 0.88] },
    ],
    camBack([0, 1.2, 0.2], 1.25),
  ),
  y_raise: move(
    (() => {
      const s = shoulder(PRONE, 55, 1);
      const up = axes(55).up;
      return [
        pose(PRONE, 55, hands(neutralHang([0.22, s[1] - BODY.reach + 0.02, s[2]], [0.4, 0, -1])), PRONE_FEET, {
          head: -15,
        }),
        pose(
          PRONE,
          55,
          hands(raiseTo(PRONE, 55, u([0.5, up[1] * 0.85, up[2] * 0.85]), u([-0.3, -0.85, 0.4]), [0.5, 0.5, -0.6])),
          PRONE_FEET,
          {
            head: -10,
          },
        ),
      ];
    })(),
    proneKit([{ k: 'dumbbells' }]),
    cam34([0, 0.9, 0], 1.15),
  ),

  // --- biceps
  biceps_curl: move(standingCurl('under', 0.04), [{ k: 'dumbbells' }], cam34([0, 1.1, 0], 1.1)),
  barbell_curl: move(
    standingCurl('under', 0.02),
    [{ k: 'barbell', plates: true, plateR: 0.17 }],
    cam34([0, 1.1, 0], 1.1),
  ),
  ez_bar_curl: move(
    standingCurl('under', -0.03),
    [{ k: 'barbell', plates: true, plateR: 0.15, length: 1.3 }],
    cam34([0, 1.1, 0], 1.1),
  ),
  hammer_curl: move(standingCurl('neutral', 0.04), [{ k: 'dumbbells' }], cam34([0, 1.1, 0], 1.1)),
  cable_curl: move(
    standingCurl('under', 0.0),
    [
      { k: 'post', from: [0, 0, 0.6], to: [0, 1.6, 0.6] },
      { k: 'handle', width: 0.5 },
      { k: 'cable', from: 'handle', to: [0, 0.15, 0.58] },
    ],
    cam34([0, 1.0, 0.15], 1.15),
  ),
  reverse_curl: move(
    standingCurl('over', -0.03),
    [{ k: 'barbell', plates: true, plateR: 0.15, length: 1.3 }],
    cam34([0, 1.1, 0], 1.1),
  ),
  zottman_curl: move(
    (() => {
      const s = add(shoulder(STAND, 0, 1), [0.04, 0, 0]);
      const ua: V3 = [0, -1, 0.05];
      const pole: V3 = [0.1, -0.3, -1];
      const down: V3 = [0, -1, 0.08];
      const up = u([0, 0.86, 0.5]);
      const at = (f: V3, k: GripKind) => pose(STAND, 0, hands(armEnd(s, ua, f, k, pole)), FEET);
      return [
        at(down, 'under'),
        at(up, 'under'),
        at(up, 'neutral'),
        at(up, 'over'),
        at(down, 'over'),
        at(down, 'neutral'),
      ];
    })(),
    [{ k: 'dumbbells' }],
    cam34([0, 1.1, 0], 1.1),
    { still: 3, pace: 1.0 },
  ),
  incline_db_curl: move(
    (() => {
      const s = shoulder(INCLINE, -50, 1);
      const feet: RigPose['feet'] = {
        l: { ankle: [0.28, BODY.ankle, 0.58], toe: [0.1, -0.44, 0.9], knee: [0.4, 0.85, 0.3] },
        r: { ankle: [-0.28, BODY.ankle, 0.58], toe: [-0.1, -0.44, 0.9], knee: [-0.4, 0.85, 0.3] },
      };
      const at = (f: V3) => ({
        ...pose(INCLINE, -50, hands(armEnd(add(s, [0.03, 0, 0]), [0, -1, 0], f, 'under', [0.1, -0.3, -1])), feet),
        head: 0,
      });
      return [at([0, -1, 0]), at(u([0, 0.7, 0.7]))];
    })(),
    [
      { k: 'box', at: torso(INCLINE, -50, [0, 0.42, -0.15]), size: [0.3, 0.95, 0.07], tilt: 50 },
      { k: 'post', from: [0, 0, -0.25], to: torso(INCLINE, -50, [0, 0.42, -0.15]) },
      { k: 'box', at: [0, 0.22, 0.17], size: [0.32, 0.44, 0.38] },
      { k: 'dumbbells' },
    ],
    cam34([0, 0.9, -0.1], 1.1),
  ),
  preacher_curl: move(
    [
      { ...pose(PREACHER, 18, hands(preacherArm(u([0, -0.55, 0.84]))), SEAT_FEET), head: -10 },
      { ...pose(PREACHER, 18, hands(preacherArm(u([0, 0.85, 0.35]))), SEAT_FEET), head: -10 },
    ],
    [
      { k: 'box', at: [0, 0.22, -0.16], size: [0.34, 0.44, 0.38] },
      { k: 'box', at: torso(PREACHER, 18, [0, 0.36, 0.3]), size: [0.5, 0.36, 0.06], tilt: -45 },
      { k: 'post', from: [0, 0, 0.25], to: torso(PREACHER, 18, [0, 0.36, 0.3]) },
      { k: 'barbell', plates: true, plateR: 0.15, length: 1.3 },
    ],
    cam34([0, 0.95, 0.1], 1.1),
  ),
  concentration_curl: move(
    [concentration(false), concentration(true)],
    [
      { k: 'box', at: [0, 0.22, -0.08], size: [0.5, 0.44, 0.4] },
      { k: 'dumbbells', sides: ['r'] },
    ],
    { at: [-2.0, 1.3, 2.3], look: [0, 0.7, 0.1] },
  ),
  spider_curl: move(
    (() => {
      const s = shoulder(PRONE, 55, 1);
      const at = (f: V3) => ({
        ...pose(PRONE, 55, hands(armEnd(add(s, [0.02, 0, 0]), [0, -1, 0], f, 'under', [0.1, 0.3, -1])), PRONE_FEET),
        head: -15,
      });
      return [at([0, -1, 0]), at(u([0, 0.3, 0.95]))];
    })(),
    proneKit([{ k: 'dumbbells' }]),
    cam34([0, 0.85, 0], 1.15),
  ),

  // --- triceps
  triceps_pushdown: move(
    [
      pose(PUSHDOWN_HIPS, 10, pushdown('over', true, 0.16), FEET),
      pose(PUSHDOWN_HIPS, 10, pushdown('over', false, 0.16), FEET),
    ],
    pushdownKit(0.5),
    cam34([0, 1.1, 0.15], 1.15),
  ),
  rope_pushdown: move(
    [
      pose(PUSHDOWN_HIPS, 10, pushdown('neutral', true, 0.08), FEET),
      pose(PUSHDOWN_HIPS, 10, pushdown('neutral', false, 0.18), FEET),
    ],
    pushdownKit(0.14),
    cam34([0, 1.1, 0.15], 1.15),
  ),
  overhead_triceps_extension: move(
    (() => {
      const s = shoulder(STAND, 0, 1);
      const at = (f: V3) =>
        pose(STAND, 0, hands(armEnd(add(s, [-0.12, 0, 0]), [0, 1, 0.1], f, 'neutral', [0.2, 0.3, 1], 0.7)), FEET, {
          head: 0,
        });
      return [at(u([0, -0.8, -0.6])), at([0, 1, 0.05])];
    })(),
    [{ k: 'goblet' }],
    camSide([0, 1.45, 0], 1.4),
  ),
  cable_overhead_extension: move(
    (() => {
      const hips: V3 = [0, 0.9, -0.04];
      const s = shoulder(hips, 28, 1);
      const ua = u([0, 0.75, 0.66]);
      const at = (f: V3) =>
        pose(hips, 28, hands(armEnd(add(s, [-0.1, 0, 0]), ua, f, 'neutral', [0.2, -0.3, 1])), SPLIT, { head: -10 });
      return [at(u([0, -0.4, -0.92])), at(ua)];
    })(),
    [
      { k: 'post', from: [0, 0, -0.9], to: [0, 2.0, -0.9] },
      { k: 'handle', width: 0.14 },
      { k: 'cable', from: 'handle', to: [0, 1.55, -0.88] },
    ],
    camSide([0, 1.25, -0.1], 1.35),
  ),
  skull_crusher: move(
    (() => {
      const s = shoulder(FLAT, -90, 1);
      const ua = u([0, 0.95, -0.3]);
      const at = (f: V3) => lyingOn(hands(armEnd(add(s, [-0.05, 0, 0]), ua, f, 'over', [0.2, 0.3, 1])));
      return [at(ua), at(u([0, -0.55, -0.83]))];
    })(),
    [flatBench, { k: 'barbell', plates: true, plateR: 0.15, length: 1.3 }],
    cam34([0, 0.7, -0.15], 1.05),
  ),
  triceps_kickback: move(
    (() => {
      const hips: V3 = [0, 0.86, -0.26];
      const s = shoulder(hips, 70, 1);
      const back = sub([0, 0, 0], axes(70).up);
      const at = (f: V3) =>
        pose(hips, 70, hands(armEnd(add(s, [0.02, 0, 0]), back, f, 'neutral', [0, 0.4, -1])), FEET, { head: -25 });
      return [at([0, -1, 0]), at(back)];
    })(),
    [{ k: 'dumbbells' }],
    camSide([0, 0.9, -0.1], 1.1),
  ),
  bench_dip: move(
    (() => {
      const at = (shoulderY: number, elbow: V3): RigPose => ({
        hips: [0, shoulderY - BODY.shoulder[1], -0.12],
        pitch: 0,
        flex: 0,
        head: 0,
        ...hands({ grip: [0.2, 0.46, -0.24], dir: [0, 0, 1], palm: [0, -1, 0], elbow, close: 0.6 }),
        feet: {
          l: { ankle: [0.12, BODY.ankle, 0.62], toe: [0.05, 0.4, 0.92], knee: [0.15, 0.4, 1] },
          r: { ankle: [-0.12, BODY.ankle, 0.62], toe: [-0.05, 0.4, 0.92], knee: [-0.15, 0.4, 1] },
        },
      });
      return [at(1.0, [0.2, 0, -1]), at(0.72, [0.2, 0.2, -1])];
    })(),
    [{ k: 'box', at: [0, 0.225, -0.38], size: [0.8, 0.45, 0.35] }],
    camSide([0, 0.6, 0.1], 1.05),
  ),
  wrist_curl: move(
    [wrist(true, false), wrist(true, true)],
    [...seatKit(SEATED, false), { k: 'dumbbells' }],
    cam34([0, 0.7, 0.2], 0.9),
  ),
  reverse_wrist_curl: move(
    [wrist(false, false), wrist(false, true)],
    [...seatKit(SEATED, false), { k: 'dumbbells' }],
    cam34([0, 0.7, 0.2], 0.9),
  ),
};
