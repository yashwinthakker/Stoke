import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, resolve as resolvePath } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The app imports with '@/…' and no extensions (Metro resolves them); teach Node the same, for this test only.
const SRC = resolvePath(dirname(fileURLToPath(import.meta.url)), '../..');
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

const { RIG_MOVES } = await import('../rig-moves.ts');
const { EXERCISE_LIST } = await import('../exercise-list.ts');
const { GUIDE } = await import('../exercise-guide.ts');

const finite = (v: unknown): boolean =>
  Array.isArray(v) ? v.every(finite) : typeof v === 'object' && v ? Object.values(v).every(finite) : typeof v !== 'number' || Number.isFinite(v);

test('every exercise in the catalogue has a 3D demonstration and a written guide', () => {
  const ids = EXERCISE_LIST.map((e: { id: string }) => e.id);
  assert.deepEqual(ids.filter((id: string) => !RIG_MOVES[id]), []);
  assert.deepEqual(ids.filter((id: string) => !GUIDE[id]), []);
});

test('every demonstration has at least two keyframes, a valid still frame and finite numbers', () => {
  for (const [id, m] of Object.entries(RIG_MOVES) as [string, { frames: unknown[]; still: number; camera: unknown; kit: unknown }][]) {
    assert.ok(m.frames.length >= 2, `${id}: frames`);
    assert.ok(m.still >= 0 && m.still < m.frames.length, `${id}: still frame`);
    assert.ok(finite(m.frames) && finite(m.camera) && finite(m.kit), `${id}: a number is NaN or infinite`);
  }
});

test('hands never go under the floor', () => {
  for (const [id, m] of Object.entries(RIG_MOVES) as [string, { frames: { l: { grip: number[] }; r: { grip: number[] } }[] }][]) {
    m.frames.forEach((f, i) => {
      for (const side of ['l', 'r'] as const) {
        assert.ok(f[side].grip[1] > -0.01, `${id} frame ${i}: ${side} hand under the floor`);
      }
    });
  }
});
