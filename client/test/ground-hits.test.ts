import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Box } from '@calindra-strike/shared';
import { hitRandom, HitPool, isPuddle, PUDDLE_SOAK, ringFade, ringOpen, RAIN_HIT_SECONDS } from '../src/game/render/ground-hits.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { rainReach, surfaceHeight } from '../src/game/render/rain-wet.ts';

const BOUNDS = { minX: -80, maxX: 80, minZ: -80, maxZ: 80 };
const box = (min: [number, number, number], max: [number, number, number]): Box => ({
  min: { x: min[0], y: min[1], z: min[2] }, max: { x: max[0], y: max[1], z: max[2] }, mat: 'concrete', solid: true, shootThrough: false, visible: true,
});

test('a ring opens quickly and fades out over its life', () => {
  assert.equal(ringOpen(0, RAIN_HIT_SECONDS), 0);
  assert.equal(ringOpen(RAIN_HIT_SECONDS, RAIN_HIT_SECONDS), 1);
  assert.ok(ringOpen(RAIN_HIT_SECONDS / 2, RAIN_HIT_SECONDS) > 0.5, 'it opens fast at first');
  assert.equal(ringFade(0, RAIN_HIT_SECONDS), 1);
  assert.equal(ringFade(RAIN_HIT_SECONDS, RAIN_HIT_SECONDS), 0);
  assert.equal(ringFade(RAIN_HIT_SECONDS * 3, RAIN_HIT_SECONDS), 0, 'never negative past its life');
});

test('a hit under a roof lands on the roof, never on the floor beneath it', () => {
  const reach = rainReach([box([-40, 100, -40], [0, 110, 0])], BOUNDS);
  assert.equal(surfaceHeight(reach, -20, -20), 110);
  assert.equal(surfaceHeight(reach, 20, 20), 0, 'the open floor is the floor');
  assert.equal(surfaceHeight(reach, 500, 500), 0, 'off the map lands on nothing');
});

test('a hit on soaked floor is a puddle; a crate top or a dry floor is not', () => {
  assert.equal(isPuddle(PUDDLE_SOAK, 0), true);
  assert.equal(isPuddle(1, 0), true);
  assert.equal(isPuddle(PUDDLE_SOAK - 0.1, 0), false, 'dry enough to splash only');
  assert.equal(isPuddle(1, 50), false, 'a crate top holds no puddle');
});

test('the hit pool reuses its oldest slot when full and empties a hit when its life runs out', () => {
  const pool = new HitPool(2);
  pool.emit(1, 0, 0, 0.25, 1);
  pool.emit(2, 0, 0, 0.5, 1);
  pool.emit(3, 0, 0, 0.25, 1);
  assert.equal(pool.x[0], 3, 'the third hit takes the oldest slot');
  assert.equal(pool.x[1], 2);
  pool.step(0.3);
  assert.equal(pool.life[0], 0, 'the short hit has run its life');
  assert.equal(pool.life[1], 0.5, 'the longer one is still live');
  pool.step(0.3);
  assert.equal(pool.life[1], 0);
});

test('the hit random generator is seeded: the same run draws the same spots, all in [0, 1)', () => {
  const a = hitRandom(7);
  const b = hitRandom(7);
  for (let i = 0; i < 50; i++) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
});

test('only the high tier has full ground hits, the low tier half and the performance tier none', () => {
  assert.deepEqual(QUALITY_TIERS.map((tier) => QUALITY[tier].groundHits), [1, 0.5, 0]);
  assert.equal(QUALITY.high.groundHits, 1);
  assert.equal(QUALITY.low.groundHits, 0.5);
  assert.equal(QUALITY.performance.groundHits, 0);
});
