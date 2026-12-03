import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOUD_EDGE, CLOUD_SCALE, cloudThreshold } from '../src/game/render/cloud-cover.ts';

test('more cover lowers the level the clouds need, so overcast covers the dome', () => {
  assert.ok(cloudThreshold(0) > cloudThreshold(0.2));
  assert.ok(cloudThreshold(0.2) > cloudThreshold(0.5));
  assert.ok(cloudThreshold(0.5) > cloudThreshold(1));
});

test('a clear sky needs a high level, so few puffs, and overcast a low one, a deck', () => {
  assert.ok(cloudThreshold(0.2) > 0.6, 'a few puffs, fewer than the old clear sky');
  assert.ok(cloudThreshold(1) < 0.25);
});

test('cover outside 0..1 is clamped, and the puffs are soft and larger than before', () => {
  assert.equal(cloudThreshold(-1), cloudThreshold(0));
  assert.equal(cloudThreshold(2), cloudThreshold(1));
  assert.ok(CLOUD_EDGE > 0.2);
  assert.ok(CLOUD_SCALE > 0 && CLOUD_SCALE < 1.4, 'the pattern is at a lower frequency than the old 1.4');
});
