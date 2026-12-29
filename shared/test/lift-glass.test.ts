import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CollisionWorld, getMaps } from '../src/index.ts';

/** Where a shot is aimed above the floor of each level, in units (tuning: about eye height). */
const SHOT_HEIGHT_UNITS = 30;
/** How far outside the shaft the shot starts, in units. */
const OUTSIDE_UNITS = 200;

// The Base Militar's shafts are concrete.
for (const map of getMaps().filter((m) => m.lifts.length > 0 && m.id !== 'base')) {
  describe(`${map.id} lift shaft`, () => {
    const world = new CollisionWorld(map);
    for (const lift of map.lifts) {
      for (const stop of lift.stops) {
        it(`its glass walls stop a bullet aimed in from outside at the ${stop} floor`, () => {
          const z = (lift.minZ + lift.maxZ) / 2;
          const hit = world.trace(lift.minX - OUTSIDE_UNITS, stop + SHOT_HEIGHT_UNITS, z, 1, 0, 0, 2 * OUTSIDE_UNITS + (lift.maxX - lift.minX));
          assert.ok(hit, 'the bullet reached the cab untouched');
          assert.ok(hit.t < OUTSIDE_UNITS + (lift.maxX - lift.minX) / 2, 'it stopped only after crossing into the shaft');
          assert.equal(hit.mat, 'glass');
        });
      }
    }
  });
}
