import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, getMaps, lavaAt, PLAYER_RADIUS, STAND_HEIGHT } from '../src/index.ts';
import { STORE_BRANDS } from '../src/maps/brands.ts';

const GROUND_TOLERANCE_UNITS = 3;

for (const map of getMaps()) {
  test(`${map.name} has unique, standable delivery spots`, () => {
    const world = new CollisionWorld(map);
    assert.equal(new Set(map.deliveries.map(spot => spot.name)).size, map.deliveries.length);
    for (const { x, y, z, name } of map.deliveries) {
      assert.equal(world.hullOverlaps(x, y, z, STAND_HEIGHT), false, name);
      assert.ok(Math.abs(world.groundBelow(x, y + GROUND_TOLERANCE_UNITS, z, PLAYER_RADIUS) - y) <= GROUND_TOLERANCE_UNITS, name);
      assert.equal(lavaAt(map, x, y, z), false, name);
    }

    if (map.id === 'shopping' || map.id === 'shopping-natal') {
      const brands = Object.values(STORE_BRANDS).filter(brand => brand.kind !== 'floor').map(brand => brand.name);
      assert.deepEqual(new Set(map.deliveries.map(spot => spot.name)), new Set(brands));
      for (const { brand, ...restaurant } of map.restaurants) {
        assert.ok(map.deliveries.some(spot => spot.name === restaurant.name
          && spot.x === restaurant.x && spot.y === restaurant.y && spot.z === restaurant.z), brand);
      }
    } else {
      assert.ok(map.deliveries.length >= 6 && map.deliveries.length <= 10);
    }
  });
}
