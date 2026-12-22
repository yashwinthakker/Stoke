import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve as resolvePath } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The app imports with '@/…' and no extensions (Metro resolves them); teach Node the same, for this test only.
const SRC = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(spec, ctx, next) {
    const base = spec.startsWith('@/')
      ? resolvePath(SRC, spec.slice(2))
      : spec.startsWith('.') && ctx.parentURL
        ? resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec)
        : null;
    if (base && !existsSync(base)) {
      for (const ext of ['.ts', '.tsx']) {
        if (existsSync(base + ext)) return next(pathToFileURL(base + ext).href, ctx);
      }
    }
    return next(spec, ctx);
  },
});

const { CATALOGUE, exercisesFor, focusOn } = await import('./catalogue.ts');

test('the catalogue holds all 145 exercises, each with steps, cues and mistakes', () => {
  assert.equal(CATALOGUE.length, 145);
  for (const e of CATALOGUE) {
    assert.ok(e.steps.length >= 3 && e.cues.length >= 2 && e.mistakes.length >= 2, e.id);
  }
});

test('focus is the share of main muscles in the group', () => {
  assert.equal(focusOn(['upper_chest', 'lower_chest', 'triceps_long', 'front_delts'], 'chest'), 0.5);
  assert.equal(focusOn([], 'chest'), 0);
});

test('a muscle group lists its most focused exercises first and has many more than before', () => {
  const chest = exercisesFor('chest');
  assert.ok(chest.length >= 15, `chest has ${chest.length}`);
  for (let i = 1; i < chest.length; i++) {
    assert.ok(focusOn(chest[i - 1].primary, 'chest') >= focusOn(chest[i].primary, 'chest'));
  }
});

test("a person's own exercise joins the list; one already in the catalogue is not listed twice", () => {
  const mine = [
    { id: 'my_press', name: 'My press', primary: ['lower_chest'] },
    { id: 'bench_press', name: 'Bench press', primary: ['lower_chest'] },
  ];
  const chest = exercisesFor('chest', mine);
  assert.ok(chest.some((e) => e.id === 'my_press'));
  assert.equal(chest.filter((e) => e.id === 'bench_press').length, 1);
});
