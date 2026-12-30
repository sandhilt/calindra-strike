import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

test('the Sandbox mist is on the high and low tiers only', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].sandboxMist), ['high', 'low']);
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].tankHaloShells > 0), ['high', 'low']);
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].sandboxHaloShells > 0), ['high', 'low']);
});

test('the Sandbox sleepers animate a few per frame, fewest on performance', () => {
  const high = QUALITY.high.sandboxSleepersPerFrame;
  const low = QUALITY.low.sandboxSleepersPerFrame;
  const performance = QUALITY.performance.sandboxSleepersPerFrame;
  assert.ok(performance > 0 && performance < low && low < high, `performance ${performance}, low ${low}, high ${high}`);
  assert.ok(high < 17, 'not all seventeen sleepers every frame');
});
