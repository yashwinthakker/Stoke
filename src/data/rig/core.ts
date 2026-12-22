// Core, HYROX and conditioning in 3D: planks, crunches, leg raises, carries, sleds, ergs, burpees.
import { scale } from '@/lib/rig-ik';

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
  pose,
  shoulder,
  stance,
  STAND,
  torso,
  u,
  type Foot,
  type Hand,
  type RigPose,
  type V3,
} from './helpers';
import type { Kit, RigMove } from './types';

const FEET = stance(0.13, -0.04, 8, [0.2, 0, 1]);
const WIDE = stance(0.24, -0.04, 14, [0.3, 0, 0.95]);

/** Hips a straight leg's length up the body line from the ankles. */
const fromAnkle = (ankle: V3, pitch: number): V3 => add(ankle, scale(axes(pitch).up, 0.87));
/** Hips placed so the shoulders' middle lands at `s` for this lean. */
const hipsUnder = (s: V3, lean: number): V3 => {
  const o = torso([0, 0, 0], lean, [0, BODY.shoulder[1], BODY.shoulder[2]]);
  return [s[0] - o[0], s[1] - o[1], s[2] - o[2]];
};
const toes = (ankle: V3, w = 0.1): RigPose['feet'] => ({
  l: { ankle: add(ankle, [w, 0, 0]), toe: [0, -0.95, 0.3], knee: [0, -1, 0] },
  r: { ankle: add(ankle, [-w, 0, 0]), toe: [0, -0.95, 0.3], knee: [0, -1, 0] },
});

// --- lying on the back (head towards -z) -------------------------------------------------------------------

const BACK: V3 = [0, 0.12, 0];
const KNEES_UP: RigPose['feet'] = {
  l: { ankle: [0.15, BODY.ankle, 0.46], toe: [0.05, -0.44, 0.9], knee: [0.2, 1, 0.1] },
  r: { ankle: [-0.15, BODY.ankle, 0.46], toe: [-0.05, -0.44, 0.9], knee: [-0.2, 1, 0.1] },
};
const TABLETOP: RigPose['feet'] = {
  l: { ankle: [0.11, 0.52, 0.43], toe: [0, 0.2, 0.98], knee: [0.1, 1, 0] },
  r: { ankle: [-0.11, 0.52, 0.43], toe: [0, 0.2, 0.98], knee: [-0.1, 1, 0] },
};
const ARMS_DOWN = hands(flatHand([0.3, 0.03, -0.1], [0, 0, 1], [1, 0.2, 0]));
/** Lying on the back, the upper body curled `flex` degrees off the floor. */
const supine = (h: { l: Hand; r: Hand }, feet: RigPose['feet'], flex = 0, extra: Partial<RigPose> = {}): RigPose => ({
  hips: BACK,
  pitch: -90,
  flex,
  head: flex * 0.3,
  ...h,
  feet,
  ...extra,
});
/** Fingertips by the temples, elbows out, for a body curled `flex` and turned `twist`. */
const temples = (flex: number, twist = 0, hips = BACK, pitch = -90) =>
  hands(
    {
      grip: torso(hips, pitch + flex, [0.12, 0.66, 0.02], twist),
      dir: [0, 0, -1],
      palm: [-1, 0, 0],
      elbow: [1, 0.3, 0.2],
      close: 0.3,
    },
    hips[0],
  );
const crossed = (flex: number, hips = BACK, pitch = -90) => {
  const lean = pitch + flex;
  const f = axes(lean).front;
  return {
    l: {
      grip: torso(hips, lean, [-0.1, 0.38, 0.18]),
      dir: [-1, 0, 0] as V3,
      palm: scale(f, -1),
      elbow: [0.4, 0, 0.3] as V3,
      close: 0.3,
    },
    r: {
      grip: torso(hips, lean, [0.1, 0.36, 0.2]),
      dir: [1, 0, 0] as V3,
      palm: scale(f, -1),
      elbow: [-0.4, 0, 0.3] as V3,
      close: 0.3,
    },
  };
};
const straightLegs = (y: number, z: number, toe: V3): RigPose['feet'] => ({
  l: { ankle: [0.1, y, z], toe, knee: [0, 1, 0] },
  r: { ankle: [-0.1, y, z], toe, knee: [0, 1, 0] },
});

// --- planks and all fours ---------------------------------------------------------------------------------

