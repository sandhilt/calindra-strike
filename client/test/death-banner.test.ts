import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEATH_BANNER_MS, deathBannerFaded } from '../src/game/death-banner.ts';

test('the death banner stays for its window and then fades', () => {
  assert.equal(deathBannerFaded(10_000, 10_000), false, 'just died');
  assert.equal(deathBannerFaded(10_000, 10_000 + DEATH_BANNER_MS - 1), false, 'a moment before the end');
  assert.equal(deathBannerFaded(10_000, 10_000 + DEATH_BANNER_MS), true, 'at the end of the window');
  assert.equal(deathBannerFaded(10_000, 10_000 + 60_000), true, 'a long round of watching stays faded');
});

test('an alive player has nothing to fade', () => {
  assert.equal(deathBannerFaded(0, 500_000), false);
});

test('the server can set how long the banner stays', () => {
  assert.equal(deathBannerFaded(1_000, 1_000 + 19_999, 20_000), false);
  assert.equal(deathBannerFaded(1_000, 1_000 + 20_000, 20_000), true);
});
