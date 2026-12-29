import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHER_VOLUME_MAX_DEFAULT, WEATHERS, isWeatherVolume, weatherVolumeFromWelcome, weatherVolumeGain } from '@calindra-strike/shared';

test('the operator ceiling maps to the weather bus gain, 100 being the old full level', () => {
  assert.equal(weatherVolumeGain(0), 0);
  assert.equal(weatherVolumeGain(25), 0.25);
  assert.equal(weatherVolumeGain(100), 1);
  assert.equal(weatherVolumeGain(WEATHER_VOLUME_MAX_DEFAULT), 0.55);
});

test('a value out of range, fractional or not a number means the default', () => {
  for (const bad of [-1, 101, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(weatherVolumeGain(bad), WEATHER_VOLUME_MAX_DEFAULT / 100, String(bad));
  }
  assert.equal(isWeatherVolume('30'), false);
  assert.equal(isWeatherVolume(30), true);
});

test('a welcome without the field, or with a bad value, uses the default', () => {
  assert.equal(weatherVolumeFromWelcome(undefined), WEATHER_VOLUME_MAX_DEFAULT);
  assert.equal(weatherVolumeFromWelcome(null), WEATHER_VOLUME_MAX_DEFAULT);
  assert.equal(weatherVolumeFromWelcome('30'), WEATHER_VOLUME_MAX_DEFAULT);
  assert.equal(weatherVolumeFromWelcome(101), WEATHER_VOLUME_MAX_DEFAULT);
  assert.equal(weatherVolumeFromWelcome(30), 30);
});

test('a storm stays louder than a drizzle at every ceiling', () => {
  assert.ok(WEATHERS.storm.rain > WEATHERS.rain.rain);
  for (let percent = 1; percent <= 100; percent++) {
    const gain = weatherVolumeGain(percent);
    assert.ok(WEATHERS.storm.rain * gain > WEATHERS.rain.rain * gain, `ceiling ${percent}`);
    assert.ok(WEATHERS.storm.rain * gain <= gain, `ceiling ${percent} never exceeds its own ceiling`);
  }
});
