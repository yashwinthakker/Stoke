import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  applyAim,
  cleanGoals,
  legacyGoals,
  paceOptions,
  paceRate,
  engineFrom,
  eventFromGoals,
  goalFromText,
  retitle,
  type UserGoal,
} from './goal-math.ts';

const TODAY = '2026-12-20';
// The engine's pace and note; the weekly rate has its own test.
const core = ({ perWeek: _rate, ...rest }: ReturnType<typeof engineFrom>) => rest;

test('a dated loss picks the slowest pace that gets there: 8 kg in 12 weeks needs the fastest', () => {
  const goals: UserGoal[] = [
    { kind: 'weight', title: 'Lose 8 kg', target: { value: -8, unit: 'kg' }, date: '2027-03-15' },
  ];
  assert.deepEqual(core(engineFrom(goals, 82, TODAY)), { goal: 'lose_fat', pace: 'aggressive', note: null });
});

test('5 kg in 12 weeks is a steady loss (about 0.5 kg a week)', () => {
  const goals: UserGoal[] = [
    { kind: 'weight', title: 'Lose 5 kg', target: { value: -5, unit: 'kg' }, date: '2027-03-15' },
  ];
  assert.deepEqual(core(engineFrom(goals, 82, TODAY)), { goal: 'lose_fat', pace: 'steady', note: null });
});

test('a loss too fast for its date says what is realistic by then', () => {
  const goals: UserGoal[] = [
    { kind: 'weight', title: 'Lose 30 kg', target: { value: -30, unit: 'kg' }, date: '2027-01-20' },
  ];
  assert.deepEqual(core(engineFrom(goals, 110, TODAY)), {
    goal: 'lose_fat',
    pace: 'aggressive',
    note: 'About 3 kg by 20 January at a safe pace.',
  });
});

test('a slow dated gain is a gentle build', () => {
  const goals: UserGoal[] = [
    { kind: 'weight', title: 'Gain 3 kg', target: { value: 3, unit: 'kg' }, date: '2027-06-20' },
  ];
  assert.deepEqual(core(engineFrom(goals, 70, TODAY)), { goal: 'build_muscle', pace: 'gentle', note: null });
});

test('a fast gain is capped with a note', () => {
  const goals: UserGoal[] = [
    { kind: 'weight', title: 'Gain 6 kg', target: { value: 6, unit: 'kg' }, date: '2027-02-20' },
  ];
  assert.deepEqual(core(engineFrom(goals, 70, TODAY)), {
    goal: 'build_muscle',
    pace: 'aggressive',
    note: 'About 3.5 kg by 20 February at a lean pace.',
  });
});

test('weight goals without a date use steady loss and gentle gain', () => {
  assert.deepEqual(
    core(engineFrom([{ kind: 'weight', title: 'Lose 5 kg', target: { value: -5, unit: 'kg' } }], 80, TODAY)),
    {
      goal: 'lose_fat',
      pace: 'steady',
      note: null,
    },
  );
  assert.deepEqual(
    core(engineFrom([{ kind: 'weight', title: 'Gain 4 kg', target: { value: 4, unit: 'kg' } }], 70, TODAY)),
    {
      goal: 'build_muscle',
      pace: 'gentle',
      note: null,
    },
  );
});

test('a weight goal with a past date is treated as having no date', () => {
  const goals: UserGoal[] = [
    { kind: 'weight', title: 'Lose 5 kg', target: { value: -5, unit: 'kg' }, date: '2026-01-01' },
  ];
  assert.deepEqual(core(engineFrom(goals, 80, TODAY)), { goal: 'lose_fat', pace: 'steady', note: null });
});

test('a performance goal sets performance with no pace', () => {
  assert.deepEqual(core(engineFrom([{ kind: 'performance', title: 'HYROX sub-90' }], 80, TODAY)), {
    goal: 'performance',
    pace: null,
    note: null,
  });
});

