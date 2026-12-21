import assert from 'node:assert/strict';
import { test } from 'node:test';

import { exerciseHistory } from './exercise-history.ts';

const s = (day: string, sets: [number | null, number | null][], ex = 'bench_press') => ({
  day,
  started_at: `${day}T18:00:00Z`,
  gym_sets: sets.map(([reps, weight_kg], i) => ({ exercise_id: ex, set_number: i + 1, reps, weight_kg })),
});

test('one point per day: best set, estimated 1RM and volume, oldest first', () => {
  const pts = exerciseHistory(
    [
      s('2026-12-18', [
        [8, 60],
        [6, 65],
      ]),
      s('2026-12-11', [[10, 55]]),
      s('2026-12-15', [[5, 70]], 'deadlift'),
    ],
    'bench_press',
  );
  assert.deepEqual(
    pts.map((p) => [p.day, p.best, p.e1rm, p.volume]),
    [
      ['2026-12-11', 55, 73.3, 550],
      // Best set is the heaviest (65); e1RM is the best estimate across sets: 60 × (1 + 8/30) = 76.
      ['2026-12-18', 65, 78, 870],
    ],
  );
  assert.equal(pts[1].sets, '8 × 60, 6 × 65 kg');
  // The day's top set in one line: the heaviest weight with its reps.
  assert.equal(pts[1].top, '65 kg × 6');
});

test('two sessions on one day count as one day', () => {
  const pts = exerciseHistory([s('2026-12-18', [[8, 60]]), s('2026-12-18', [[8, 62.5]])], 'bench_press');
  assert.equal(pts.length, 1);
  assert.equal(pts[0].best, 62.5);
  assert.equal(pts[0].volume, 980);
});

test('bodyweight moves track reps: the best set and the total', () => {
  const pts = exerciseHistory(
    [
      s(
        '2026-12-18',
        [
          [12, null],
          [10, null],
          [8, null],
        ],
        'pull_up',
      ),
    ],
    'pull_up',
  );
  assert.equal(pts[0].bestReps, 12);
  assert.equal(pts[0].totalReps, 30);
  assert.equal(pts[0].sets, '12, 10, 8 reps');
  assert.equal(pts[0].top, '12 reps');
});
