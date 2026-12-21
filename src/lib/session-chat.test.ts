import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  carryTicks,
  isDoneMessage,
  isSessionEdit,
  namesSessionExercise,
  parseSetEdit,
  setsFromTicks,
  tickKey,
  toggleTick,
} from './session-chat.ts';

const plan = {
  exercises: [
    { exercise_id: 'bench_press', sets: 3, reps: 8, weight_kg: 60 },
    { exercise_id: 'barbell_row', sets: 3, reps: 10, weight_kg: 50 },
  ],
};

test('ticking a set turns it on, ticking again turns it off', () => {
  const k = tickKey('bench_press', 1);
  assert.equal(k, 'bench_press:1');
  const on = toggleTick({}, k);
  assert.deepEqual(on, { 'bench_press:1': true });
  assert.deepEqual(toggleTick(on, k), {});
});

test('done logs only the ticked sets, numbered per exercise, with the planned reps and weight', () => {
  const ticks = { 'bench_press:1': true, 'bench_press:2': true, 'barbell_row:3': true };
  assert.deepEqual(setsFromTicks(plan, ticks), [
    { exercise_id: 'bench_press', set_number: 1, reps: 8, weight_kg: 60 },
    { exercise_id: 'bench_press', set_number: 2, reps: 8, weight_kg: 60 },
    { exercise_id: 'barbell_row', set_number: 1, reps: 10, weight_kg: 50 },
  ]);
});

test('after the coach edits the session, ticks on exercises that stayed carry over', () => {
  const next = {
    exercises: [
      { exercise_id: 'incline_db_press', sets: 3, reps: 10, weight_kg: 22 },
      { exercise_id: 'barbell_row', sets: 2, reps: 10, weight_kg: 50 },
    ],
  };
  const ticks = { 'bench_press:1': true, 'barbell_row:1': true, 'barbell_row:3': true };
  // Bench is gone; the row keeps set 1 (set 3 no longer exists).
  assert.deepEqual(carryTicks(next, ticks, plan), { 'barbell_row:1': true });
  // A ticked set whose weight the coach changed no longer matches what was done: it's dropped.
  const heavier = { exercises: [{ exercise_id: 'barbell_row', sets: 3, reps: 10, weight_kg: 55 }] };
  assert.deepEqual(carryTicks(heavier, ticks, plan), {});
});

test('"done" and its everyday forms finish the session; a question about it does not', () => {
  for (const t of ['done', 'Done!', "I'm done", 'all done', 'finished', 'done with the session', 'done for today']) {
    assert.equal(isDoneMessage(t), true, t);
  }
  for (const t of [
    'done what?',
    'how many sets have I done?',
    'not done yet',
    'finished my protein shake',
    'done with breakfast',
  ]) {
    assert.equal(isDoneMessage(t), false, t);
  }
});

test('asking to change the session goes to the coach, not the food and workout logger', () => {
  for (const t of [
    'swap bench for dumbbell press',
    'make it 45 minutes',
    'my shoulder hurts, skip overhead work',
    'replace rows with pull-ups',
    'can you make it easier today',
    'add some core',
  ]) {
    assert.equal(isSessionEdit(t), true, t);
  }
  for (const t of ['2 eggs and toast', 'bench 3x8 at 60', 'what should I eat next?']) {
    assert.equal(isSessionEdit(t), false, t);
  }
});

test('done logs a set as actually done when it was corrected (long-press)', () => {
  const ticks = { 'bench_press:1': true, 'bench_press:2': true };
  const sets = { 'bench_press:2': { reps: 6, weight_kg: 62.5 } };
  assert.deepEqual(setsFromTicks(plan, ticks, sets), [
    { exercise_id: 'bench_press', set_number: 1, reps: 8, weight_kg: 60 },
    { exercise_id: 'bench_press', set_number: 2, reps: 6, weight_kg: 62.5 },
  ]);
});

test('a corrected set is typed as reps and kg, in everyday forms', () => {
  assert.deepEqual(parseSetEdit('8 × 60'), { reps: 8, weight_kg: 60 });
  assert.deepEqual(parseSetEdit('6x62.5'), { reps: 6, weight_kg: 62.5 });
  assert.deepEqual(parseSetEdit('10 at 55kg'), { reps: 10, weight_kg: 55 });
  assert.deepEqual(parseSetEdit('12'), { reps: 12, weight_kg: null });
  assert.equal(parseSetEdit('lots'), null);
});

test('an edit goes straight to the coach only when it names an exercise in the session', () => {
  const names = ['Bench press', 'Barbell row', 'Lat pulldown'];
  assert.equal(namesSessionExercise('swap bench for dumbbell press', names), true);
  assert.equal(namesSessionExercise('drop the pulldown', names), true);
  assert.equal(namesSessionExercise('had eggs instead of oats', names), false);
  assert.equal(namesSessionExercise('30 min run', names), false);
});
