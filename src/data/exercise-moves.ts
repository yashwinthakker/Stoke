// How each of Stoke's exercises moves (stick-figure keyframes and kit) and how to do it well
// (form cues and the commonest mistake). Drawn by Stoke, not copied from anywhere. Canvas is
// 120 × 120 with the floor at y 112; the side view faces right. See src/lib/stick-rig.ts for angles.
import type { Pose, Pt } from '@/lib/stick-rig';

type JointName = 'hip' | 'neck' | 'head' | 'shoulder' | 'elbow' | 'wrist' | 'wrist2' | 'knee' | 'ankle' | 'toe';
/** A fixed point, a joint, or a joint plus an offset. */
export type At = Pt | JointName | [JointName, Pt];

export type Prop =
  | { k: 'plate'; at: At; r?: number }
  | { k: 'db'; at: At }
  | { k: 'kb'; at: At }
  | { k: 'ball'; at: At; r?: number }
  | { k: 'line'; from: At; to: At; w?: number }
  | { k: 'rect'; x: number; y: number; w: number; h: number };

export type Move = {
  frames: Pose[];
  props: Prop[];
  /** The frame shown when still (thumbnails, Reduce Motion): the hardest point of the rep. */
  still?: number;
  cues: string[];
  mistake: string;
};

const FLOOR = 112;
const S = (o: Partial<Pose> = {}): Pose => ({
  root: 'ankle',
  at: [56, FLOOR],
  torso: 0,
  thigh: 180,
  shin: 180,
  upper: 180,
  fore: 180,
  ...o,
});
const F = (o: Partial<Pose> = {}): Pose => S({ view: 'front', at: [60, FLOOR], ...o });
const SIT = (o: Partial<Pose> = {}): Pose => S({ root: 'hip', at: [50, 84], thigh: 90, shin: 180, ...o });

const plate = (at: At = 'wrist'): Prop => ({ k: 'plate', at });
const db = (at: At = 'wrist'): Prop => ({ k: 'db', at });
const cable = (to: Pt, from: At = 'wrist'): Prop => ({ k: 'line', from, to, w: 1 });
const tower = (x: number): Prop => ({ k: 'line', from: [x, 6], to: [x, FLOOR], w: 2 });
const bench = (x: number, y: number, w: number): Prop[] => [
  { k: 'rect', x, y, w, h: 4 },
  { k: 'line', from: [x + 4, y + 4], to: [x + 4, FLOOR] },
  { k: 'line', from: [x + w - 4, y + 4], to: [x + w - 4, FLOOR] },
];
const seat = (x: number, y: number): Prop[] => bench(x, y, 22);
const bar = (y: number): Prop => ({ k: 'line', from: [30, y], to: [90, y], w: 2.5 });

// Squat shapes, reused.
const SQUAT_BOTTOM = { thigh: 95, shin: 200, torso: 40 };