/** Forearm plank: elbows under the shoulders, forearms forward. Roll tips it onto one side. */
function forearmPlank(lift = 0): RigPose {
  const ankle: V3 = [0, 0.1, -0.88];
  const pitch = 82.5 - lift;
  const hips = fromAnkle(ankle, pitch);
  const z = shoulder(hips, pitch, 1)[2];
  return {
    hips,
    pitch,
    flex: 0,
    head: 0,
    ...hands(flatHand([0.13, 0.03, z + 0.3], [0, 0, 1], [0.2, -1, 0])),
    feet: toes(ankle),
  };
}
function sidePlank(roll: number): RigPose {
  const r = (roll * Math.PI) / 180;
  const up: V3 = [-Math.sin(r), Math.cos(r), 0];
  const across: V3 = [Math.cos(r), Math.sin(r), 0];
  const mid: V3 = [0.62, 0.17, 0];
  const hips = add(mid, scale(up, 0.87));
  const rs = add(hips, add(scale(across, -BODY.shoulder[0]), scale(up, BODY.shoulder[1])));
  const ls = add(hips, add(scale(across, BODY.shoulder[0]), scale(up, BODY.shoulder[1])));
  return {
    hips,
    pitch: 0,
    roll,
    flex: 0,
    head: 0,
    l: { grip: add(ls, [0, BODY.reach - 0.03, 0]), dir: [0, 1, 0], palm: [0, 0, 1], elbow: [0, 0, -1], close: 0.2 },
    r: flatHand([rs[0], 0.03, 0.3], [0, 0, 1], [0, -1, 0]),
    feet: {
      l: { ankle: add(mid, scale(across, 0.1)), toe: [0, 0, 1], knee: [0, 0, 1] },
      r: { ankle: add(mid, scale(across, -0.1)), toe: [0, 0, 1], knee: [0, 0, 1] },
    },
  };
}
const QUAD_HIPS: V3 = [0, 0.5, -0.2];
const quadKnee = (x: number): Foot => ({ ankle: [x, 0.1, -0.66], toe: [0, -0.3, -0.95], knee: [0, -1, 0.3] });
function allFours(reach: 'none' | 'left' | 'right'): RigPose {
  const s = shoulder(QUAD_HIPS, 80, 1);
  const flat = hands(flatHand([0.2, 0.03, s[2]], [0, 0, 1], [0.2, -0.2, -1]));
  const armOut = (x: number): Hand => ({
    grip: [x, 0.62, s[2] + 0.56],
    dir: [0, 0, 1],
    palm: [-Math.sign(x), 0, 0],
    elbow: [0, -1, 0],
    close: 0.4,
  });
  const legOut = (x: number): Foot => ({ ankle: [x, 0.52, -1.04], toe: [0, -0.3, -0.95], knee: [0, -1, 0] });
  return {
    hips: QUAD_HIPS,
    pitch: 80,
    flex: 0,
    head: 0,
    l: reach === 'left' ? armOut(0.2) : flat.l,
    r: reach === 'right' ? armOut(-0.2) : flat.r,
    feet: {
      l: reach === 'right' ? legOut(0.12) : quadKnee(0.12),
      r: reach === 'left' ? legOut(-0.12) : quadKnee(-0.12),
    },
  };
}

// --- hanging --------------------------------------------------------------------------------------------

const BAR_Y = 2.25;
function hanging(lean: number, feet: (hips: V3) => RigPose['feet']): RigPose {
  const s: V3 = [0, BAR_Y - BODY.reach + 0.02, 0.0];
  const hips = hipsUnder(s, lean);
  return {
    hips,
    pitch: lean,
    flex: 0,
    head: 0,
    ...hands({ grip: [0.24, BAR_Y, 0.02], dir: [0, 1, 0], palm: [0, 0, 1], elbow: [1, -0.2, 0], close: 0.95 }),
    feet: feet(hips),
  };
}
const barKit: Kit[] = [
  { k: 'barbell', length: 1.4 },
  { k: 'post', from: [0.7, 0, 0.02], to: [0.7, BAR_Y, 0.02] },
  { k: 'post', from: [-0.7, 0, 0.02], to: [-0.7, BAR_Y, 0.02] },
];

// --- walking and running ------------------------------------------------------------------------------------

/** A stride: one foot planted ahead, the other pushing off behind (`run` lifts the back foot higher). */
function stride(leftAhead: boolean, run = false): RigPose['feet'] {
  const ahead = (x: number): Foot => ({
    ankle: [x, run ? 0.12 : BODY.ankle, 0.26],
    toe: [0, -0.35, 0.94],
    knee: [0, 0, 1],
  });
  const behind = (x: number): Foot =>
    run
      ? { ankle: [x, 0.42, -0.42], toe: [0, -0.55, -0.83], knee: [0, -0.4, 1] }
      : { ankle: [x, 0.17, -0.3], toe: [0, -0.8, 0.6], knee: [0, -0.2, 1] };
  return leftAhead ? { l: ahead(0.11), r: behind(-0.11) } : { l: behind(0.11), r: ahead(-0.11) };
}
/** Bent arms swinging: one forward, one back. */
function swing(hips: V3, lean: number, leftAhead: boolean): { l: Hand; r: Hand } {
  const fwd = (side: 1 | -1): Hand => {
    const s = shoulder(hips, lean, side);
    return {
      grip: add(s, [side * -0.04, -0.22, 0.24]),
      dir: u([side * -0.2, 0.5, 0.85]),
      palm: [-side, 0, 0],
      elbow: [side * 0.1, -1, -0.2],
      close: 0.6,
    };
  };
  const bck = (side: 1 | -1): Hand => {
    const s = shoulder(hips, lean, side);
    return {
      grip: add(s, [side * 0.03, -0.42, -0.18]),
      dir: u([0, -0.2, 0.98]),
      palm: [-side, 0, 0],
      elbow: [side * 0.1, 0.2, -1],
      close: 0.6,
    };
  };
  return leftAhead ? { l: bck(1), r: fwd(-1) } : { l: fwd(1), r: bck(-1) };
}

// --- held objects ---------------------------------------------------------------------------------------------

/** Hands either side of a ball (r ≈ 0.17) centred at `c`. */
const onBall = (c: V3, up: V3 = [0, 1, 0]): { l: Hand; r: Hand } =>
  hands({ grip: add(c, [0.16, 0, 0]), dir: u(up), palm: [-1, 0, 0], elbow: [0.6, -1, -0.2], close: 0.4 }, c[0]);
