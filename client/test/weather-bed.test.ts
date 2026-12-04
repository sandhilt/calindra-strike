import assert from 'node:assert/strict';
import { test } from 'node:test';
import { weatherBedLevels } from '../src/game/weather-bed.ts';

const sandstorm = { rain: 0, wind: 1 };

test('the weather bed plays the climate during a match on a map with weather', () => {
  assert.deepEqual(weatherBedLevels(true, false, sandstorm), sandstorm);
});

test('the weather bed is silent on the podium, so the last round does not play over the results', () => {
  assert.deepEqual(weatherBedLevels(true, true, sandstorm), { rain: 0, wind: 0 });
});

test('the weather bed is silent on a map without weather', () => {
  assert.deepEqual(weatherBedLevels(false, false, sandstorm), { rain: 0, wind: 0 });
});
