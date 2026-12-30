import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHERS, weatherMix, weatherCycleOf } from '@calindra-strike/shared';
import { weatherBedLevels } from '../src/game/weather-bed.ts';

const silent = { rain: 0, wind: 0, hush: 0, hail: 0 };
const mixOf = (id: Parameters<typeof weatherCycleOf>[0]) => weatherMix(weatherCycleOf(id));

test('the weather bed plays the climate during a match on a map with weather', () => {
  const bed = weatherBedLevels(true, false, mixOf('sandstorm'));
  assert.equal(bed.wind, WEATHERS.sandstorm.wind);
  assert.equal(bed.rain, WEATHERS.sandstorm.rain);
});

test('the neblina has a full hush, a clear day none, and the dense storms some', () => {
  assert.equal(weatherBedLevels(true, false, mixOf('fog')).hush, 1);
  assert.equal(weatherBedLevels(true, false, mixOf('clear')).hush, 0);
  assert.equal(weatherBedLevels(true, false, mixOf('rain')).hush, 0);
  const sand = weatherBedLevels(true, false, mixOf('sandstorm')).hush;
  assert.ok(sand > 0 && sand < 1);
});

test('a light snow is as audible as a snowfall: its wind is no lower than the neve\'s, since snow sounds only through its wind', () => {
  const wind = (id: Parameters<typeof weatherCycleOf>[0]) => weatherBedLevels(true, false, mixOf(id)).wind;
  assert.ok(wind('lightSnow') >= wind('snow'));
  assert.ok(wind('lightSnow') > 0.15, 'not near silence');
});

test('the hail is heard only in the hail, as its own bed', () => {
  assert.ok(weatherBedLevels(true, false, mixOf('hail')).hail > 0);
  assert.equal(weatherBedLevels(true, false, mixOf('clear')).hail, 0);
  assert.equal(weatherBedLevels(true, false, mixOf('rain')).hail, 0);
});

test('the weather bed is silent on the podium, so the last round does not play over the results', () => {
  assert.deepEqual(weatherBedLevels(true, true, mixOf('fog')), silent);
});

test('the weather bed is silent on a map without weather', () => {
  assert.deepEqual(weatherBedLevels(false, false, mixOf('fog')), silent);
});
