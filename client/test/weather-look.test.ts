import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHER_FOG_DENSE_FAR_UNITS, WEATHER_FOG_FAR_FLOOR_UNITS, WEATHER_IDS, getMaps, weatherCycleOf, weatherMix, type WeatherId, type WeatherMix } from '@calindra-strike/shared';
import { buildLooks, createLook, copyLook, type DayLook } from '../src/game/render/day-look.ts';
import { easeShelter, gradeForWeather, overcastLiftShare, shelterWeather } from '../src/game/render/weather-look.ts';

const mixOf = (id: WeatherId): WeatherMix => weatherMix(weatherCycleOf(id));
const graded = (look: DayLook, id: WeatherId, flash = 0): DayLook => {
  const out = createLook();
  copyLook(out, look);
  gradeForWeather(out, mixOf(id), flash);
  return out;
};

test('a clear sky leaves the day look as it was', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const out = graded(day, 'clear');
  assert.equal(out.sunIntensity, day.sunIntensity);
  assert.equal(out.hemiIntensity, day.hemiIntensity);
  assert.equal(out.exposure, day.exposure);
  assert.equal(out.fogFar, day.fogFar);
  assert.equal(out.skyTop.getHex(), day.skyTop.getHex());
});

test('gloom dims the sun more than the hemisphere light, and greys the sky', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const storm = graded(day, 'storm');
  assert.ok(storm.sunIntensity < 0.6 * day.sunIntensity);
  assert.ok(storm.hemiIntensity > 0.75 * day.hemiIntensity, 'the hemisphere light keeps most of its strength');
  const greyOf = (c: { r: number; g: number; b: number }) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
  const dayColour = { r: day.skyTop.r, g: day.skyTop.g, b: day.skyTop.b };
  const stormColour = { r: storm.skyTop.r, g: storm.skyTop.g, b: storm.skyTop.b };
  assert.ok(greyOf(stormColour) < greyOf(dayColour), 'less colour in the sky');
});

test('fog pulls the far plane in and whitens the air', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const fog = graded(day, 'fog');
  assert.ok(fog.fogFar < day.fogFar);
  assert.ok(fog.fogNear < day.fogNear);
  assert.notEqual(fog.fog.getHex(), day.fog.getHex());
});

test('a neblina closes the air to the dense range, so an enemy mid range is lost', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const fog = graded(day, 'fog');
  assert.equal(fog.fogFar, WEATHER_FOG_DENSE_FAR_UNITS);
  assert.ok(fog.fogNear < 100);
  assert.ok(graded(day, 'rain').fogFar > WEATHER_FOG_FAR_FLOOR_UNITS, 'the light fogs keep their range');
});

test('overcast is a bright silver sky, not a black cloud, and no climate goes darker than the clear sky', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const overcast = graded(day, 'overcast');
  assert.ok(luma(overcast.skyTop) > luma(graded(day, 'rain').skyTop), 'overcast is brighter than rain');
  const clearSky = luma(graded(day, 'clear').skyTop);
  for (const id of WEATHER_IDS) {
    assert.ok(luma(graded(day, id).skyTop) > 0.5 * clearSky, `${id} is not near black`);
    if (mixOf(id).cloud > 0.5) assert.ok(luma(graded(day, id).skyTop) > 0.12, `${id} keeps a grey sky`);
  }
});

test('the hurricane has the darkest overcast sky (a clear sky is a deep blue, so it is left out)', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const hurricane = luma(graded(day, 'hurricane').skyTop);
  for (const id of WEATHER_IDS) {
    if (id !== 'hurricane' && mixOf(id).cloud > 0.5) assert.ok(hurricane <= luma(graded(day, id).skyTop) + 1e-9, `${id} is darker than the hurricane`);
  }
});

test('a flash lifts the light and the exposure for its moment only', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const lit = graded(day, 'storm', 1);
  const dark = graded(day, 'storm', 0);
  assert.ok(lit.hemiIntensity > dark.hemiIntensity);
  assert.ok(lit.exposure > dark.exposure);
  assert.ok(lit.skyTop.getHex() !== dark.skyTop.getHex());
});

test('embers warm the sky and the fog toward orange', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const warm = graded(day, 'embers');
  assert.ok(warm.fog.r - warm.fog.b > day.fog.r - day.fog.b);
});

test('the grade writes into the look it is given, so the frame keeps its objects', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const out = createLook();
  copyLook(out, day);
  const fogColour = out.fog;
  gradeForWeather(out, weatherMix(weatherCycleOf('rain')), 0);
  assert.equal(out.fog, fogColour);
});

const luma = (c: { r: number; g: number; b: number }) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
const chroma = (c: { r: number; g: number; b: number }) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);

test('the sun disc and halo fade with the cloud, so an overcast sky has no bright sun', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  assert.ok(luma(graded(day, 'overcast').sun) < 0.75 * luma(day.sun));
  assert.ok(luma(graded(day, 'storm').sun) <= luma(graded(day, 'rain').sun));
  assert.ok(luma(graded(day, 'clear').sun) === luma(day.sun));
});

