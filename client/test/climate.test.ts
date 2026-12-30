import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DAY_CYCLE_MS, WEATHER_IDS, WEATHER_POOLS, createWeatherCycle, eclipseKindAt, weatherAt, weatherCycleOf, type WeatherId } from '../../shared/src/index.ts';
import { ECLIPSE_FORM_MS, SKY_BODY_ABOVE_CENTRE, SKY_CHOICES, climateChoicesOf, climateFunction, climateOnMap, eclipseFormed, skyStateOf, skyViewAngles } from '../src/debug/climate.ts';
import { parseEclipse } from '../src/debug/weapon-debug.ts';

test('the explorer clima row offers the clock and the climates of the map pool, in table order', () => {
  const forge = climateChoicesOf('forge');
  assert.deepEqual(forge.map((c) => c.v), ['auto', ...WEATHER_POOLS.forge]);
  assert.equal(forge[0].label, 'segue o relógio');
  for (const choice of forge.slice(1)) assert.ok(choice.label.length > 0);
  const office = climateChoicesOf('office').map((c) => c.v);
  const officeIds: readonly WeatherId[] = WEATHER_POOLS.office;
  assert.deepEqual(office, ['auto', ...officeIds]);
  assert.ok(!office.includes('embers') && !office.includes('sandstorm'));
  assert.ok(!office.includes('hail') && !office.includes('radioactiveRain') && !office.includes('dustDevil'));
  assert.deepEqual(climateChoicesOf(undefined).map((c) => c.v), ['auto'], 'a map without weather lists the clock only');
});

test('a climate the map cannot show falls back to the clock; a map without weather keeps the choice', () => {
  assert.equal(climateOnMap('storm', 'forge'), 'storm');
  assert.equal(climateOnMap('storm', 'office'), 'storm');
  assert.equal(climateOnMap('embers', 'office'), 'auto', 'forge embers are not in an office');
  assert.equal(climateOnMap('sandstorm', 'office'), 'auto');
  assert.equal(climateOnMap('auto', 'office'), 'auto');
  assert.equal(climateOnMap('embers', undefined), 'embers', 'kept for the next weather map');
});

test('auto follows the pool schedule on the clock, and a forced climate holds for any time', () => {
  const into = createWeatherCycle();
  for (const pool of ['forge', 'office'] as const) {
    assert.deepEqual(climateFunction('auto', pool)(0, into), weatherAt(0, pool));
    assert.deepEqual(climateFunction('auto', pool)(5_000_000, into), weatherAt(5_000_000, pool));
  }
  for (const id of WEATHER_IDS) {
    for (const ms of [0, 123_456, 9_999_999]) {
      assert.deepEqual(climateFunction(id, 'forge')(ms, into), weatherCycleOf(id), `${id} at ${ms}`);
    }
  }
});

test('the céu row holds a solar or lunar eclipse, or follows the clock', () => {
  assert.deepEqual(SKY_CHOICES.map((c) => c.v), ['auto', 'solar', 'lunar']);
  const solar = skyStateOf('solar', 0);
  assert.equal(solar.solar, 1);
  assert.equal(solar.lunar, 0);
  assert.equal(solar.night, 0);
  const lunar = skyStateOf('lunar', 0);
  assert.equal(lunar.lunar, 1);
  assert.equal(lunar.moon, 'full');
  assert.equal(lunar.night, 1, 'a lunar eclipse is drawn on the night look');
});

test('a picked eclipse forms over ECLIPSE_FORM_MS, with the light following it, then holds', () => {
  assert.equal(eclipseFormed(0), 0);
  assert.equal(eclipseFormed(ECLIPSE_FORM_MS), 1);
  assert.equal(eclipseFormed(Number.POSITIVE_INFINITY), 1, 'an eclipse opened by URL is already formed');
  let last = -1;
  for (let ms = 0; ms <= ECLIPSE_FORM_MS; ms += 250) {
    const f = eclipseFormed(ms);
    assert.ok(f >= last, 'it never goes back');
    last = f;
  }
  const solarStart = skyStateOf('solar', 0, undefined, 0);
  assert.equal(solarStart.solar, 0, 'the sun starts uncovered, so the day is not dimmed yet');
  assert.ok(solarStart.progress < 0.5, 'the moon comes in from the side');
  const solarHalf = skyStateOf('solar', 0, undefined, 0.5);
  assert.ok(solarHalf.solar > 0 && solarHalf.solar < 1 && solarHalf.progress > solarStart.progress && solarHalf.progress < 0.5);
  assert.equal(skyStateOf('solar', 0, undefined, 1).progress, 0.5, 'totality is centred on the sun');
  const lunarStart = skyStateOf('lunar', 0, undefined, 0);
  assert.equal(lunarStart.night, 0, 'a lunar eclipse starts from the day');
  assert.equal(lunarStart.lunar, 0);
  const dusk = skyStateOf('lunar', 0, undefined, 0.5);
  assert.equal(dusk.night, 1, 'night falls first');
  assert.equal(dusk.lunar, 0, 'then the moon reddens');
  assert.ok(skyStateOf('lunar', 0, undefined, 0.75).lunar > 0);
});

test('the clock choice shows the eclipse the clock has, and no other', () => {
  const quiet = skyStateOf('auto', 1000);
  assert.equal(quiet.solar, 0);
  assert.equal(quiet.lunar, 0);
  assert.equal(quiet.night, 0);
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
const DEG = Math.PI / 180;
/** A direction from an azimuth (radians, 0 is the map's north, -z) and an elevation. */
const dirAt = (az: number, el: number) => ({ x: Math.cos(el) * Math.sin(az), y: Math.sin(el), z: Math.cos(el) * Math.cos(az) });
/** The direction the explorer's camera looks along, with the flight convention of `stepFly`. */
const forwardOf = (yaw: number, pitch: number) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });

test('a held eclipse turns the view to its body: above the centre, with the horizon in the lower half', () => {
  const fov = 74;
  // Forja's day sun (about 40 degrees up) and its night moon (about 58 degrees up, turned 120 degrees from the sun).
  for (const [az, el] of [[-122.5, 40], [-2.5, 58]] as const) {
    const body = dirAt(az * DEG, el * DEG);
    const view = skyViewAngles(body, fov);
    const f = forwardOf(view.yaw, view.pitch);
    const dot = f.x * body.x + f.y * body.y + f.z * body.z;
    const elevation = Math.atan2(body.y, Math.hypot(body.x, body.z));
    assert.ok(Math.abs(elevation - view.pitch - SKY_BODY_ABOVE_CENTRE * fov * DEG) < 1e-9, 'the body sits above the centre, by the signed angle');
    assert.ok(Math.abs(Math.acos(Math.min(1, dot)) - SKY_BODY_ABOVE_CENTRE * fov * DEG) < 1e-9);
    assert.ok(view.pitch < (fov / 2) * DEG, 'the horizon is in the frame, below the centre');
  }
});

test('the view turns to the body in yaw too: a body to the west is faced at a quarter turn', () => {
  assert.ok(Math.abs(skyViewAngles({ x: -1, y: 0, z: 0 }, 74).yaw - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(skyViewAngles({ x: 0, y: 0, z: -1 }, 74).yaw) < 1e-9);
});
