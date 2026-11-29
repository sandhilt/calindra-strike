import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { type Box, getMaps, MapBuilder } from '../src/index.ts';
import { STORE_BRANDS, type FoodBrand } from '../src/maps/brands.ts';
import { Room } from '../src/maps/room.ts';
import {
  buildKitchen,
  isKitchenFloor,
  KITCHEN_DEPTH,
  KITCHEN_FLOOR,
  KITCHEN_FLOOR_SKIN_UNITS,
  KITCHEN_HEIGHT,
  KITCHEN_WIDTH,
} from '../src/maps/shopping-kitchens.ts';

/** Sample spacing and the inset from the side walls and the back wall (units, tuning values). */
const STEP_UNITS = 4;
const INSET_UNITS = 2;
const EPS = 0.01;
const FOOD_BRANDS = Object.entries(STORE_BRANDS).flatMap(([id, brand]) => (brand.kind === 'food' ? [id as FoodBrand] : []));

/** Where a kitchen's dark floor can stand: the cooks' platform top, or the top of a staff aisle's skin on the deck. */
function walkableTops(platformTop: number, deck: number): number[] {
  return [platformTop, deck + KITCHEN_FLOOR_SKIN_UNITS];
}

/**
 * Sampled points of a kitchen footprint (corner (x0, z0), KITCHEN_WIDTH by KITCHEN_DEPTH) with no dark floor on top. A floor
 * counts when its top is the platform's top or the skin of an aisle lying on the deck.
 */
function uncoveredPoints(boxes: readonly Box[], x0: number, z0: number, platformTop: number, deck: number): string[] {
  const floors = boxes.filter((box) => box.visible && isKitchenFloor(box));
  const tops = walkableTops(platformTop, deck);
  const missing: string[] = [];
  for (let x = x0 + INSET_UNITS; x <= x0 + KITCHEN_WIDTH - INSET_UNITS; x += STEP_UNITS) {
    for (let z = z0 + INSET_UNITS; z <= z0 + KITCHEN_DEPTH - INSET_UNITS; z += STEP_UNITS) {
      const covered = floors.some((box) => box.min.x <= x && x <= box.max.x && box.min.z <= z && z <= box.max.z
        && tops.some((top) => Math.abs(box.max.y - top) < EPS));
      if (!covered) missing.push(`(${x}, ${z})`);
    }
  }
  return missing;
}

describe('food court kitchen floors', () => {
  for (const brand of FOOD_BRANDS) {
    it(`${brand}: every point behind the counter has the dark tile on top, aisles included`, () => {
      const b = new MapBuilder();
      buildKitchen(new Room(b, 0, 0, 0), brand);
      const floors = b.boxes.filter(isKitchenFloor);
      assert.ok(floors.length > 0, 'the kitchen lays a dark tile floor');
      for (const box of floors) {
        assert.equal(box.visible, true, 'the floor is drawn');
        assert.equal(box.solid, false, 'the floor is look only and never blocks movement');
      }
      const missing = uncoveredPoints(b.boxes, -KITCHEN_WIDTH / 2, 0, 0, -KITCHEN_FLOOR);
      assert.deepEqual(missing.slice(0, 8), [], `points with no dark floor on top (${missing.length} sampled)`);
    });
  }
});

/** The aisles start this far either side of the kitchen's centre line (units, `shopping-kitchens.ts`). */
const AISLE_EDGE_UNITS = 106;
/** The aisles begin this far from the kitchen's front wall, in the depth direction (units, `shopping-kitchens.ts`). */
const AISLE_START_Z_UNITS = 36;

describe('food court kitchen staff', () => {
  for (const brand of FOOD_BRANDS) {
    it(`${brand}: the cook and the server work in opposite aisles, never the same one`, () => {
      const b = new MapBuilder();
      buildKitchen(new Room(b, 0, 0, 0), brand);
      const staff = b.props.flatMap((p) => (p.kind === 'staff' ? [p] : []));
      const cook = staff.find((p) => p.role === 'cook');
      const server = staff.find((p) => p.role === 'server');
      assert.ok(cook && server, 'a cook and a server');
      for (const p of [cook, server]) {
        assert.ok(Math.abs(p.x) >= AISLE_EDGE_UNITS && Math.abs(p.x) <= KITCHEN_WIDTH / 2, `${p.role} stands in an aisle, not at the counter`);
        assert.ok(p.z >= AISLE_START_Z_UNITS && p.z <= KITCHEN_DEPTH, `${p.role} stands within the aisle's length`);
      }
      assert.notEqual(Math.sign(cook.x), Math.sign(server.x), 'cook and server on opposite sides of the kitchen');
    });
  }
});

describe('food court kitchens on the shopping maps', () => {
  for (const map of getMaps().filter((m) => m.restaurants.length > 0)) {
    it(`${map.id}: every kitchen's floor is the same dark tile, aisles included`, () => {
      const kitchens = map.boxes.filter((box) => box.mat === 'clip'
        && box.max.x - box.min.x === KITCHEN_WIDTH && box.max.z - box.min.z === KITCHEN_DEPTH && box.max.y - box.min.y === KITCHEN_HEIGHT);
      assert.equal(kitchens.length, map.restaurants.length, 'one kitchen per restaurant');
      for (const kitchen of kitchens) {
        const missing = uncoveredPoints(map.boxes, kitchen.min.x, kitchen.min.z, kitchen.min.y + KITCHEN_FLOOR, kitchen.min.y);
        assert.deepEqual(missing.slice(0, 8), [], `kitchen at ${kitchen.min.x}, ${kitchen.min.z}: points with no dark floor on top (${missing.length} sampled)`);
      }
    });
  }
});
