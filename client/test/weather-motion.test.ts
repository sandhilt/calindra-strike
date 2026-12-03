import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DUST_BAND_UNITS,
  DUST_GUST_RATE,
  DUST_GUST_SLANT,
  DUST_GUST_SURGE_SECONDS,
  DUST_MOTE,
  DUST_WISP,
  EMBER_BAND_UNITS,
  dustGust,
  dustPosition,
  RAIN_BAND_UNITS,
  RAIN_LEAN_UNITS,
  RAIN_STREAK_UNITS,
  WEATHER_FIELD_UNITS,
  emberPosition,
  fieldAround,
  flashLevel,
  rainHead,
  rainTail,
  seedSpecks,
  windDrift,
  type Field,
  type Point3,
} from '../src/game/render/weather-motion.ts';

const camera: Point3 = { x: 300, y: 80, z: -500 };
const field: Field = fieldAround(camera, { left: 0, front: 0 });
const inField = (p: Point3) =>
  p.x >= field.left && p.x < field.left + WEATHER_FIELD_UNITS && p.z >= field.front && p.z < field.front + WEATHER_FIELD_UNITS;

test('the field is a square centred on the camera', () => {
  assert.equal(field.left, camera.x - WEATHER_FIELD_UNITS / 2);
  assert.equal(field.front, camera.z - WEATHER_FIELD_UNITS / 2);
});

test('seeded specks are the same for every run and spread over the field', () => {
  const a = seedSpecks(64, 4242);
  const b = seedSpecks(64, 4242);
  assert.deepEqual(a, b);
  assert.notDeepEqual(seedSpecks(64, 1), a);
  for (const s of a) {
    assert.ok(s.x >= 0 && s.x < WEATHER_FIELD_UNITS && s.z >= 0 && s.z < WEATHER_FIELD_UNITS);
    assert.ok(s.y >= 0 && s.y < 1);
  }
});

test('a raindrop stays in the field and in its height band as it falls', () => {
  const [speck] = seedSpecks(1, 9);
  const out: Point3 = { x: 0, y: 0, z: 0 };
  for (let t = 0; t < 120; t += 0.37) {
    rainHead(speck, t, 0.6, field, out);
    assert.ok(inField(out), `in the field at ${t}`);
    assert.ok(out.y >= 0 && out.y < RAIN_BAND_UNITS, `in the band at ${t}: ${out.y}`);
  }
});

test('a raindrop falls: its height drops from one moment to the next, wrapping at the band', () => {
  const [speck] = seedSpecks(1, 9);
  const out: Point3 = { x: 0, y: 0, z: 0 };
  rainHead(speck, 1, 0, field, out);
  const first = out.y;
  rainHead(speck, 1.01, 0, field, out);
  const fall = first - out.y;
  assert.ok(Math.abs(fall - 11 * speck.pace) < 1e-6 || out.y > first, 'it falls at its pace, or it wrapped back to the top');
});

test('wind leans the rain, and a streak runs up from its head against the lean', () => {
  const head: Point3 = { x: 100, y: 200, z: 100 };
  const out: Point3 = { x: 0, y: 0, z: 0 };
  rainTail(head, 0, out);
  assert.deepEqual(out, { x: 100, y: 200 + RAIN_STREAK_UNITS, z: 100 });
  rainTail(head, 1, out);
  assert.equal(out.x, 100 - RAIN_LEAN_UNITS);
  assert.equal(out.y, 200 + RAIN_STREAK_UNITS);
});

test('an ember rises, stays in the field and in its band, and sways', () => {
  const [speck] = seedSpecks(1, 77);
  const out: Point3 = { x: 0, y: 0, z: 0 };
  const seen = new Set<number>();
  for (let t = 0; t < 90; t += 0.5) {
    emberPosition(speck, t, field, out);
    assert.ok(inField(out), `ember in the field at ${t}`);
    assert.ok(out.y >= 0 && out.y < EMBER_BAND_UNITS, `ember in the band at ${t}`);
    seen.add(Math.round(out.x));
  }
  assert.ok(seen.size > 5, 'the ember sways across the field');
});

test('a lightning flash is a bright double pulse that is dark again within half a second', () => {
  assert.equal(flashLevel(-10), 0);
  assert.equal(flashLevel(40), 1);
  assert.ok(flashLevel(20) > 0 && flashLevel(20) < 1);
  assert.ok(flashLevel(200) > 0 && flashLevel(200) < flashLevel(40), 'the second pulse is softer');
  assert.ok(flashLevel(160) < flashLevel(200), 'it dips between the pulses');
  assert.equal(flashLevel(500), 0);
});

