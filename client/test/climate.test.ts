import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHER_IDS, createWeatherCycle, weatherAt, weatherCycleOf } from '../../shared/src/index.ts';
import { CLIMATE_CHOICES, climateFunction } from '../src/debug/climate.ts';

test('the explorer clima row offers the clock and every climate, in table order', () => {
  assert.deepEqual(CLIMATE_CHOICES.map((c) => c.v), ['auto', ...WEATHER_IDS]);
  assert.equal(CLIMATE_CHOICES[0].label, 'segue o relógio');
  assert.equal(CLIMATE_CHOICES.length, 10);
  for (const choice of CLIMATE_CHOICES.slice(1)) assert.ok(choice.label.length > 0);
});

test('auto follows the schedule on the clock, and a forced climate holds for any time', () => {
  const into = createWeatherCycle();
  assert.deepEqual(climateFunction('auto')(0, into), weatherAt(0));
  for (const id of WEATHER_IDS) {
    for (const ms of [0, 123_456, 9_999_999]) {
      assert.deepEqual(climateFunction(id)(ms, into), weatherCycleOf(id), `${id} at ${ms}`);
    }
  }
});
