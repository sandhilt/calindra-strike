import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SPLASH_DROPS, SPLASH_GLOW_SECONDS, SPLASH_APEX_UNITS, SPLASH_REACH_UNITS, firstLavaHit, impactInLava, lavaBoxesOf, lavaEntry,
  moltenRgb, splashDrop, splashDropCount, splashDrops, splashGlowShare, type LavaBox,
} from '../src/game/lava-splash.ts';
import { LIFE_GRAVITY_UNITS, sprayRgb } from '../src/game/render/volcano-life.ts';

/** A pool 10 units square, 4 units thick, its top at y 4. */
const POOL: LavaBox = { minX: 0, maxX: 10, minY: 0, maxY: 4, minZ: 0, maxZ: 10 };
const UP = { x: 0, y: 1, z: 0 };
const ALONG_X = { x: 1, y: 0, z: 0 };

test('a round from above enters a pool at its top, and only within its reach', () => {
  const from = { x: 5, y: 20, z: 5 };
  const down = { x: 0, y: -1, z: 0 };
  assert.equal(lavaEntry(POOL, from, down, 30), 16);
  assert.equal(lavaEntry(POOL, from, down, 10), null);
});

test('a round across a pool enters its side, and one at a height above the top misses', () => {
  assert.equal(lavaEntry(POOL, { x: -5, y: 2, z: 5 }, ALONG_X, 50), 5);
  assert.equal(lavaEntry(POOL, { x: -5, y: 10, z: 5 }, ALONG_X, 50), null);
  assert.equal(lavaEntry(POOL, { x: -5, y: 2, z: 20 }, ALONG_X, 50), null);
});

test('a round fired from inside a pool has no entry, so it does not splash at its own muzzle', () => {
  assert.equal(lavaEntry(POOL, { x: 5, y: 2, z: 5 }, ALONG_X, 50), null);
});

test('a parallel round splashes only when it runs along the pool inside its band', () => {
  assert.equal(lavaEntry(POOL, { x: 5, y: 2, z: -5 }, { x: 0, y: 0, z: 1 }, 50), 5);
  assert.equal(lavaEntry(POOL, { x: 15, y: 2, z: -5 }, { x: 0, y: 0, z: 1 }, 50), null);
});

test('the first lava along the round is the one it meets, a pool or the flood at its end', () => {
  const near: LavaBox = { ...POOL, minX: 20, maxX: 30 };
  const from = { x: -5, y: 2, z: 5 };
  assert.deepEqual(firstLavaHit([POOL, near], from, ALONG_X, 100, false)?.kind, 'pool');
  assert.equal(firstLavaHit([POOL, near], from, ALONG_X, 100, false)?.t, 5);
  const onlyNear = firstLavaHit([near], from, ALONG_X, 100, false);
  assert.equal(onlyNear?.t, 25);
  assert.deepEqual(onlyNear?.at, { x: 20, y: 2, z: 5 });
});

test('a round that ends on the flood splashes there, unless a pool came first', () => {
  const floor = { x: -5, y: 0, z: 5 };
  const flood = firstLavaHit([], floor, ALONG_X, 40, true);
  assert.deepEqual(flood, { t: 40, at: { x: 35, y: 0, z: 5 }, kind: 'flood' });
  assert.equal(firstLavaHit([], floor, ALONG_X, 40, false), null);
  const pool = firstLavaHit([POOL], floor, ALONG_X, 40, true);
  assert.equal(pool?.kind, 'pool');
  assert.equal(pool?.t, 5);
});

test('an impact is lava on the flood or in a pool footprint and band, not beside or above one', () => {
  assert.equal(impactInLava([POOL], { x: 5, y: 0, z: 5 }, false), true, 'the rock under a pool');
  assert.equal(impactInLava([POOL], { x: 5, y: -0.3, z: 5 }, false), true, 'rounding at the rock');
  assert.equal(impactInLava([POOL], { x: 12, y: 2, z: 5 }, false), false, 'beside the pool');
  assert.equal(impactInLava([POOL], { x: 5, y: 30, z: 5 }, false), false, 'a crate top over it');
  assert.equal(impactInLava([], { x: 5, y: 0, z: 5 }, true), true, 'the flood on the floor');
});

