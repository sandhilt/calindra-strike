import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  WEATHER_FOG_FAR_FLOOR_UNITS,
  WEATHER_SLOT_MS,
  WEATHER_STRIKE_MAX_UNITS,
  WEATHER_STRIKE_MIN_UNITS,
  WEATHER_STRIKE_WINDOW_MS,
  WEATHER_TRANSITION_MS,
  WEATHER_IDS,
  WEATHERS,
  WEATHER_SCHEDULE,
  createLightning,
  createWeatherCycle,
  createWeatherMix,
  lightningAt,
  thunderDelaySeconds,
  weatherAt,
  weatherCycleOf,
  weatherFogFar,
  weatherMix,
  type WeatherId,
} from '../src/index.ts';

const SLOTS_PER_PERIOD = WEATHER_SCHEDULE.length;
const idAt = (slot: number): WeatherId => weatherAt(slot * WEATHER_SLOT_MS + 1).id;

test('every climate has a label, levels between 0 and 1 and a positive weight', () => {
  for (const id of WEATHER_IDS) {
    const def = WEATHERS[id];
    assert.ok(def.label.length > 0, id);
    for (const level of [def.rain, def.snow, def.wind, def.fog, def.gloom, def.embers, def.dust]) {
      assert.ok(level >= 0 && level <= 1, `${id} level ${level}`);
    }
    assert.ok(def.weight > 0, id);
  }
  assert.equal(new Set(WEATHER_IDS.map((id) => WEATHERS[id].label)).size, WEATHER_IDS.length);
});

test('the schedule is deterministic: the same clock gives the same climate on every client', () => {
  const sample = [0, 1, WEATHER_SLOT_MS * 7 + 123, WEATHER_SLOT_MS * 1000, -WEATHER_SLOT_MS * 3];
  for (const ms of sample) assert.deepEqual(weatherAt(ms), weatherAt(ms));
  assert.equal(weatherAt(WEATHER_SLOT_MS * SLOTS_PER_PERIOD * 5).id, WEATHER_SCHEDULE[0]);
});

test('a fresh server begins calm', () => {
  assert.equal(weatherAt(0).id, 'clear');
  assert.equal(weatherAt(WEATHER_SLOT_MS - 1).id, 'clear');
});

test('a climate never repeats back to back, across the period joint too', () => {
  for (let slot = 0; slot < SLOTS_PER_PERIOD; slot++) {
    assert.notEqual(WEATHER_SCHEDULE[slot], WEATHER_SCHEDULE[(slot + 1) % SLOTS_PER_PERIOD], `slot ${slot}`);
    assert.equal(idAt(slot + SLOTS_PER_PERIOD), WEATHER_SCHEDULE[slot]);
  }
});

test('one period is varied: most climates appear and no one dominates', () => {
  const counts = new Map<WeatherId, number>();
  for (const id of WEATHER_SCHEDULE) counts.set(id, (counts.get(id) ?? 0) + 1);
  assert.ok(counts.size >= 6, `${counts.size} climates in a period`);
  assert.ok(Math.max(...counts.values()) <= SLOTS_PER_PERIOD / 3, 'no climate fills a third of the period');
});

test('the blend stays between 0 and 1 and only starts in the last transition of a slot', () => {
  const transitionStart = WEATHER_SLOT_MS - WEATHER_TRANSITION_MS;
  for (let ms = 0; ms < WEATHER_SLOT_MS * 3; ms += 997) {
    const { blend } = weatherAt(ms);
    assert.ok(blend >= 0 && blend <= 1, `blend ${blend} at ${ms}`);
    if (ms % WEATHER_SLOT_MS < transitionStart) assert.equal(blend, 0, `blend early at ${ms}`);
  }
  assert.ok(weatherAt(WEATHER_SLOT_MS - 1).blend < 1);
});

test('the blend hands over to the next climate, which is the next slot', () => {
  const at = weatherAt(WEATHER_SLOT_MS - 1);
  assert.equal(at.next, idAt(1));
  assert.equal(weatherAt(WEATHER_SLOT_MS).id, idAt(1));
});

