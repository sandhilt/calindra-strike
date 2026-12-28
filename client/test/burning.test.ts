import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_FLOOD_SECONDS, ERUPTION_SPREAD_SECONDS, STANCE, TICK_RATE, floodFrontUnits, getMaps, type MapDef } from '@calindra-strike/shared';
import {
  BURN_BATCH_SECONDS, BURN_CORPSE_SECONDS, BURN_FADE_SECONDS, BURN_GROW_SECONDS, batchPulse, burnsAt, floodAt, stepLevel, type BurnBody,
} from '../src/game/burning.ts';
import type { EruptionView } from '../src/game/eruption.ts';
import { BURN_CHEST_UNITS, BURN_CORPSE_STATURE, BURN_SLIDE_STATURE, burnEdgeLevel, burnFlicker, burnLean, burnStature, sheetAngles } from '../src/game/render/burning-look.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

const vulcao = getMaps().find((map) => map.id === 'forja-vulcao') as MapDef;
/** The south-east pool of the Vulcão variant (see shared/test/lava.test.ts): its footprint and the top of its box. */
const POOL = { x: 190, y: 97, z: 190 };
const centre = { x: (vulcao.bounds.minX + vulcao.bounds.maxX) / 2, z: (vulcao.bounds.minZ + vulcao.bounds.maxZ) / 2 };
const standing = (x: number, y: number, z: number, over: Partial<BurnBody> = {}): BurnBody => ({ x, y, z, alive: true, dropping: false, protect: false, ...over });
const flood = (view: EruptionView | null, ms: number) => floodAt(view, ms);
/** A flood that started at `startMs`, as the server sends it: its phase ends one flood later. */
const floodView = (startMs: number): EruptionView => ({ phase: 'flood', untilMs: startMs + ERUPTION_FLOOD_SECONDS * 1000 });

describe('who burns', () => {
  it('burns a player standing in a lava pool', () => {
    assert.equal(burnsAt(vulcao, flood(null, 0), standing(POOL.x, POOL.y, POOL.z)), true);
  });

  it('does not burn the dead, a player dropping in, or a shielded one', () => {
    const pool = flood(null, 0);
    assert.equal(burnsAt(vulcao, pool, standing(POOL.x, POOL.y, POOL.z, { alive: false })), false);
    assert.equal(burnsAt(vulcao, pool, standing(POOL.x, POOL.y, POOL.z, { dropping: true })), false);
    assert.equal(burnsAt(vulcao, pool, standing(POOL.x, POOL.y, POOL.z, { protect: true })), false);
  });

  it('does not burn on dry floor away from the lava', () => {
    assert.equal(burnsAt(vulcao, flood(null, 0), standing(centre.x, 0, centre.z)), false);
  });

  it('burns on the floor the flood reaches, and not above it', () => {
    const start = 1_000_000;
    const at = flood(floodView(start), start + 1000);
    assert.equal(burnsAt(vulcao, at, standing(centre.x, 0, centre.z)), true);
    assert.equal(burnsAt(vulcao, at, standing(centre.x, 60, centre.z)), false);
  });

  it('leaves the far corner dry until the front has run out to it', () => {
    const start = 1_000_000;
    const corner = { x: vulcao.bounds.maxX - 1, z: vulcao.bounds.maxZ - 1 };
    const body = standing(corner.x, 0, corner.z);
    assert.equal(burnsAt(vulcao, flood(floodView(start), start + 500), body), false);
    assert.equal(burnsAt(vulcao, flood(floodView(start), start + ERUPTION_SPREAD_SECONDS * 1000 + 1000), body), true);
  });

  it('measures the flood front in seconds since the flood began', () => {
    const start = 2_000_000;
    const at = flood(floodView(start), start + 3000);
    assert.equal(at.tick, 3 * TICK_RATE);
    assert.equal(flood(floodView(start), start - 5000).tick, 0);
    assert.ok(floodFrontUnits(vulcao.bounds, 0) < floodFrontUnits(vulcao.bounds, 3));
  });
});