test('dust stays in its band and the field, and keeps off the ground, whatever the time', () => {
  const [speck] = seedSpecks(1, 31);
  const at: Point3 = { x: 0, y: 0, z: 0 };
  for (const layer of [DUST_MOTE, DUST_WISP]) {
    for (let t = 0; t < 60; t += 0.37) {
      dustPosition(speck, t, layer, field, at);
      assert.ok(inField(at), `dust in the field at ${t}`);
      assert.ok(at.y >= 0 && at.y <= DUST_BAND_UNITS + 2 * layer.turbulence, `dust in its band at ${t}`);
    }
  }
});

test('dust blows mostly sideways, and its gusts never turn it back', () => {
  const [speck] = seedSpecks(1, 31);
  const a: Point3 = { x: 0, y: 0, z: 0 };
  const b: Point3 = { x: 0, y: 0, z: 0 };
  // The strongest slow-down of a gust is 1 - surge * rate, which must stay above zero or the dust would flow backwards.
  assert.ok(DUST_GUST_SURGE_SECONDS * DUST_GUST_RATE < 1);
  for (const layer of [DUST_MOTE, DUST_WISP]) {
    for (let t = 0; t < 40; t += 1.3) {
      dustPosition(speck, t, layer, field, a);
      dustPosition(speck, t + 0.05, layer, field, b);
      const wrapped = Math.abs(b.x - a.x) > WEATHER_FIELD_UNITS / 2;
      if (wrapped) continue;
      assert.ok(b.x > a.x, `it moves forward at ${t}`);
      assert.ok(Math.abs(b.z - a.z) < (b.x - a.x), `more sideways than in depth at ${t}`);
    }
  }
});

test('the wisps drift slower than the motes, so they read as clouds further off', () => {
  assert.ok(DUST_WISP.speed < DUST_MOTE.speed);
  assert.ok(DUST_WISP.turbulence > DUST_MOTE.turbulence);
});

test('gusts come and go: the surge slants across the depth, and the dust is never fully thin', () => {
  const [near, far] = [{ ...seedSpecks(1, 31)[0], z: 0 }, { ...seedSpecks(1, 31)[0], z: 400 }];
  const a: Point3 = { x: 0, y: 0, z: 0 };
  const b: Point3 = { x: 0, y: 0, z: 0 };
  const phase = DUST_GUST_SLANT * 400;
  assert.ok(phase > 0.5 && phase < 2.5, 'a field of depth holds a visible part of the wave');
  dustPosition(near, 3, DUST_MOTE, field, a);
  dustPosition(far, 3, DUST_MOTE, field, b);
  assert.notEqual(a.x - near.x, b.x - far.x, 'two depths are in different parts of the gust');
  let low = 1;
  let high = 0;
  for (let t = 0; t < 40; t += 0.1) {
    const g = dustGust(t);
    low = Math.min(low, g);
    high = Math.max(high, g);
  }
  assert.ok(low >= 0.5 - 1e-9 && high <= 1 + 1e-9, `gust ${low.toFixed(2)}..${high.toFixed(2)}`);
  assert.ok(high - low > 0.4, 'a gust swells and fades');
});

test('the rain leans at a storm wind by about thirty degrees', () => {
  const head: Point3 = { x: 0, y: 200, z: 0 };
  const out: Point3 = { x: 0, y: 0, z: 0 };
  rainTail(head, 0.8, out);
  const angle = Math.atan2(RAIN_LEAN_UNITS * 0.8, RAIN_STREAK_UNITS) * 180 / Math.PI;
  assert.ok(angle > 20 && angle < 40, `lean ${angle.toFixed(1)} degrees`);
});

test('a wind change never sweeps the rain, however long the view has run: the lean is summed over time', () => {
  const [speck] = seedSpecks(1, 4242);
  const out: Point3 = { x: 0, y: 0, z: 0 };
  const dt = 0.05;
  let drift = 0;
  let previous: number | undefined;
  let fastest = 0;
  // An hour of wind at rest, then a 30 second rise to a storm's wind, sampled 20 times a second.
  for (let t = 0; t < 3600 + 60; t += dt) {
    const wind = t < 3600 ? 0.1 : 0.1 + 0.7 * Math.min(1, (t - 3600) / 30);
    drift = windDrift(drift, wind, dt);
    rainHead(speck, t, drift, field, out);
    if (previous !== undefined) {
      const step = Math.abs(out.x - previous);
      const wrapped = Math.min(step, WEATHER_FIELD_UNITS - step);
      fastest = Math.max(fastest, wrapped / dt);
    }
    previous = out.x;
  }
  assert.ok(fastest <= RAIN_LEAN_UNITS + 1e-6, `sideways speed ${fastest.toFixed(1)} units/s stays at the wind's lean`);
});
