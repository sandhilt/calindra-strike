import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHER_PERIOD_SLOTS, WEATHER_POOLS, WEATHER_SLOT_MS, weatherAt, weatherSchedule, type WeatherPoolId } from '../src/index.ts';

const POOLS = Object.keys(WEATHER_POOLS) as WeatherPoolId[];
const SEEDS = [1, 7, 12_345, 424_242, 987_654_321, 0x7ffffffe];

/** The climates the clock shows slot by slot from server time 0. */
function readClock(pool: WeatherPoolId, seed: number, slots: number) {
  return Array.from({ length: slots }, (_, slot) => {
    const { id, next } = weatherAt(slot * WEATHER_SLOT_MS, pool, undefined, seed);
    return { id, next };
  });
}

test('seed 0 keeps the fixed table that starts on clear', () => {
  for (const pool of POOLS) {
    assert.deepEqual(readClock(pool, 0, WEATHER_PERIOD_SLOTS).map((s) => s.id), weatherSchedule(pool));
    assert.equal(weatherAt(0, pool).id, 'clear');
  }
});

test('a seeded clock shows every climate of the pool in any run of two periods, never twice in a row', () => {
  for (const pool of POOLS) {
    for (const seed of SEEDS) {
      const clock = readClock(pool, seed, WEATHER_PERIOD_SLOTS * 4);
      for (let start = 0; start + WEATHER_PERIOD_SLOTS * 2 <= clock.length; start += WEATHER_PERIOD_SLOTS) {
        const seen = new Set(clock.slice(start, start + WEATHER_PERIOD_SLOTS * 2).map((s) => s.id));
        for (const id of WEATHER_POOLS[pool]) assert.ok(seen.has(id), `${pool} seed ${seed} misses ${id}`);
      }
      for (let i = 0; i < clock.length; i++) {
        assert.ok(WEATHER_POOLS[pool].includes(clock[i].id), `${pool} seed ${seed} has no climate at slot ${i}`);
        if (i === 0) continue;
        assert.notEqual(clock[i].id, clock[i - 1].id, `${pool} seed ${seed} repeats at slot ${i}`);
        assert.equal(clock[i - 1].next, clock[i].id, `${pool} seed ${seed} blends into the wrong climate at slot ${i}`);
      }
    }
  }
});

test('seeds start at different points and order the climates differently', () => {
  for (const pool of POOLS) {
    const runs = SEEDS.map((seed) => readClock(pool, seed, 8).map((s) => s.id).join(','));
    assert.ok(new Set(runs).size >= SEEDS.length - 1, `${pool}: seeds give the same opening`);
    assert.notDeepEqual(runs[0], readClock(pool, 0, 8).map((s) => s.id).join(','));
  }
});

test('one seed draws a new order each period', () => {
  for (const pool of POOLS) {
    const clock = readClock(pool, 12_345, WEATHER_PERIOD_SLOTS * 3).map((s) => s.id);
    const periods = [0, 1, 2].map((p) => clock.slice(p * WEATHER_PERIOD_SLOTS, (p + 1) * WEATHER_PERIOD_SLOTS).join(','));
    assert.equal(new Set(periods).size, 3, `${pool}: a period repeated`);
  }
});
