import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CollisionWorld, GRAVITY, JUMP_SPEED, STANCES, STANCE, getMaps } from '../src/index.ts';
import { DECK, DECK3, GALLERY_Z, RAIL } from '../src/maps/shopping-levels.ts';
import type { Box } from '../src/maps/types.ts';

const JUMP_UNITS = (JUMP_SPEED * JUMP_SPEED) / (2 * GRAVITY);
/** How far a shot starts in front of the glass, close so no hedge or planter stands in the way (units). */
const STANDOFF_UNITS = 3;
/** Margin over or under the glass top the two shots aim at (units). */
const MARGIN_UNITS = 6;

const shoppingMaps = getMaps().filter((map) => map.id.startsWith('shopping'));

/**
 * The balcony rails: the solid glass that stands one `RAIL` tall on a floor's edge. Its drawn pane is a non-solid box inside it
 * (`MapBuilder.glassWall`), so only the solid counts.
 */
const isRail = (box: Box): boolean => box.mat === 'glass' && box.solid
  && (box.min.y === DECK || box.min.y === DECK3) && box.max.y - box.min.y === RAIL;

for (const map of shoppingMaps) {
  describe(`${map.id} balcony glass`, () => {
    const rails = map.boxes.filter(isRail);
    const world = new CollisionWorld(map);

    it('has rails on both upper floors', () => {
      assert.ok(rails.some((box) => box.min.y === DECK));
      assert.ok(rails.some((box) => box.min.y === DECK3));
    });

    it('stands just above a jump, so nobody hops off the edge, and below the standing chest', () => {
      assert.ok(RAIL > JUMP_UNITS, `a rail of ${RAIL} is within a ${JUMP_UNITS} unit jump`);
      const { body } = STANCES[STANCE.STAND];
      assert.ok(RAIL < body.y1, 'the rail covers the whole body');
    });

    it('lets a bullet through, while the lift shaft glass still stops one', () => {
      for (const box of rails) assert.equal(box.shootThrough, true);
      const shaft = map.boxes.filter((box) => box.mat === 'glass' && box.solid && !isRail(box) && map.lifts.some((lift) =>
        box.max.x >= lift.minX - 8 && box.min.x <= lift.maxX + 8 && box.max.z >= lift.minZ - 8 && box.min.z <= lift.maxZ + 8));
      assert.ok(shaft.length > 0);
      for (const box of shaft) assert.equal(box.shootThrough, false);
    });

    it('lets a shot aimed at the glass through and finds the pane it crossed', () => {
      const rail = rails.find((box) => box.min.y === DECK && box.max.x - box.min.x > 200);
      assert.ok(rail, 'no wide rail on the food court deck');
      const x = (rail.min.x + rail.max.x) / 2;
      const z = GALLERY_Z;
      // Fired from the deck toward the atrium (+z), one rail's depth past the glass.
      const low = world.trace(x, DECK + RAIL - MARGIN_UNITS, z - STANDOFF_UNITS, 0, 0, 1, 2 * STANDOFF_UNITS);
      assert.equal(low, null, `the low shot hit a ${low?.mat}`);
      const pane = world.tracePane(x, DECK + RAIL - MARGIN_UNITS, z - STANDOFF_UNITS, 0, 0, 1, 2 * STANDOFF_UNITS);
      assert.equal(pane?.mat, 'glass');
      const high = world.trace(x, DECK + RAIL + MARGIN_UNITS, z - STANDOFF_UNITS, 0, 0, 1, 2 * STANDOFF_UNITS);
      assert.equal(high, null, `the high shot hit a ${high?.mat}`);
    });
  });
}
