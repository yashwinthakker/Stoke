import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fibreEaten, fibreTarget } from './fibre.ts';

test('the fibre target is 14 g per 1,000 kcal, in whole grams, at least 25 g', () => {
  assert.equal(fibreTarget(2180), 31);
  assert.equal(fibreTarget(2500), 35);
  assert.equal(fibreTarget(1500), 25); // 21 would be too low for anyone
});

test('fibre eaten adds up the foods that have it; foods without an estimate count as nothing', () => {
  assert.equal(fibreEaten([{ fibre_g: 4.5 }, { fibre_g: null }, { fibre_g: 2 }]), 6.5);
  assert.equal(fibreEaten([]), 0);
});