test('the sky goes grey under cloud: less colour than the clear day, and overcast clearly differs from clear', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const clear = graded(day, 'clear');
  const overcast = graded(day, 'overcast');
  assert.ok(chroma(overcast.skyHorizon) < 0.5 * chroma(clear.skyHorizon), 'the horizon loses most of its colour');
  assert.ok(chroma(graded(day, 'storm').skyTop) <= chroma(graded(day, 'rain').skyTop) + 1e-9);
});

test('a storm is darker than rain, and rain darker than overcast', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const sky = (id: WeatherId) => luma(graded(day, id).skyTop);
  assert.ok(sky('storm') < sky('rain'));
  assert.ok(sky('rain') < sky('overcast'));
});

test('dust hazes the fog toward tan, against the same weather without it', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const withDust = mixOf('gale');
  const withoutDust = { ...withDust, dust: 0 };
  const hazed = createLook();
  const plain = createLook();
  copyLook(hazed, day);
  copyLook(plain, day);
  gradeForWeather(hazed, withDust, 0);
  gradeForWeather(plain, withoutDust, 0);
  assert.ok(hazed.fog.r - hazed.fog.b > plain.fog.r - plain.fog.b);
});
test('under a dense neblina the sky at the horizon and below takes the fog colour, and the sun is gone', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const fog = graded(day, 'fog');
  assert.equal(fog.skyHorizon.getHex(), fog.fog.getHex());
  assert.equal(fog.skyBottom.getHex(), fog.fog.getHex());
  assert.notEqual(fog.skyTop.getHex(), fog.fog.getHex(), 'the sky above stays grey');
  assert.equal(fog.sun.getHex(), 0, 'no sun disc or glow through the neblina');
  const light = graded(day, 'rain');
  assert.notEqual(light.skyHorizon.getHex(), light.fog.getHex(), 'a light fog leaves the sky its own colour');
});

test('a cloudy night stays dark: the silver lift follows the sky brightness', () => {
  const { day, night } = buildLooks(getMaps()[0].theme);
  const cloudyNight = luma(graded(night, 'overcast').skyTop);
  assert.ok(cloudyNight < 0.1, 'a cloudy night is not grey');
  assert.ok(cloudyNight > luma(graded(night, 'clear').skyTop), 'but a little lighter than a clear night');
  assert.ok(cloudyNight < 0.5 * luma(graded(day, 'overcast').skyTop), 'and well below the cloudy day');
});

test('the overcast lift is full by day and falls away as the sky darkens', () => {
  assert.ok(overcastLiftShare(1, 0.55) > 0.5);
  assert.ok(overcastLiftShare(1, 0.2) < overcastLiftShare(1, 0.3));
  assert.ok(overcastLiftShare(1, 0.12) < 0.1);
  assert.equal(overcastLiftShare(0, 0.55), 0, 'no cloud, no lift');
});
test('a dense neblina takes the lamp halos away, and lighter weather keeps them', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  assert.equal(graded(day, 'fog').halo, 0);
  assert.equal(graded(day, 'rain').halo, 1);
  assert.equal(graded(day, 'clear').halo, 1);
});

test('a scorching sun shines stronger and warmer by day and leaves the night alone', () => {
  const { day, night } = buildLooks(getMaps()[0].theme);
  const hot = graded(day, 'extraSunny');
  const clear = graded(day, 'clear');
  assert.ok(hot.sunIntensity > clear.sunIntensity, 'stronger sun');
  assert.ok(luma(hot.skyTop) > luma(clear.skyTop), 'a bleached, brighter sky');
  const hotNight = graded(night, 'extraSunny');
  assert.ok(Math.abs(hotNight.sunIntensity - graded(night, 'clear').sunIntensity) < 0.05 * night.sunIntensity + 1e-6, 'a hot climate at night is a clear night');
});

test('smog hazes the air yellow-brown and turns the sun orange', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const smog = graded(day, 'smog');
  assert.ok(smog.fog.r > smog.fog.b && smog.fog.g > smog.fog.b, 'brownish fog');
  const clearSun = graded(day, 'clear').sun;
  assert.ok(smog.sun.b / smog.sun.r < clearSun.b / clearSun.r, 'orange sun');
});

test('a sandstorm takes the whole sky to the colour of sand, a gale only the horizon', () => {
  const day = buildLooks(getMaps()[0].theme).day;
  const sand = graded(day, 'sandstorm').skyTop;
  const gale = graded(day, 'gale').skyTop;
  assert.ok(sand.r > sand.b && gale.b > gale.r, 'sand-coloured top under the sandstorm, blue under the gale');
});

test('a roof keeps the sand, the fog and the wind out, and a doorway eases them', () => {
  const inside = mixOf('sandstorm');
  shelterWeather(inside, 1);
  assert.deepEqual([inside.dust, inside.fog, inside.wind], [0, 0, 0]);
  const open = mixOf('sandstorm');
  shelterWeather(open, 0);
  assert.deepEqual(open, mixOf('sandstorm'));
  const step = easeShelter(0, true, 0.1);
  assert.ok(step > 0 && step < 1);
  assert.equal(easeShelter(step, false, 10), 0);
});

test('a roof also removes hail, radioactive rain and dust-devil force', () => {
  const inside = mixOf('radioactiveRain');
  inside.hail = 1;
  inside.dustDevil = 1;
  shelterWeather(inside, 1);
  assert.deepEqual([inside.hail, inside.radiation, inside.dustDevil], [0, 0, 0]);
});
