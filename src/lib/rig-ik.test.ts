import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyQuat, frameDelta, len, sub, twoBoneIK, type V3 } from './rig-ik.ts';

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
const near3 = (a: V3, b: V3, eps = 1e-6) => a.every((v, i) => close(v, b[i], eps));

test('two-bone IK: the hand lands on a reachable target and both bones keep their length', () => {
  const shoulder: V3 = [0, 1.4, 0];
  const target: V3 = [0.2, 1.1, 0.35];
  const { mid, end } = twoBoneIK(shoulder, target, 0.28, 0.26, [0, -1, -1]);
  assert.ok(near3(end, target));
  assert.ok(close(len(sub(mid, shoulder)), 0.28));
  assert.ok(close(len(sub(end, mid)), 0.26));
});

test('two-bone IK: the elbow bends towards the pole hint', () => {
  const { mid } = twoBoneIK([0, 0, 0], [0, 0, 0.4], 0.3, 0.3, [0, -1, 0]);
  assert.ok(mid[1] < 0, 'elbow should point down, towards the pole');
  const up = twoBoneIK([0, 0, 0], [0, 0, 0.4], 0.3, 0.3, [0, 1, 0]);
  assert.ok(up.mid[1] > 0);
});

test('two-bone IK: an out-of-reach target straightens the limb towards it', () => {
  const { mid, end } = twoBoneIK([0, 0, 0], [0, 0, 2], 0.3, 0.3, [0, -1, 0]);
  assert.ok(near3(mid, [0, 0, 0.3]));
  assert.ok(near3(end, [0, 0, 0.6]));
});

test('turning a bone frame: its axis and pole end up where they are asked to', () => {
  // A bone pointing along +x with its pole along -z, turned to point down (-y) with its pole forward (+z).
  const q = frameDelta([1, 0, 0], [0, 0, -1], [0, -1, 0], [0, 0, 1]);
  assert.ok(near3(applyQuat(q, [1, 0, 0]), [0, -1, 0]));
  assert.ok(near3(applyQuat(q, [0, 0, -1]), [0, 0, 1]));
});
