import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER_RADIUS, STAND_HEIGHT, STEP_SIZE } from '../src/constants.ts';
import { STORE_DEPTH, STORE_HALF_WIDTH } from '../src/maps/shopping-stores.ts';
import { getMaps } from '../src/maps/index.ts';
import { CollisionWorld } from '../src/physics.ts';

/** Ground floor store centres, and the outer face of the back walls, on either half of the mall (units). */
const STORE_CENTRES_X = [-1152, -384, 384, 1152];
const MALL_HALF_DEPTH = 1536;
const STRIDE_UNITS = 2;
/** The Livraria da Travessura, on the turned half: its bookcases' fronts, from the store's centre and back wall (units). */
const LIVRARIA_X = -1152;
const SIDE_BOOKCASE_FRONT = 325.5;
const BACK_BOOKCASE_FRONT = 16;

/** Walks from (x, z) along one axis, stepping up like the simulation does, and returns where the player's front stops. */
function walk(w: CollisionWorld, x: number, z: number, dx: number, dz: number): { x: number; z: number } {
  let y = w.groundBelow(x, STEP_SIZE, z, PLAYER_RADIUS);
  for (let moved = 0; moved < STORE_HALF_WIDTH * 2; moved += STRIDE_UNITS) {
    const nx = x + dx * STRIDE_UNITS;
    const nz = z + dz * STRIDE_UNITS;
    const free = [y, y + STEP_SIZE].find((feet) => !w.hullOverlaps(nx, feet + 0.05, nz, STAND_HEIGHT));
    if (free === undefined) break;
    [x, z] = [nx, nz];
    y = w.groundBelow(x, free + 0.05, z, PLAYER_RADIUS);
  }
  return { x: x + dx * PLAYER_RADIUS, z: z + dz * PLAYER_RADIUS };
}

for (const id of ['shopping', 'shopping-natal']) {
  describe(`${id}: nobody hides in a store's fittings`, () => {
    const map = getMaps().find((m) => m.id === id);
    assert.ok(map);
    const world = new CollisionWorld(map);

    it('no store side wall can be walked through', () => {
      for (const half of [-1, 1]) for (const centre of STORE_CENTRES_X) for (const side of [-1, 1]) {
        for (let depth = 20; depth < STORE_DEPTH - PLAYER_RADIUS; depth += 8) {
          const z = half * (MALL_HALF_DEPTH - depth);
          if (world.hullOverlaps(centre, 0.05, z, STAND_HEIGHT)) continue;
          const reach = Math.abs(walk(world, centre, z, side, 0).x - centre);
          assert.ok(reach <= STORE_HALF_WIDTH, `store at x ${centre}, half ${half}, side ${side}, depth ${depth}: reached ${reach}`);
        }
      }
    });

    it('the Livraria da Travessura bookcases stop a player at their front', () => {
      for (const side of [-1, 1]) {
        const reach = Math.abs(walk(world, LIVRARIA_X + side * 290, MALL_HALF_DEPTH - 150, side, 0).x - LIVRARIA_X);
        assert.ok(reach <= SIDE_BOOKCASE_FRONT, `side ${side}: reached ${reach}`);
      }
      const back = MALL_HALF_DEPTH - walk(world, LIVRARIA_X + 110, MALL_HALF_DEPTH - 60, 0, 1).z;
      assert.ok(back >= BACK_BOOKCASE_FRONT, `back: reached ${back} from the wall`);
    });
  });
}
