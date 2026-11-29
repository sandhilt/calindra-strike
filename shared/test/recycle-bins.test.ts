import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAYER_RADIUS, STAND_HEIGHT } from '../src/constants.ts';
import { BAY_ESCALATORS, BAY_FOOT_Z, DECK, GALLERY_Z, X, Z } from '../src/maps/shopping-levels.ts';
import { buildShoppingNatal } from '../src/maps/shopping-natal.ts';
import { RECYCLE_BIN_DEPTH_UNITS, RECYCLE_BIN_HEIGHT_UNITS, RECYCLE_BIN_WIDTH_UNITS, TRAY_COUNTER_HEIGHT_UNITS } from '../src/maps/shopping-scenery.ts';
import { buildShopping } from '../src/maps/shopping.ts';
import type { Box } from '../src/maps/types.ts';
import { CollisionWorld } from '../src/physics.ts';

type Bounds = Pick<Box, 'min' | 'max'>;
/** The cabinet back stands against the back wall, past its baseboard trim. */
const MAX_WALL_GAP_UNITS = 4;
/** Half the width of a restaurant counter (`cx ± 150` in shopping.ts). */
const COUNTER_HALF_WIDTH_UNITS = 150;
/** A station sits next to a kitchen when its nearest edge is within this distance of the kitchen counter. */
const MAX_KITCHEN_GAP_UNITS = 40;
const CLEARANCE_UNITS = 64;

function overlaps(a: Bounds, b: Bounds): boolean {
  return a.min.x < b.max.x && a.max.x > b.min.x &&
    a.min.y < b.max.y && a.max.y > b.min.y &&
    a.min.z < b.max.z && a.max.z > b.min.z;
}

function fromNorth(direction: number, x1: number, z1: number, x2: number, z2: number): Bounds {
  return {
    min: { x: direction === 1 ? x1 : -x2, y: DECK, z: direction === 1 ? z1 : -z2 },
    max: { x: direction === 1 ? x2 : -x1, y: DECK + 112, z: direction === 1 ? z2 : -z1 },
  };
}