test('habits alone, or no goals, mean eating at maintenance', () => {
  const expected = { goal: 'maintain', pace: null, note: null };
  assert.deepEqual(core(engineFrom([{ kind: 'habit', title: 'Eat more veg' }], 80, TODAY)), expected);
  assert.deepEqual(core(engineFrom([], 80, TODAY)), expected);
});

test('a goal with no number or date ("get fit") still works', () => {
  assert.deepEqual(core(engineFrom([{ kind: 'body', title: 'Get fit' }], 80, TODAY)), {
    goal: 'maintain',
    pace: null,
    note: null,
  });
});

test('a weight goal outranks events and performance', () => {
  const goals: UserGoal[] = [
    { kind: 'event', title: 'Shaadi', date: '2027-03-15' },
    { kind: 'performance', title: 'Raise VO2 max' },
    { kind: 'weight', title: 'Lose 6 kg', target: { value: -6, unit: 'kg' }, date: '2027-03-15' },
  ];
  assert.equal(engineFrom(goals, 82, TODAY).goal, 'lose_fat');
});

test('cleanGoals drops junk, trims long titles and removes past dates', () => {
  const out = cleanGoals([{ kind: 'weight', title: 'x'.repeat(90), date: '2020-01-01' }, { bad: true }, 'str'], TODAY);
  assert.equal(out.length, 1);
  assert.equal(out[0].title.length, 60);
  assert.equal(out[0].date, undefined);
});

test('cleanGoals keeps at most six goals', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ kind: 'habit', title: `Habit ${i}` }));
  assert.equal(cleanGoals(many, TODAY).length, 6);
});

test('cleanGoals rejects unknown kinds and non-numeric targets', () => {
  const out = cleanGoals(
    [
      { kind: 'wish', title: 'Fly' },
      { kind: 'weight', title: 'Lose some', target: { value: 'lots', unit: 'kg' } },
    ],
    TODAY,
  );
  assert.deepEqual(out, [{ kind: 'weight', title: 'Lose some' }]);
});

test('retitling a weight goal updates its target from the new title', () => {
  const g: UserGoal = { kind: 'weight', title: 'Lose 8 kg', target: { value: -8, unit: 'kg' }, date: '2027-03-15' };
  assert.deepEqual(retitle(g, 'Lose 6 kg'), { ...g, title: 'Lose 6 kg', target: { value: -6, unit: 'kg' } });
  assert.deepEqual(retitle(g, 'Gain 2.5 kilos').target, { value: 2.5, unit: 'kg' });
  assert.deepEqual(retitle(g, 'Bulk 3kg').target, { value: 3, unit: 'kg' });
});

test('retitling keeps the target when the new title has no kg number, and leaves other kinds alone', () => {
  const g: UserGoal = { kind: 'weight', title: 'Lose 8 kg', target: { value: -8, unit: 'kg' } };
  assert.deepEqual(retitle(g, 'Lose weight for the shaadi').target, { value: -8, unit: 'kg' });
  const e: UserGoal = { kind: 'event', title: 'Shaadi', date: '2027-03-15' };
  assert.deepEqual(retitle(e, 'Sangeet 5 kg'), { ...e, title: 'Sangeet 5 kg' });
});

test('a weight goal with no number reads its direction from the words: "bulk up" gains', () => {
  assert.deepEqual(core(engineFrom([{ kind: 'weight', title: 'Bulk up' }], 70, TODAY)), {
    goal: 'build_muscle',
    pace: 'gentle',
    note: null,
  });
  assert.equal(engineFrom([{ kind: 'weight', title: 'Put on some size' }], 70, TODAY).goal, 'build_muscle');
  assert.equal(engineFrom([{ kind: 'weight', title: 'Lose weight' }], 70, TODAY).goal, 'lose_fat');
});

