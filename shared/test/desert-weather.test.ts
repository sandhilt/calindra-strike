import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAND_HEIGHT, WEATHERS, WEATHER_PERIOD_SLOTS, WEATHER_POOLS, WEATHER_SLOT_MS, createWeatherCycle, getMaps, rainReach, roundClimateAt,
  scheduledClimateOf, snowCoverAt, surfaceHeight, weatherAt, weatherMix, weatherSchedule, type MapDef,
} from '../src/index.ts';

const base = (): MapDef => {
  const map = getMaps().find((m) => m.id === 'base');
  assert.ok(map, 'the Base Militar is a map');
  return map;
};

describe('the desert weather of the Base Militar', () => {
  it('draws from clear, rain, storm, snow, sandstorm and fog', () => {
    assert.deepEqual([...WEATHER_POOLS.desert], ['clear', 'rain', 'storm', 'snow', 'sandstorm', 'fog']);
    assert.equal(base().weather, 'desert');
  });

  it('builds a period for every server seed, so a seeded round never fails to start', () => {
    // A greedy draw can leave a climate with no gap; the build redraws with the next salt, the same on every client.
    for (let seed = 1; seed <= 2000; seed++) {
      const period = weatherSchedule('desert', seed, 0);
      assert.equal(period.length, WEATHER_PERIOD_SLOTS, `seed ${seed} period length`);
      assert.ok(period.every((id) => WEATHER_POOLS.desert.includes(id)), `seed ${seed} stays in the pool`);
    }
  });

  it('builds a period that starts clear, holds every climate and never repeats one back to back', () => {
    const period = weatherSchedule('desert');
    assert.equal(period.length, WEATHER_PERIOD_SLOTS);
    assert.equal(period[0], 'clear');
    for (const id of WEATHER_POOLS.desert) assert.ok(period.includes(id), `${id} is in the period`);
    for (let i = 1; i < period.length; i++) assert.notEqual(period[i], period[i - 1], `slot ${i} repeats`);
  });

  it('lets the sand climates tell the sky: a sandstorm and fog are the dense ones', () => {
    assert.ok(WEATHERS.sandstorm.dust >= 0.5);
    assert.ok(WEATHERS.sandstorm.fog > 0.5);
    assert.ok(WEATHERS.fog.fog > WEATHERS.rain.fog);
    assert.equal(WEATHERS.sandstorm.lightning, false);
    assert.equal(WEATHERS.storm.lightning, true);
  });

  it('reads its climate on the clock, the same for every client', () => {
    const climate = scheduledClimateOf('desert');
    for (let slot = 0; slot < WEATHER_PERIOD_SLOTS; slot++) {
      const at = slot * WEATHER_SLOT_MS + 1;
      assert.equal(climate(at, createWeatherCycle()).id, weatherAt(at, 'desert').id);
    }
  });

  it('lets snow lie on the desert ground, through the existing rule', () => {
    const snowSlot = weatherSchedule('desert').findIndex((id) => WEATHERS[id].snow > 0);
    assert.ok(snowSlot > 0, 'the desert period has a snow slot');
    const at = (snowSlot + 1) * WEATHER_SLOT_MS;
    assert.ok(snowCoverAt(base(), at, 0) > 0, 'snow has begun to lie by the end of its slot');
  });
});

describe('the calm start of a zombie round', () => {
  it('is a clear day until the first zombie rises, whatever the pool says', () => {
    const climate = roundClimateAt(scheduledClimateOf('desert'), true);
    for (let slot = 0; slot < WEATHER_PERIOD_SLOTS; slot++) {
      assert.equal(climate(slot * WEATHER_SLOT_MS, createWeatherCycle()).id, 'clear');
    }
    assert.equal(weatherMix(climate(WEATHER_SLOT_MS * 2, createWeatherCycle())).lightning, 0);
  });

  it('follows the pool once the round has risen', () => {
    const scheduled = scheduledClimateOf('desert');
    assert.equal(roundClimateAt(scheduled, false), scheduled);
  });
});

describe('the rain stays out of the rooms of the base', () => {
  it('stops at the roof over every interior point', () => {
    const map = base();
    const reach = rainReach(map.boxes, map.bounds);
    assert.ok(map.interiors.length > 0, 'the base has interiors');
    for (const point of map.interiors) {
      const roof = surfaceHeight(reach, point.x, point.z);
      assert.ok(roof >= point.y + STAND_HEIGHT, `interior at ${point.x},${point.y},${point.z} has a roof above it (${roof})`);
    }
  });
});
