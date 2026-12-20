import assert from 'node:assert/strict';
import { test } from 'node:test';

import { balanceOf, onPace } from './energy.ts';

test('more burned than eaten is a deficit, sized in kcal', () => {
  assert.deepEqual(balanceOf(1110, 1940), { kcal: 830, word: 'deficit' });
});

test('more eaten than burned is a surplus', () => {
  assert.deepEqual(balanceOf(2600, 2300), { kcal: 300, word: 'surplus' });
});

test('within 50 kcal either way is even; no burn yet means unknown', () => {
  assert.deepEqual(balanceOf(2000, 2030), { kcal: 30, word: 'even' });
  assert.equal(balanceOf(900, null), null);
  assert.equal(balanceOf(900, 0), null);
});

test('on pace: what the day ends at if they eat their target, counting the resting burn still to come', () => {
  // 10am: 900 burned so far + 1,050 resting still to come = 1,950; eating 2,200 ends 250 over.
  assert.deepEqual(onPace({ burnedSoFar: 900, restingPerDay: 1800, dayLeft: 14 / 24, target: 2200 }), {
    kcal: 250,
    word: 'surplus',
  });
  // Late in the day the remaining resting burn is small.
  assert.deepEqual(onPace({ burnedSoFar: 2500, restingPerDay: 1800, dayLeft: 1 / 24, target: 2200 }), {
    kcal: 375,
    word: 'deficit',
  });
  assert.equal(onPace({ burnedSoFar: null, restingPerDay: 1800, dayLeft: 0.5, target: 2200 }), null);
});