test('body goals about looking lean mean a steady fat loss; feeling fitter stays at maintenance', () => {
  for (const title of ['Get abs', 'Tone up', 'Look lean']) {
    assert.deepEqual(core(engineFrom([{ kind: 'body', title }], 80, TODAY)), {
      goal: 'lose_fat',
      pace: 'steady',
      note: null,
    });
  }
  assert.equal(engineFrom([{ kind: 'body', title: 'Feel fitter' }], 80, TODAY).goal, 'maintain');
});

test('losing and gaining goals together: fat loss comes first, and says so', () => {
  const goals: UserGoal[] = [
    { kind: 'weight', title: 'Lose 4 kg', target: { value: -4, unit: 'kg' } },
    { kind: 'weight', title: 'Bulk 3 kg', target: { value: 3, unit: 'kg' } },
  ];
  assert.deepEqual(core(engineFrom(goals, 80, TODAY)), {
    goal: 'lose_fat',
    pace: 'steady',
    note: 'Stoke will lose fat first.',
  });
});

test('a goal below a healthy weight is not planned past it', () => {
  const goals: UserGoal[] = [{ kind: 'weight', title: 'Lose 10 kg', target: { value: -10, unit: 'kg' } }];
  assert.deepEqual(core(engineFrom(goals, 52, TODAY, { heightCm: 165 })), {
    goal: 'lose_fat',
    pace: 'gentle',
    note: "Stoke won't plan below a healthy weight.",
  });
  // 80 kg to 70 kg at 178 cm stays healthy.
  assert.equal(engineFrom(goals, 80, TODAY, { heightCm: 178 }).note, null);
});

test('the aim switch overrides the goal; pace stays when the aim agrees, else a sensible default', () => {
  const lose = { goal: 'lose_fat', pace: 'aggressive', note: null } as const;
  assert.deepEqual(applyAim(lose, 'lose_fat'), lose);
  assert.deepEqual(applyAim(lose, 'maintain'), { goal: 'maintain', pace: null, note: null });
  assert.deepEqual(applyAim(lose, 'build_muscle'), { goal: 'build_muscle', pace: 'gentle', note: null });
  assert.deepEqual(applyAim({ goal: 'maintain', pace: null, note: null }, 'lose_fat'), {
    goal: 'lose_fat',
    pace: 'steady',
    note: null,
  });
  assert.deepEqual(applyAim(lose, null), lose);
});

test('a goal typed by hand gets the right kind, and a weight number becomes its target', () => {
  assert.deepEqual(goalFromText('Lose 5 kg'), {
    kind: 'weight',
    title: 'Lose 5 kg',
    target: { value: -5, unit: 'kg' },
    source: 'hand',
  });
  assert.deepEqual(goalFromText('Gain 3 kilos'), {
    kind: 'weight',
    title: 'Gain 3 kilos',
    target: { value: 3, unit: 'kg' },
    source: 'hand',
  });
  assert.equal(goalFromText('Run a 10k under 50 min').kind, 'performance');
  assert.equal(goalFromText('Sleep 8 hours').kind, 'health');
  assert.equal(goalFromText('Get abs').kind, 'body');
  assert.equal(goalFromText('Cook at home more').kind, 'habit');
});

test('editing an AI card marks it edited; cleanGoals keeps where a card came from', () => {
  const g: UserGoal = { kind: 'habit', title: 'Eat more protein', source: 'ai' };
  assert.equal(retitle(g, 'Eat 150 g protein').source, 'edited');
  assert.equal(retitle({ ...g, source: 'hand' }, 'x').source, 'hand');
  assert.equal(
    cleanGoals(
      [
        { kind: 'habit', title: 'A', source: 'ai' },
        { kind: 'habit', title: 'B', source: 'nope' },
      ],
      TODAY,
    )[1].source,
    undefined,
  );
  assert.equal(cleanGoals([{ kind: 'habit', title: 'A', source: 'ai' }], TODAY)[0].source, 'ai');
});