/** The bar in the front rack (thruster). */
function frontRack(hips: V3, lean: number): { l: Hand; r: Hand } {
  const at = torso(hips, lean, [0, 0.45, 0.14]);
  return hands({
    grip: add(at, [0.24, 0, 0]),
    dir: [0, 0.25, -0.97],
    palm: [0, 0.97, 0.25],
    elbow: [0.25, 0.3, 1],
    close: 0.6,
  });
}
function overhead(hips: V3, half = 0.26): { l: Hand; r: Hand } {
  const s = shoulder(hips, 0, 1);
  const side = half - BODY.shoulder[0];
  return hands({
    grip: [half, s[1] + Math.sqrt(BODY.reach ** 2 - side ** 2) - 0.02, s[2] + 0.02],
    dir: u([0, 0.95, -0.3]),
    palm: u([0, 0.3, 0.95]),
    elbow: [1, 0, 0],
    close: 0.95,
  });
}
const SQUAT_FEET = stance(0.17, -0.06, 15, [0.35, 0, 0.94]);

// --- burpees -------------------------------------------------------------------------------------------------

const PLANK_ANKLE: V3 = [0, 0.1, -0.88];
const HAND_Z = 0.4;
const floorHands = hands(flatHand([0.27, 0.03, HAND_Z], [0, 0, 1], [0.55, 0.25, -0.8]));
const burpeeSquat = (z = 0): RigPose =>
  pose([0, 0.46, -0.16 + z], 45, floorHands, stance(0.16, -0.05 + z, 12, [0.3, 0.3, 1]), { head: -20 });
const chestDown: RigPose = {
  hips: fromAnkle(PLANK_ANKLE, 85),
  pitch: 85,
  flex: 0,
  head: 0,
  ...floorHands,
  feet: toes(PLANK_ANKLE),
};
const armsUp = (hips: V3): { l: Hand; r: Hand } => {
  const s = shoulder(hips, 0, 1);
  return hands({
    grip: [0.26, s[1] + 0.54, s[2] + 0.06],
    dir: [0, 1, 0.1],
    palm: [0, 0, 1],
    elbow: [1, 0, 0],
    close: 0.3,
  });
};
const airborne = (hips: V3): RigPose['feet'] => ({
  l: { ankle: [0.14, hips[1] - 0.84, hips[2] - 0.04], toe: [0.05, -0.85, 0.5], knee: [0.2, 0, 1] },
  r: { ankle: [-0.14, hips[1] - 0.84, hips[2] - 0.04], toe: [-0.05, -0.85, 0.5], knee: [-0.2, 0, 1] },
});

