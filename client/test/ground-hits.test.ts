import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Box } from '@calindra-strike/shared';
import { hitPoolSize, hitRandom, HitPool, HIT_FAR_UNITS, HIT_HALF_ANGLE, HIT_NEAR_UNITS, hitSpot, isPuddle, PUDDLE_SOAK, ringFade, ringOpen, RAIN_HIT_SECONDS, RAIN_POOL } from '../src/game/render/ground-hits.ts';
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

test('a hit lands in front of the camera, between the near and far distances, inside the view', () => {
  const origin = { x: 10, z: -5 };
  const forward = { x: 0, z: -1 };
  const out = { x: 0, z: 0 };
  for (let i = 0; i <= 10; i++) {
    for (let j = 0; j <= 10; j++) {
      hitSpot(origin, forward, i / 10, j / 10, out);
      const dx = out.x - origin.x;
      const dz = out.z - origin.z;
      const distance = Math.hypot(dx, dz);
      assert.ok(distance >= HIT_NEAR_UNITS - 1e-6 && distance <= HIT_FAR_UNITS + 1e-6, `distance ${distance}`);
      assert.ok(-dz / distance >= Math.cos(HIT_HALF_ANGLE) - 1e-6, 'within the view across, never behind the camera');
    }
  }
  hitSpot(origin, forward, 0, 0.5, out);
  assert.ok(Math.abs(out.x - origin.x) < 1e-9 && out.z < origin.z, 'the middle of the view is straight ahead');
});

test('hits are denser near the camera than far away', () => {
  const out = { x: 0, z: 0 };
  let near = 0;
  const samples = 1000;
  const middle = (HIT_NEAR_UNITS + HIT_FAR_UNITS) / 2;
  for (let i = 0; i < samples; i++) {
    hitSpot({ x: 0, z: 0 }, { x: 0, z: -1 }, (i + 0.5) / samples, 0.5, out);
    if (-out.z < middle) near++;
  }
  assert.ok(near > samples / 2, 'more than half the hits fall in the nearer half of the range');
});

test('a camera looking straight down still gets hits ahead of it', () => {
  const out = { x: 0, z: 0 };
  hitSpot({ x: 0, z: 0 }, { x: 0, z: 0 }, 0.5, 0.5, out);
  assert.ok(out.z < 0);
});

test('low keeps half the hit slots, so its budget is half the pool, not half the emission', () => {
  assert.equal(hitPoolSize(RAIN_POOL, 1), RAIN_POOL);
  assert.equal(hitPoolSize(RAIN_POOL, 0.5), RAIN_POOL / 2);
  assert.equal(hitPoolSize(RAIN_POOL, 0.001), 1, 'never an empty pool');
});

test('the pool reports how many hits are still alive after a step', () => {
  const pool = new HitPool(3);
  pool.emit(0, 0, 0, 0.25, 1);
  pool.emit(0, 0, 0, 0.5, 1);
  assert.equal(pool.step(0.3), 1);
  assert.equal(pool.step(0.3), 0, 'nothing live once the pool has run out');
  assert.equal(pool.step(0.3), 0);
});
