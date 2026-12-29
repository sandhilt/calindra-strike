import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  CollisionWorld, getMaps, rainReach, snowCoverAt, snowLies, stepSnowCover,
  WEATHER_SLOT_MS, WEATHER_TRANSITION_MS, WEATHERS, weatherAt, weatherMix, type Box,
} from '../src/index.ts';

const maps = getMaps();
const forge = maps.find((map) => map.id === 'forja') ?? assert.fail('Forja map is missing');
const office = maps.find((map) => map.id === 'escritorio') ?? assert.fail('Escritório map is missing');
const shopping = maps.find((map) => map.id === 'shopping') ?? assert.fail('Shopping map is missing');
const volcano = maps.find((map) => map.id === 'forja-vulcao') ?? assert.fail('Forja: Vulcão map is missing');

it('forgets even the two extreme starting covers during every constant climate', () => {
  for (const [id, { snow, rain, heat }] of Object.entries(WEATHERS)) {
    let bare = 0;
    let full = 1;
    // Includes the sample at the start of the blend, which still has the old levels.
    for (let ms = 0; ms <= WEATHER_SLOT_MS - WEATHER_TRANSITION_MS; ms += 1000) {
      bare = stepSnowCover(bare, snow, rain, heat, 1);
      full = stepSnowCover(full, snow, rain, heat, 1);
    }
    assert.equal(bare, snow, id);
    assert.equal(full, snow, id);
  }
});

it('agrees with stepping from server start, in any order and after cache eviction', () => {
  for (const [map, pool, seed] of [[forge, 'forge', 0], [forge, 'forge', 424_242], [office, 'office', 424_242]] as const) {
    const samples = new Map<number, number>();
    let cover = 0;
    for (let ms = 0; ms <= 36 * WEATHER_SLOT_MS; ms += 1000) {
      if (ms % 23_000 === 0 || ms % WEATHER_SLOT_MS <= 1000) samples.set(ms, cover);
      const { snow, rain, heat } = weatherMix(weatherAt(ms, pool, undefined, seed));
      cover = stepSnowCover(cover, snow, rain, heat, 1);
    }
    for (const [ms, expected] of [...samples].reverse()) {
      assert.equal(snowCoverAt(map, ms + 999, seed), expected, String(ms));
    }
    for (const [ms, expected] of samples) {
      assert.equal(snowCoverAt(map, ms, seed), expected, String(ms));
    }
  }
});

it('starts bare, gathers in a blizzard and melts after snowfall', () => {
  const seed = 424_242;
  const blizzard = 7 * WEATHER_SLOT_MS;
  assert.equal(weatherAt(blizzard, 'forge', undefined, seed).id, 'blizzard');
  assert.equal(snowCoverAt(forge, -1, seed), 0);
  assert.equal(snowCoverAt(forge, 0, seed), 0);
  const early = snowCoverAt(forge, blizzard, seed);
  const full = snowCoverAt(forge, blizzard + 45_000, seed);
  assert.ok(full > early);
  assert.equal(full, 1);
  let dry = blizzard + WEATHER_SLOT_MS;
  while (WEATHERS[weatherAt(dry, 'forge', undefined, seed).id].snow > 0) dry += WEATHER_SLOT_MS;
  assert.ok(snowCoverAt(forge, dry, seed) > snowCoverAt(forge, dry + 120_000, seed));
  assert.equal(snowCoverAt(forge, dry + 151_000, seed), 0);
});

const bounds = { minX: -640, maxX: 640, minZ: -640, maxZ: 640 };
const floor: Box = {
  min: { x: -640, y: -16, z: -640 }, max: { x: 640, y: 0, z: 640 },
  mat: 'tile', visible: true, solid: true, shootThrough: false,
};
const roof: Box = { ...floor, min: { x: -480, y: 100, z: -624 }, max: { x: -416, y: 108, z: -576 } };

it('slips in substantial drifts and keeps its footing on bare, faint or roofed ground', () => {
  const reach = rainReach([floor, roof], bounds);
  assert.equal(snowLies(reach, 1, -400, 0, -600), true);
  assert.equal(snowLies(reach, 0.05, -400, 0, -600), false);
  assert.equal(snowLies(reach, 1, -340, 0, -600), false);
  assert.equal(snowLies(reach, 1, -448, 0, -600), false);
  assert.equal(snowLies(reach, 1, -448, 108, -600), true, 'snow reaches the top of the roof');
  const lit = rainReach([floor, { ...roof, mat: 'lime' }], bounds);
  assert.equal(snowLies(lit, 1, -448, 108, -600), false, 'the shader leaves lit surfaces bare');
  const world = new CollisionWorld({ ...forge, boxes: [floor, roof], bounds });
  assert.equal(world.slippery(-400, 0, -600), false);
  world.snowCover = 1;
  assert.equal(world.slippery(-400, 0, -600), true);
  assert.equal(world.slippery(-448, 0, -600), false);
  world.snowCover = 0;
  assert.equal(world.slippery(-400, 0, -600), false);
});

it('keeps weatherless maps and the volcano free of weather-driven snow', () => {
  const world = new CollisionWorld({ ...shopping, boxes: [floor], bounds });
  for (let slot = 0; slot < 32; slot++) {
    const ms = slot * WEATHER_SLOT_MS + 90_000;
    assert.equal(snowCoverAt(shopping, ms, 424_242), 0);
    assert.equal(snowCoverAt(volcano, ms, 424_242), 0);
  }
  world.snowCover = 1;
  assert.equal(world.slippery(-400, 0, -600), false);
});
