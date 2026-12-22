// Legs and hinges in 3D: squats, lunges, deadlifts, bridges, leg machines, calves.
import {
  add,
  BODY,
  cam34,
  camSide,
  flatHand,
  hands,
  hipsForHang,
  move,
  neutralHang,
  overhandHang,
  shoulder,
  split,
  stance,
  torso,
  type Hand,
  type RigPose,
  type V3,
} from './helpers';
import type { RigMove } from './types';

const STAND: V3 = [0, BODY.hipsStand, -0.04];
const SQUAT_FEET = stance(0.17, -0.06, 15, [0.35, 0, 0.94]);

/** Arms hanging straight from the shoulders, holding something at their sides or in front. */
function hang(hips: V3, lean: number, x: number, z = 0.02, grip: (g: V3) => Hand = neutralHang): { l: Hand; r: Hand } {
  const s = shoulder(hips, lean, 1);
  return hands(grip([hips[0] + x, s[1] - BODY.reach, s[2] + z]), hips[0]);
}

/** The bar across the upper back, hands wide. */
function backRack(hips: V3, lean: number): { l: Hand; r: Hand } {
  const at = torso(hips, lean, [0, 0.47, -0.1]);
  return hands(
    { grip: add(at, [0.42, 0, 0]), dir: [0, 0.95, -0.3], palm: [0, 0.3, 0.95], elbow: [0.35, -0.7, -0.6] },
    hips[0],
  );
}

/** The bar on the front of the shoulders, elbows high (front squat, thruster). */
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

/** A dumbbell held upright at the chest, both hands under its top end (goblet). */
function goblet(hips: V3, lean: number): { l: Hand; r: Hand } {
  const at = torso(hips, lean, [0, 0.45, 0.2]);
  return hands(
    { grip: add(at, [0.05, 0, 0]), dir: [0, 0.6, 0.8], palm: [-0.8, 0.6, 0], elbow: [0.15, -1, 0.1], close: 0.5 },
    hips[0],
  );
}

function pose(
  hips: V3,
  lean: number,
  h: { l: Hand; r: Hand },
  feet: RigPose['feet'],
  extra: Partial<RigPose> = {},
): RigPose {
  return { hips, pitch: lean, flex: 0, head: -lean * 0.25, ...h, feet, ...extra };
}

// --- squats ------------------------------------------------------------------------------------------------

const backSquat = (hips: V3, lean: number) => pose(hips, lean, backRack(hips, lean), SQUAT_FEET);
const frontSquat = (hips: V3, lean: number) => pose(hips, lean, frontRack(hips, lean), SQUAT_FEET);
const gobletSquat = (hips: V3, lean: number) => pose(hips, lean, goblet(hips, lean), SQUAT_FEET);
/** Back on the sled pad, shoulders under its pads, hands on the handles. */
function hackPose(hips: V3): RigPose {
  const h = hands({
    grip: torso(hips, -28, [0.24, 0.5, 0.08]),
    dir: [0, 0.3, 0.95],
    palm: [-0.3, -0.95, 0.2],
    elbow: [1, -0.5, -0.3],
  });
  return pose(hips, -28, h, stance(0.16, 0.2, 12, [0.3, 0, 0.95]), { head: 10 });
}
/** Reclined in the leg press, feet on the sled `reach` metres from the hips along its 45° line. */
function legPress(reach: number): RigPose {
  const hips: V3 = [0, 0.62, -0.1];
  const line: V3 = [0, 0.707, 0.707];
  const foot = (x: number): RigPose['feet']['l'] => ({
    ankle: [x, hips[1] + line[1] * reach, hips[2] + line[2] * reach],
    toe: [0, 0.707, -0.707],
    knee: [x > 0 ? 0.25 : -0.25, 0.7, -0.6],
  });
  return pose(
    hips,
    -60,
    hands(neutralHang([0.32, 0.5, -0.05], [1, 0, -0.5])),
    { l: foot(0.16), r: foot(-0.16) },
    {
      head: 30,
    },
  );
}
const SUMO_FEET = stance(0.32, -0.04, 35, [0.6, 0, 0.8]);

