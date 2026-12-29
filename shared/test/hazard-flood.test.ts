import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AIR_MAX_TICKS, FLOOD_DRAIN_TICKS, FLOOD_FILL_TICKS, RESTING_FLOOD, isSubmerged, stepAir, stepFlood,
  surfaceAt, toggleValve, wadeSpeed, type FloodState, type WaterZone,
} from '../src/base/hazards/flood.ts';

const POOL: WaterZone = {
  box: { minX: 0, maxX: 100, minY: -300, maxY: -100, minZ: 0, maxZ: 100 },
  floor: -200,
  rise: 140,
  speed: 0.55,
};
const IN_POOL = { x: 50, y: -200, z: 50 };
const full: FloodState = { level: 1, filling: false };

test('the valve fills the flood in 24 s and drains it again in 13 s', () => {
  let state = toggleValve(RESTING_FLOOD).state;
  for (let tick = 0; tick < FLOOD_FILL_TICKS; tick++) state = stepFlood(state);
  assert.ok(Math.abs(state.level - 1) < 1e-9);
  state = toggleValve(state).state;
  for (let tick = 0; tick < FLOOD_DRAIN_TICKS; tick++) state = stepFlood(state);
  assert.ok(state.level < 1e-9);
});

test('a press toggles the valve, and a new round shuts it but keeps the water', () => {
  const opened = toggleValve(RESTING_FLOOD);
  assert.deepEqual(opened.events, [{ kind: 'valve', filling: true }]);
  assert.deepEqual(toggleValve(opened.state).events, [{ kind: 'valve', filling: false }]);
});

test('the surface of a zone rises with the flood, and a point outside every zone is dry', () => {
  assert.equal(surfaceAt([POOL], RESTING_FLOOD, IN_POOL), -200);
  assert.equal(surfaceAt([POOL], full, IN_POOL), -60);
  assert.equal(surfaceAt([POOL], full, { x: 500, y: -200, z: 50 }), null);
});

test('crouched people are under water before standing ones, and only with the eyes under the surface', () => {
  const shallow = { level: 0.25, filling: false };
  const surface = surfaceAt([POOL], shallow, IN_POOL);
  assert.equal(surface, -165, 'the feet at -200 are 35 under the water');
  assert.equal(isSubmerged(surface, IN_POOL, true), true, 'crouched eyes sit 27 up');
  assert.equal(isSubmerged(surface, IN_POOL, false), false, 'standing eyes sit 60 up');
  assert.equal(isSubmerged(null, IN_POOL, true), false);
});

test('the water slows people whose feet are under the surface', () => {
  assert.equal(wadeSpeed([POOL], full, IN_POOL), 0.55);
  assert.equal(wadeSpeed([POOL], RESTING_FLOOD, IN_POOL), 1, 'the surface is at the feet, not above them');
  assert.equal(wadeSpeed([POOL], full, { x: 500, y: -200, z: 50 }), 1);
});

test('air lasts 10 s under water and drowns on the last tick of it, then comes back full', () => {
  let air = AIR_MAX_TICKS;
  for (let tick = 1; tick < AIR_MAX_TICKS; tick++) {
    const step = stepAir(air, true);
    assert.deepEqual(step.events, []);
    air = step.air;
  }
  const drowned = stepAir(air, true);
  assert.deepEqual(drowned.events, [{ kind: 'drowned' }]);
  assert.equal(drowned.air, AIR_MAX_TICKS);
});

test('dry air refills five times as fast as it drains and never goes past full', () => {
  assert.equal(stepAir(AIR_MAX_TICKS - 100, false).air, AIR_MAX_TICKS - 95);
  assert.equal(stepAir(AIR_MAX_TICKS - 2, false).air, AIR_MAX_TICKS);
});
