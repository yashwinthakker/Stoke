import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkTargets, kcalFrom, refillCarbs } from '../../supabase/functions/_shared/target-check.ts';

const me = { weightKg: 84, floorKcal: 1800 };
const texts = (t: Parameters<typeof checkTargets>[0]) => checkTargets(t, me).map((n) => n.text);

test('sensible targets get no notes', () => {
  assert.deepEqual(checkTargets({ kcal: 2200, protein: 170, carbs: 220, fat: 70 }, me), []);
});

test('calories under resting burn come first, said plainly, with a one-tap fix', () => {
  const [first] = checkTargets({ kcal: 1400, protein: 160, carbs: 120, fat: 40 }, me);
  assert.equal(first.text, 'Below your resting burn of 1,800 kcal. Fine for a day, not for weeks.');
  assert.deepEqual(first.fix, { label: 'Use 1,800', patch: { kcal: 1800 } });
});

test('macros that do not add up to the calories are flagged, with the sum as the fix', () => {
  const notes = checkTargets({ kcal: 2200, protein: 170, carbs: 100, fat: 50 }, me);
  const n = notes.find((x) => x.text === 'Your macros add up to 1,530 kcal, not 2,200.');
  assert.deepEqual(n?.fix, { label: 'Use 1,530 kcal', patch: { kcal: 1530 } });
});

test('protein too low for training, and fat too low, each get a number to tap', () => {
  const notes = checkTargets({ kcal: 2200, protein: 90, carbs: 380, fat: 35 }, me);
  assert.deepEqual(notes.find((n) => n.text.startsWith('Protein is low'))?.fix, {
    label: 'Use 134 g',
    patch: { protein: 134 },
  });
  assert.deepEqual(notes.find((n) => n.text.startsWith('Fat this low'))?.fix, {
    label: 'Use 50 g',
    patch: { fat: 50 },
  });
});

test('very high protein is a gentle note, not a block', () => {
  assert.ok(
    texts({ kcal: 2400, protein: 300, carbs: 150, fat: 67 }).includes(
      'More protein than you need: about 185 g is plenty.',
    ),
  );
});

test('the fields keep each other in step: calories from macros, carbs refilled from calories', () => {
  assert.equal(kcalFrom(170, 220, 70), 2190);
  // 2,400 kcal with 170 g protein and 70 g fat leaves 272.5 g of carbs.
  assert.equal(refillCarbs(2400, 170, 70), 273);
  // Never below zero.
  assert.equal(refillCarbs(1000, 200, 80), 0);
});
