import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hazardEdges, NO_EDGES } from '../src/game/hazard-edges.ts';

const calm = { cold: 0, harm: null, seconds: 0, reducedMotion: true };

test('the screen edges are clear while nothing hurts', () => {
  assert.deepEqual(hazardEdges(calm), NO_EDGES);
  assert.deepEqual(hazardEdges({ ...calm, harm: { icon: 'crash', ageMs: 0 } }), NO_EDGES);
});

test('frost follows the cold meter', () => {
  assert.equal(hazardEdges({ ...calm, cold: 40 }).frost, 0.4);
  assert.equal(hazardEdges({ ...calm, cold: 140 }).frost, 1);
});

test('fire and shock light their own edge, hold and fade out', () => {
  const heat = (ageMs: number) => hazardEdges({ ...calm, harm: { icon: 'fire', ageMs } });
  assert.deepEqual(heat(0), { frost: 0, shock: 0, heat: 1 });
  assert.equal(heat(400).heat, 1);
  assert.ok(heat(800).heat > 0 && heat(800).heat < 1);
  assert.equal(heat(1300).heat, 0);
  const shock = hazardEdges({ ...calm, harm: { icon: 'shock', ageMs: 0 } });
  assert.ok(shock.shock > 0.8 && shock.heat === 0);
});

test('the shock trembles only for a player who allows motion', () => {
  const levels = (reducedMotion: boolean) => new Set([0, 0.02, 0.04, 0.06].map((seconds) =>
    hazardEdges({ ...calm, seconds, reducedMotion, harm: { icon: 'shock', ageMs: 0 } }).shock));
  assert.equal(levels(true).size, 1);
  assert.ok(levels(false).size > 1);
});