export const MOVES: Record<string, Move> = {
  // ----- Legs -----
  back_squat: {
    frames: [S({ upper: 210, fore: 20 }), S({ ...SQUAT_BOTTOM, upper: 235, fore: 35 })],
    props: [{ k: 'plate', at: ['neck', [-4, 2]] }],
    cues: [
      'Bar on your upper back, feet shoulder-width',
      'Sit down and back, knees track over toes',
      'Hips to knee height or lower',
      'Drive up through the whole foot',
    ],
    mistake: 'Heels lifting or knees caving in as you stand up.',
  },
  front_squat: {
    frames: [S({ upper: 100, fore: 300 }), S({ thigh: 95, shin: 205, torso: 20, upper: 105, fore: 300 })],
    props: [{ k: 'plate', at: ['neck', [6, 2]] }],
    cues: [
      'Bar rests on the front of your shoulders',
      'Elbows high, chest up',
      'Sit straight down between your heels',
      'Stand tall without leaning forward',
    ],
    mistake: 'Elbows dropping, so the bar rolls forward.',
  },
  leg_press: {
    frames: [
      S({ root: 'hip', at: [40, 86], torso: 300, thigh: 58, shin: 58, upper: 150, fore: 150 }),
      S({ root: 'hip', at: [40, 86], torso: 300, thigh: 15, shin: 120, upper: 150, fore: 150 }),
    ],
    props: [
      { k: 'line', from: ['hip', [4, 6]], to: ['neck', [-3, 6]], w: 3 },
      { k: 'line', from: ['ankle', [-7, -11]], to: ['ankle', [7, 11]], w: 3 },
    ],
    still: 1,
    cues: [
      'Feet flat, hip-width on the plate',
      'Lower until your knees are near your chest',
      'Keep your lower back on the pad',
      'Push through your heels, stop short of locking',
    ],
    mistake: 'Going so deep that your lower back curls off the pad.',
  },
  leg_extension: {
    frames: [SIT({ torso: 350, upper: 170, fore: 150 }), SIT({ torso: 350, shin: 90, upper: 170, fore: 150 })],
    props: [...seat(36, 88), { k: 'line', from: [36, 88], to: [32, 56], w: 3 }, { k: 'ball', at: 'ankle', r: 3 }],
    still: 1,
    cues: [
      'Knee lined up with the machine’s pivot',
      'Straighten your legs fully',
      'Squeeze the top for a second',
      'Lower slowly',
    ],
    mistake: 'Swinging the weight up instead of lifting it.',
  },
  leg_curl: {
    frames: [
      SIT({ torso: 350, shin: 95, upper: 170, fore: 150 }),
      SIT({ torso: 350, shin: 205, upper: 170, fore: 150 }),
    ],
    props: [...seat(36, 88), { k: 'line', from: [36, 88], to: [32, 56], w: 3 }, { k: 'ball', at: 'ankle', r: 3 }],
    still: 1,
    cues: [
      'Pad just above your heels',
      'Pull your heels down and under',
      'Keep your hips on the seat',
      'Let it back up slowly',
    ],
    mistake: 'Lifting your hips to finish the rep.',
  },
  bulgarian_split_squat: {
    frames: [
      S({ at: [64, FLOOR], thigh: 180, shin: 180, thigh2: 205, shin2: 285, upper: 180, fore: 180, foot2: 210 }),
      S({
        at: [64, FLOOR],
        thigh: 100,
        shin: 192,
        torso: 15,
        thigh2: 180,
        shin2: 280,
        upper: 180,
        fore: 180,
        foot2: 210,
      }),
    ],
    props: [db('wrist'), ...bench(14, 90, 22)],
    still: 1,
    cues: [
      'Back foot laces-down on the bench',
      'Front foot far enough that the knee stays over it',
      'Drop the back knee straight down',
      'Push up through the front heel',
    ],
    mistake: 'Front foot too close, so the knee shoots past the toes.',
  },
  lunge: {
    frames: [
      S({ at: [64, FLOOR], thigh: 170, shin: 180, thigh2: 200, shin2: 205, foot2: 120 }),
      S({ at: [64, FLOOR], thigh: 95, shin: 190, torso: 5, thigh2: 180, shin2: 268, foot2: 200 }),
    ],
    props: [db('wrist')],
    still: 1,
    cues: [
      'Long step forward',
      'Both knees bend to about 90°',
      'Back knee just above the floor',
      'Stay tall, then step through',
    ],
    mistake: 'Short steps that push the front knee far over the toes.',
  },
  sandbag_lunge: {
    frames: [
      S({ at: [64, FLOOR], thigh: 170, shin: 180, thigh2: 200, shin2: 205, foot2: 120, upper: 215, fore: 25 }),
      S({ at: [64, FLOOR], thigh: 95, shin: 190, torso: 5, thigh2: 180, shin2: 268, foot2: 200, upper: 215, fore: 25 }),
    ],
    props: [{ k: 'ball', at: ['neck', [-3, 1]], r: 6 }],
    still: 1,
    cues: [
      'Bag across your upper back',
      'Long steps, back knee touches lightly',
      'Chest up under the load',
      'Keep a steady rhythm',
    ],
    mistake: 'Leaning forward so the bag pulls you off balance.',
  },
  sled_push: {
    frames: [
      S({ root: 'hip', at: [52, 76], torso: 55, upper: 88, fore: 92, thigh: 130, shin: 215, thigh2: 215, shin2: 215 }),
      S({ root: 'hip', at: [52, 76], torso: 55, upper: 88, fore: 92, thigh: 215, shin: 215, thigh2: 130, shin2: 215 }),
    ],
    props: [{ k: 'rect', x: 84, y: 76, w: 22, h: 36 }],
    cues: [
      'Arms locked, hands high on the poles',
      'Lean in at about 45°',
      'Short, fast, driving steps',
      'Push through the balls of your feet',
    ],
    mistake: 'Standing too upright, so the sled stalls.',
  },
  sled_pull: {
    frames: [
      S({ torso: 345, thigh: 165, shin: 195, upper: 65, fore: 70, upper2: 160, fore2: 100 }),
      S({ torso: 345, thigh: 165, shin: 195, upper: 160, fore: 100, upper2: 65, fore2: 70 }),
    ],
    props: [cable([116, 106]), cable([116, 106], 'wrist2'), { k: 'rect', x: 108, y: 100, w: 12, h: 12 }],
    cues: [
      'Feet planted, knees soft',
      'Hand over hand, pull to your hip',
      'Lean back slightly against the sled',
      'Keep the rope moving',
    ],
    mistake: 'Pulling with straight arms and a rounded back.',
  },
  wall_ball: {
    frames: [S({ ...SQUAT_BOTTOM, torso: 25, upper: 140, fore: 330 }), S({ upper: 10, fore: 10 })],
    props: [
      { k: 'ball', at: ['wrist', [0, -3]], r: 6 },
      { k: 'line', from: [112, 6], to: [112, FLOOR], w: 2 },
      { k: 'line', from: [104, 16], to: [112, 16] },
    ],
    still: 0,
    cues: [
      'Ball at your chin, elbows under it',
      'Squat below parallel',
      'Drive up and throw as you stand',
      'Catch and drop straight into the next squat',
    ],
    mistake: 'Throwing with the arms only, without using the legs.',
  },
  burpee_broad_jump: {
    frames: [
      S({ at: [50, FLOOR], thigh: 90, shin: 210, torso: 75, upper: 180, fore: 180 }),
      S({ root: 'wrist', at: [88, FLOOR], torso: 65, thigh: 245, shin: 245, upper: 180, fore: 180 }),
      S({ at: [74, 98], torso: 12, thigh: 120, shin: 205, upper: 35, fore: 20 }),
    ],
    props: [],
    still: 1,
    cues: [
      'Chest to the floor',
      'Snap your feet back under you',
      'Swing your arms and jump forward',
      'Land soft, go straight into the next',
    ],
    mistake: 'Stepping instead of jumping, which loses ground.',
  },
  calf_raise: {
    frames: [
      S({ at: [56, 109], foot: 100, upper: 190, fore: 0 }),
      S({ at: [56, 101], foot: 165, upper: 190, fore: 0 }),
    ],
    props: [
      { k: 'rect', x: 56, y: 109, w: 14, h: 3 },
      { k: 'line', from: ['neck', [-8, -2]], to: ['neck', [8, -2]], w: 3 },
    ],
    still: 1,
    cues: [
      'Balls of your feet on the edge',
      'Lower the heels all the way',
      'Rise as high as you can',
      'Pause at the top',
    ],
    mistake: 'Bouncing at the bottom instead of a full stretch.',
  },
  seated_calf_raise: {
    frames: [
      SIT({ at: [46, 82], shin: 180, foot: 105, upper: 160, fore: 120 }),
      SIT({ at: [46, 82], shin: 172, foot: 145, upper: 160, fore: 120 }),
    ],
    props: [...seat(30, 86), { k: 'rect', x: 56, y: 76, w: 16, h: 4 }, { k: 'rect', x: 66, y: 104, w: 12, h: 3 }],
    still: 1,
    cues: [
      'Pad snug on your lower thighs',
      'Balls of your feet on the step',
      'Full stretch at the bottom',
      'Push up through your big toe',
    ],
    mistake: 'Short, quick reps that miss the stretch.',
  },
  tibialis_raise: {
    frames: [
      S({ at: [56, FLOOR], torso: 345, thigh: 195, shin: 195, foot: 95 }),
      S({ at: [56, FLOOR], torso: 345, thigh: 195, shin: 195, foot: 45 }),
    ],
    props: [{ k: 'line', from: [38, 6], to: [38, FLOOR], w: 2 }],
    still: 1,
    cues: [
      'Back against a wall, feet a step out',
      'Heels stay down',
      'Pull your toes up to your shins',
      'Lower slowly',
    ],
    mistake: 'Feet too close to the wall, so the range is tiny.',
  },
  hip_thrust: {
    frames: [
      S({ at: [80, FLOOR], torso: 290, thigh: 60, shin: 180, upper: 95, fore: 70 }),
      S({ at: [80, FLOOR], torso: 270, thigh: 90, shin: 180, upper: 95, fore: 70 }),
    ],
    props: [
      { k: 'rect', x: 14, y: 92, w: 18, h: 20 },
      { k: 'plate', at: ['hip', [0, -6]] },
    ],
    still: 1,
    cues: [
      'Upper back on the bench, bar over your hips',
      'Feet flat, shins vertical at the top',
      'Drive your hips up and squeeze',
      'Chin tucked, ribs down',
    ],
    mistake: 'Arching the lower back instead of lifting with the glutes.',
  },
  deadlift: {
    frames: [S({ upper: 180, fore: 180 }), S({ thigh: 120, shin: 200, torso: 62, upper: 190, fore: 190 })],
    props: [plate()],
    still: 1,
    cues: [
      'Bar over the middle of your foot',
      'Grip just outside your knees, back flat',
      'Push the floor away, bar close to your legs',
      'Stand tall, hips and knees lock together',
    ],
    mistake: 'Rounding the lower back to reach the bar.',
  },
  romanian_deadlift: {
    frames: [S({ upper: 180, fore: 180 }), S({ thigh: 160, shin: 185, torso: 80, upper: 200, fore: 200 })],
    props: [plate()],
    still: 1,
    cues: [
      'Soft knees, they barely move',
      'Push your hips back',
      'Bar slides down your thighs',
      'Stop when your back would round, then stand',
    ],
    mistake: 'Bending the knees so it turns into a squat.',
  },
  hip_abduction: {
    frames: [
      F({ root: 'hip', at: [60, 80], thigh: 178, shin: 180, upper: 170, fore: 170 }),
      F({ root: 'hip', at: [60, 80], thigh: 150, shin: 165, upper: 170, fore: 170 }),
    ],
    props: [{ k: 'rect', x: 46, y: 82, w: 28, h: 4 }],
    still: 1,
    cues: [
      'Sit tall, back against the pad',
      'Push your knees out',
      'Pause when fully open',
      'Return slowly, don’t let the plates bang',
    ],
    mistake: 'Leaning forward and rocking to move the weight.',
  },
  hip_adduction: {
    frames: [
      F({ root: 'hip', at: [60, 80], thigh: 145, shin: 165, upper: 170, fore: 170 }),
      F({ root: 'hip', at: [60, 80], thigh: 178, shin: 180, upper: 170, fore: 170 }),
    ],
    props: [{ k: 'rect', x: 46, y: 82, w: 28, h: 4 }],
    still: 1,
    cues: [
      'Start with your legs wide',
      'Squeeze your knees together',
      'Hold the squeeze briefly',
      'Open slowly to the stretch',
    ],
    mistake: 'Starting too wide, past a comfortable stretch.',
  },
  back_extension: {
    frames: [
      S({ at: [26, 102], thigh: 225, shin: 225, torso: 150, upper: 150, fore: 330 }),
      S({ at: [26, 102], thigh: 225, shin: 225, torso: 45, upper: 150, fore: 330 }),
    ],
    props: [
      { k: 'rect', x: 16, y: 102, w: 16, h: 4 },
      { k: 'ball', at: ['hip', [3, 3]], r: 4 },
    ],
    still: 1,
    cues: [
      'Pad at your hip crease',
      'Lower with a flat back',
      'Rise until your body is in a straight line',
      'Squeeze your glutes at the top',
    ],
    mistake: 'Swinging up past straight into an arch.',
  },

  // ----- Chest -----
  bench_press: {
    frames: [
      S({ root: 'hip', at: [66, 86], torso: 270, thigh: 100, shin: 180, upper: 0, fore: 0 }),
      S({ root: 'hip', at: [66, 86], torso: 270, thigh: 100, shin: 180, upper: 120, fore: 345 }),
    ],
    props: [...bench(24, 89, 48), plate()],
    still: 1,
    cues: [
      'Eyes under the bar, feet planted',
      'Shoulder blades squeezed together',
      'Lower to your lower chest',
      'Press up and slightly back',
    ],
    mistake: 'Bouncing the bar off your chest.',
  },
  close_grip_bench: {
    frames: [
      S({ root: 'hip', at: [66, 86], torso: 270, thigh: 100, shin: 180, upper: 0, fore: 0 }),
      S({ root: 'hip', at: [66, 86], torso: 270, thigh: 100, shin: 180, upper: 135, fore: 350 }),
    ],
    props: [...bench(24, 89, 48), plate()],
    still: 1,
    cues: [
      'Hands shoulder-width',
      'Elbows tucked close to your sides',
      'Touch the lower chest',
      'Lock out with your triceps',
    ],
    mistake: 'Hands so close that your wrists bend back.',
  },
  incline_bench_press: {
    frames: [
      S({ root: 'hip', at: [60, 88], torso: 300, thigh: 100, shin: 180, upper: 20, fore: 20 }),
      S({ root: 'hip', at: [60, 88], torso: 300, thigh: 100, shin: 180, upper: 140, fore: 20 }),
    ],
    props: [
      { k: 'line', from: ['hip', [3, 6]], to: ['neck', [-5, 5]], w: 3 },
      { k: 'line', from: [54, 94], to: [54, FLOOR] },
      plate(),
    ],
    still: 1,
    cues: [
      'Bench at 30 to 45°',
      'Lower to your upper chest',
      'Elbows slightly in from flared',
      'Press up over your shoulders',
    ],
    mistake: 'Bench set too steep, so it becomes a shoulder press.',
  },
  incline_db_press: {
    frames: [
      S({ root: 'hip', at: [60, 88], torso: 300, thigh: 100, shin: 180, upper: 20, fore: 20 }),
      S({ root: 'hip', at: [60, 88], torso: 300, thigh: 100, shin: 180, upper: 140, fore: 20 }),
    ],
    props: [
      { k: 'line', from: ['hip', [3, 6]], to: ['neck', [-5, 5]], w: 3 },
      { k: 'line', from: [54, 94], to: [54, FLOOR] },
      db(),
    ],
    still: 1,
    cues: [
      'Dumbbells at chest level, palms forward',
      'Lower until you feel a stretch',
      'Press up and slightly together',
      'Control them on the way down',
    ],
    mistake: 'Letting the dumbbells drift too wide at the bottom.',
  },
  cable_fly: {
    frames: [F({ torso: 0, upper: 75, fore: 80 }), F({ torso: 0, upper: 172, fore: 205 })],
    props: [tower(10), tower(110), cable([108, 20]), cable([12, 20], 'wrist2')],
    still: 1,
    cues: [
      'Slight bend in the elbows, keep it fixed',
      'Bring your hands together in front',
      'Squeeze your chest',
      'Open slowly to a stretch',
    ],
    mistake: 'Turning it into a press by bending the elbows more.',
  },
  low_to_high_fly: {
    frames: [F({ torso: 0, upper: 140, fore: 145 }), F({ torso: 0, upper: 340, fore: 15 })],
    props: [tower(10), tower(110), cable([108, 104]), cable([12, 104], 'wrist2')],
    still: 1,
    cues: [
      'Handles low, arms slightly bent',
      'Sweep up and in to chin height',
      'Squeeze your upper chest',
      'Lower under control',
    ],
    mistake: 'Shrugging the shoulders up as the hands rise.',
  },
  dip: {
    frames: [
      S({ root: 'wrist', at: [60, 58], torso: 5, thigh: 190, shin: 220, upper: 180, fore: 180 }),
      S({ root: 'wrist', at: [60, 58], torso: 25, thigh: 200, shin: 230, upper: 262, fore: 150 }),
    ],
    props: [
      { k: 'line', from: [42, 60], to: [80, 60], w: 3 },
      { k: 'line', from: [46, 60], to: [46, FLOOR] },
      { k: 'line', from: [76, 60], to: [76, FLOOR] },
    ],
    still: 1,
    cues: [
      'Start with arms locked, shoulders down',
      'Lean forward a little for chest',
      'Lower until shoulders are at elbow height',
      'Press back up to lockout',
    ],
    mistake: 'Dropping too deep with the shoulders rolling forward.',
  },
  push_up: {
    frames: [
      S({ root: 'wrist', at: [90, FLOOR], torso: 65, thigh: 245, shin: 245, upper: 180, fore: 180 }),
      S({ root: 'wrist', at: [90, FLOOR], torso: 80, thigh: 258, shin: 258, upper: 300, fore: 180 }),
    ],
    props: [],
    still: 1,
    cues: [
      'Hands under your shoulders',
      'Body straight from head to heels',
      'Chest to just above the floor',
      'Elbows at about 45° from your body',
    ],
    mistake: 'Hips sagging so the lower back arches.',
  },

  // ----- Back -----
  barbell_row: {
    frames: [
      S({ thigh: 165, shin: 190, torso: 70, upper: 180, fore: 180 }),
      S({ thigh: 165, shin: 190, torso: 70, upper: 245, fore: 170 }),
    ],
    props: [plate()],
    still: 1,
    cues: [
      'Hinge to about 45°, back flat',
      'Pull the bar to your lower ribs',
      'Lead with your elbows',
      'Lower with control',
    ],
    mistake: 'Standing up as you pull, so the back does the work.',
  },
  seated_cable_row: {
    frames: [
      S({ root: 'hip', at: [40, 98], torso: 20, thigh: 78, shin: 100, upper: 90, fore: 90 }),
      S({ root: 'hip', at: [40, 98], torso: 0, thigh: 78, shin: 100, upper: 200, fore: 90 }),
    ],
    props: [cable([104, 96]), { k: 'rect', x: 80, y: 94, w: 4, h: 16 }, { k: 'rect', x: 26, y: 100, w: 30, h: 4 }],
    still: 1,
    cues: [
      'Sit tall, knees soft',
      'Pull the handle to your belly',
      'Squeeze your shoulder blades',
      'Let your arms reach forward, back stays straight',
    ],
    mistake: 'Rocking the torso back and forth to move the weight.',
  },
  lat_pulldown: {
    frames: [
      S({ root: 'hip', at: [52, 82], torso: 345, thigh: 90, shin: 180, upper: 10, fore: 10 }),
      S({ root: 'hip', at: [52, 82], torso: 345, thigh: 90, shin: 180, upper: 190, fore: 10 }),
    ],
    props: [
      cable([56, 4]),
      { k: 'line', from: ['wrist', [-8, 0]], to: ['wrist', [8, 0]], w: 2.5 },
      ...seat(38, 86),
      { k: 'rect', x: 62, y: 78, w: 14, h: 4 },
    ],
    still: 1,
    cues: [
      'Grip a little wider than shoulders',
      'Lean back slightly, chest up',
      'Pull the bar to your upper chest',
      'Let it rise until your arms are straight',
    ],
    mistake: 'Pulling the bar behind your neck.',
  },
  pull_up: {
    frames: [
      S({ root: 'wrist', at: [60, 16], torso: 0, thigh: 180, shin: 200, upper: 0, fore: 0 }),
      S({ root: 'wrist', at: [60, 16], torso: 355, thigh: 185, shin: 205, upper: 160, fore: 10 }),
    ],
    props: [bar(16)],
    still: 1,
    cues: [
      'Overhand grip, a little wider than shoulders',
      'Start from a dead hang',
      'Pull your chest towards the bar',
      'Lower all the way down',
    ],
    mistake: 'Kicking or half reps that stop short of a full hang.',
  },
  chin_up: {
    frames: [
      S({ root: 'wrist', at: [60, 16], torso: 0, thigh: 180, shin: 200, upper: 0, fore: 0 }),
      S({ root: 'wrist', at: [60, 16], torso: 0, thigh: 185, shin: 205, upper: 165, fore: 5 }),
    ],
    props: [bar(16)],
    still: 1,
    cues: [
      'Palms facing you, shoulder-width',
      'Start from a dead hang',
      'Pull until your chin clears the bar',
      'Lower slowly',
    ],
    mistake: 'Craning the neck to get the chin over.',
  },
  face_pull: {
    frames: [S({ torso: 350, upper: 90, fore: 90 }), S({ torso: 350, upper: 275, fore: 20 })],
    props: [tower(104), cable([102, 34])],
    still: 1,
    cues: [
      'Rope at face height, thumbs back',
      'Pull towards your forehead',
      'Elbows high and wide',
      'Squeeze the backs of your shoulders',
    ],
    mistake: 'Pulling low to the chest, which turns it into a row.',
  },
  reverse_fly: {
    frames: [
      S({ thigh: 165, shin: 190, torso: 70, upper: 180, fore: 180 }),
      S({ thigh: 165, shin: 190, torso: 70, upper: 250, fore: 255 }),
    ],
    props: [db()],
    still: 1,
    cues: ['Hinge forward, back flat', 'Arms slightly bent', 'Raise out to the sides', 'Lead with your little fingers'],
    mistake: 'Using momentum and too heavy a weight.',
  },
  shrug: {
    frames: [F({ upper: 182, fore: 180 }), F({ upper: 182, fore: 180, shrug: 5 })],
    props: [db(), db('wrist2')],
    still: 1,
    cues: [
      'Arms straight, weights at your sides',
      'Lift your shoulders to your ears',
      'Hold for a second',
      'Lower all the way',
    ],
    mistake: 'Rolling the shoulders in circles.',
  },
  rowing_erg: {
    frames: [
      S({ root: 'hip', at: [48, 100], torso: 30, thigh: 45, shin: 140, upper: 92, fore: 92 }),
      S({ root: 'hip', at: [72, 100], torso: 340, thigh: 88, shin: 92, upper: 195, fore: 80 }),
    ],
    props: [{ k: 'line', from: [20, 104], to: [108, 104], w: 2 }, { k: 'ball', at: [112, 92], r: 8 }, cable([104, 92])],
    cues: [
      'Legs, then body, then arms',
      'Arms, then body, then legs on the way back',
      'Handle to your lower ribs',
      'Twice as long coming forward as pushing',
    ],
    mistake: 'Pulling with the arms before the legs have pushed.',
  },
  ski_erg: {
    frames: [S({ upper: 10, fore: 10 }), S({ thigh: 160, shin: 190, torso: 50, upper: 185, fore: 190 })],
    props: [tower(90), cable([88, 12])],
    still: 1,
    cues: [
      'Hands high, arms nearly straight',
      'Pull down using your core and hips',
      'Finish with hands past your hips',
      'Stand tall to reset',
    ],
    mistake: 'Squatting deep instead of hinging at the hips.',
  },
  farmers_carry: {
    frames: [
      S({ thigh: 160, shin: 185, thigh2: 200, shin2: 200, upper: 182, fore: 180 }),
      S({ thigh: 200, shin: 200, thigh2: 160, shin2: 185, upper: 182, fore: 180 }),
    ],
    props: [{ k: 'kb', at: 'wrist' }],
    cues: ['Stand tall, shoulders down', 'Grip hard', 'Short, quick steps', 'Don’t let the weights swing'],
    mistake: 'Leaning to one side or shrugging the shoulders up.',
  },

  // ----- Shoulders -----
  overhead_press: {
    frames: [S({ upper: 160, fore: 355 }), S({ upper: 2, fore: 2 })],
    props: [plate()],
    still: 0,
    cues: [
      'Bar on your front shoulders',
      'Squeeze glutes, ribs down',
      'Press straight up, head moves back then through',
      'Lock out overhead',
    ],
    mistake: 'Leaning back so the lower back arches.',
  },
  lateral_raise: {
    frames: [F({ upper: 172, fore: 172 }), F({ upper: 92, fore: 96 })],
    props: [db(), db('wrist2')],
    still: 1,
    cues: [
      'Slight bend in the elbows',
      'Raise out to the sides to shoulder height',
      'Lead with your elbows',
      'Lower slowly',
    ],
    mistake: 'Swinging the body to throw the weights up.',
  },

  // ----- Arms -----
  biceps_curl: {
    frames: [S({ upper: 182, fore: 180 }), S({ upper: 178, fore: 25 })],
    props: [db()],
    still: 1,
    cues: ['Elbows by your sides', 'Curl the weight to your shoulder', 'Squeeze at the top', 'Lower all the way'],
    mistake: 'Swinging your body to lift the weight.',
  },
  hammer_curl: {
    frames: [S({ upper: 182, fore: 180 }), S({ upper: 178, fore: 30 })],
    props: [db()],
    still: 1,
    cues: ['Palms facing each other', 'Elbows still at your sides', 'Curl up to your shoulder', 'Lower slowly'],
    mistake: 'Elbows drifting forward to help the lift.',
  },
  reverse_curl: {
    frames: [S({ upper: 182, fore: 180 }), S({ upper: 178, fore: 35 })],
    props: [{ k: 'plate', at: 'wrist', r: 4 }],
    still: 1,
    cues: ['Overhand grip on the bar', 'Wrists straight', 'Curl up, elbows still', 'Lower under control'],
    mistake: 'Letting the wrists bend back.',
  },
  incline_db_curl: {
    frames: [
      S({ root: 'hip', at: [58, 86], torso: 330, thigh: 95, shin: 180, upper: 185, fore: 185 }),
      S({ root: 'hip', at: [58, 86], torso: 330, thigh: 95, shin: 180, upper: 190, fore: 35 }),
    ],
    props: [
      { k: 'line', from: ['hip', [-3, 6]], to: ['neck', [-6, 4]], w: 3 },
      { k: 'line', from: [52, 92], to: [52, FLOOR] },
      db(),
    ],
    still: 1,
    cues: [
      'Bench at about 45°, arms hanging straight',
      'Curl without moving the upper arm',
      'Squeeze at the top',
      'Lower to a full stretch',
    ],
    mistake: 'Bringing the elbows forward as you curl.',
  },
  preacher_curl: {
    frames: [
      S({ root: 'hip', at: [46, 84], torso: 10, thigh: 90, shin: 180, upper: 140, fore: 140 }),
      S({ root: 'hip', at: [46, 84], torso: 10, thigh: 90, shin: 180, upper: 140, fore: 5 }),
    ],
    props: [
      { k: 'line', from: ['shoulder', [4, 6]], to: ['elbow', [3, 5]], w: 3 },
      { k: 'plate', at: 'wrist', r: 4 },
      ...seat(32, 88),
    ],
    still: 1,
    cues: [
      'Armpits snug on the pad',
      'Lower until your arms are nearly straight',
      'Curl up without lifting off the pad',
      'Slow on the way down',
    ],
    mistake: 'Dropping the weight fast at the bottom.',
  },
  wrist_curl: {
    frames: [
      S({ root: 'hip', at: [46, 84], torso: 30, thigh: 90, shin: 180, upper: 165, fore: 90 }),
      S({ root: 'hip', at: [46, 84], torso: 30, thigh: 90, shin: 180, upper: 165, fore: 72 }),
    ],
    props: [db(), ...seat(32, 88)],
    still: 1,
    cues: [
      'Forearms on your thighs, wrists past the knees',
      'Let the weight roll to your fingers',
      'Curl your wrist up',
      'Small, slow reps',
    ],
    mistake: 'Lifting the forearms off the thighs.',
  },
  triceps_pushdown: {
    frames: [S({ torso: 10, upper: 172, fore: 55 }), S({ torso: 10, upper: 172, fore: 178 })],
    props: [tower(76), cable([74, 10])],
    still: 1,
    cues: [
      'Elbows pinned to your sides',
      'Push down until your arms are straight',
      'Squeeze the backs of your arms',
      'Let it rise to just above 90°',
    ],
    mistake: 'Elbows flaring out and the shoulders helping.',
  },
  overhead_triceps_extension: {
    frames: [S({ upper: 12, fore: 205 }), S({ upper: 8, fore: 5 })],
    props: [db()],
    still: 0,
    cues: [
      'Both hands on one dumbbell overhead',
      'Elbows point up and stay close',
      'Lower behind your head',
      'Straighten to the top',
    ],
    mistake: 'Elbows flaring wide as you lower.',
  },

  // ----- Core -----
  plank: {
    frames: [
      S({ root: 'wrist', at: [96, FLOOR], torso: 80, thigh: 260, shin: 260, upper: 180, fore: 90 }),
      S({ root: 'wrist', at: [96, FLOOR], torso: 81, thigh: 261, shin: 261, upper: 180, fore: 90 }),
    ],
    props: [],
    cues: [
      'Elbows under your shoulders',
      'Body straight from head to heels',
      'Squeeze glutes and brace your stomach',
      'Breathe steadily',
    ],
    mistake: 'Hips piking up or sagging down.',
  },
  side_plank: {
    frames: [
      S({
        root: 'wrist',
        at: [92, FLOOR],
        torso: 72,
        thigh: 252,
        shin: 252,
        upper: 180,
        fore: 90,
        upper2: 0,
        fore2: 0,
      }),
      S({
        root: 'wrist',
        at: [92, FLOOR],
        torso: 70,
        thigh: 250,
        shin: 250,
        upper: 180,
        fore: 90,
        upper2: 0,
        fore2: 0,
      }),
    ],
    props: [],
    cues: [
      'Elbow under your shoulder',
      'Feet stacked',
      'Lift your hips into a straight line',
      'Hold without letting the hips drop',
    ],
    mistake: 'Hips sinking towards the floor.',
  },
  crunch: {
    frames: [
      S({ root: 'hip', at: [62, 106], torso: 270, thigh: 35, shin: 150, upper: 300, fore: 75 }),
      S({ root: 'hip', at: [62, 106], torso: 305, thigh: 35, shin: 150, upper: 330, fore: 100 }),
    ],
    props: [],
    still: 1,
    cues: [
      'Knees bent, feet flat',
      'Hands lightly at your temples',
      'Curl your shoulders off the floor',
      'Lower slowly',
    ],
    mistake: 'Pulling on your neck with your hands.',
  },
  cable_crunch: {
    frames: [
      S({ at: [30, 110], thigh: 180, shin: 270, foot: 270, torso: 15, upper: 30, fore: 160 }),
      S({ at: [30, 110], thigh: 175, shin: 270, foot: 270, torso: 115, upper: 140, fore: 300 }),
    ],
    props: [tower(70), cable([68, 8])],
    still: 1,
    cues: [
      'Kneel facing the cable, rope by your head',
      'Hips stay still',
      'Curl your ribs down to your hips',
      'Return slowly',
    ],
    mistake: 'Sitting back onto your heels instead of curling.',
  },
  hanging_leg_raise: {
    frames: [
      S({ root: 'wrist', at: [60, 14], torso: 0, thigh: 182, shin: 182, upper: 0, fore: 0 }),
      S({ root: 'wrist', at: [60, 14], torso: 350, thigh: 80, shin: 90, upper: 0, fore: 0 }),
    ],
    props: [bar(14)],
    still: 1,
    cues: [
      'Dead hang, shoulders active',
      'Raise your legs without swinging',
      'Tilt your pelvis up at the top',
      'Lower slowly',
    ],
    mistake: 'Swinging to get the legs up.',
  },
  russian_twist: {
    frames: [
      S({ root: 'hip', at: [58, 102], torso: 335, thigh: 55, shin: 115, upper: 110, fore: 70 }),
      S({ root: 'hip', at: [58, 102], torso: 335, thigh: 55, shin: 115, upper: 150, fore: 125 }),
    ],
    props: [{ k: 'ball', at: 'wrist', r: 5 }],
    cues: [
      'Lean back with a straight back',
      'Feet up or lightly on the floor',
      'Turn your shoulders side to side',
      'Touch the weight down each side',
    ],
    mistake: 'Only moving the arms while the chest stays still.',
  },
  woodchopper: {
    frames: [S({ torso: 10, upper: 35, fore: 40 }), S({ torso: 20, thigh: 170, shin: 190, upper: 150, fore: 150 })],
    props: [tower(100), cable([98, 10])],
    still: 1,
    cues: [
      'Arms nearly straight',
      'Pull high to low across your body',
      'Turn through your hips and trunk',
      'Control it back up',
    ],
    mistake: 'Bending the arms so the shoulders do the work.',
  },
};

/** Exercises Stoke doesn't know get the closest shape from their equipment and muscles. */
export function moveFor(ex: {
  id: string;
  equipment: string | null;
  primary_muscles: string[];
  is_bodyweight: boolean;
}): Move {
  if (MOVES[ex.id]) return MOVES[ex.id];
  const m = ex.primary_muscles.join(' ');
  if (/quads|glutes/.test(m)) return MOVES.back_squat;
  if (/hamstrings|lower_back/.test(m)) return MOVES.romanian_deadlift;
  if (/chest/.test(m)) return ex.is_bodyweight ? MOVES.push_up : MOVES.bench_press;
  if (/lats|mid_back/.test(m)) return ex.equipment === 'cable' ? MOVES.lat_pulldown : MOVES.barbell_row;
  if (/delts/.test(m)) return MOVES.overhead_press;
  if (/biceps|brachi/.test(m)) return MOVES.biceps_curl;
  if (/triceps/.test(m)) return MOVES.triceps_pushdown;
  if (/calves|soleus/.test(m)) return MOVES.calf_raise;
  if (/abs|obliques/.test(m)) return MOVES.crunch;
  return MOVES.deadlift;
}
