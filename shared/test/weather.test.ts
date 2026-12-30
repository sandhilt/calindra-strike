import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getMaps,
  followsWeatherFlow,
  WEATHER_FOG_DENSE_FAR_UNITS,
  WEATHER_FOG_DENSE_NEAR_UNITS,
  WEATHER_FOG_FAR_FLOOR_UNITS,
  WEATHER_SLOT_MS,
  WEATHER_STRIKE_MAX_UNITS,
  WEATHER_STRIKE_MIN_UNITS,
  WEATHER_STRIKE_WINDOW_MS,
  WEATHER_TRANSITION_MS,
  WEATHER_IDS,
  WEATHERS,
  WEATHER_POOLS,
  WEATHER_PERIOD_SLOTS,
  createLightning,
  createWeatherCycle,
  createWeatherMix,
  lightningAt,
  scheduledClimateOf,
  thunderDelaySeconds,
  weatherAt,
  weatherCycleOf,
  weatherSchedule,
  WEATHER_FOG_DENSE_FULL,
  WEATHER_FOG_DENSE_START,
  denseFogShare,
  weatherSightUnits,
  WEATHER_BOT_SIGHT_FOG_SHARE,
  weatherFogRange,
  weatherMix,
  type WeatherId,
  type WeatherPoolId,
} from '../src/index.ts';

// Widened: the office pool's literal type leaves out the climates it does not hold, so tests index it as plain ids.
const POOL_IDS: Readonly<Record<WeatherPoolId, readonly WeatherId[]>> = WEATHER_POOLS;
const POOLS = Object.keys(POOL_IDS) as WeatherPoolId[];
const SLOTS_PER_PERIOD = WEATHER_PERIOD_SLOTS;
const idAt = (slot: number, pool: WeatherPoolId): WeatherId => weatherAt(slot * WEATHER_SLOT_MS + 1, pool).id;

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

test('the desert-only climates stay out of the forge and office pools', () => {
  const desertOnly = ['hail', 'radioactiveRain', 'dustDevil'];
  assert.deepEqual(POOL_IDS.forge, WEATHER_IDS.filter((id) => !desertOnly.includes(id)));
  assert.deepEqual(POOL_IDS.office, WEATHER_IDS.filter((id) => id !== 'embers' && id !== 'sandstorm' && !desertOnly.includes(id)));
  assert.ok(desertOnly.every((id) => POOL_IDS.desert.includes(id as WeatherId)), 'the Base Militar pool has the preview climates');
  const office: readonly string[] = POOL_IDS.office;
  assert.ok(!office.includes('embers'), 'an office has no forge embers');
  assert.ok(!office.includes('sandstorm'), 'an office has no sandstorm');
  assert.equal(new Set(office).size, office.length);
});

test('every pool starts on clear, names only known climates and fits its period', () => {
  for (const pool of POOLS) {
    assert.ok(POOL_IDS[pool].includes('clear'), pool);
    assert.ok(POOL_IDS[pool].length <= SLOTS_PER_PERIOD, pool);
    for (const id of POOL_IDS[pool]) assert.ok(WEATHER_IDS.includes(id), `${pool} ${id}`);
  }
});

test('the schedule is deterministic: the same clock gives the same climate on every client', () => {
  const sample = [0, 1, WEATHER_SLOT_MS * 7 + 123, WEATHER_SLOT_MS * 1000, -WEATHER_SLOT_MS * 3];
  for (const pool of POOLS) {
    for (const ms of sample) assert.deepEqual(weatherAt(ms, pool), weatherAt(ms, pool));
    assert.equal(weatherAt(WEATHER_SLOT_MS * SLOTS_PER_PERIOD * 5, pool).id, weatherSchedule(pool)[0]);
  }
});

test('a fresh server begins calm, whatever the pool', () => {
  for (const pool of POOLS) {
    assert.equal(weatherAt(0, pool).id, 'clear');
    assert.equal(weatherAt(WEATHER_SLOT_MS - 1, pool).id, 'clear');
  }
});