test('the blended levels are continuous across a slot edge', () => {
  const before = weatherMix(weatherAt(WEATHER_SLOT_MS - 1));
  const after = weatherMix(weatherAt(WEATHER_SLOT_MS));
  for (const key of ['rain', 'snow', 'wind', 'fog', 'gloom', 'embers', 'dust', 'lightning'] as const) {
    assert.ok(Math.abs(before[key] - after[key]) < 0.01, `${key} jumps ${before[key]} to ${after[key]}`);
  }
});

test('the mix of a settled climate is its own levels, and a blend moves between two of them', () => {
  const rain = weatherMix(weatherCycleOf('rain'));
  assert.equal(rain.rain, WEATHERS.rain.rain);
  assert.equal(rain.lightning, 0);
  assert.equal(weatherMix(weatherCycleOf('storm')).lightning, 1);
  const half = weatherMix({ id: 'clear', next: 'rain', blend: 0.5 });
  assert.ok(half.rain > 0 && half.rain < WEATHERS.rain.rain);
  const into = createWeatherMix();
  assert.equal(weatherMix(weatherCycleOf('clear'), into), into);
  const cycle = createWeatherCycle();
  assert.equal(weatherAt(5, cycle), cycle);
});

test('the fog pulls the far plane in and never below the floor', () => {
  assert.equal(weatherFogFar(7800, 0), 7800);
  assert.ok(weatherFogFar(7800, 0.5) < 7800);
  assert.equal(weatherFogFar(7800, 1), WEATHER_FOG_FAR_FLOOR_UNITS);
  assert.equal(weatherFogFar(600, 1), WEATHER_FOG_FAR_FLOOR_UNITS);
});

test('lightning is deterministic and only comes in a climate with lightning', () => {
  const a = createLightning();
  const b = createLightning();
  let strikes = 0;
  for (let ms = 0; ms < WEATHER_SLOT_MS * SLOTS_PER_PERIOD; ms += 1_500) {
    const found = lightningAt(ms, a);
    assert.equal(lightningAt(ms, b), found);
    if (!found) continue;
    strikes++;
    assert.deepEqual(a, b);
    assert.ok(a.sinceMs >= 0 && a.sinceMs < WEATHER_STRIKE_WINDOW_MS * 8, 'a strike is recent');
    assert.ok(a.distanceUnits >= WEATHER_STRIKE_MIN_UNITS && a.distanceUnits <= WEATHER_STRIKE_MAX_UNITS);
    assert.ok(Math.abs(a.azimuth) <= Math.PI);
    assert.equal(WEATHERS[weatherAt(ms - a.sinceMs).id].lightning, true, `strike at ${ms - a.sinceMs}`);
  }
  assert.ok(strikes > 0, 'the schedule has a stormy period with strikes');
});

test('no strike is reported in a calm period', () => {
  const into = createLightning();
  for (let ms = 0; ms < WEATHER_SLOT_MS; ms += 500) assert.equal(lightningAt(ms, into), false, `at ${ms}`);
});

test('each strike has its own number, so it sounds once', () => {
  const into = createLightning();
  const seen = new Set<number>();
  for (let ms = 0; ms < WEATHER_SLOT_MS * SLOTS_PER_PERIOD; ms += 1_000) {
    if (lightningAt(ms, into)) seen.add(into.strike);
  }
  assert.ok(seen.size > 1);
});

test('thunder arrives after the strike by its distance, and an old one is not played', () => {
  const near = thunderDelaySeconds(700, 0);
  const far = thunderDelaySeconds(2100, 0);
  assert.ok(near !== null && far !== null);
  assert.ok(far > near, 'farther thunder is later');
  assert.equal(thunderDelaySeconds(700, 500), 0.5);
  assert.equal(thunderDelaySeconds(700, 60_000), null, 'a strike long past is not played when a player joins');
  assert.equal(thunderDelaySeconds(2100, 4_000), 0, 'thunder already due plays at once');
});
