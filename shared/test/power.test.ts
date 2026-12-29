import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLACKOUT_TICKS, POWER_ON, blackoutTicksLeft, isPowered, restorePower, startBlackout, stepPower } from '../src/index.ts';

test('a blackout lasts 45 seconds and then the power comes back by itself', () => {
  assert.equal(BLACKOUT_TICKS, 45 * 60);
  const out = startBlackout(100);
  assert.equal(isPowered(out), false);
  assert.equal(blackoutTicksLeft(out, 100), BLACKOUT_TICKS);
  const almost = stepPower(out, 100 + BLACKOUT_TICKS - 1);
  assert.equal(almost.restored, false);
  assert.equal(isPowered(almost.state), false);
  const back = stepPower(out, 100 + BLACKOUT_TICKS);
  assert.deepEqual(back, { state: POWER_ON, restored: true });
});

test('a power panel ends the blackout early, and changes nothing when the power is on', () => {
  const out = startBlackout(0);
  assert.equal(restorePower(out), POWER_ON);
  assert.equal(restorePower(POWER_ON), POWER_ON);
  assert.equal(stepPower(POWER_ON, 5).restored, false);
});

test('a second blackout starts the clock again, and nothing is left when the power is on', () => {
  const again = startBlackout(1000);
  assert.equal(blackoutTicksLeft(again, 1000), BLACKOUT_TICKS);
  assert.equal(blackoutTicksLeft(POWER_ON, 0), 0);
});
