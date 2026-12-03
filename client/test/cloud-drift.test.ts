import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLOUD_DRIFT_PER_WIND_SECOND, advanceCloudDrift, createCloudDrift } from '../src/game/render/cloud-drift.ts';

test('the first step moves nothing, and a calm sky does not drift', () => {
  const drift = createCloudDrift();
  assert.equal(advanceCloudDrift(drift, 1, 5_000), 0);
  assert.equal(advanceCloudDrift(drift, 0, 15_000), 0);
  assert.equal(drift.units, 0);
});

test('the clouds drift with the wind summed over time, so a change in wind does not jump them', () => {
  const drift = createCloudDrift();
  advanceCloudDrift(drift, 0.5, 0);
  const after = advanceCloudDrift(drift, 0.5, 10_000);
  assert.ok(Math.abs(drift.units - 5) < 1e-9);
  assert.ok(Math.abs(after - 5 * CLOUD_DRIFT_PER_WIND_SECOND) < 1e-12);
  const stepped = advanceCloudDrift(drift, 0, 20_000);
  assert.equal(stepped, after, 'a calm stretch holds the offset');
});

test('a clock that goes back does not run the clouds backwards', () => {
  const drift = createCloudDrift();
  advanceCloudDrift(drift, 1, 10_000);
  advanceCloudDrift(drift, 1, 4_000);
  assert.equal(drift.units, 0);
});
