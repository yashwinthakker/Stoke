import assert from 'node:assert/strict';
import { test } from 'node:test';

import { scaleToGrams } from './food-scale.ts';

const rice = { grams: 150, kcal: 195, protein_g: 4, carbs_g: 42.3, fat_g: 0.4, fibre_g: 0.6 };

test('changing the grams scales calories and every macro', () => {
  assert.deepEqual(scaleToGrams(rice, 300), {
    grams: 300,
    kcal: 390,
    protein_g: 8,
    carbs_g: 84.6,
    fat_g: 0.8,
    fibre_g: 1.2,
  });
  assert.deepEqual(scaleToGrams(rice, 75), {
    grams: 75,
    kcal: 98,
    protein_g: 2,
    carbs_g: 21.2,
    fat_g: 0.2,
    fibre_g: 0.3,
  });
});

test('with no known weight to scale from, only the grams change', () => {
  assert.deepEqual(scaleToGrams({ ...rice, grams: null }, 200), { ...rice, grams: 200 });
  assert.deepEqual(scaleToGrams({ ...rice, grams: 0 }, 200), { ...rice, grams: 200 });
});

test('zero or nonsense grams leave the food as it was', () => {
  assert.deepEqual(scaleToGrams(rice, 0), rice);
  assert.deepEqual(scaleToGrams(rice, Number.NaN), rice);
});

test('typing a weight digit by digit lands on the right amounts when each step scales from the same basis', () => {
  // The screen scales every keystroke from the food as it was, not from the last keystroke.
  let shown = rice;
  for (const g of [2, 20, 200]) shown = scaleToGrams(rice, g);
  assert.equal(shown.kcal, 260);
  assert.equal(shown.protein_g, 5.3);
});
