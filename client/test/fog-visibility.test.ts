import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHER_FOG_DENSE_FAR_UNITS, getMaps, weatherCycleOf, weatherMix } from '@calindra-strike/shared';
import { buildLooks, createLook, copyLook } from '../src/game/render/day-look.ts';
import { gradeForWeather } from '../src/game/render/weather-look.ts';
import { fogVisibility } from '../src/game/render/fog-visibility.ts';

test('the fog lets everything through inside its near plane and nothing past its far plane', () => {
  assert.equal(fogVisibility(0, 100, 900), 1);
  assert.equal(fogVisibility(100, 100, 900), 1);
  assert.equal(fogVisibility(900, 100, 900), 0);
  assert.equal(fogVisibility(5000, 100, 900), 0);
});

test('visibility falls off smoothly and never rises with distance', () => {
  let last = 1;
  for (let d = 0; d <= 1000; d += 10) {
    const v = fogVisibility(d, 40, 650);
    assert.ok(v <= last + 1e-12 && v >= 0 && v <= 1);
    last = v;
  }
});

test('under a neblina an enemy at 200 units is mostly clear, at 450 faint, and at 650 fully fogged', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const look = createLook();
  copyLook(look, day);
  gradeForWeather(look, weatherMix(weatherCycleOf('fog')), 0);
  assert.equal(fogVisibility(WEATHER_FOG_DENSE_FAR_UNITS, look.fogNear, look.fogFar), 0);
  assert.ok(fogVisibility(200, look.fogNear, look.fogFar) >= 0.75);
  const faint = fogVisibility(450, look.fogNear, look.fogFar);
  assert.ok(faint > 0.1 && faint < 0.4, `faint at 450, got ${faint}`);
});

test('an unfogged view (no far plane in range) keeps its bodies clear', () => {
  assert.equal(fogVisibility(1000, 1800, 7800), 1);
  assert.equal(fogVisibility(50_000, 0, Infinity), 1);
});
