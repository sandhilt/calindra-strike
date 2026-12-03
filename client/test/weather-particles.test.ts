import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

test('only the tiers that can afford it draw weather particles; performance never builds them', () => {
  assert.equal(QUALITY.high.weatherParticles, 1);
  assert.ok(QUALITY.low.weatherParticles > 0 && QUALITY.low.weatherParticles < QUALITY.high.weatherParticles);
  assert.equal(QUALITY.performance.weatherParticles, 0);
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].weatherParticles > 0), ['high', 'low']);
});