test('the first dated event becomes the race or event the planner reads', () => {
  const goals: UserGoal[] = [
    { kind: 'event', title: 'Shaadi' },
    { kind: 'weight', title: 'Lose 5 kg', date: '2027-03-15' },
    { kind: 'event', title: 'HYROX Barcelona', date: '2027-11-11' },
  ];
  assert.deepEqual(eventFromGoals(goals), { name: 'HYROX Barcelona', date: '2027-11-11' });
  assert.deepEqual(eventFromGoals([{ kind: 'habit', title: 'x' }]), { name: null, date: null });
});

test('someone set up before goals existed starts from their old goal, target weight and event', () => {
  assert.deepEqual(
    legacyGoals(
      { goal: 'lose_fat', weightKg: 84, targetWeightKg: 78, eventName: 'HYROX Barcelona', eventDate: '2027-11-11' },
      TODAY,
    ),
    [
      { kind: 'weight', title: 'Lose 6 kg', target: { value: -6, unit: 'kg' }, source: 'hand' },
      { kind: 'event', title: 'HYROX Barcelona', date: '2027-11-11', source: 'hand' },
    ],
  );
  assert.deepEqual(legacyGoals({ goal: 'build_muscle' }, TODAY), [
    { kind: 'weight', title: 'Build muscle', source: 'hand' },
  ]);
  assert.deepEqual(legacyGoals({ goal: 'performance' }, TODAY), [
    { kind: 'performance', title: 'Perform better', source: 'hand' },
  ]);
  assert.deepEqual(legacyGoals({ goal: 'maintain', eventName: 'Old race', eventDate: '2026-01-01' }, TODAY), [
    { kind: 'habit', title: 'Eat healthier', source: 'hand' },
  ]);
  assert.deepEqual(legacyGoals({ goal: null }, TODAY), []);
});

test('the aim line says how fast in kilos a week, from what the pace delivers', () => {
  assert.equal(paceRate('lose_fat', 'aggressive'), 0.75);
  assert.equal(paceRate('lose_fat', 'steady'), 0.5);
  assert.equal(paceRate('build_muscle', 'gentle'), 0.15);
  assert.equal(paceRate('maintain', null), null);
});

test('a dated goal reports the weekly rate it needs, capped at the safe pace', () => {
  const lose8: UserGoal[] = [
    { kind: 'weight', title: 'Lose 8 kg', target: { value: -8, unit: 'kg' }, date: '2027-03-20' },
  ];
  assert.equal(engineFrom(lose8, 84, TODAY).perWeek, 0.6);
  const tooFast: UserGoal[] = [
    { kind: 'weight', title: 'Lose 30 kg', target: { value: -30, unit: 'kg' }, date: '2027-01-20' },
  ];
  assert.equal(engineFrom(tooFast, 110, TODAY).perWeek, 0.75);
  assert.equal(engineFrom([{ kind: 'weight', title: 'Lose weight' }], 80, TODAY).perWeek, undefined);
});

test('pace options: what each pace reaches by the goal date, capped at the goal', () => {
  // 8 kg by 15 March from 20 Dec is 85 days, about 12.1 weeks.
  assert.deepEqual(paceOptions('lose_fat', 8, '2027-03-15', TODAY), [
    { pace: 'gentle', rate: 0.25, kg: 3 },
    { pace: 'steady', rate: 0.5, kg: 6 },
    { pace: 'aggressive', rate: 0.75, kg: 8 },
  ]);
  // No date: just the weekly rate.
  assert.deepEqual(
    paceOptions('build_muscle', null, null, TODAY).map((o) => [o.pace, o.rate, o.kg]),
    [
      ['gentle', 0.15, null],
      ['steady', 0.25, null],
      ['aggressive', 0.4, null],
    ],
  );
  assert.deepEqual(paceOptions('maintain', 8, '2027-03-15', TODAY), []);
});
