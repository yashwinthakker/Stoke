import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cmToFtIn, ftInToCm, kgToLb, lbToKg } from './units.ts';

test('feet and inches to centimetres and back', () => {
  assert.equal(ftInToCm(5, 10), 177.8);
  assert.equal(ftInToCm(6, 0), 182.9);
  assert.deepEqual(cmToFtIn(177.8), { ft: 5, inch: 10 });
  assert.deepEqual(cmToFtIn(182.9), { ft: 6, inch: 0 });
  // 12 inches rolls over into a foot rather than showing 5 ft 12.
  assert.deepEqual(cmToFtIn(182.5), { ft: 6, inch: 0 });
});

test('inches past 11 and blanks are handled', () => {
  assert.equal(ftInToCm(5, 14), ftInToCm(6, 2));
  assert.equal(ftInToCm(5, Number.NaN), ftInToCm(5, 0));
});

test('pounds and kilos', () => {
  assert.equal(lbToKg(180), 81.6);
  assert.equal(kgToLb(81.6), 180);
});