test('a drop lands where it left the lava, and reaches the apex and the reach it was thrown for', () => {
  const drop = splashDrop(20, 12, 0.3);
  const heightAt = (t: number) => drop.vy * t - (LIFE_GRAVITY_UNITS * t * t) / 2;
  assert.ok(Math.abs(heightAt(drop.life)) < 1e-9);
  assert.ok(Math.abs((drop.vy * drop.vy) / (2 * LIFE_GRAVITY_UNITS) - 20) < 1e-9);
  assert.ok(Math.abs(Math.hypot(drop.vx, drop.vz) * drop.life - 12) < 1e-9);
});

test('a splash throws the tier\'s share of the drops, each inside its apex and reach ranges', () => {
  assert.equal(splashDropCount(1), SPLASH_DROPS);
  assert.equal(splashDropCount(0.5), SPLASH_DROPS / 2);
  assert.equal(splashDropCount(0), 0);
  assert.equal(splashDropCount(2), SPLASH_DROPS, 'a share above 1 is 1');
  const seq = [0, 0.25, 0.5, 0.75, 1];
  let k = 0;
  const drops = splashDrops(1, () => seq[k++ % seq.length]);
  assert.equal(drops.length, SPLASH_DROPS);
  for (const d of drops) {
    const apex = (d.vy * d.vy) / (2 * LIFE_GRAVITY_UNITS);
    const reach = Math.hypot(d.vx, d.vz) * d.life;
    assert.ok(apex >= SPLASH_APEX_UNITS[0] - 1e-9 && apex <= SPLASH_APEX_UNITS[1] + 1e-9);
    assert.ok(reach >= SPLASH_REACH_UNITS[0] - 1e-9 && reach <= SPLASH_REACH_UNITS[1] + 1e-9);
  }
  assert.deepEqual(splashDrops(0, Math.random), []);
});

test('a drop cools from the fountain\'s yellow to dark red as it falls, without allocating', () => {
  const out = new Float32Array(6);
  for (const t of [0, 0.3, 0.7, 1]) {
    moltenRgb(t, out, 3);
    const want = sprayRgb(t);
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(out[3 + c] - want[c]) < 1e-6, `channel ${c} at ${t}`);
  }
  moltenRgb(0, out, 0);
  assert.ok(out[0] === 1 && out[1] > 0.9, 'bright yellow at the lava');
  moltenRgb(1, out, 0);
  assert.ok(out[0] < 0.4 && out[1] < 0.05, 'dark red as it lands');
});

test('the glow is full where the round went in and gone after its short life', () => {
  assert.equal(splashGlowShare(0), 1);
  assert.equal(splashGlowShare(SPLASH_GLOW_SECONDS), 0);
  assert.equal(splashGlowShare(-0.1), 0);
  assert.ok(splashGlowShare(SPLASH_GLOW_SECONDS / 2) > 0 && splashGlowShare(SPLASH_GLOW_SECONDS / 2) < 1);
});

test('the lava boxes of a map are its lava material, memoised per map', () => {
  const map = {
    boxes: [
      { mat: 'lava', min: { x: 0, y: 0, z: 0 }, max: { x: 4, y: 4, z: 4 } },
      { mat: 'concrete', min: { x: 0, y: 0, z: 0 }, max: { x: 9, y: 9, z: 9 } },
    ],
  };
  const boxes = lavaBoxesOf(map);
  assert.deepEqual(boxes, [{ minX: 0, maxX: 4, minY: 0, maxY: 4, minZ: 0, maxZ: 4 }]);
  assert.equal(lavaBoxesOf(map), boxes);
});
