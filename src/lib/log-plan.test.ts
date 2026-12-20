import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  foodLine,
  joinAnswer,
  localDay,
  logReply,
  offsetMinutes,
  slotTime,
  workoutLine,
  workoutQuestion,
} from '../../supabase/functions/_shared/log-plan.ts';

test('a workout with no exercises read asks which exercises', () => {
  assert.equal(workoutQuestion([], ['chest']), 'Which exercises did you do, with sets and reps?');
});

test('exercises with no sets or no reps ask for them by name', () => {
  assert.equal(
    workoutQuestion(
      [
        { heard: 'bench press', sets: [] },
        { heard: 'flyes', sets: [{ reps: null, weight_kg: null }] },
        { heard: 'dips', sets: [{ reps: 10, weight_kg: null }] },
      ],
      [],
    ),
    'How many sets and reps of bench press and flyes?',
  );
});

test('a complete workout needs no question', () => {
  assert.equal(workoutQuestion([{ heard: 'bench', sets: [{ reps: 8, weight_kg: 60 }] }], []), null);
});

test('an answer is added to what was said before, so the reader sees both', () => {
  assert.equal(joinAnswer('did chest', 'bench 3x8 at 60'), 'did chest\nbench 3x8 at 60');
  assert.equal(joinAnswer(null, 'two eggs'), 'two eggs');
  assert.equal(joinAnswer('  ', ' two eggs '), 'two eggs');
});

test('the confirmation lines are short and use real totals', () => {
  assert.equal(
    foodLine('2 rotis and dal', { kcal: 518.4, protein: 23.6 }),
    'Food: 2 rotis and dal, 518 kcal, 24 g protein',
  );
  assert.equal(foodLine('2 rotis and dal', null), 'Food: 2 rotis and dal');
  assert.equal(
    workoutLine([
      { name: 'Bench press', sets: 3 },
      { name: 'Pull-up', sets: 1 },
    ]),
    'Workout: Bench press 3 sets, Pull-up 1 set',
  );
});


test('time zone offsets come from the zone name, including half hours', () => {
  assert.equal(offsetMinutes('Asia/Kolkata', new Date('2026-12-20T10:00:00Z')), 330);
  assert.equal(offsetMinutes('Europe/Madrid', new Date('2026-12-20T10:00:00Z')), 60);
  assert.equal(offsetMinutes('Not/AZone', new Date('2026-12-20T10:00:00Z')), 0);
});

test('the local day follows the person, not the server', () => {
  // 20:00 UTC on the 20th is already the 21st in India.
  assert.equal(localDay(new Date('2026-12-20T20:00:00Z'), 330), '2026-12-21');
  assert.equal(localDay(new Date('2026-12-20T20:00:00Z'), 330, -1), '2026-12-20');
});

test('a named meal gets its usual local time; no slot means now', () => {
  const now = new Date('2026-12-20T10:00:00Z');
  assert.equal(slotTime('2026-12-20', 'lunch', 330, now), '2026-12-20T07:30:00.000Z'); // 13:00 IST
  assert.equal(slotTime('2026-12-19', 'dinner', 330, now), '2026-12-19T14:30:00.000Z'); // 20:00 IST
  assert.equal(slotTime('2026-12-20', null, 330, now), now.toISOString());
  // A slot later today than now (dinner at 11:00 IST) is saved as now, never in the future.
  assert.equal(slotTime('2026-12-20', 'dinner', 330, now), now.toISOString());
});

test('the confirmation reads well in the chat and out loud', () => {
  const r = logReply({
    foods: [{ said: '2 eggs and toast', kcal: 410.4, protein: 24 }],
    workout: [{ name: 'Bench press', sets: 3 }],
    added: ['Zercher squat'],
    missed: ['cable thing'],
    left: { kcal: 1240, protein: 96 },
  });
  assert.equal(
    r.chat,
    [
      'Food: 2 eggs and toast, 410 kcal, 24 g protein',
      'Workout: Bench press 3 sets',
      'New exercise: Zercher squat. Check its muscles in Your exercises.',
      "Didn't catch: cable thing.",
      '1,240 kcal and 96 g protein to go.',
    ].join('\n'),
  );
  assert.equal(r.say, 'Logged 2 eggs and toast, 410 calories, and Bench press, 3 sets. 96 grams of protein to go.');
  assert.equal(
    logReply({ foods: [], workout: [{ name: 'Squat', sets: 1 }], added: [], missed: [], left: null }).say,
    'Logged Squat, 1 set.',
  );
});
