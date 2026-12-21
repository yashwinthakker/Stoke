import assert from 'node:assert/strict';
import { test } from 'node:test';

import { extraFuel, localMidnightUtc, morningDue, pushText, summaryFigures } from '../../supabase/functions/_shared/brief-plan.ts';

test('Apple Health people get the briefs from 7:00 local; never before 4am; not twice', () => {
  assert.equal(morningDue({ hour: 6, source: 'apple', written: false, recoveryToday: false }), false);
  assert.equal(morningDue({ hour: 7, source: 'apple', written: false, recoveryToday: false }), true);
  assert.equal(morningDue({ hour: 9, source: 'apple', written: true, recoveryToday: false }), false);
  // After lunch the morning brief has missed its moment; the app writes it on open instead.
  assert.equal(morningDue({ hour: 14, source: 'apple', written: false, recoveryToday: false }), false);
});

test('WHOOP people get them when recovery is scored, else at 10:00 as a fallback', () => {
  assert.equal(morningDue({ hour: 3, source: 'whoop', written: false, recoveryToday: true }), false);
  assert.equal(morningDue({ hour: 6, source: 'whoop', written: false, recoveryToday: true }), true);
  assert.equal(morningDue({ hour: 8, source: 'whoop', written: false, recoveryToday: false }), false);
  assert.equal(morningDue({ hour: 10, source: 'whoop', written: false, recoveryToday: false }), true);
});

test('extra fuel for a day: half the activity above the usual, 50 to 600 kcal, else none', () => {
  assert.equal(extraFuel(900, [500, 500, 500]), 200);
  assert.equal(extraFuel(560, [500, 500, 500]), 0);
  assert.equal(extraFuel(3000, [500, 500, 500]), 600);
  assert.equal(extraFuel(900, [500, 500]), 0); // no usual yet
  assert.equal(extraFuel(null, [500, 500, 500]), 0);
});

test("yesterday's figures: eaten against target, the final balance, training and last night's sleep", () => {
  const f = summaryFigures({
    day: '2026-12-20',
    foods: [
      { kcal: 600, protein_g: 40 },
      { kcal: 1400, protein_g: 90 },
    ],
    targetKcal: 2180,
    targetProtein: 168,
    burned: 2550,
    trained: ['Upper pull', 'Run 5 km'],
    sleepMinutes: 412,
  });
  assert.deepEqual(f, {
    day: '2026-12-20',
    eaten_kcal: 2000,
    eaten_protein_g: 130,
    target_kcal: 2180,
    target_protein_g: 168,
    burned_kcal: 2550,
    balance_kcal: 550,
    balance_word: 'deficit',
    trained: ['Upper pull', 'Run 5 km'],
    sleep_minutes: 412,
    logged: true,
  });
  // Nothing eaten logged: no balance (it would look like a huge deficit).
  const empty = summaryFigures({ day: '2026-12-20', foods: [], targetKcal: 2180, targetProtein: 168, burned: 2550, trained: [], sleepMinutes: null });
  assert.equal(empty.balance_kcal, null);
  assert.equal(empty.logged, false);
});

test('the push is the plan headline, short', () => {
  assert.deepEqual(pushText('Recovery is 72%, so a hard session is a go.'), {
    title: 'Your plan for today',
    body: 'Recovery is 72%, so a hard session is a go.',
  });
  assert.ok(pushText('x'.repeat(300)).body.length <= 140);
});

test('a day with only a snack logged shows no balance (it would be a made-up deficit)', () => {
  const f = summaryFigures({
    day: '2026-12-20',
    foods: [{ kcal: 300, protein_g: 10 }],
    targetKcal: 2180,
    targetProtein: 168,
    burned: 2550,
    trained: [],
    sleepMinutes: null,
  });
  assert.equal(f.logged, true);
  assert.equal(f.balance_kcal, null);
  assert.equal(f.balance_word, null);
});

test('the day starts at local midnight: India is 5.5 hours ahead of UTC', () => {
  assert.equal(localMidnightUtc('2026-12-20', 330), '2026-12-19T18:30:00.000Z');
  assert.equal(localMidnightUtc('2026-12-20', -300), '2026-12-20T05:00:00.000Z');
});
