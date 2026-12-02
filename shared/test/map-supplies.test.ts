import assert from 'node:assert/strict';
import { it } from 'node:test';
import { CollisionWorld, PLAYER_RADIUS, STAND_HEIGHT } from '../src/index.ts';
import { buildEscritorio } from '../src/maps/escritorio.ts';
import { buildForja } from '../src/maps/forja.ts';

for (const map of [buildEscritorio(), buildForja()]) {
  it(`places two mirrored supply stands on walkable floor in ${map.id}`, () => {
    assert.equal(map.supplies.length, 2);
    const [north, south] = map.supplies;
    assert.deepEqual(south, { x: -north.x, y: north.y, z: -north.z });

    const world = new CollisionWorld(map);
    for (const { x, y, z } of map.supplies) {
      assert.equal(world.groundBelow(x, y, z, PLAYER_RADIUS), y);
      assert.equal(world.hullOverlaps(x, y, z, STAND_HEIGHT), false);
    }
  });
}