export const CORE: Record<string, RigMove> = {
  // --- core
  plank: move([forearmPlank(), forearmPlank(1.5)], [], camSide([0, 0.3, -0.1], 1.05), { still: 0, pace: 2 }),
  side_plank: move(
    [sidePlank(84), sidePlank(82)],
    [],
    { at: [0.0, 0.9, 3.4], look: [-0.1, 0.4, 0] },
    { still: 0, pace: 2 },
  ),
  crunch: move([supine(temples(0), KNEES_UP), supine(temples(32), KNEES_UP, 32)], [], camSide([0, 0.25, 0], 0.95)),
  sit_up: move(
    [supine(crossed(0), KNEES_UP), { ...supine(crossed(20, BACK, -35), KNEES_UP, 20), pitch: -35 }],
    [{ k: 'box', at: [0, 0.16, 0.36], size: [0.5, 0.06, 0.06] }],
    camSide([0, 0.35, 0], 1.0),
  ),
  bicycle_crunch: move(
    [
      supine(
        temples(28, -28),
        {
          l: { ankle: [0.12, 0.3, 0.86], toe: [0, 0.3, 0.95], knee: [0.1, 1, 0] },
          r: { ankle: [-0.12, 0.38, 0.32], toe: [0, 0.2, 0.98], knee: [-0.1, 1, 0.3] },
        },
        28,
        { twist: -28 },
      ),
      supine(
        temples(28, 28),
        {
          l: { ankle: [0.12, 0.38, 0.32], toe: [0, 0.2, 0.98], knee: [0.1, 1, 0.3] },
          r: { ankle: [-0.12, 0.3, 0.86], toe: [0, 0.3, 0.95], knee: [-0.1, 1, 0] },
        },
        28,
        { twist: 28 },
      ),
    ],
    [],
    cam34([0, 0.25, 0], 0.95),
    { still: 0, pace: 1.0 },
  ),
  reverse_crunch: move(
    [
      supine(ARMS_DOWN, TABLETOP),
      {
        ...supine(
          ARMS_DOWN,
          {
            l: { ankle: [0.11, 0.78, 0.08], toe: [0, 0.6, 0.8], knee: [0.1, 0.6, -0.8] },
            r: { ankle: [-0.11, 0.78, 0.08], toe: [0, 0.6, 0.8], knee: [-0.1, 0.6, -0.8] },
          },
          22,
        ),
        hips: [0, 0.16, 0.04],
        pitch: -112,
      },
    ],
    [],
    camSide([0, 0.3, 0], 0.95),
  ),
  lying_leg_raise: move(
    [
      supine(ARMS_DOWN, straightLegs(0.12, 0.86, [0, 0.6, 0.8])),
      supine(ARMS_DOWN, straightLegs(0.98, 0.06, [0, 0.8, -0.6])),
    ],
    [],
    camSide([0, 0.4, 0.1], 1.0),
  ),
  v_up: move(
    [
      supine(
        hands({ grip: [0.2, 0.05, -1.04], dir: [0, 0, -1], palm: [0, 1, 0], elbow: [0, 1, 0], close: 0.2 }),
        straightLegs(0.1, 0.86, [0, 0.4, 0.9]),
      ),
      {
        ...supine(
          hands({ grip: [0.1, 0.78, 0.48], dir: u([0, 0.3, 1]), palm: [-1, 0, 0], elbow: [0.2, 1, 0], close: 0.2 }),
          straightLegs(0.72, 0.6, [0, 0.6, 0.8]),
          15,
        ),
        hips: [0, 0.13, 0],
        pitch: -45,
      },
    ],
    [],
    camSide([0, 0.4, 0], 1.05),
  ),
  hollow_hold: move(
    [
      supine(
        hands({ grip: [0.16, 0.3, -0.95], dir: [0, 0.2, -1], palm: [0, 1, 0], elbow: [0, 1, 0], close: 0.2 }),
        straightLegs(0.25, 0.84, [0, 0.4, 0.9]),
        18,
      ),
      supine(
        hands({ grip: [0.16, 0.33, -0.94], dir: [0, 0.2, -1], palm: [0, 1, 0], elbow: [0, 1, 0], close: 0.2 }),
        straightLegs(0.28, 0.84, [0, 0.4, 0.9]),
        20,
      ),
    ],
    [],
    camSide([0, 0.3, 0], 1.05),
    { still: 0, pace: 2 },
  ),
  dead_bug: move(
    (() => {
      const s = shoulder(BACK, -90, 1);
      const up = (x: number): Hand => ({
        grip: [x, s[1] + 0.55, s[2] + 0.02],
        dir: [0, 1, 0],
        palm: [-Math.sign(x), 0, 0],
        elbow: [0, 0, 1],
        close: 0.4,
      });
      const back = (x: number): Hand => ({
        grip: [x, 0.1, s[2] - 0.55],
        dir: [0, 0, -1],
        palm: [-Math.sign(x), 0, 0],
        elbow: [0, 1, 0],
        close: 0.4,
      });
      const ext = (x: number): Foot => ({ ankle: [x, 0.14, 0.86], toe: [0, 0.4, 0.9], knee: [0, 1, 0] });
      return [
        supine({ l: up(0.2), r: up(-0.2) }, TABLETOP),
        supine({ l: back(0.2), r: up(-0.2) }, { l: TABLETOP.l, r: ext(-0.11) }),
        supine({ l: up(0.2), r: up(-0.2) }, TABLETOP),
        supine({ l: up(0.2), r: back(-0.2) }, { l: ext(0.11), r: TABLETOP.r }),
      ];
    })(),
    [],
    cam34([0, 0.3, 0], 0.95),
    { still: 1, pace: 1.1 },
  ),
  bird_dog: move(
    [allFours('none'), allFours('right'), allFours('none'), allFours('left')],
    [],
    cam34([0, 0.45, 0], 1.0),
    { still: 1, pace: 1.2 },
  ),
  mountain_climber: move(
    (() => {
      const ankle: V3 = [0, 0.1, -0.88];
      const hips = fromAnkle(ankle, 70);
      const z = shoulder(hips, 70, 1)[2];
      const h = hands(flatHand([0.27, 0.03, z], [0, 0, 1], [0.5, 0.2, -0.8]));
      const drive = (x: number): Foot => ({ ankle: [x, 0.2, -0.22], toe: [0, -0.8, 0.6], knee: [0, -0.4, 1] });
      const t = toes(ankle);
      return [
        { hips, pitch: 70, flex: 0, head: 0, ...h, feet: { l: drive(0.1), r: t.r } },
        { hips, pitch: 70, flex: 0, head: 0, ...h, feet: { l: t.l, r: drive(-0.1) } },
      ];
    })(),
    [],
    camSide([0, 0.4, -0.1], 1.05),
    { still: 0, pace: 0.5 },
  ),
  ab_wheel: move(
    (() => {
      const kneel = (x: number): Foot => ({ ankle: [x, 0.08, -0.82], toe: [0, -0.3, -0.95], knee: [0, -1, 0.4] });
      const feet = { l: kneel(0.11), r: kneel(-0.11) };
      const at = (hips: V3, pitch: number, z: number): RigPose => ({
        hips,
        pitch,
        flex: 0,
        head: 0,
        ...hands({ grip: [0.08, 0.12, z], dir: [0, -0.3, 1], palm: [0, -1, 0], elbow: [0.3, -0.2, -1], close: 0.95 }),
        feet,
      });
      return [at([0, 0.55, -0.26], 55, 0.32), at([0, 0.32, 0.0], 84, 1.02)];
    })(),
    [{ k: 'wheel' }],
    camSide([0, 0.35, 0.4], 1.25),
  ),
  russian_twist: move(
    (() => {
      const hips: V3 = [0, 0.13, 0];
      const feet: RigPose['feet'] = {
        l: { ankle: [0.1, 0.24, 0.55], toe: [0, 0.2, 0.98], knee: [0.1, 1, 0] },
        r: { ankle: [-0.1, 0.24, 0.55], toe: [0, 0.2, 0.98], knee: [-0.1, 1, 0] },
      };
      const at = (twist: number): RigPose => ({
        hips,
        pitch: -42,
        flex: 8,
        head: 10,
        twist,
        ...onBall(torso(hips, -34, [0, 0.3, 0.36], twist), u([0, 0.3, 1])),
        feet,
      });
      return [at(-35), at(35)];
    })(),
    [{ k: 'ball', r: 0.14 }],
    cam34([0, 0.35, 0.1], 0.95),
    { still: 0, pace: 0.9 },
  ),
  hanging_leg_raise: move(
    [
      hanging(0, (h) => straightLegs(h[1] - 0.86, h[2] + 0.02, [0, -0.6, 0.8])),
      hanging(-12, (h) => straightLegs(h[1] + 0.02, h[2] + 0.86, [0, 0.6, 0.8])),
    ],
    barKit,
    cam34([0, 1.5, 0], 1.35),
  ),
  toes_to_bar: move(
    [
      hanging(0, (h) => straightLegs(h[1] - 0.86, h[2] + 0.02, [0, -0.6, 0.8])),
      hanging(-35, () => straightLegs(BAR_Y - 0.12, 0.16, [0, 0.9, -0.4])),
    ],
    barKit,
    cam34([0, 1.6, 0], 1.35),
  ),
  cable_crunch: move(
    (() => {
      const hips: V3 = [0, 0.52, -0.04];
      const kneel = (x: number): Foot => ({ ankle: [x, 0.08, -0.5], toe: [0, -0.3, -0.95], knee: [0, -1, 0.5] });
      const at = (pitch: number, flex: number): RigPose => ({
        hips,
        pitch,
        flex,
        head: 0,
        ...hands({
          grip: torso(hips, pitch + flex, [0.08, 0.66, 0.08]),
          dir: [0, 1, 0],
          palm: [-1, 0, 0],
          elbow: [0.3, -0.6, 1],
          close: 0.9,
        }),
        feet: { l: kneel(0.12), r: kneel(-0.12) },
      });
      return [at(10, 0), at(28, 45)];
    })(),
    [
      { k: 'post', from: [0, 0, 0.55], to: [0, 2.1, 0.55] },
      { k: 'handle', width: 0.16 },
      { k: 'cable', from: 'handle', to: [0, 2.0, 0.52] },
    ],
    camSide([0, 0.75, 0.1], 1.1),
  ),
  woodchopper: move(
    [
      {
        ...pose(
          [0, 0.9, -0.04],
          4,
          hands(
            {
              grip: [-0.36, 1.66, 0.36],
              dir: u([-0.5, 0.6, 0.6]),
              palm: u([0.5, 0.6, -0.6]),
              elbow: [0.3, -1, 0],
              close: 0.95,
            },
            -0.4,
          ),
          WIDE,
        ),
        twist: -40,
      },
      {
        ...pose(
          [0, 0.84, -0.04],
          14,
          hands(
            {
              grip: [0.38, 0.78, 0.36],
              dir: u([0.4, -0.7, 0.6]),
              palm: u([-0.4, -0.5, -0.7]),
              elbow: [-0.2, -1, -0.3],
              close: 0.95,
            },
            0.34,
          ),
          WIDE,
        ),
        twist: 35,
      },
    ],
    [
      { k: 'post', from: [-1.0, 0, 0.6], to: [-1.0, 2.1, 0.6] },
      { k: 'handle', width: 0.1 },
      { k: 'cable', from: 'handle', to: [-0.97, 2.0, 0.58] },
    ],
    cam34([0, 1.1, 0.1], 1.25),
  ),
  pallof_press: move(
    [
      pose(
        STAND,
        0,
        hands({ grip: [0.04, 1.2, 0.2], dir: [0, 1, 0], palm: [-1, 0, 0], elbow: [0.3, -1, -0.2], close: 0.95 }),
        WIDE,
      ),
      pose(
        STAND,
        0,
        hands({ grip: [0.04, 1.22, 0.62], dir: [0, 0.3, 1], palm: [-1, 0, 0], elbow: [0.3, -1, 0], close: 0.95 }),
        WIDE,
      ),
    ],
    [
      { k: 'post', from: [-1.0, 0, 0.3], to: [-1.0, 2.0, 0.3] },
      { k: 'handle', width: 0.1 },
      { k: 'cable', from: 'handle', to: [-0.97, 1.22, 0.3] },
    ],
    cam34([0, 1.1, 0.1], 1.2),
    { still: 1 },
  ),
  cable_side_bend: move(
    [
      { ...pose(STAND, 0, { l: handsOnHips(STAND).l, r: neutralHang([-0.27, 0.84, -0.02]) }, FEET), side: -14 },
      { ...pose(STAND, 0, { l: handsOnHips(STAND).l, r: neutralHang([-0.25, 0.98, -0.02]) }, FEET), side: 12 },
    ],
    [
      { k: 'post', from: [-0.8, 0, -0.02], to: [-0.8, 2.0, -0.02] },
      { k: 'grips', sides: ['r'] },
      { k: 'cable', from: 'r', to: [-0.78, 0.15, -0.02] },
    ],
    cam34([0, 1.0, 0], 1.2),
  ),

  // --- HYROX and conditioning
  sled_push: move(
    (() => {
      const hips: V3 = [0, 0.84, -0.22];
      const h = hands({
        grip: [0.25, 1.12, 0.72],
        dir: [0, 0.2, 1],
        palm: [-1, 0, 0],
        elbow: [0.4, -1, 0],
        close: 0.95,
      });
      return [pose(hips, 50, h, stride(true), { head: -25 }), pose(hips, 50, h, stride(false), { head: -25 })];
    })(),
    [
      { k: 'box', at: [0, 0.18, 1.1], size: [0.7, 0.25, 0.7] },
      { k: 'post', from: [0.25, 0.3, 0.9], to: [0.25, 1.15, 0.76] },
      { k: 'post', from: [-0.25, 0.3, 0.9], to: [-0.25, 1.15, 0.76] },
    ],
    cam34([0, 0.75, 0.3], 1.3),
    { still: 0, pace: 0.55 },
  ),
  sled_pull: move(
    (() => {
      const hips: V3 = [0, 0.78, -0.18];
      const reach = (x: number): Hand => ({
        grip: [x, 1.12, 0.52],
        dir: u([0, -0.2, 1]),
        palm: [-Math.sign(x), 0, 0],
        elbow: [Math.sign(x) * 0.3, -1, 0],
        close: 0.95,
      });
      const pull = (x: number): Hand => ({
        grip: [x, 0.98, 0.12],
        dir: u([0, -0.2, 1]),
        palm: [-Math.sign(x), 0, 0],
        elbow: [Math.sign(x) * 0.3, -0.3, -1],
        close: 0.95,
      });
      return [
        pose(hips, -8, { l: reach(0.05), r: pull(-0.05) }, WIDE),
        pose(hips, -8, { l: pull(0.05), r: reach(-0.05) }, WIDE),
      ];
    })(),
    [
      { k: 'cable', from: 'l', to: [0, 0.2, 2.4] },
      { k: 'cable', from: 'r', to: [0, 0.2, 2.4] },
      { k: 'box', at: [0, 0.15, 2.6], size: [0.7, 0.25, 0.6] },
    ],
    { at: [5.6, 1.9, 1.6], look: [0, 0.6, 1.2] },
    { still: 0, pace: 0.6 },
  ),
  ski_erg: move(
    [
      pose(
        [0, 0.96, -0.06],
        -2,
        hands({ grip: [0.22, 1.98, 0.3], dir: [0, 1, 0.1], palm: [-1, 0, 0], elbow: [0.6, -0.2, -0.5], close: 0.95 }),
        FEET,
      ),
      pose(
        [0, 0.8, -0.24],
        45,
        hands({ grip: [0.22, 0.84, 0.36], dir: [0, -1, 0.1], palm: [-1, 0, 0], elbow: [0.3, 0, -1], close: 0.95 }),
        stance(0.13, -0.04, 8, [0.25, 0, 1]),
      ),
    ],
    [
      { k: 'post', from: [0, 0, 0.62], to: [0, 2.2, 0.62] },
      { k: 'grips' },
      { k: 'cable', from: 'l', to: [0.12, 2.1, 0.6] },
      { k: 'cable', from: 'r', to: [-0.12, 2.1, 0.6] },
    ],
    camSide([0, 1.1, 0.15], 1.3),
    { pace: 0.8 },
  ),
  rowing_erg: move(
    (() => {
      const plate = (x: number): Foot => ({
        ankle: [x, 0.24, 0.5],
        toe: [0, 0.6, 0.8],
        knee: [Math.sign(x) * 0.2, 1, 0.1],
      });
      const feet = { l: plate(0.12), r: plate(-0.12) };
      const catchHips: V3 = [0, 0.36, -0.02];
      const finishHips: V3 = [0, 0.36, -0.42];
      const cs = shoulder(catchHips, 25, 1);
      return [
        {
          ...pose(
            catchHips,
            25,
            hands({
              grip: [0.15, cs[1] - 0.14, cs[2] + 0.54],
              dir: [0, 0, 1],
              palm: [0, -1, 0],
              elbow: [0.4, -1, 0],
              close: 0.95,
            }),
            feet,
          ),
          head: -5,
        },
        {
          ...pose(
            finishHips,
            -18,
            hands({
              grip: add(torso(finishHips, -18, [0, 0.3, 0.2]), [0.15, 0, 0]),
              dir: [0, 0, 1],
              palm: [0, -1, 0],
              elbow: [0.4, -0.3, -1],
              close: 0.95,
            }),
            feet,
          ),
          head: 5,
        },
      ];
    })(),
    [
      { k: 'box', at: [0, 0.12, 0.1], size: [0.2, 0.1, 2.0] },
      { k: 'box', at: [0, 0.28, 0.56], size: [0.45, 0.3, 0.05], tilt: -35 },
      { k: 'box', at: [0, 0.42, 1.1], size: [0.4, 0.5, 0.3] },
      { k: 'handle', width: 0.5 },
      { k: 'cable', from: 'handle', to: [0, 0.5, 0.96] },
    ],
    camSide([0, 0.55, 0.2], 1.2),
    { pace: 1.0 },
  ),
  burpee: move(
    [
      pose(STAND, 0, hands(neutralHang([0.24, 0.88, 0.0])), FEET),
      burpeeSquat(),
      chestDown,
      burpeeSquat(),
      { ...pose([0, 1.12, -0.04], 0, armsUp([0, 1.12, -0.04]), airborne([0, 1.12, -0.04])) },
    ],
    [],
    cam34([0, 0.75, 0], 1.3),
    { still: 2, pace: 0.7 },
  ),
  burpee_broad_jump: move(
    [
      burpeeSquat(),
      chestDown,
      burpeeSquat(),
      { ...pose([0, 0.92, 0.55], 25, swing([0, 0.92, 0.55], 25, true), airborne([0, 0.92, 0.45])), head: -10 },
      pose([0, 0.6, 1.0], 35, hands(neutralHang([0.26, 0.6, 1.3])), stance(0.16, 1.15, 12, [0.3, 0, 0.95])),
    ],
    [],
    { at: [3.4, 1.4, 1.4], look: [0, 0.55, 0.55] },
    { still: 3, pace: 0.7 },
  ),
  farmers_carry: move(
    [
      pose([0, 0.92, -0.04], 0, hands(neutralHang([0.26, 0.86, -0.02])), stride(true)),
      pose([0, 0.92, -0.04], 0, hands(neutralHang([0.26, 0.86, -0.02])), stride(false)),
    ],
    [
      { k: 'kettlebell', side: 'l', hang: [0, -1, 0] },
      { k: 'kettlebell', side: 'r', hang: [0, -1, 0] },
    ],
    cam34([0, 0.9, 0], 1.2),
    { still: 0, pace: 0.6 },
  ),
  sandbag_lunge: move(
    (() => {
      const bag = (hips: V3) => {
        const at = torso(hips, 0, [0, 0.5, -0.12]);
        return hands({
          grip: add(at, [0.24, 0, 0]),
          dir: [0, 0.6, -0.8],
          palm: [0, 0.8, 0.6],
          elbow: [0.4, -1, 0.3],
          close: 0.6,
        });
      };
      const top: RigPose['feet'] = stance(0.11, -0.04, 6);
      const low: RigPose['feet'] = {
        l: { ankle: [0.11, BODY.ankle, 0.32], toe: [0.05, -0.44, 0.9], knee: [0.1, 0, 1] },
        r: { ankle: [-0.11, 0.11, -0.58], toe: [0, -0.85, 0.5], knee: [-0.05, -0.3, 1] },
      };
      return [pose([0, 0.94, -0.04], 0, bag([0, 0.94, -0.04]), top), pose([0, 0.5, -0.1], 4, bag([0, 0.5, -0.1]), low)];
    })(),
    [{ k: 'sandbag', on: 'shoulders' }],
    camSide([0, 0.8, -0.1], 1.15),
  ),
  sandbag_carry: move(
    (() => {
      const hug = hands({
        grip: [0.13, 1.12, 0.24],
        dir: [-0.6, 0.2, 0.75],
        palm: [0, 1, 0],
        elbow: [0.6, -1, 0],
        close: 0.4,
      });
      return [pose([0, 0.92, -0.06], -4, hug, stride(true)), pose([0, 0.92, -0.06], -4, hug, stride(false))];
    })(),
    [{ k: 'sandbag', on: 'hands' }],
    cam34([0, 0.95, 0], 1.2),
    { still: 0, pace: 0.6 },
  ),
  wall_ball: move(
    [
      pose([0, 0.52, -0.2], 18, onBall(torso([0, 0.52, -0.2], 18, [0, 0.42, 0.3]), u([0, 1, 0.3])), SQUAT_FEET),
      pose([0, 0.97, -0.04], 0, onBall([0, 2.05, 0.18], [0, 1, 0]), stance(0.17, -0.06, 15, [0.3, 0, 1], 0.12)),
    ],
    [{ k: 'ball' }, { k: 'box', at: [0, 1.6, 0.95], size: [1.6, 3.2, 0.1] }],
    camSide([0, 1.2, 0.2], 1.45),
    { still: 0, pace: 1.0 },
  ),
  med_ball_slam: move(
    [
      pose([0, 0.99, -0.04], -4, onBall([0, 2.05, 0.02]), stance(0.16, -0.04, 10, [0.2, 0, 1], 0.12)),
      {
        ...pose([0, 0.66, -0.36], 70, onBall([0, 0.19, 0.38], [0, -1, 0.2]), stance(0.2, -0.04, 12, [0.3, 0, 1])),
        head: -20,
      },
    ],
    [{ k: 'ball' }],
    cam34([0, 0.95, 0], 1.3),
    { still: 0, pace: 0.8 },
  ),
  thruster: move(
    [
      pose([0, 0.52, -0.2], 16, frontRack([0, 0.52, -0.2], 16), SQUAT_FEET),
      pose(STAND, 0, overhead(STAND), SQUAT_FEET),
    ],
    [{ k: 'barbell', plates: true }],
    cam34([0, 1.1, 0], 1.25),
    { still: 0, pace: 1.0 },
  ),
  battle_ropes: move(
    (() => {
      const hips: V3 = [0, 0.74, -0.16];
      const rope = (x: number, y: number): Hand => ({
        grip: [x, y, 0.38],
        dir: [0, 0, 1],
        palm: [-Math.sign(x), 0, 0],
        elbow: [Math.sign(x) * 0.3, -1, -0.2],
        close: 0.95,
      });
      return [
        pose(hips, 22, { l: rope(0.24, 1.08), r: rope(-0.24, 0.78) }, WIDE, { head: -10 }),
        pose(hips, 22, { l: rope(0.24, 0.78), r: rope(-0.24, 1.08) }, WIDE, { head: -10 }),
      ];
    })(),
    [{ k: 'ropes', anchor: [0, 0.1, 2.6] }],
    { at: [2.8, 1.5, 3.0], look: [0, 0.6, 0.9] },
    { still: 0, pace: 0.4 },
  ),
  box_step_over: move(
    [
      pose([0, 0.94, -0.6], 0, swing([0, 0.94, -0.6], 0, true), stance(0.11, -0.6, 6)),
      pose([0, 0.9, -0.42], 12, swing([0, 0.9, -0.42], 12, false), {
        l: { ankle: [0.11, 0.6, -0.08], toe: [0.03, -0.44, 0.9], knee: [0.1, 0, 1] },
        r: { ankle: [-0.11, BODY.ankle, -0.62], toe: [0, -0.7, 0.7], knee: [-0.05, 0, 1] },
      }),
      pose([0, 1.46, 0.0], 2, swing([0, 1.46, 0.0], 2, true), stance(0.11, 0.0, 6, [0.2, 0, 1], 0.6)),
      pose([0, 1.1, 0.34], 4, swing([0, 1.1, 0.34], 4, false), {
        l: { ankle: [0.11, 0.6, 0.08], toe: [0.03, -0.44, 0.9], knee: [0.1, 0, 1] },
        r: { ankle: [-0.11, BODY.ankle, 0.62], toe: [0, -0.44, 0.9], knee: [-0.05, 0, 1] },
      }),
    ],
    [{ k: 'box', at: [0, 0.26, 0.0], size: [0.6, 0.52, 0.5] }],
    camSide([0, 0.95, 0], 1.3),
    { still: 2, pace: 0.8 },
  ),
  jump_rope: move(
    (() => {
      const rope = (hips: V3) =>
        hands({
          grip: add(hips, [0.3, 0.05, 0.08]),
          dir: [0.2, 0, 1],
          palm: [-0.3, 1, 0],
          elbow: [0.4, -0.2, -1],
          close: 0.95,
        });
      const low: V3 = [0, 0.92, -0.04];
      const high: V3 = [0, 1.0, -0.04];
      const onToes = (y: number): RigPose['feet'] => ({
        l: { ankle: [0.1, y, -0.04], toe: [0.03, -0.7, 0.7], knee: [0.15, 0, 1] },
        r: { ankle: [-0.1, y, -0.04], toe: [-0.03, -0.7, 0.7], knee: [-0.15, 0, 1] },
      });
      return [pose(low, 2, rope(low), onToes(0.12)), pose(high, 2, rope(high), onToes(0.2))];
    })(),
    [{ k: 'jumprope' }],
    cam34([0, 0.95, 0], 1.2),
    { still: 1, pace: 0.35 },
  ),
  assault_bike: move(
    (() => {
      const hips: V3 = [0, 0.92, -0.12];
      const crank: V3 = [0, 0.34, 0.24];
      const pedal = (x: number, a: number): Foot => {
        const r = (a * Math.PI) / 180;
        return {
          ankle: add(crank, [x, Math.sin(r) * 0.17 + 0.06, Math.cos(r) * 0.17]),
          toe: [0, -0.2, 0.98],
          knee: [Math.sign(x) * 0.15, 0.3, 1],
        };
      };
      const handle = (x: number, z: number): Hand => ({
        grip: [x, 1.12, z],
        dir: [0, 1, 0.1],
        palm: [-Math.sign(x), 0, 0],
        elbow: [Math.sign(x) * 0.4, -1, -0.3],
        close: 0.95,
      });
      return [
        pose(
          hips,
          18,
          { l: handle(0.25, 0.62), r: handle(-0.25, 0.32) },
          { l: pedal(0.12, -30), r: pedal(-0.12, 150) },
          { twist: -6 },
        ),
        pose(
          hips,
          18,
          { l: handle(0.25, 0.32), r: handle(-0.25, 0.62) },
          { l: pedal(0.12, 150), r: pedal(-0.12, -30) },
          { twist: 6 },
        ),
      ];
    })(),
    [
      { k: 'box', at: [0, 0.83, -0.12], size: [0.28, 0.08, 0.32] },
      { k: 'post', from: [0, 0, -0.1], to: [0, 0.8, -0.1] },
      { k: 'post', from: [0, 0.34, 0.24], to: [0, 0.6, 0.8] },
      { k: 'box', at: [0, 0.55, 0.9], size: [0.2, 0.65, 0.65] },
    ],
    cam34([0, 0.9, 0.2], 1.3),
    { still: 0, pace: 0.5 },
  ),
  treadmill_run: move(
    (() => {
      const hips: V3 = [0, 1.02, -0.04];
      return [
        pose(hips, 8, swing(hips, 8, true), stride(true, true), { head: -2 }),
        pose(hips, 8, swing(hips, 8, false), stride(false, true), { head: -2 }),
      ];
    })(),
    [
      { k: 'box', at: [0, 0.05, 0.0], size: [0.75, 0.1, 1.9] },
      { k: 'post', from: [0.35, 0.1, 0.9], to: [0.35, 1.25, 0.95] },
      { k: 'post', from: [-0.35, 0.1, 0.9], to: [-0.35, 1.25, 0.95] },
      { k: 'box', at: [0, 1.28, 0.95], size: [0.8, 0.1, 0.25] },
    ],
    camSide([0, 0.95, 0], 1.3),
    { still: 0, pace: 0.4 },
  ),
};
