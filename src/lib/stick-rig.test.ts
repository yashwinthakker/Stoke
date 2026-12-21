import assert from 'node:assert/strict';
import { test } from 'node:test';

import { blend, ease, LEN, solve, type Pose } from './stick-rig.ts';

const near = (a: number, b: number) => Math.abs(a - b) < 0.6;
const standing: Pose = { root: 'ankle', at: [60, 112], torso: 0, thigh: 180, shin: 180, upper: 180, fore: 180 };

test('standing up straight from the feet: hips, neck and head stack above the ankle', () => {
  const j = solve(standing);
  assert.ok(near(j.hip[0], 60) && near(j.hip[1], 112 - LEN.shin - LEN.thigh));
  assert.ok(near(j.neck[1], j.hip[1] - LEN.torso));
  assert.ok(j.head[1] < j.neck[1]);
  // Arms hang: the wrist is below the shoulder by the arm's length.
  assert.ok(near(j.wrist[1] - j.neck[1], LEN.upper + LEN.fore));
});

test('0° is up, 90° is forward (the way the figure faces), 180° is down', () => {
  const j = solve({ ...standing, upper: 90, fore: 90 });
  assert.ok(near(j.wrist[0] - j.neck[0], LEN.upper + LEN.fore));
  assert.ok(near(j.wrist[1], j.neck[1]));
});

test('hanging from the hands: the wrist stays where it is put', () => {
  const j = solve({ root: 'wrist', at: [60, 20], torso: 0, thigh: 180, shin: 180, upper: 0, fore: 0 });
  assert.deepEqual(j.wrist.map(Math.round), [60, 20]);
  assert.ok(j.neck[1] > 20 && j.hip[1] > j.neck[1]);
});

test('the far limbs copy the near ones unless set; in front view they mirror', () => {
  const side = solve({ ...standing, upper: 90 });
  assert.ok(near(side.wrist2[0], side.wrist[0]));
  const front = solve({ ...standing, view: 'front', upper: 90, fore: 90 });
  // Arms out to both sides, the same distance from the middle.
  assert.ok(near(front.wrist[0] - 60, 60 - front.wrist2[0]));
});

test('blending two poses goes the short way round and moves the root', () => {
  const a: Pose = { ...standing, upper: 350, at: [50, 100] };
  const b: Pose = { ...standing, upper: 10, at: [70, 100] };
  const m = blend(a, b, 0.5);
  assert.ok(near(m.upper!, 0) || near(m.upper!, 360));
  assert.deepEqual(m.at, [60, 100]);
});

test('easing starts and ends slow', () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  assert.ok(ease(0.1) < 0.1 && ease(0.9) > 0.9);
});
