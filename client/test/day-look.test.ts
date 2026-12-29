import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHER_FOG_DENSE_FAR_UNITS, WEATHER_FOG_FAR_FLOOR_UNITS, WEATHER_POOLS, WEATHERS, denseFogShare, getMaps, weatherCycleOf, weatherMix, type DayPhase, type MapTheme } from '@calindra-strike/shared';
import { gradeForWeather } from '../src/game/render/weather-look.ts';
import { DAY_EXPOSURE, buildLooks, copyLook, createLook, dimForSolarEclipse, lookAt, viewHemiScale } from '../src/game/render/day-look.ts';

const phases: DayPhase[] = ['day', 'afternoon', 'night'];
const elevation = (look: { sunDir: { y: number } }) => Math.asin(look.sunDir.y);

test('the day look is the map theme exactly, at the renderer exposure', () => {
  for (const map of getMaps()) {
    const day = buildLooks(map.theme).day;
    assert.equal(day.skyTop.getHexString(), map.theme.skyTop.slice(1), map.id);
    assert.equal(day.fogFar, map.theme.fogFar);
    assert.equal(day.sunIntensity, map.theme.sunIntensity);
    assert.equal(day.hemiIntensity, map.theme.hemiIntensity);
    assert.equal(day.exposure, map.theme.indoors?.exposure ?? DAY_EXPOSURE);
    assert.equal(day.stars, 0);
    const { x, y, z } = map.theme.sunDir;
    const len = Math.hypot(x, y, z);
    assert.ok(Math.abs(day.sunDir.x - x / len) < 1e-9 && Math.abs(day.sunDir.y - y / len) < 1e-9 && Math.abs(day.sunDir.z - z / len) < 1e-9, map.id);
  }
});

test('the afternoon sun is low and the night has stars and a moon from another side', () => {
  for (const map of getMaps().filter((m) => !m.theme.indoors)) {
    const { day, afternoon, night } = buildLooks(map.theme);
    assert.ok(elevation(afternoon) < elevation(day), map.id);
    assert.ok(elevation(afternoon) < 0.35, map.id);
    assert.equal(afternoon.stars, 0);
    assert.equal(night.stars, 1);
    assert.ok(Math.abs(night.sunAzimuth - day.sunAzimuth) > 1.5, map.id);
    assert.ok(night.glow > afternoon.glow && afternoon.glow > day.glow);
  }
});

test('night stays readable: the light that reaches a player is never far below day', () => {
  const reach = (hemi: number, exposure: number) => hemi * exposure;
  // The Base Militar is dark on purpose: its lamps are what players see by.
  for (const map of getMaps().filter((m) => m.id !== 'base')) {
    const { day, night } = buildLooks(map.theme);
    assert.ok(reach(night.hemiIntensity, night.exposure) >= 0.6 * reach(day.hemiIntensity, day.exposure), map.id);
    assert.ok(night.fogFar === day.fogFar && night.fogNear === day.fogNear, 'night sight is not shortened');
  }
});

test('a map theme can replace what the afternoon and the night derive', () => {
  const base = getMaps()[0].theme;
  const theme: MapTheme = { ...base, phases: { night: { fog: '#102030', fogFar: 3000, sunDir: { x: 0, y: 1, z: 0 } } } };
  const looks = buildLooks(theme);
  assert.equal(looks.night.fog.getHexString(), '102030');
  assert.equal(looks.night.fogFar, 3000);
  assert.ok(Math.abs(looks.night.sunDir.y - 1) < 1e-9);
  assert.equal(looks.afternoon.fogFar, base.fogFar);
});

test('lookAt holds a settled phase and eases through a transition', () => {
  const looks = buildLooks(getMaps()[0].theme);
  const out = createLook();
  for (const phase of phases) {
    lookAt(out, looks, { phase, next: 'day', blend: 0 });
    assert.equal(out.exposure, looks[phase].exposure);
    assert.equal(out.sun.getHex(), looks[phase].sun.getHex());
  }
  lookAt(out, looks, { phase: 'afternoon', next: 'night', blend: 0.5 });
  const mid = (a: number, b: number) => Math.min(a, b) < out.exposure && out.exposure < Math.max(a, b);
  assert.ok(mid(looks.afternoon.exposure, looks.night.exposure));
  assert.ok(out.stars > 0 && out.stars < 1);
  assert.ok(Math.abs(out.sunDir.length() - 1) < 1e-9);
  lookAt(out, looks, { phase: 'afternoon', next: 'night', blend: 1 });
  assert.equal(out.exposure, looks.night.exposure);
  assert.equal(out.stars, 1);
});

test('a total solar eclipse dims the day but stays as readable as the night', () => {
  const reach = (hemi: number, exposure: number) => hemi * exposure;
  for (const map of getMaps()) {
    const { day } = buildLooks(map.theme);
    const out = createLook();
    copyLook(out, day);
    dimForSolarEclipse(out, 0);
    assert.equal(out.sunIntensity, day.sunIntensity);
    dimForSolarEclipse(out, 1);
    assert.ok(out.sunIntensity < 0.5 * day.sunIntensity, map.id);
    assert.ok(reach(out.hemiIntensity, out.exposure) >= 0.6 * reach(day.hemiIntensity, day.exposure), map.id);
    assert.equal(out.fogFar, day.fogFar);
  }
});

test('night stays readable under the darkest weather too', () => {
  const reach = (hemi: number, exposure: number) => hemi * exposure;
  for (const map of getMaps()) {
    if (!map.weather) continue;
    const { day, afternoon, night } = buildLooks(map.theme);
    for (const id of WEATHER_POOLS[map.weather]) {
      for (const look of [day, afternoon, night]) {
        const out = createLook();
        copyLook(out, look);
        gradeForWeather(out, weatherMix(weatherCycleOf(id)), 0);
        assert.ok(reach(out.hemiIntensity, out.exposure) >= 0.6 * reach(day.hemiIntensity, day.exposure), `${map.id} ${id}`);
        // A dense fog (neblina, nevasca, tempestade de areia) closes the air on purpose (WEATHER_FOG_DENSE_FAR_UNITS); the others keep sight.
        const floor = denseFogShare(WEATHERS[id].fog) > 0 ? WEATHER_FOG_DENSE_FAR_UNITS : WEATHER_FOG_FAR_FLOOR_UNITS;
        assert.ok(out.fogFar >= floor, `${map.id} ${id} keeps sight`);
      }
    }
    const worst = createLook();
    copyLook(worst, night);
    gradeForWeather(worst, weatherMix(weatherCycleOf('storm')), 0);
    assert.ok(reach(worst.hemiIntensity, worst.exposure) >= 0.6 * reach(day.hemiIntensity, day.exposure), 'a storm at night');
  }
});

test('a closed map looks the same at every hour and lights the gun by its own dark', () => {
  const closed = getMaps().filter((map) => map.theme.indoors);
  assert.deepEqual(closed.map((map) => map.id), ['servidores']);
  for (const { theme } of closed) {
    const looks = buildLooks(theme);
    assert.deepEqual(looks.afternoon, looks.day);
    assert.deepEqual(looks.night, looks.day);
    assert.equal(looks.day.exposure, theme.indoors?.exposure);
    assert.equal(looks.day.glow, theme.indoors?.glow);
    assert.ok(viewHemiScale(theme, looks.day, looks.day) < 1);
  }
  const open = getMaps().find((map) => !map.theme.indoors);
  assert.ok(open);
  const { day } = buildLooks(open.theme);
  assert.equal(viewHemiScale(open.theme, day, day), 1);
});