for (const map of [buildShopping(), buildShoppingNatal()]) {
  test(`${map.id} keeps every recycling cabinet against the back wall, beside a kitchen, with room in front`, () => {
    const bins = map.props.filter((prop) => prop.kind === 'recycleBin');
    const world = new CollisionWorld(map);
    assert.equal(bins.filter(({ z }) => z < 0).length, 3);
    assert.equal(bins.filter(({ z }) => z > 0).length, 3);

    const solids = map.boxes.filter(({ solid }) => solid);
    const trayCounters = new Set<Box>();
    for (const { x, y, z, yaw } of bins) {
      const direction = -Math.sign(z);
      const label = `station at ${x}, ${y}, ${z}`;
      const bounds = {
        min: { x: x - RECYCLE_BIN_WIDTH_UNITS / 2, y, z: z - RECYCLE_BIN_DEPTH_UNITS / 2 },
        max: { x: x + RECYCLE_BIN_WIDTH_UNITS / 2, y: y + RECYCLE_BIN_HEIGHT_UNITS, z: z + RECYCLE_BIN_DEPTH_UNITS / 2 },
      };
      assert.equal(y, DECK, label);
      assert.ok(Math.abs(x) + RECYCLE_BIN_WIDTH_UNITS / 2 < X, label);
      assert.ok(Math.abs(z) - RECYCLE_BIN_DEPTH_UNITS / 2 >= -GALLERY_Z, label);
      assert.ok(Math.abs(z) + RECYCLE_BIN_DEPTH_UNITS / 2 <= Z, label);
      assert.equal(world.groundBelow(x, y + 1, z, 1), y, label);
      assert.ok(-Math.cos(yaw) * direction > 0.99, label);

      // The back of the cabinet stands against the wall, not out in the food court.
      const wallGap = direction > 0 ? bounds.min.z + Z : Z - bounds.max.z;
      assert.ok(wallGap >= 0 && wallGap <= MAX_WALL_GAP_UNITS, `${label}: ${wallGap} units from the back wall`);

      const hulls = solids.filter((box) => overlaps(box, bounds));
      assert.equal(hulls.length, 1, label);
      assert.partialDeepStrictEqual(hulls[0], { ...bounds, visible: false });

      const counterTop = y + TRAY_COUNTER_HEIGHT_UNITS;
      const counter = solids.find(({ min, max, mat, visible }) => visible && mat === 'wood' &&
        min.y === y && max.y === counterTop && min.z === bounds.min.z && max.z === bounds.max.z &&
        (max.x === bounds.min.x || min.x === bounds.max.x));
      assert.ok(counter, label);
      assert.ok(!trayCounters.has(counter), label);
      trayCounters.add(counter);
      assert.deepEqual(solids.filter((box) => box !== counter && overlaps(box, counter)), [], label);
      assert.equal(world.groundBelow((counter.min.x + counter.max.x) / 2, y + 1, z, 1), y, label);

      const trays = map.boxes.filter(({ solid, visible, tint, min, max }) => !solid && visible && tint !== undefined &&
        min.y === counterTop && min.x > counter.min.x && max.x < counter.max.x &&
        min.z > counter.min.z && max.z < counter.max.z);
      assert.equal(new Set(trays.map(({ tint }) => tint)).size, 3, label);
      for (const tray of trays) {
        assert.ok(map.boxes.some(({ solid, min, max, tint }) => !solid && tint === tray.tint &&
          min.y === tray.max.y && min.x >= tray.min.x && max.x <= tray.max.x &&
          min.z === tray.min.z && max.z === tray.max.z), label);
      }

      // Nothing else stands in the cabinet and counter's footprint: no pilaster, booth or wall fitting. Trays and their
      // stacks on the counter top belong to the station.
      const footprint: Bounds = {
        min: { x: Math.min(bounds.min.x, counter.min.x), y: DECK, z: bounds.min.z },
        max: { x: Math.max(bounds.max.x, counter.max.x), y: DECK + RECYCLE_BIN_HEIGHT_UNITS, z: bounds.max.z },
      };
      const onCounter = (box: Box) => box.min.y >= counterTop && box.min.x >= counter.min.x && box.max.x <= counter.max.x &&
        box.min.z >= counter.min.z && box.max.z <= counter.max.z;
      const crowd = map.boxes.filter((box) => box !== hulls[0] && box !== counter && !onCounter(box) && overlaps(box, footprint));
      assert.deepEqual(crowd.map(({ min, max }) => [min, max]), [], label);

      // The alcove: between two kitchens, and at least one of them close to the station.
      const restaurants = map.restaurants.filter(({ z: rz }) => Math.sign(rz) === -direction);
      const kitchens = restaurants.map(({ x: cx }) => cx).sort((a, b) => a - b);
      const left = kitchens.filter((cx) => cx < x).at(-1);
      const right = kitchens.find((cx) => cx > x);
      assert.ok(left !== undefined && right !== undefined, `${label}: not between two kitchens`);
      const gap = Math.min(
        footprint.min.x - (left + COUNTER_HALF_WIDTH_UNITS),
        right - COUNTER_HALF_WIDTH_UNITS - footprint.max.x,
      );
      assert.ok(gap >= 0 && gap <= MAX_KITCHEN_GAP_UNITS, `${label}: ${gap} units from the nearest kitchen counter`);

      // A standing player fits in front of the cabinet and in front of the counter.
      const front = direction > 0 ? bounds.max.z : bounds.min.z;
      const standing = front + direction * (PLAYER_RADIUS + 1);
      for (const spotX of [x, (counter.min.x + counter.max.x) / 2]) {
        assert.equal(world.hullOverlaps(spotX, y + 0.1, standing, STAND_HEIGHT), false, `${label}: no room in front at ${spotX}`);
      }

      const approaches = [
        ...restaurants.map(({ x: cx }) => fromNorth(direction, direction * cx - 150, -Z + 132,
          direction * cx + 150, -Z + 132 + CLEARANCE_UNITS)),
        ...BAY_ESCALATORS.map(({ x1, x2 }) => fromNorth(direction, x1, BAY_FOOT_Z, x2, BAY_FOOT_Z + CLEARANCE_UNITS)),
        fromNorth(direction, -576, GALLERY_Z - CLEARANCE_UNITS, 576, GALLERY_Z),
      ];
      for (const approach of approaches) {
        assert.ok(!overlaps(footprint, approach) && !overlaps(counter, approach), label);
      }
    }
  });
}
