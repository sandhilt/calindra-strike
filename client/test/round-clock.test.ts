import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundClockSeconds } from '../src/game/round-clock.ts';

test('the round clock shows only when it differs from the total', () => {
  assert.equal(roundClockSeconds(90_000, 300_000, 0), 90, 'a round well before the match end');
  assert.equal(roundClockSeconds(300_000, 300_000, 0), null, 'the last round is capped at the match end');
  assert.equal(roundClockSeconds(300_000, 300_000, 120_400), null, 'equal clocks stay equal as time passes');
});

test('the comparison uses the displayed whole seconds, rounding up like the HUD', () => {
  // 1000 ms left on the round (1 s) and 1001 ms on the match (2 s): the two clocks show different numbers.
  assert.equal(roundClockSeconds(11_000, 11_001, 10_000), 1);
  // 1 ms apart inside the same displayed second: the clocks read the same, so the total stands alone.
  assert.equal(roundClockSeconds(10_999, 11_000, 10_000), null);
});

test('a round that has run out shows zero, not a negative count', () => {
  assert.equal(roundClockSeconds(5_000, 9_000, 6_000), 0);
});
