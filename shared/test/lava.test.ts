import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LAVA_BATCH_TICKS, LAVA_DAMAGE_PER_SECOND, TICK_MS } from '../src/constants.ts';
import { burnsInLava, lavaBatchDamage } from '../src/lava.ts';
import { getMaps, lavaAt, lavaWithin, overLava } from '../src/index.ts';
import type { MapDef } from '../src/maps/types.ts';

const vulcao = getMaps().find((map) => map.id === 'forja-vulcao');
const forja = getMaps().find((map) => map.id === 'forja');

/** The south-east pool of the Vulcão variant: 56 units square, lying on the anvil at y 96 (its box runs to 100). */
const POOL = { minX: 162, maxX: 218, minZ: 162, maxZ: 218, floorY: 96, topY: 100 };

describe('lavaAt', () => {
  it('finds the variant map', () => {
    assert.ok(vulcao);
  });

  it('burns feet standing on the lava footprint, at the floor under the rock', () => {
    assert.ok(vulcao);
    assert.equal(lavaAt(vulcao, 190, POOL.floorY, 190), true);
  });

  it('counts feet up to just under the top of the lava', () => {
    assert.ok(vulcao);
    assert.equal(lavaAt(vulcao, 190, POOL.topY - 0.5, 190), true);
    assert.equal(lavaAt(vulcao, 190, POOL.topY, 190), false);
  });

  it('allows the float slack under the bottom, and no more', () => {
    assert.ok(vulcao);
    assert.equal(lavaAt(vulcao, 190, POOL.floorY - 2, 190), true);
    assert.equal(lavaAt(vulcao, 190, POOL.floorY - 3, 190), false);
  });

  it('includes both edges of the footprint and stops just outside', () => {
    assert.ok(vulcao);
    assert.equal(lavaAt(vulcao, POOL.minX, POOL.floorY, 190), true);
    assert.equal(lavaAt(vulcao, POOL.maxX, POOL.floorY, POOL.maxZ), true);
    assert.equal(lavaAt(vulcao, POOL.minX - 1, POOL.floorY, 190), false);
    assert.equal(lavaAt(vulcao, 190, POOL.floorY, POOL.maxZ + 1), false);
  });

  it('is dry on the platform beside the pools, on the stairs and on the cone', () => {
    assert.ok(vulcao);
    assert.equal(lavaAt(vulcao, 0, 96, 0), false);
    assert.equal(lavaAt(vulcao, 0, 0, -320), false);
    assert.equal(lavaAt(vulcao, 150, 96, 150), false);
  });

  it('burns on the crater lake at the top of the cone, not above it', () => {
    assert.ok(vulcao);
    assert.equal(lavaAt(vulcao, 0, 192, 0), true);
    assert.equal(lavaAt(vulcao, 0, 196, 0), false);
  });

  it('is dry on every map without lava', () => {
    assert.ok(forja);
    assert.equal(forja.boxes.some((box) => box.mat === 'lava'), false);
    assert.equal(lavaAt(forja, 0, 0, 0), false);
    assert.equal(lavaAt(forja, 190, 96, 190), false);
  });

  it('is decided per map object, so a copy without its lava boxes is dry', () => {
    assert.ok(vulcao);
    const dry: MapDef = { ...vulcao, boxes: vulcao.boxes.filter((box) => box.mat !== 'lava') };
    assert.equal(lavaAt(vulcao, 190, POOL.floorY, 190), true);
    assert.equal(lavaAt(dry, 190, POOL.floorY, 190), false);
  });
});

describe('lavaWithin and overLava', () => {
  it('grows each footprint by the margin, at any height for a landing', () => {
    assert.ok(vulcao);
    assert.equal(lavaWithin(vulcao, POOL.minX - 24, POOL.floorY, 190, 24), true);
    assert.equal(lavaWithin(vulcao, POOL.minX - 25, POOL.floorY, 190, 24), false);
    assert.equal(overLava(vulcao, POOL.minX - 24, 190), true);
    assert.equal(overLava(vulcao, POOL.minX - 25, 190), false);
  });

  it('keeps a landing over the crater out of the drop, whatever its height', () => {
    assert.ok(vulcao);
    assert.ok(forja);
    assert.equal(overLava(vulcao, 0, 0), true);
    assert.equal(overLava(forja, 0, 0), false);
  });
});

describe('burnsInLava', () => {
  const standing = { x: 190, y: POOL.floorY, z: 190, dropping: false };

  it('burns a landed, unshielded player in lava', () => {
    assert.ok(vulcao);
    assert.equal(burnsInLava(vulcao, standing, false), true);
  });

  it('spares a shielded player and a glider in the air', () => {
    assert.ok(vulcao);
    assert.equal(burnsInLava(vulcao, standing, true), false);
    assert.equal(burnsInLava(vulcao, { ...standing, dropping: true }, false), false);
  });

  it('spares a player who is above the rock, over a jump', () => {
    assert.ok(vulcao);
    assert.equal(burnsInLava(vulcao, { ...standing, y: POOL.topY + 4 }, false), false);
  });
});

describe('lavaBatchDamage', () => {
  it('is the tuned damage per second over one batch of ticks', () => {
    const seconds = (LAVA_BATCH_TICKS * TICK_MS) / 1000;
    assert.ok(Math.abs(lavaBatchDamage() - LAVA_DAMAGE_PER_SECOND * seconds) < 1e-9);
  });
});
