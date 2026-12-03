import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY_CYCLE_MS, WEATHER_IDS, createWeatherCycle, eclipseKindAt, weatherAt, weatherCycleOf } from '../../shared/src/index.ts';
import { CLIMATE_CHOICES, SKY_CHOICES, climateFunction, skyStateOf } from '../src/debug/climate.ts';
import { parseEclipse } from '../src/debug/weapon-debug.ts';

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

test('the céu row holds a solar or lunar eclipse, or follows the clock', () => {
  assert.deepEqual(SKY_CHOICES.map((c) => c.v), ['auto', 'solar', 'lunar']);
  const solar = skyStateOf('solar', 0);
  assert.equal(solar.solar, 1);
  assert.equal(solar.lunar, 0);
  assert.equal(solar.night, false);
  const lunar = skyStateOf('lunar', 0);
  assert.equal(lunar.lunar, 1);
  assert.equal(lunar.moon, 'full');
  assert.equal(lunar.night, true, 'a lunar eclipse is drawn on the night look');
});

test('the clock choice shows the eclipse the clock has, and no other', () => {
  const quiet = skyStateOf('auto', 1000);
  assert.equal(quiet.solar, 0);
  assert.equal(quiet.lunar, 0);
  assert.equal(quiet.night, false);
  let solarAt = -1;
  for (let i = 0; i < 400 && solarAt < 0; i++) {
    // The solar eclipse sits in the middle of the day slot, about 2.5 minutes into the cycle.
    const at = i * DAY_CYCLE_MS + 150_000;
    if (eclipseKindAt(at) === 'solar') solarAt = at;
  }
  assert.ok(solarAt > 0, 'a solar eclipse falls in the first 400 cycles');
  assert.ok(skyStateOf('auto', solarAt).solar > 0);
});

test('the explorer takes the eclipse choice from the URL', () => {
  assert.equal(parseEclipse('solar'), 'solar');
  assert.equal(parseEclipse('lunar'), 'lunar');
  assert.equal(parseEclipse('moon'), null);
  assert.equal(parseEclipse(null), null);
});