// --- lunges ------------------------------------------------------------------------------------------------

const LUNGE_TOP = split(0.3, -0.48, [0, -0.85, 0.5]);
const LUNGE_LOW = split(0.32, -0.58, [0, -0.85, 0.5]);
const lunge = (hips: V3, feet: RigPose['feet']) => pose(hips, 0, hang(hips, 0, 0.24), feet);

// --- hinges --------------------------------------------------------------------------------------------------

const DL_FEET = stance(0.12, -0.04, 8, [0.2, 0, 1]);
function deadliftAt(gripY: number, gripZ: number, lean: number, half: number, grip = overhandHang): RigPose {
  const hips = hipsForHang([0, gripY, gripZ], lean);
  return pose(hips, lean, hands(grip([half, gripY, gripZ])), DL_FEET, { head: -lean * 0.45 });
}
const standingHold = (half: number, z: number, grip = overhandHang): RigPose =>
  pose(STAND, 0, hang(STAND, 0, half, z, grip), DL_FEET);

export const LEGS: Record<string, RigMove> = {
  back_squat: move(
    [backSquat([0, 0.95, -0.05], 4), backSquat([0, 0.56, -0.28], 38)],
    [{ k: 'barbell', plates: true }],
    cam34([0, 0.85, -0.05]),
    { pace: 1.5 },
  ),
  front_squat: move(
    [frontSquat([0, 0.95, -0.04], 2), frontSquat([0, 0.52, -0.2], 16)],
    [{ k: 'barbell', plates: true }],
    cam34([0, 0.85, 0]),
  ),
  goblet_squat: move(
    [gobletSquat([0, 0.95, -0.04], 2), gobletSquat([0, 0.5, -0.2], 20)],
    [{ k: 'goblet' }],
    cam34([0, 0.8, 0]),
  ),
  sumo_squat: move(
    [
      pose([0, 0.92, -0.04], 4, hang([0, 0.92, -0.04], 4, 0.04, 0.04), SUMO_FEET),
      pose([0, 0.6, -0.12], 12, hang([0, 0.6, -0.12], 12, 0.04, 0.04), SUMO_FEET),
    ],
    [{ k: 'kettlebell', side: 'both' }],
    cam34([0, 0.75, 0]),
  ),
  hack_squat: move(
    [hackPose([0, 0.9, -0.22]), hackPose([0, 0.53, -0.42])],
    [
      { k: 'box', at: [0, 1.05, -0.66], size: [0.5, 1.5, 0.08], tilt: 28 },
      { k: 'box', at: [0, 0.03, 0.22], size: [0.7, 0.06, 0.5] },
    ],
    cam34([0, 0.85, -0.1], 1.1),
  ),
  jump_squat: move(
    [
      pose(
        [0, 0.6, -0.22],
        30,
        hands({
          grip: torso([0, 0.6, -0.22], 30, [0.24, 0.02, -0.32]),
          dir: [0, -0.6, -0.8],
          palm: [-0.3, 0, -0.95],
          elbow: [0.3, 0, -1],
          close: 0.3,
        }),
        SQUAT_FEET,
      ),
      pose(
        [0, 1.12, -0.02],
        0,
        hands({
          grip: torso([0, 1.12, -0.02], 0, [0.24, 1.02, 0.16]),
          dir: [0, 1, 0.15],
          palm: [0, -0.15, 1],
          elbow: [0.4, 0, -1],
          close: 0.3,
        }),
        {
          l: { ankle: [0.15, 0.24, -0.02], toe: [0.1, -0.85, 0.5], knee: [0.2, 0, 1] },
          r: { ankle: [-0.15, 0.24, -0.02], toe: [-0.1, -0.85, 0.5], knee: [-0.2, 0, 1] },
        },
      ),
    ],
    [],
    cam34([0, 1.0, 0], 1.25),
    { still: 0, pace: 0.9 },
  ),
  wall_sit: move(
    [
      pose(
        [0, 0.53, -0.22],
        0,
        hands(flatHand([0.16, 0.62, 0.08], [0, 0, 1], [0.6, 0.3, -1])),
        stance(0.14, 0.22, 6, [0.15, 0, 1]),
        { head: 0 },
      ),
      pose(
        [0, 0.53, -0.22],
        0,
        hands(flatHand([0.16, 0.62, 0.1], [0, 0, 1], [0.6, 0.3, -1])),
        stance(0.14, 0.22, 6, [0.15, 0, 1]),
        { head: 0 },
      ),
    ],
    [{ k: 'box', at: [0, 0.9, -0.42], size: [1.2, 1.8, 0.1] }],
    cam34([0, 0.7, 0]),
    { still: 0 },
  ),
  lunge: move(
    [lunge([0, 0.88, -0.06], LUNGE_TOP), lunge([0, 0.52, -0.1], LUNGE_LOW)],
    [{ k: 'dumbbells' }],
    camSide([0, 0.75, -0.1]),
  ),
  reverse_lunge: move(
    [lunge([0, 0.94, -0.04], stance(0.11, -0.04, 6)), lunge([0, 0.52, -0.1], LUNGE_LOW)],
    [{ k: 'dumbbells' }],
    camSide([0, 0.75, -0.1]),
  ),
  split_squat: move(
    [lunge([0, 0.86, -0.08], LUNGE_LOW), lunge([0, 0.52, -0.1], LUNGE_LOW)],
    [{ k: 'dumbbells' }],
    camSide([0, 0.75, -0.1]),
  ),
  lateral_lunge: move(
    [
      pose([0, 0.92, -0.04], 4, goblet([0, 0.92, -0.04], 4), stance(0.42, -0.04, 12, [0.4, 0, 0.9])),
      pose([0.24, 0.6, -0.16], 26, goblet([0.24, 0.6, -0.16], 26), {
        l: { ankle: [0.42, BODY.ankle, -0.04], toe: [0.15, -0.44, 0.88], knee: [0.3, 0, 1] },
        r: { ankle: [-0.42, BODY.ankle, -0.04], toe: [-0.15, -0.44, 0.88], knee: [-0.2, 0, 1] },
      }),
    ],
    [{ k: 'goblet' }],
    cam34([0, 0.9, 0], 1.1),
  ),
  bulgarian_split_squat: move(
    [
      lunge([0, 0.88, -0.1], {
        l: { ankle: [0.11, BODY.ankle, 0.28], knee: [0.1, 0, 1] },
        r: { ankle: [-0.11, 0.5, -0.62], toe: [0, -0.2, -0.98], knee: [-0.05, -1, 0.2] },
      }),
      lunge([0, 0.52, -0.12], {
        l: { ankle: [0.11, BODY.ankle, 0.3], knee: [0.1, 0, 1] },
        r: { ankle: [-0.11, 0.5, -0.62], toe: [0, -0.2, -0.98], knee: [-0.05, -1, 0.2] },
      }),
    ],
    [{ k: 'dumbbells' }, { k: 'box', at: [-0.11, 0.21, -0.66], size: [0.4, 0.42, 0.35] }],
    camSide([0, 0.7, -0.15]),
  ),
  step_up: move(
    [
      pose([0, 0.82, -0.02], 14, hang([0, 0.82, -0.02], 14, 0.24), {
        l: { ankle: [0.11, 0.5, 0.3], knee: [0.1, 0, 1] },
        r: { ankle: [-0.11, BODY.ankle, -0.12], knee: [-0.05, 0, 1] },
      }),
      pose([0, 1.36, 0.24], 2, hang([0, 1.36, 0.24], 2, 0.24), {
        l: { ankle: [0.11, 0.5, 0.3], knee: [0.1, 0, 1] },
        r: { ankle: [-0.11, 0.78, 0.36], toe: [0, -0.7, 0.7], knee: [-0.05, 0.4, 1] },
      }),
    ],
    [{ k: 'dumbbells' }, { k: 'box', at: [0, 0.21, 0.34], size: [0.6, 0.42, 0.42] }],
    camSide([0, 1.0, 0.15], 1.2),
  ),
  leg_press: move(
    [legPress(0.42), legPress(0.8)].reverse(),
    [
      { k: 'box', at: [0, 0.46, -0.1], size: [0.55, 0.12, 0.5] },
      { k: 'box', at: [0, 0.67, -0.47], size: [0.55, 0.8, 0.08], tilt: 60 },
      { k: 'footPlate', normal: [0, -0.707, -0.707] },
    ],
    camSide([0, 0.8, 0.1], 1.1),
  ),

  // --- hinges --------------------------------------------------------------------------------------------
  deadlift: move(
    [standingHold(0.24, 0.04), deadliftAt(0.225, 0.02, 48, 0.24)],
    [{ k: 'barbell', plates: true }],
    camSide([0, 0.7, 0]),
    { pace: 1.5 },
  ),
  rack_pull: move(
    [standingHold(0.24, 0.04), deadliftAt(0.5, 0.04, 34, 0.24)],
    [
      { k: 'barbell', plates: true },
      { k: 'post', from: [0.6, 0, 0.04], to: [0.6, 1.6, 0.04] },
      { k: 'post', from: [-0.6, 0, 0.04], to: [-0.6, 1.6, 0.04] },
    ],
    camSide([0, 0.8, 0]),
  ),
  romanian_deadlift: move(
    [standingHold(0.23, 0.04), deadliftAt(0.5, 0.06, 72, 0.23)],
    [{ k: 'barbell', plates: true }],
    camSide([0, 0.75, -0.1]),
  ),
  db_rdl: move(
    [standingHold(0.18, 0.04), deadliftAt(0.5, 0.06, 72, 0.18)],
    [{ k: 'dumbbells' }],
    camSide([0, 0.75, -0.1]),
  ),
  sumo_deadlift: move(
    [
      pose(STAND, 0, hang(STAND, 0, 0.17, 0.04, overhandHang), SUMO_FEET),
      { ...deadliftAt(0.225, 0.04, 32, 0.17), feet: SUMO_FEET },
    ],
    [{ k: 'barbell', plates: true }],
    cam34([0, 0.7, 0]),
  ),
  trap_bar_deadlift: move(
    [standingHold(0.27, -0.02, neutralHang), deadliftAt(0.26, -0.02, 34, 0.27, neutralHang)],
    [{ k: 'trapbar' }],
    cam34([0, 0.7, 0]),
  ),
  single_leg_rdl: move(
    [
      pose(STAND, 0, hang(STAND, 0, 0.22, 0.04), {
        l: DL_FEET.l,
        r: { ankle: [-0.11, 0.16, -0.18], toe: [0, -0.7, 0.7], knee: [-0.05, 0, 1] },
      }),
      {
        ...pose([0, 0.88, -0.18], 78, hang([0, 0.88, -0.18], 78, 0.22, 0.04), {
          l: { ankle: [0.11, BODY.ankle, -0.04], knee: [0.1, 0, 1] },
          r: { ankle: [-0.11, 0.74, -1.04], toe: [0, -1, -0.1], knee: [0, -1, 0] },
        }),
        head: -30,
      },
    ],
    [{ k: 'dumbbells', sides: ['r'] }],
    camSide([0, 0.75, -0.2]),
  ),
  good_morning: move(
    [backSquat(STAND, 0), { ...backSquat([0, 0.88, -0.32], 72), feet: DL_FEET, head: -30 }],
    [{ k: 'barbell', plates: true }],
    cam34([0, 0.95, -0.1]),
  ),
  hip_thrust: move(
    [
      pose(
        [0, 0.3, -0.04],
        -60,
        hands({
          grip: torso([0, 0.3, -0.04], -60, [0.34, -0.02, 0.15]),
          dir: [0, 0.4, 0.9],
          palm: [0, -0.9, 0.4],
          elbow: [1, 0.3, -0.2],
        }),
        stance(0.17, 0.45, 8, [0.3, 0.3, 1]),
      ),
      pose(
        [0, 0.56, 0.0],
        -92,
        hands({
          grip: torso([0, 0.56, 0.0], -92, [0.34, -0.02, 0.15]),
          dir: [0, 0, 1],
          palm: [0, -1, 0],
          elbow: [1, 0.3, -0.2],
        }),
        stance(0.17, 0.45, 8, [0.3, 0.3, 1]),
        { head: 30 },
      ),
    ],
    [
      { k: 'box', at: [0, 0.22, -0.56], size: [1.0, 0.44, 0.32] },
      { k: 'barbell', plates: true },
    ],
    cam34([0, 0.5, -0.1]),
  ),
  glute_bridge: move(
    [
      pose(
        [0, 0.14, 0.02],
        -90,
        hands(flatHand([0.26, 0.04, -0.15], [0, 0, 1], [1, 0, 0])),
        stance(0.15, 0.42, 6, [0.2, 0.4, 1]),
        { head: 0 },
      ),
      pose(
        [0, 0.38, 0.02],
        -118,
        hands(flatHand([0.26, 0.04, -0.15], [0, 0, 1], [1, 0, 0])),
        stance(0.15, 0.42, 6, [0.2, 0.4, 1]),
        { head: 28 },
      ),
    ],
    [],
    cam34([0, 0.25, 0]),
  ),
  kettlebell_swing: move(
    [
      {
        ...pose(
          [0, 0.82, -0.3],
          62,
          hands({ grip: [0.04, 0.48, -0.12], dir: [0, -0.6, -0.8], palm: [0, 0.8, -0.6], elbow: [0.2, 0, -1] }),
          stance(0.2, -0.04, 12),
        ),
        head: -25,
      },
      pose(
        [0, 0.95, -0.02],
        -4,
        hands({ grip: [0.04, 1.3, 0.55], dir: [0, 0, 1], palm: [0, -1, 0], elbow: [0.2, -1, 0] }),
        stance(0.2, -0.04, 12),
      ),
    ],
    [{ k: 'kettlebell', side: 'both' }],
    camSide([0, 0.95, 0.1], 1.15),
    { pace: 0.8, still: 0 },
  ),
  cable_kickback: move(
    [
      pose(
        [0, 0.92, -0.06],
        22,
        hands({ grip: [0.06, 1.15, 0.55], dir: [0, 0, 1], palm: [-1, 0, 0], elbow: [1, -0.5, -0.4], close: 0.9 }),
        {
          l: { ankle: [0.11, BODY.ankle, -0.04], knee: [0.1, 0, 1] },
          r: { ankle: [-0.11, 0.14, -0.08], toe: [0, -0.5, 0.86], knee: [-0.05, 0, 1] },
        },
      ),
      pose(
        [0, 0.92, -0.08],
        24,
        hands({ grip: [0.06, 1.15, 0.55], dir: [0, 0, 1], palm: [-1, 0, 0], elbow: [1, -0.5, -0.4], close: 0.9 }),
        {
          l: { ankle: [0.11, BODY.ankle, -0.04], knee: [0.1, 0, 1] },
          r: { ankle: [-0.11, 0.55, -0.72], toe: [0, -0.6, -0.8], knee: [0, -1, 0.1] },
        },
      ),
    ],
    [
      { k: 'post', from: [0, 0, 0.6], to: [0, 2.0, 0.6] },
      { k: 'cable', from: 'ankle_r', to: [0, 0.12, 0.58] },
    ],
    camSide([0, 0.75, 0]),
  ),

  // --- leg machines ------------------------------------------------------------------------------------------
  leg_extension: move(
    [
      pose(
        [0, 0.58, -0.04],
        -8,
        hands(neutralHang([0.3, 0.52, 0.02], [1, 0, -0.3])),
        stance(0.12, 0.47, 0, [0.1, 0, 1], 0.12),
        { head: 0 },
      ),
      pose(
        [0, 0.58, -0.04],
        -8,
        hands(neutralHang([0.3, 0.52, 0.02], [1, 0, -0.3])),
        {
          l: { ankle: [0.12, 0.62, 0.86], toe: [0, 0.4, 0.9], knee: [0.1, 1, 0] },
          r: { ankle: [-0.12, 0.62, 0.86], toe: [0, 0.4, 0.9], knee: [-0.1, 1, 0] },
        },
        { head: 0 },
      ),
    ],
    [
      { k: 'box', at: [0, 0.25, 0.04], size: [0.5, 0.5, 0.48] },
      { k: 'box', at: [0, 0.85, -0.26], size: [0.5, 0.65, 0.08], tilt: 8 },
      { k: 'shinPad' },
    ],
    cam34([0, 0.6, 0.15]),
  ),
  leg_curl: move(
    [
      pose(
        [0, 0.58, -0.04],
        -8,
        hands(neutralHang([0.3, 0.52, 0.02], [1, 0, -0.3])),
        {
          l: { ankle: [0.12, 0.6, 0.86], toe: [0, 0.4, 0.9], knee: [0.1, 1, 0] },
          r: { ankle: [-0.12, 0.6, 0.86], toe: [0, 0.4, 0.9], knee: [-0.1, 1, 0] },
        },
        { head: 0 },
      ),
      pose(
        [0, 0.58, -0.04],
        -8,
        hands(neutralHang([0.3, 0.52, 0.02], [1, 0, -0.3])),
        {
          l: { ankle: [0.12, 0.2, 0.28], toe: [0, -0.3, 0.95], knee: [0.1, 0.3, 1] },
          r: { ankle: [-0.12, 0.2, 0.28], toe: [0, -0.3, 0.95], knee: [-0.1, 0.3, 1] },
        },
        { head: 0 },
      ),
    ],
    [
      { k: 'box', at: [0, 0.25, 0.04], size: [0.5, 0.5, 0.48] },
      { k: 'box', at: [0, 0.85, -0.26], size: [0.5, 0.65, 0.08], tilt: 8 },
      { k: 'box', at: [0, 0.7, 0.3], size: [0.5, 0.07, 0.14] },
      { k: 'shinPad', behind: true },
    ],
    cam34([0, 0.6, 0.15]),
  ),
  lying_leg_curl: move(
    [
      pose(
        [0, 0.74, 0.0],
        90,
        hands(neutralHang([0.26, 0.52, 0.58], [1, 0.4, 0])),
        {
          l: { ankle: [0.1, 0.74, -0.86], toe: [0, -0.5, -0.85], knee: [0.05, -1, 0] },
          r: { ankle: [-0.1, 0.74, -0.86], toe: [0, -0.5, -0.85], knee: [-0.05, -1, 0] },
        },
        { head: 5 },
      ),
      pose(
        [0, 0.74, 0.0],
        90,
        hands(neutralHang([0.26, 0.52, 0.58], [1, 0.4, 0])),
        {
          l: { ankle: [0.1, 1.15, -0.3], toe: [0, 0.4, -0.9], knee: [0.05, -1, 0] },
          r: { ankle: [-0.1, 1.15, -0.3], toe: [0, 0.4, -0.9], knee: [-0.05, -1, 0] },
        },
        { head: 5 },
      ),
    ],
    [
      { k: 'box', at: [0, 0.32, 0.05], size: [0.45, 0.64, 1.3] },
      { k: 'shinPad', behind: true },
    ],
    cam34([0, 0.7, 0]),
  ),
  nordic_curl: move(
    [
      pose(
        [0, 0.53, 0.0],
        0,
        hands({ grip: [0.16, 0.95, 0.26], dir: [0, 1, 0.2], palm: [0, -0.2, 1], elbow: [0.4, -1, 0], close: 0.2 }),
        {
          l: { ankle: [0.1, 0.12, -0.45], toe: [0, -0.3, -0.95], knee: [0.05, 0, 1] },
          r: { ankle: [-0.1, 0.12, -0.45], toe: [0, -0.3, -0.95], knee: [-0.05, 0, 1] },
        },
        { head: 0 },
      ),
      pose(
        [0, 0.36, 0.34],
        56,
        hands({
          grip: [0.16, 0.55, 0.78],
          dir: [0, 0.6, 0.8],
          palm: [0, -0.8, 0.6],
          elbow: [0.4, -1, -0.3],
          close: 0.2,
        }),
        {
          l: { ankle: [0.1, 0.12, -0.45], toe: [0, -0.3, -0.95], knee: [0.05, 0, 1] },
          r: { ankle: [-0.1, 0.12, -0.45], toe: [0, -0.3, -0.95], knee: [-0.05, 0, 1] },
        },
        { head: -10 },
      ),
    ],
    [
      { k: 'box', at: [0, 0.03, -0.12], size: [0.5, 0.06, 0.7] },
      { k: 'box', at: [0, 0.18, -0.5], size: [0.4, 0.06, 0.06] },
    ],
    camSide([0, 0.6, 0.2], 1.3),
  ),
  hip_abduction: move(
    [
      pose(
        [0, 0.6, -0.06],
        -10,
        hands(neutralHang([0.3, 0.55, -0.02], [1, 0, -0.3])),
        {
          l: { ankle: [0.12, 0.34, 0.48], toe: [0, 0.2, 0.98], knee: [0.3, 0.6, 0.7] },
          r: { ankle: [-0.12, 0.34, 0.48], toe: [0, 0.2, 0.98], knee: [-0.3, 0.6, 0.7] },
        },
        { head: 0 },
      ),
      pose(
        [0, 0.6, -0.06],
        -10,
        hands(neutralHang([0.3, 0.55, -0.02], [1, 0, -0.3])),
        {
          l: { ankle: [0.38, 0.34, 0.42], toe: [0.3, 0.2, 0.93], knee: [1, 0.4, 0.3] },
          r: { ankle: [-0.38, 0.34, 0.42], toe: [-0.3, 0.2, 0.93], knee: [-1, 0.4, 0.3] },
        },
        { head: 0 },
      ),
    ],
    [
      { k: 'box', at: [0, 0.27, -0.02], size: [0.5, 0.54, 0.5] },
      { k: 'box', at: [0, 0.9, -0.3], size: [0.5, 0.7, 0.08], tilt: 10 },
    ],
    cam34([0, 0.6, 0.15]),
  ),
  hip_adduction: move(
    [
      pose(
        [0, 0.6, -0.06],
        -10,
        hands(neutralHang([0.3, 0.55, -0.02], [1, 0, -0.3])),
        {
          l: { ankle: [0.4, 0.34, 0.42], toe: [0.3, 0.2, 0.93], knee: [1, 0.4, 0.3] },
          r: { ankle: [-0.4, 0.34, 0.42], toe: [-0.3, 0.2, 0.93], knee: [-1, 0.4, 0.3] },
        },
        { head: 0 },
      ),
      pose(
        [0, 0.6, -0.06],
        -10,
        hands(neutralHang([0.3, 0.55, -0.02], [1, 0, -0.3])),
        {
          l: { ankle: [0.12, 0.34, 0.48], toe: [0, 0.2, 0.98], knee: [0.3, 0.6, 0.7] },
          r: { ankle: [-0.12, 0.34, 0.48], toe: [0, 0.2, 0.98], knee: [-0.3, 0.6, 0.7] },
        },
        { head: 0 },
      ),
    ],
    [
      { k: 'box', at: [0, 0.27, -0.02], size: [0.5, 0.54, 0.5] },
      { k: 'box', at: [0, 0.9, -0.3], size: [0.5, 0.7, 0.08], tilt: 10 },
    ],
    cam34([0, 0.6, 0.15]),
  ),

  // --- calves and shins -----------------------------------------------------------------------------------------
  calf_raise: move(
    [
      pose([0, 1.0, -0.04], 0, hang([0, 1.0, -0.04], 0, 0.24), stance(0.12, -0.02, 6, [0.2, 0, 1], 0.14)),
      pose([0, 1.09, -0.04], 0, hang([0, 1.09, -0.04], 0, 0.24), {
        l: { ankle: [0.12, 0.23, -0.02], toe: [0.03, -0.8, 0.6], knee: [0.2, 0, 1] },
        r: { ankle: [-0.12, 0.23, -0.02], toe: [-0.03, -0.8, 0.6], knee: [-0.2, 0, 1] },
      }),
    ],
    [{ k: 'dumbbells' }, { k: 'box', at: [0, 0.04, 0.08], size: [0.55, 0.08, 0.2] }],
    cam34([0, 0.85, 0], 1.1),
  ),
  seated_calf_raise: move(
    [
      pose(
        [0, 0.6, -0.12],
        4,
        hands(flatHand([0.15, 0.68, 0.3], [0, 0, 1], [0.8, 0.4, -0.5])),
        stance(0.13, 0.36, 4, [0.1, 0.3, 1], 0.15),
        { head: 5 },
      ),
      pose(
        [0, 0.66, -0.12],
        4,
        hands(flatHand([0.15, 0.74, 0.3], [0, 0, 1], [0.8, 0.4, -0.5])),
        {
          l: { ankle: [0.13, 0.22, 0.34], toe: [0, -0.8, 0.6], knee: [0.1, 0.3, 1] },
          r: { ankle: [-0.13, 0.22, 0.34], toe: [0, -0.8, 0.6], knee: [-0.1, 0.3, 1] },
        },
        { head: 5 },
      ),
    ],
    [
      { k: 'box', at: [0, 0.27, -0.14], size: [0.5, 0.54, 0.4] },
      { k: 'box', at: [0, 0.04, 0.44], size: [0.5, 0.08, 0.2] },
    ],
    camSide([0, 0.75, 0.1], 1.1),
  ),
  tibialis_raise: move(
    [
      pose(
        [0, 0.9, -0.26],
        -10,
        hands(flatHand([0.24, 0.85, -0.2], [0, -1, 0], [1, 0, 0], [-1, 0, 0])),
        stance(0.1, 0.26, 4, [0.1, 0, 1]),
      ),
      pose([0, 0.9, -0.26], -10, hands(flatHand([0.24, 0.85, -0.2], [0, -1, 0], [1, 0, 0], [-1, 0, 0])), {
        l: { ankle: [0.1, BODY.ankle, 0.26], toe: [0, 0.35, 0.94], knee: [0.1, 0, 1] },
        r: { ankle: [-0.1, BODY.ankle, 0.26], toe: [0, 0.35, 0.94], knee: [-0.1, 0, 1] },
      }),
    ],
    [{ k: 'box', at: [0, 1.0, -0.44], size: [1.0, 2.0, 0.1] }],
    camSide([0, 0.85, 0], 1.2),
  ),
  box_jump: move(
    [
      pose(
        [0, 0.66, -0.22],
        30,
        hands({
          grip: torso([0, 0.66, -0.22], 30, [0.24, 0.02, -0.32]),
          dir: [0, -0.6, -0.8],
          palm: [-0.3, 0, -0.95],
          elbow: [0.3, 0, -1],
          close: 0.3,
        }),
        stance(0.15, -0.06, 8),
      ),
      pose(
        [0, 1.12, 0.36],
        24,
        hands({
          grip: torso([0, 1.12, 0.36], 24, [0.22, 0.42, 0.4]),
          dir: [0, 0.3, 1],
          palm: [-0.3, -0.9, 0.2],
          elbow: [0.3, -1, 0],
          close: 0.3,
        }),
        stance(0.15, 0.55, 8, [0.3, 0, 0.95], 0.6),
      ),
    ],
    [{ k: 'box', at: [0, 0.26, 0.55], size: [0.6, 0.52, 0.5] }],
    camSide([0, 1.0, 0.25], 1.2),
    { pace: 0.9 },
  ),
};