describe('growth and fade', () => {
  it('climbs to full in the growth time and never past it', () => {
    let level = 0;
    for (let i = 0; i < 10; i++) level = stepLevel(level, true, BURN_GROW_SECONDS / 10, BURN_GROW_SECONDS, BURN_FADE_SECONDS);
    assert.ok(Math.abs(level - 1) < 1e-9);
    assert.equal(stepLevel(1, true, 5, BURN_GROW_SECONDS, BURN_FADE_SECONDS), 1);
  });

  it('dies down over the fade time after leaving, and not below zero', () => {
    const half = stepLevel(1, false, BURN_FADE_SECONDS / 2, BURN_GROW_SECONDS, BURN_FADE_SECONDS);
    assert.ok(Math.abs(half - 0.5) < 1e-9);
    assert.equal(stepLevel(0.2, false, 9, BURN_GROW_SECONDS, BURN_FADE_SECONDS), 0);
  });

  it('keeps a corpse burning for about four seconds', () => {
    assert.equal(BURN_CORPSE_SECONDS, 4);
  });
});

describe('batch pulse', () => {
  it('flashes at each batch and fades over the pulse', () => {
    assert.equal(batchPulse(0, true), 1);
    assert.ok(batchPulse(BURN_BATCH_SECONDS * 0.5, true) < 1);
    assert.ok(batchPulse(BURN_BATCH_SECONDS * 3 + 0.001, true) > 0.99, 'the next batch flashes again');
    assert.equal(batchPulse(0, false), 0);
  });
});

describe('fire shape', () => {
  it('reaches the chest when standing, lower when crouched, and a thin line when prone', () => {
    assert.ok(burnStature(STANCE.STAND, false) > burnStature(STANCE.CROUCH, false));
    assert.ok(burnStature(STANCE.CROUCH, false) > burnStature(STANCE.PRONE, false));
    assert.equal(burnStature(STANCE.STAND, true), BURN_SLIDE_STATURE);
    assert.equal(BURN_CORPSE_STATURE, burnStature(STANCE.PRONE, false), 'a corpse lies as low as a prone body');
    assert.equal(BURN_CHEST_UNITS, 50);
  });

  it('spreads the crossed sheets over a half turn', () => {
    assert.deepEqual(sheetAngles(1), [0]);
    assert.equal(sheetAngles(3).length, 3);
    assert.ok(Math.abs(sheetAngles(2)[1] - Math.PI / 2) < 1e-9);
  });

  it('flickers a few per cent around 1', () => {
    for (let t = 0; t < 10; t += 0.13) assert.ok(Math.abs(burnFlicker(t, 1) - 1) <= 0.13);
  });

  it('leans the flames back against the motion, whatever the body faces', () => {
    const forward = burnLean(0, 0, 0);
    assert.deepEqual(forward, { x: 0, z: 0 });
    const ahead = burnLean(300, 0, 0);
    assert.ok(ahead.z > 0 && ahead.x === 0, 'moving +x leans toward -x');
    // A body turned a quarter turn moves along -z in the world for the same motion in its own frame.
    const turned = burnLean(0, -300, Math.PI / 2);
    assert.ok(Math.abs(turned.z - ahead.z) < 1e-9 && Math.abs(turned.x - ahead.x) < 1e-9, 'the lean follows the body, not the world');
  });

});

test('the tiers: full on high, fewer tongues and no smoke on low, one cheap mesh on performance', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].burning.smoke > 0), ['high']);
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].burning.embers > 0), ['high', 'low']);
  assert.ok(QUALITY.low.burning.sheets < QUALITY.high.burning.sheets);
  assert.deepEqual(QUALITY.performance.burning, { sheets: 1, embers: 0, smoke: 0, screenTongues: 0 });
  assert.ok(QUALITY.performance.burning.sheets > 0, 'performance still shows who burns');
});

describe('the first-person DOM edge', () => {
  it('shows the fire where no 3D screen fire is drawn: the plain tier, and behind a scope', () => {
    assert.equal(burnEdgeLevel(1, QUALITY.performance.burning.screenTongues, true), 1);
    assert.equal(burnEdgeLevel(0.6, QUALITY.high.burning.screenTongues, false), 0.6);
  });

  it('is cleared, zero included, when the 3D fire is drawn or the fire is out', () => {
    assert.equal(burnEdgeLevel(1, QUALITY.high.burning.screenTongues, true), 0);
    assert.equal(burnEdgeLevel(0, QUALITY.performance.burning.screenTongues, true), 0);
    assert.equal(burnEdgeLevel(0, QUALITY.low.burning.screenTongues, false), 0);
  });
});
