import assert from 'node:assert/strict';
import test from 'node:test';
import { STREAKS, streakTierOf } from '../src/game/streak-tier.ts';

test('a single kill has no streak title', () => {
  assert.equal(streakTierOf(0), undefined);
  assert.equal(streakTierOf(1), undefined);
});

test('every streak from the second kill on has a title, so none goes quiet between tiers', () => {
  for (let streak = 2; streak <= 40; streak++) assert.ok(streakTierOf(streak), `streak ${streak}`);
});

test('a streak plays the highest tier it has reached', () => {
  assert.equal(streakTierOf(2)?.sound, 'double');
  assert.equal(streakTierOf(5)?.sound, 'rampage');
  assert.equal(streakTierOf(6)?.sound, 'rampage');
  assert.equal(streakTierOf(7)?.sound, 'unstoppable');
  assert.equal(streakTierOf(9)?.sound, 'unstoppable');
  assert.equal(streakTierOf(10)?.sound, 'godlike');
  assert.equal(streakTierOf(11)?.sound, 'godlike');
  assert.equal(streakTierOf(12)?.sound, 'glowing');
  assert.equal(streakTierOf(14)?.sound, 'glowing');
  assert.equal(streakTierOf(15)?.sound, 'smith');
  assert.equal(streakTierOf(19)?.sound, 'smith');
  assert.equal(streakTierOf(20)?.sound, 'legend');
  assert.equal(streakTierOf(29)?.sound, 'legend');
  assert.equal(streakTierOf(30)?.sound, 'volcano');
  assert.equal(streakTierOf(99)?.sound, 'volcano');
  assert.equal(streakTierOf(5), STREAKS[5]);
});
