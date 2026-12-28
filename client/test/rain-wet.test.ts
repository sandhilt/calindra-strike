import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Box } from '@calindra-strike/shared';
import { DRY_SECONDS, RAIN_CELL_UNITS, rainReach, SOAK_SECONDS, stepWetness, type RainReach } from '../src/game/render/rain-wet.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

const BOUNDS = { minX: -80, maxX: 80, minZ: -80, maxZ: 80 };
const box = (min: [number, number, number], max: [number, number, number], over: Partial<Box> = {}): Box => ({
  min: { x: min[0], y: min[1], z: min[2] }, max: { x: max[0], y: max[1], z: max[2] }, mat: 'concrete', solid: true, shootThrough: false, visible: true, ...over,
});
const heightAt = (reach: RainReach, x: number, z: number) =>
  reach.heights[Math.floor((z - reach.minZ) / RAIN_CELL_UNITS) * reach.columns + Math.floor((x - reach.minX) / RAIN_CELL_UNITS)];

test('rain stops at a roof and reaches the ground beside it', () => {
  const reach = rainReach([box([-80, -10, -80], [80, 0, 80]), box([-40, 100, -40], [0, 110, 0])], BOUNDS);
  assert.equal(heightAt(reach, -20, -20), 110, 'under the roof the rain stops on it');
  assert.equal(heightAt(reach, 20, 20), 0, 'the open ground gets it');
});

test('a roof narrower than a cell still stops the rain', () => {
  const reach = rainReach([box([-3, 100, -3], [3, 110, 3])], BOUNDS);
  assert.equal(heightAt(reach, 0, 0), 110);
  assert.equal(heightAt(reach, 20, 20), 0);
});

test('a roof that only touches a cell edge leaves the next cell open', () => {
  const reach = rainReach([box([-80, 100, -80], [-72, 110, 80])], BOUNDS);
  assert.equal(heightAt(reach, -76, 0), 110);
  assert.equal(heightAt(reach, -70, 0), 0);
});

test('invisible blockers and boxes past the edge of the map do not stop the rain', () => {
  const reach = rainReach([box([-40, 100, -40], [0, 110, 0], { visible: false }), box([60, 0, 60], [500, 50, 500])], BOUNDS);
  assert.equal(heightAt(reach, -20, -20), 0);
  assert.equal(heightAt(reach, 70, 70), 50);
});

test('the ground soaks in the rain, dries slowly after it and stays between dry and soaked', () => {
  assert.equal(stepWetness(0, 0, 10), 0, 'no rain, no water');
  assert.ok(stepWetness(0, 1, SOAK_SECONDS / 2) > 0.4);
  assert.equal(stepWetness(0, 1, SOAK_SECONDS), 1);
  assert.ok(stepWetness(1, 0, SOAK_SECONDS) > 0.5, 'still wet when it stops');
  assert.equal(stepWetness(1, 0, DRY_SECONDS), 0);
  assert.equal(stepWetness(0, 1, Infinity), 1, 'a storm already falling');
  assert.ok(stepWetness(0, 0.3, Infinity) < 1, 'a drizzle leaves it less wet');
});

test('only the high and low tiers wet the ground', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].wetGround), ['high', 'low']);
});

test('only the high tier builds puddles', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].wetPuddles), ['high']);
});
