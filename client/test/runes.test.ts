import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RUNES, strokeBox, type RuneId, type Stroke } from '../src/game/render/runes.ts';
import { canonicalStrokes, sameShape } from './rune-shapes.ts';

test('every rune stroke stays inside its glyph and has a length', () => {
  for (const [id, strokes] of Object.entries(RUNES)) {
    assert.ok(strokes.length > 0, id);
    for (const stroke of strokes) {
      for (const v of stroke) assert.ok(Math.abs(v) <= 0.5, `${id}: ${stroke.join(',')}`);
      assert.ok(strokeBox(stroke, 1).length > 0.1, id);
    }
  }
});

test('a reticle rune has a stroke through its aim point at the origin', () => {
  const reticles: RuneId[] = ['tiwaz', 'algiz'];
  for (const id of reticles) {
    assert.ok(RUNES[id].some(([x0, y0, x1, y1]: Stroke) => (x0 === 0 && y0 === 0) || (x1 === 0 && y1 === 0)), id);
  }
});

test('a stroke box is centred between its ends, scaled and turned to point along it', () => {
  const { x, y, length, angle } = strokeBox([0, 0, 0, -0.5], 2);
  assert.equal(x, 0);
  assert.equal(y, -0.5);
  assert.equal(length, 1);
  assert.equal(angle, -Math.PI / 2);
});

test('no two runes draw the same shape', () => {
  const ids = Object.keys(RUNES) as RuneId[];
  const repeats: string[] = [];
  ids.forEach((a, i) => {
    for (const b of ids.slice(i + 1)) {
      if (sameShape(canonicalStrokes(RUNES[a]), canonicalStrokes(RUNES[b]))) repeats.push(`${a} = ${b}`);
    }
  });
  assert.deepEqual(repeats, []);
});
