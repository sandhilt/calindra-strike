import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOT_BOB_UNITS, lootBobUnits, lootRingPulse, lootYaw } from '../src/game/render/loot-motion.ts';

const TAU = Math.PI * 2;

test('a bag rises and sinks between the floor and the bob height', () => {
  for (let i = 0; i < 200; i++) {
    const bob = lootBobUnits(i * 0.07, 5);
    assert.ok(bob >= 0 && bob <= LOOT_BOB_UNITS, `bob ${bob} out of range`);
  }
});

test('neighbouring bags do not bob in step', () => {
  assert.notEqual(lootBobUnits(1.1, 1), lootBobUnits(1.1, 2));
});

test('the ring pulse stays between faintest and brightest', () => {
  for (let i = 0; i < 200; i++) {
    const pulse = lootRingPulse(i * 0.05);
    assert.ok(pulse >= 0 && pulse <= 1, `pulse ${pulse} out of range`);
  }
});

test('a bag always lies at the same turn for the same id', () => {
  assert.equal(lootYaw(7), lootYaw(7));
  const yaw = lootYaw(7);
  assert.ok(yaw >= 0 && yaw < TAU);
  assert.notEqual(lootYaw(7), lootYaw(8));
});
