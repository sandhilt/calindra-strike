import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RUNES, strokeBox, type RuneId } from '../src/game/render/runes.ts';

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
    const strokes: readonly (readonly number[])[] = RUNES[id];
    assert.ok(strokes.some(([x0, y0, x1, y1]) => (x0 === 0 && y0 === 0) || (x1 === 0 && y1 === 0)), id);
  }
});

test('a stroke box is centred between its ends, scaled and turned to point along it', () => {
  const { x, y, length, angle } = strokeBox([0, 0, 0, -0.5], 2);
  assert.equal(x, 0);
  assert.equal(y, -0.5);
  assert.equal(length, 1);
  assert.equal(angle, -Math.PI / 2);
});
