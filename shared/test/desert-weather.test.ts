import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN, CollisionWorld, NO_JAMS, STAND_HEIGHT, TICK_RATE, WEATHERS, WEATHER_PERIOD_SLOTS, WEATHER_POOLS, WEATHER_SLOT_MS, applyCmd, createPlayerState, createWeatherCycle,
  dustDevilCentres, dustDevilPull, getMaps, hailDamagePerHit, rainReach, roundClimateAt, scheduledClimateOf, snowCoverAt, spawnState, surfaceHeight, weatherAt, weatherMix, weatherSchedule, WEAPON, type MapDef,
} from '../src/index.ts';

const base = (): MapDef => {
  const map = getMaps().find((m) => m.id === 'base');
  assert.ok(map, 'the Base Militar is a map');
  return map;
};

describe('the desert weather of the Base Militar', () => {
  it('draws from the six existing climates and the three preview climates', () => {
    assert.deepEqual([...WEATHER_POOLS.desert], ['clear', 'rain', 'storm', 'snow', 'sandstorm', 'fog', 'hail', 'radioactiveRain', 'dustDevil']);
    assert.equal(base().weather, 'desert');
  });

  it('halves a 2 HP hail hit while crouching and scales it with the weather blend', () => {
    assert.equal(hailDamagePerHit(false), 2);
    assert.equal(hailDamagePerHit(true), 1);
    assert.equal(hailDamagePerHit(false, 0.5), 1);
  });

  it('allows a sidearm runner to cross 2900 open yard units within the 12-second exposure budget', () => {
    const world = new CollisionWorld(base());
    const runner = createPlayerState();
    spawnState(runner, -900, 0, -700, 0, WEAPON.PISTOL);
    runner.dropping = false;
    for (let seq = 0; seq < 12 * TICK_RATE && runner.x < 2000; seq++) {
      applyCmd(world, runner, { seq, buttons: BTN.RIGHT, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
      assert.equal(world.trace(runner.x, runner.y + STAND_HEIGHT + 1, runner.z, 0, 1, 0, 1200), null);
    }
    assert.ok(runner.x >= 2000, `the runner reached x=${runner.x}`);
  });

  it('keeps the dust-devil pull as a shared pure rule', () => {
    assert.deepEqual(dustDevilPull({ x: 0, z: 0 }, { x: 60, z: 0 }, false), { x: 47.25, z: 105 });
    assert.deepEqual(dustDevilPull({ x: 0, z: 0 }, { x: 120, z: 0 }, false), { x: 0, z: 0 });
  });

  it('keeps the three dust devils on bounded deterministic paths', () => {
    const bounds = base().bounds;
    const first = dustDevilCentres(12, bounds);
    assert.deepEqual(first, dustDevilCentres(12, bounds));
    assert.equal(first.length, 3);
    for (const centre of first) {
      assert.ok(centre.x >= bounds.minX && centre.x <= bounds.maxX);
      assert.ok(centre.z >= bounds.minZ && centre.z <= bounds.maxZ);
    }
    assert.notDeepEqual(first, dustDevilCentres(13, bounds));
  });

  it('predicts the same dust-devil drift on both sides and clips it at a wall', () => {
    const map = base();
    const bounds = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
    const wallMap = {
      ...map,
      bounds,
      boxes: [
        { min: { x: -4, y: 0, z: -40 }, max: { x: 4, y: 100, z: 40 }, mat: 'concrete' as const, solid: true, shootThrough: false, visible: true },
      ],
      lifts: [],
    };
    const serverWorld = new CollisionWorld(wallMap);
    const clientWorld = new CollisionWorld(wallMap);
    const server = createPlayerState();
    spawnState(server, 20, 0, 0, 0, WEAPON.RIFLE);
    const client = structuredClone(server);
    const commands = Array.from({ length: 40 }, (_, seq) => ({ seq, buttons: 0, yaw: 0, pitch: 0, weapon: 0, interp: 10_000 + seq * 1000 / 60 }));
    for (const cmd of commands) {
      applyCmd(serverWorld, server, cmd, 1, { ...NO_JAMS, dustDevil: { level: 1, clockMs: cmd.interp } });
      applyCmd(clientWorld, client, cmd, 1, { ...NO_JAMS, dustDevil: { level: 1, clockMs: cmd.interp } });
    }
    assert.deepEqual([client.x, client.y, client.z], [server.x, server.y, server.z]);
    assert.ok(server.x >= 20, `the wall blocks the pull through its west face (x=${server.x})`);
  });

  it('drags a standing survivor caught in a dust devil, and leaves one under no wind where they stand', () => {
    const map = base();
    const open = new CollisionWorld({ ...map, boxes: [], lifts: [] });
    const [centre] = dustDevilCentres(10, map.bounds);
    const drift = (level: number): number => {
      const s = createPlayerState();
      spawnState(s, centre.x + 50, 0, centre.z, 0, WEAPON.RIFLE);
      s.dropping = false;
      for (let seq = 0; seq < 30; seq++) {
        applyCmd(open, s, { seq, buttons: 0, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 1, { ...NO_JAMS, dustDevil: { level, clockMs: 10_000 } });
      }
      return Math.hypot(s.x - centre.x - 50, s.z - centre.z);
    };
    assert.ok(drift(1) > 20, `half a second drags ${drift(1)} units`);
    assert.equal(drift(0), 0);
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
