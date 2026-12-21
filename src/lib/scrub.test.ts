import assert from 'node:assert/strict';
import { test } from 'node:test';

import { indexAt, nearestWithValue } from './scrub.ts';

test('a finger over bars picks the bar under it, clamped to the chart', () => {
  // 7 bars across 350 pt: each bar owns 50 pt.
  assert.equal(indexAt(0, 350, 7, 'bars'), 0);
  assert.equal(indexAt(49, 350, 7, 'bars'), 0);
  assert.equal(indexAt(51, 350, 7, 'bars'), 1);
  assert.equal(indexAt(349, 350, 7, 'bars'), 6);
  assert.equal(indexAt(-20, 350, 7, 'bars'), 0);
  assert.equal(indexAt(900, 350, 7, 'bars'), 6);
});

test('a finger over a line picks the nearest point', () => {
  // 5 points at 0, 100, 200, 300, 400.
  assert.equal(indexAt(40, 400, 5, 'points'), 0);
  assert.equal(indexAt(60, 400, 5, 'points'), 1);
  assert.equal(indexAt(400, 400, 5, 'points'), 4);
  assert.equal(indexAt(10, 400, 1, 'points'), 0);
});

test('an empty day snaps to the nearest day with a value; none at all gives null', () => {
  assert.equal(nearestWithValue([null, 5, null, null, 9], 2), 1);
  assert.equal(nearestWithValue([null, 5, null, null, 9], 3), 4);
  assert.equal(nearestWithValue([null, 5, null], 1), 1);
  assert.equal(nearestWithValue([null, null], 0), null);
});
