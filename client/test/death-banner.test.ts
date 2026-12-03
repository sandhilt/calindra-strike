import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEATH_BANNER_MS, deathBannerFaded } from '../src/game/death-banner.ts';

test('with no respawn countdown the banner fades once it has been up for the banner time', () => {
  assert.equal(deathBannerFaded(10_000, 10_000, DEATH_BANNER_MS, false), false, 'just died');
  assert.equal(deathBannerFaded(10_000, 10_000 + DEATH_BANNER_MS - 1, DEATH_BANNER_MS, false), false, 'a moment before the end');
  assert.equal(deathBannerFaded(10_000, 10_000 + DEATH_BANNER_MS, DEATH_BANNER_MS, false), true, 'at the end of the window');
  assert.equal(deathBannerFaded(10_000, 10_000 + 60_000, DEATH_BANNER_MS, false), true, 'a long round of watching stays faded');
});

test('while a respawn countdown is shown the banner never fades', () => {
  assert.equal(deathBannerFaded(10_000, 10_000 + DEATH_BANNER_MS, DEATH_BANNER_MS, true), false);
  assert.equal(deathBannerFaded(10_000, 10_000 + 600_000, DEATH_BANNER_MS, true), false);
});

test('an alive player has no banner to fade', () => {
  assert.equal(deathBannerFaded(0, 500_000, DEATH_BANNER_MS, false), false);
});

test('the server can set how long the banner stays', () => {
  assert.equal(deathBannerFaded(1_000, 1_000 + 19_999, 20_000, false), false);
  assert.equal(deathBannerFaded(1_000, 1_000 + 20_000, 20_000, false), true);
});
