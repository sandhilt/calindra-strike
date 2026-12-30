import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_CYCLE_MS, ZOMBIE_DUSK_MS, dayCycleAt, type ZombieSnapshot } from '../../shared/src/index.ts';
import { timeOfDay } from '../mcp/view.ts';

const NOW = 3 * DAY_CYCLE_MS + 1234;

test('the light an agent reads is the shared clock outside a zombie process round', () => {
  const { phase, next, blend } = dayCycleAt(NOW);
  assert.deepEqual(timeOfDay(NOW), { phase, next, blend: Math.round(blend * 100) / 100 });
});

test('during a round the light is the round light: the calm day, then night from the first rise', () => {
  const calm: ZombieSnapshot = { phase: 'calm', until: 0 };
  const quarters = [0, 0.25, 0.5, 0.75].map((share) => share * DAY_CYCLE_MS);
  assert.ok(quarters.some((at) => dayCycleAt(at).phase !== 'day'), 'the clock is not always day, so the round must override it');
  for (const at of quarters) assert.deepEqual(timeOfDay(at, calm), { phase: 'day', next: 'afternoon', blend: 0 }, `the calm day at ${at} ms`);
  const risen: ZombieSnapshot = { phase: 'survive', until: NOW + 45_000, dusk: NOW - ZOMBIE_DUSK_MS };
  assert.equal(timeOfDay(NOW, risen).phase, 'night');
});
