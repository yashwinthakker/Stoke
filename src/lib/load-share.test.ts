import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HELPER_CREDIT, loadShare, muscleOf } from './load-share.ts';

const total = (rows: { pct: number }[]) => rows.reduce((t, r) => t + r.pct, 0);
const pct = (rows: { key: string; pct: number }[], key: string) => rows.find((r) => r.key === key)?.pct;

test('helpers count half a main muscle (fractional sets)', () => {
  assert.equal(HELPER_CREDIT, 0.5);
});

test('the heads of one muscle count once: a pull-up is lats first, biceps one helper', () => {
  const rows = loadShare(['lats'], ['biceps_long', 'biceps_short', 'brachialis', 'mid_back', 'rear_delts']);
  // lats 1, biceps ½, brachialis ½, mid back ½, shoulders ½ → 1 / 3 and ½ / 3 each
  assert.equal(pct(rows, 'lats'), 33);
  assert.equal(pct(rows, 'biceps'), 17);
  assert.equal(rows.length, 5);
  assert.equal(rows[0].key, 'lats');
});

test('a muscle is main if any of its heads is main (incline bench: chest is main)', () => {
  const rows = loadShare(['upper_chest'], ['front_delts', 'triceps_lateral', 'triceps_long', 'lower_chest']);
  assert.equal(pct(rows, 'chest'), 50);
  assert.equal(pct(rows, 'delts'), 25);
  assert.equal(pct(rows, 'triceps'), 25);
});

test('equal credit shows as equal numbers, and the total stays within a point or two of 100', () => {
  const rows = loadShare(['lats'], ['biceps_long', 'brachialis', 'mid_back', 'rear_delts']);
  const helpers = rows.filter((r) => r.key !== 'lats').map((r) => r.pct);
  assert.ok(helpers.every((h) => h === helpers[0]));
  assert.ok(Math.abs(total(rows) - 100) <= 2);
});

test('each muscle head knows its muscle; muscles without heads stand alone', () => {
  assert.equal(muscleOf('quads_inner'), 'quads');
  assert.equal(muscleOf('soleus'), 'calves');
  assert.equal(muscleOf('lats'), 'lats');
});

test('no muscles, no shares', () => {
  assert.deepEqual(loadShare([], []), []);
});