test('the pools run different schedules on the same clock', () => {
  assert.notDeepEqual(weatherSchedule('forge'), weatherSchedule('office'));
  assert.notDeepEqual(weatherSchedule('forge'), weatherSchedule('volcano'));
});

test('embers is the volcano\'s most frequent climate by far, and no snow falls on it', () => {
  const count = new Map<WeatherId, number>();
  for (const id of weatherSchedule('volcano')) count.set(id, (count.get(id) ?? 0) + 1);
  const embers = count.get('embers') ?? 0;
  for (const [id, n] of count) if (id !== 'embers') assert.ok(embers >= 2 * n, `embers ${embers} against ${id} ${n}`);
  for (const id of ['snow', 'sleet', 'lightSnow', 'blizzard', 'thundersnow'] as const) assert.equal(count.has(id), false, id);
});

test('the weather builds up in runs that follow its flow, and the rest stays a free draw', () => {
  // The desert's climates have one flow between them (rain into storm), so its period is a free draw and is checked
  // by the period tests below (one period is varied, no climate dominates), which cover every pool.
  for (const pool of POOLS.filter((p) => p !== 'desert')) {
    const schedule = weatherSchedule(pool);
    let followed = 0;
    let run = 0;
    let longest = 0;
    for (let i = 0; i < schedule.length; i++) {
      const flows = followsWeatherFlow(schedule[i], schedule[(i + 1) % schedule.length]);
      followed += flows ? 1 : 0;
      run = flows ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    assert.ok(followed >= schedule.length * 0.3, `${pool} follows the flow ${followed} times`);
    assert.ok(followed < schedule.length * 0.8, `${pool} is still a draw, not a fixed cycle`);
    assert.ok(longest >= 2, `${pool} has a run of at least three climates in a row (${longest + 1})`);
  }
});

test('the Forja: Vulcão reads the volcano pool and the Forja keeps the forge one', () => {
  const maps = getMaps();
  assert.equal(maps.find((m) => m.id === 'forja-vulcao')?.weather, 'volcano');
  assert.equal(maps.find((m) => m.id === 'forja')?.weather, 'forge');
});

test('the function the explorer and the lightning read is the pool schedule', () => {
  for (const pool of POOLS) {
    for (const ms of [0, WEATHER_SLOT_MS * 9 + 77, WEATHER_SLOT_MS * 40]) {
      assert.deepEqual(scheduledClimateOf(pool)(ms, createWeatherCycle()), weatherAt(ms, pool));
    }
  }
});

test('a climate never repeats back to back, across the period joint too', () => {
  for (const pool of POOLS) {
    const schedule = weatherSchedule(pool);
    for (let slot = 0; slot < SLOTS_PER_PERIOD; slot++) {
      assert.notEqual(schedule[slot], schedule[(slot + 1) % SLOTS_PER_PERIOD], `${pool} slot ${slot}`);
      assert.equal(idAt(slot + SLOTS_PER_PERIOD, pool), schedule[slot]);
    }
  }
});

test('every climate of a pool turns up at least once a period, and no other', () => {
  for (const pool of POOLS) {
    const schedule = weatherSchedule(pool);
    assert.equal(schedule.length, WEATHER_PERIOD_SLOTS, pool);
    for (const id of POOL_IDS[pool]) assert.ok(schedule.includes(id), `${pool} ${id}`);
    for (const id of schedule) assert.ok(POOL_IDS[pool].includes(id), `${pool} ${id} is outside its pool`);
  }
});

test('the office never shows embers or a sandstorm, at any time of its clock', () => {
  for (let slot = 0; slot < SLOTS_PER_PERIOD * 3; slot++) {
    const id = idAt(slot, 'office');
    assert.notEqual(id, 'embers');
    assert.notEqual(id, 'sandstorm');
  }
});

test('one period is varied: most climates appear and no one dominates', () => {
  for (const pool of POOLS) {
    const counts = new Map<WeatherId, number>();
    for (const id of weatherSchedule(pool)) counts.set(id, (counts.get(id) ?? 0) + 1);
    assert.ok(counts.size >= 6, `${pool}: ${counts.size} climates in a period`);
    assert.ok(Math.max(...counts.values()) <= SLOTS_PER_PERIOD / 3, `${pool}: no climate fills a third of the period`);
  }
});

test('the blend stays between 0 and 1 and only starts in the last transition of a slot', () => {
  const transitionStart = WEATHER_SLOT_MS - WEATHER_TRANSITION_MS;
  for (const pool of POOLS) {
    for (let ms = 0; ms < WEATHER_SLOT_MS * 3; ms += 997) {
      const { blend } = weatherAt(ms, pool);
      assert.ok(blend >= 0 && blend <= 1, `blend ${blend} at ${ms}`);
      if (ms % WEATHER_SLOT_MS < transitionStart) assert.equal(blend, 0, `blend early at ${ms}`);
    }
    assert.ok(weatherAt(WEATHER_SLOT_MS - 1, pool).blend < 1);
  }
});

test('the blend hands over to the next climate, which is the next slot', () => {
  for (const pool of POOLS) {
    const at = weatherAt(WEATHER_SLOT_MS - 1, pool);
    assert.equal(at.next, idAt(1, pool));
    assert.equal(weatherAt(WEATHER_SLOT_MS, pool).id, idAt(1, pool));
  }
});

test('the blended levels are continuous across a slot edge', () => {
  for (const pool of POOLS) {
    const before = weatherMix(weatherAt(WEATHER_SLOT_MS - 1, pool));
    const after = weatherMix(weatherAt(WEATHER_SLOT_MS, pool));
    for (const key of ['rain', 'snow', 'wind', 'fog', 'gloom', 'embers', 'dust', 'lightning'] as const) {
      assert.ok(Math.abs(before[key] - after[key]) < 0.01, `${pool} ${key} jumps ${before[key]} to ${after[key]}`);
    }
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
  assert.equal(weatherAt(5, 'forge', cycle), cycle);
});

test('light fog pulls the far plane in and never below the floor', () => {
  assert.equal(weatherFogRange(1800, 7800, 0).far, 7800);
  assert.ok(weatherFogRange(1800, 7800, 0.3).far < 7800);
  assert.ok(weatherFogRange(1800, 7800, 0.3).far > WEATHER_FOG_FAR_FLOOR_UNITS);
  assert.equal(weatherFogRange(1800, 600, 0.2).far, WEATHER_FOG_FAR_FLOOR_UNITS);
});

test('a dense fog closes the air to a short range from close in', () => {
  const dense = weatherFogRange(1800, 7800, 0.85);
  assert.equal(dense.far, WEATHER_FOG_DENSE_FAR_UNITS);
  assert.ok(Math.abs(dense.near - WEATHER_FOG_DENSE_NEAR_UNITS) < 1e-9);
  assert.ok(weatherFogRange(1800, 7800, 0.5).far > WEATHER_FOG_DENSE_FAR_UNITS);
});

test('overcast is cloud with little gloom; the storm has the most gloom of the cloudy climates', () => {
  assert.ok(WEATHERS.overcast.cloud === 1);
  assert.ok(WEATHERS.overcast.gloom < WEATHERS.rain.gloom);
  assert.ok(WEATHERS.storm.gloom > WEATHERS.rain.gloom);
  assert.ok(WEATHERS.tropical.gloom > WEATHERS.storm.gloom, 'the tropical storm is the darkest');
  assert.ok(WEATHERS.clear.cloud < 0.5, 'a clear sky keeps only a few scattered clouds');
  for (const id of WEATHER_IDS) assert.ok(WEATHERS[id].cloud >= 0 && WEATHERS[id].cloud <= 1, id);
});

test('the newer climates: sandstorm and blizzard close the air, dry thunder strikes without rain, drizzle is lighter than rain', () => {
  assert.ok(denseFogShare(WEATHERS.sandstorm.fog) > 0.5 && WEATHERS.sandstorm.dust === 1);
  assert.ok(denseFogShare(WEATHERS.blizzard.fog) > 0 && WEATHERS.blizzard.snow === 1 && WEATHERS.blizzard.wind === 1);
  assert.ok(WEATHERS.dryStorm.lightning && WEATHERS.dryStorm.rain === 0);
  assert.ok(WEATHERS.drizzle.rain > 0 && WEATHERS.drizzle.rain < WEATHERS.rain.rain);
  assert.ok(WEATHERS.lightSnow.snow < WEATHERS.snow.snow && WEATHERS.snow.snow < WEATHERS.blizzard.snow);
  assert.ok(WEATHERS.clearing.rain > 0 && WEATHERS.clearing.cloud <= 0.5, 'rain clearing up under broken cloud');
  assert.equal(WEATHERS.extraSunny.heat, 1);
  assert.equal(WEATHERS.smog.smog, 1);
});

test('the wet climates step up from the drizzle to the tropical storm', () => {
  const { drizzle, rain, downpour, storm, tropical, mist, fog } = WEATHERS;
  assert.ok(drizzle.rain < rain.rain && rain.rain < downpour.rain, 'a downpour rains harder than rain');
  assert.equal(downpour.lightning, false);
  assert.ok(downpour.wind < storm.wind, 'a downpour is rain, not wind');
  assert.ok(tropical.lightning && tropical.rain === 1 && tropical.wind === 1 && tropical.dust > storm.dust);
  assert.ok(tropical.gloom > storm.gloom, 'the tropical storm is darker than the thunderstorm');
  assert.equal(mist.rain, 0);
  assert.equal(denseFogShare(mist.fog), 0, 'a mist thins the air without closing it');
  assert.ok(mist.fog > WEATHERS.clear.fog && mist.fog < fog.fog);
});

test('the hurricane is the fiercest wet climate: full wind and debris, the darkest cloud, and still open air', () => {
  const { hurricane, tropical, gale } = WEATHERS;
  assert.ok(hurricane.lightning && hurricane.rain === 1 && hurricane.wind === 1);
  assert.equal(hurricane.dust, gale.dust, 'the debris is a gale\'s');
  assert.ok(hurricane.dust > tropical.dust && hurricane.gloom > tropical.gloom);
  for (const id of WEATHER_IDS) assert.ok(WEATHERS[id].gloom <= hurricane.gloom, `${id} is not darker than the hurricane`);
  assert.equal(denseFogShare(hurricane.fog), 0, 'a hurricane does not close the air, so players and bots still see each other');
  assert.ok(hurricane.weight < tropical.weight, 'less likely than the tropical storm in the extra slots (each holds one slot a period either way)');
});

test('the new climates turn up in both pools', () => {
  for (const pool of ['forge', 'office'] as const) {
    for (const id of ['downpour', 'tropical', 'mist', 'hurricane'] as const) assert.ok(weatherSchedule(pool).includes(id), `${pool} holds ${id}`);
  }
});

test('a gale can blow dry or with rain', () => {
  assert.equal(WEATHERS.gale.rain, 0);
  assert.ok(WEATHERS.squall.rain > 0 && WEATHERS.squall.wind === WEATHERS.gale.wind);
  assert.ok(weatherSchedule('forge').includes('gale') && weatherSchedule('forge').includes('squall'), 'both turn up in the period');
});

test('the cloud cover blends with the other levels', () => {
  const half = weatherMix({ id: 'clear', next: 'overcast', blend: 0.5 });
  assert.ok(half.cloud > WEATHERS.clear.cloud && half.cloud < WEATHERS.overcast.cloud);
  assert.equal(weatherMix(weatherCycleOf('clear')).cloud, WEATHERS.clear.cloud);
});

test('lightning is deterministic and only comes in a climate with lightning, in each pool', () => {
  for (const pool of POOLS) {
    const climate = scheduledClimateOf(pool);
    const a = createLightning();
    const b = createLightning();
    let strikes = 0;
    for (let ms = 0; ms < WEATHER_SLOT_MS * SLOTS_PER_PERIOD; ms += 1_500) {
      const found = lightningAt(ms, a, climate);
      assert.equal(lightningAt(ms, b, climate), found);
      if (!found) continue;
      strikes++;
      assert.deepEqual(a, b);
      assert.ok(a.sinceMs >= 0 && a.sinceMs < WEATHER_STRIKE_WINDOW_MS * 8, 'a strike is recent');
      assert.ok(a.distanceUnits >= WEATHER_STRIKE_MIN_UNITS && a.distanceUnits <= WEATHER_STRIKE_MAX_UNITS);
      assert.ok(Math.abs(a.azimuth) <= Math.PI);
      assert.equal(WEATHERS[weatherAt(ms - a.sinceMs, pool).id].lightning, true, `${pool} strike at ${ms - a.sinceMs}`);
    }
    assert.ok(strikes > 0, `${pool} has a stormy period with strikes`);
  }
});

test('no strike is reported in a calm period', () => {
  const into = createLightning();
  const climate = scheduledClimateOf('forge');
  for (let ms = 0; ms < WEATHER_SLOT_MS; ms += 500) assert.equal(lightningAt(ms, into, climate), false, `at ${ms}`);
});

test('each strike has its own number, so it sounds once', () => {
  const into = createLightning();
  const climate = scheduledClimateOf('forge');
  const seen = new Set<number>();
  for (let ms = 0; ms < WEATHER_SLOT_MS * SLOTS_PER_PERIOD; ms += 1_000) {
    if (lightningAt(ms, into, climate)) seen.add(into.strike);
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

test('bots see as far as the fog lets a player: no limit without weather, short in the dense climates', () => {
  const theme = { fogNear: 1800, fogFar: 7800 };
  const slotOf = (id: WeatherId) => weatherSchedule('forge').indexOf(id) * WEATHER_SLOT_MS + 1;
  assert.equal(weatherSightUnits({ theme } as Parameters<typeof weatherSightUnits>[0], slotOf('fog')), Infinity);
  const forja = { weather: 'forge' as const, theme } as Parameters<typeof weatherSightUnits>[0];
  const denseSight = WEATHER_FOG_DENSE_NEAR_UNITS + (WEATHER_FOG_DENSE_FAR_UNITS - WEATHER_FOG_DENSE_NEAR_UNITS) * WEATHER_BOT_SIGHT_FOG_SHARE;
  for (const id of ['fog', 'blizzard', 'sandstorm'] as const) {
    const sight = weatherSightUnits(forja, slotOf(id));
    assert.ok(sight < 1500, `${id} sees ${sight}, short of a sharp bot's 2000`);
    if (id === 'fog') assert.ok(Math.abs(sight - denseSight) < 1e-9);
  }
  assert.ok(weatherSightUnits(forja, slotOf('fog')) < weatherSightUnits(forja, slotOf('sandstorm')));
  assert.ok(weatherSightUnits(forja, slotOf('sandstorm')) < weatherSightUnits(forja, slotOf('blizzard')));
  assert.ok(weatherSightUnits(forja, slotOf('clear')) > 2000, 'a clear day leaves the bot its own sight');
});

test('the bot sight follows the office clock, which has its own fog slot', () => {
  const office = { weather: 'office' as const, theme: { fogNear: 1800, fogFar: 7800 } } as Parameters<typeof weatherSightUnits>[0];
  const foggy = weatherSchedule('office').indexOf('fog') * WEATHER_SLOT_MS + 1;
  assert.ok(foggy > 0, 'the office schedule has a fog slot');
  assert.ok(weatherSightUnits(office, foggy) < 1500);
});

test('the dense share is 0 below the dense start, 1 from the full one, and rises between', () => {
  assert.equal(denseFogShare(0), 0);
  assert.equal(denseFogShare(WEATHER_FOG_DENSE_START), 0);
  assert.equal(denseFogShare(WEATHER_FOG_DENSE_FULL), 1);
  assert.equal(denseFogShare(1), 1);
  assert.ok(denseFogShare(0.7) > 0 && denseFogShare(0.7) < 1);
  assert.ok(denseFogShare(0.6) < denseFogShare(0.8));
});
