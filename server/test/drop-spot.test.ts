import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CTF_PICKUP_RADIUS_UNITS, CollisionWorld, LIFT_DROP_MARGIN_UNITS, MapBuilder, PLAYER_RADIUS, STAND_HEIGHT, getMaps, liftCab, overLift,
  type Lift, type MapDef,
} from '@calindra-strike/shared';
import { liftSafeDropSpot, reachableDropSpot } from '../src/drop-spot.ts';
import { NavGrid } from '../src/nav.ts';

const navs = new Map<string, { map: MapDef; world: CollisionWorld; nav: NavGrid }>();
function navOf(id: string): { map: MapDef; world: CollisionWorld; nav: NavGrid } {
  const cached = navs.get(id);
  if (cached) return cached;
  const map = getMaps().find((m) => m.id === id);
  assert.ok(map, id);
  const world = new CollisionWorld(map);
  const built = { map, world, nav: new NavGrid(world, map) };
  navs.set(id, built);
  return built;
}

/** Ground below a point, as `Game.groundY` reads it. */
const drop = (world: CollisionWorld, x: number, y: number, z: number) => ({ x, y: Math.max(0, world.groundBelow(x, y, z, PLAYER_RADIUS)), z });

/** The maps with a glass lift shaft. */
const LIFT_MAPS = ['shopping', 'shopping-natal'] as const;

/** Enough ticks for a full cab cycle on these shafts; each sweep asserts it saw every stop and both directions. */
const CAB_SWEEP_TICKS = 700;

/** The stop a cab at `y` belongs to: the one at or below it, the floor its riders walk out onto. */
const stopBelow = (lift: Lift, y: number): number => lift.stops.filter((stop) => stop <= y).at(-1) ?? lift.stops[0];

describe('reachableDropSpot', () => {
  it('leaves a drop on the floor where it fell', () => {
    const { map, world, nav } = navOf('forja');
    const at = drop(world, 700, 200, 700);
    assert.equal(at.y, 0);
    assert.deepEqual(reachableDropSpot(nav, map, at), at);
  });

  it('keeps a drop on a reachable ledge, such as the anvil', () => {
    const { map, world, nav } = navOf('forja');
    const at = drop(world, 100, 400, 100);
    assert.ok(at.y > 90);
    assert.deepEqual(reachableDropSpot(nav, map, at), at);
  });

  for (const [id, label, x, z] of [
    ['forja', 'sniper perch', 288, -1312],
    ['forja', 'warehouse roof', 960, -992],
    ['forja-vulcao', 'sniper perch', 288, -1312],
  ] as const) {
    it(`brings a drop from the ${id} ${label} down to a floor anyone can walk to`, () => {
      const { map, world, nav } = navOf(id);
      const at = drop(world, x, map.dropHeight, z);
      assert.ok(at.y >= 200, `the spot is high: ${at.y}`);
      const spot = reachableDropSpot(nav, map, at);
      assert.ok(spot.y < 100, `moved to the floor: ${spot.y}`);
      assert.ok(Math.hypot(spot.x - at.x, spot.z - at.z) < 400, 'and stays close to where it fell');
      const base = map.flagBases[0];
      const start = nav.nearest(base.x, 0, base.z);
      assert.ok(start);
      const walkable = nav.reachableFrom(start);
      assert.ok(walkable.some((n) => n.x === spot.x && n.y === spot.y && n.z === spot.z), 'a walker from the floor reaches that node');
      assert.ok(!world.hullOverlaps(spot.x, spot.y, spot.z, STAND_HEIGHT), 'and a player fits there');
    });
  }

  for (const map of getMaps().filter((m) => !m.onFootOnly)) {
    it(`never moves a drop that already lies on ground a walker can reach on ${map.id}`, () => {
      const { world, nav } = navOf(map.id);
      const base = map.flagBases[0];
      const start = nav.nearest(base.x, 0, base.z);
      assert.ok(start);
      const walkable = nav.reachableFrom(start);
      // A node a shaft covers is the one exception: the cab would take the drop, so the shaft rule moves it out.
      for (const node of walkable.filter((n, i) => i % 40 === 0 && !overLift(map.lifts, n.x, n.z))) {
        const at = drop(world, node.x, node.y + 1, node.z);
        assert.deepEqual(reachableDropSpot(nav, map, at), at, `node ${node.x},${node.y},${node.z}`);
      }
    });
  }

  for (const id of LIFT_MAPS) {
    it(`never answers with a spot inside a ${id} shaft, wherever the drop fell`, () => {
      const { map, nav } = navOf(id);
      for (const lift of map.lifts) {
        // The deck beside a doorway: the nearest walkable node from here is a shaft node, so the reachability
        // rule used to answer with it even though the drop itself was outside the margin.
        const beside = { x: lift.minX - 104, y: 190, z: lift.minZ < 0 ? lift.maxZ : lift.minZ };
        const spot = reachableDropSpot(nav, map, beside);
        assert.equal(overLift(map.lifts, spot.x, spot.z), false, `from ${beside.x},${beside.y},${beside.z} -> ${spot.x},${spot.y},${spot.z}`);
        const inside = { x: (lift.minX + lift.maxX) / 2, y: 0, z: (lift.minZ + lift.maxZ) / 2 };
        const out = reachableDropSpot(nav, map, inside);
        assert.equal(overLift(map.lifts, out.x, out.z), false, 'a drop that fell in the shaft comes out of it too');
      }
    });
  }

  it('moves a drop out of the Vulcão lava to dry ground', () => {
    const { map, world, nav } = navOf('forja-vulcao');
    const at = { x: 0, y: 120, z: 0 };
    const spot = reachableDropSpot(nav, map, at);
    assert.ok(Math.hypot(spot.x - at.x, spot.z - at.z) < CTF_PICKUP_RADIUS_UNITS * 6);
    assert.ok(!world.hullOverlaps(spot.x, spot.y, spot.z, STAND_HEIGHT));
  });
});

describe('liftSafeDropSpot', () => {
  it('leaves every map without a shaft alone', () => {
    for (const { map, nav } of getMaps().filter((m) => m.lifts.length === 0).map((m) => navOf(m.id))) {
      assert.equal(liftSafeDropSpot(nav, map, { x: 0, y: 0, z: 0 }), undefined, map.id);
    }
  });

  for (const id of LIFT_MAPS) {
    it(`moves a drop out of every ${id} shaft, at every stop, and keeps its floor`, () => {
      const { map, world, nav } = navOf(id);
      for (const lift of map.lifts) {
        const x = (lift.minX + lift.maxX) / 2;
        const z = (lift.minZ + lift.maxZ) / 2;
        for (const stop of lift.stops) {
          const spot = liftSafeDropSpot(nav, map, { x, y: stop, z });
          assert.ok(spot, `stop ${stop}`);
          assert.equal(overLift(map.lifts, spot.x, spot.z), false, `stop ${stop}: clear of every footprint and its margin`);
          assert.equal(spot.y, stop, `stop ${stop}: on the same floor`);
          assert.ok(Math.hypot(spot.x - x, spot.z - z) < 200, `stop ${stop}: next to the doorway, not across the mall`);
          assert.ok(!world.hullOverlaps(spot.x, spot.y, spot.z, STAND_HEIGHT), `stop ${stop}: a player fits there`);
        }
      }
    });
  }

  it('moves a drop in the margin ring around a shaft, and leaves one just outside it where it is', () => {
    const { map, nav } = navOf('shopping');
    const lift = map.lifts[0];
    const x = (lift.minX + lift.maxX) / 2;
    const inRing = { x, y: 0, z: lift.minZ - LIFT_DROP_MARGIN_UNITS };
    const moved = liftSafeDropSpot(nav, map, inRing);
    assert.ok(moved);
    assert.equal(overLift(map.lifts, moved.x, moved.z), false);
    assert.equal(liftSafeDropSpot(nav, map, { x, y: 0, z: lift.minZ - LIFT_DROP_MARGIN_UNITS - 1 }), undefined);
  });

  for (const id of LIFT_MAPS) {
    it(`puts a drop from the ${id} cab on the stop at or below it, on every tick of the cycle`, () => {
      const { map, nav } = navOf(id);
      for (const lift of map.lifts) {
        const x = (lift.minX + lift.maxX) / 2;
        const z = (lift.minZ + lift.maxZ) / 2;
        const seen = new Set<string>();
        for (let tick = 0; tick < CAB_SWEEP_TICKS; tick++) {
          const cab = liftCab(lift, tick);
          seen.add(`${cab.y}:${cab.moving}`);
          const spot = liftSafeDropSpot(nav, map, { x, y: cab.y, z });
          assert.ok(spot, `tick ${tick}`);
          assert.equal(spot.y, stopBelow(lift, cab.y), `tick ${tick}, cab at ${cab.y.toFixed(2)} moving ${cab.moving}`);
        }
        assert.ok(lift.stops.every((stop) => seen.has(`${stop}:0`)), 'the sweep waits at every stop');
        assert.ok([...seen].some((s) => s.endsWith(':1')) && [...seen].some((s) => s.endsWith(':-1')), 'and travels both ways');
      }
    });
  }

  it('looks past the floor-reachable nodes rather than leave a drop in a shaft', () => {
    // A shaft on an island the floor cannot reach, so every node `walkableFromFloor` finds is a shaft node. The
    // answer has to come from the rest of the grid: leaving the caller with the shaft spot is the one wrong answer.
    const b = new MapBuilder();
    b.add(-400, -32, -400, 400, 0, 400, 'ground');
    b.lift(-56, 944, 56, 1056, [0, 192], []);
    const map: MapDef = {
      ...navOf('shopping').map,
      boxes: b.boxes,
      lifts: b.lifts,
      bounds: { minX: -512, maxX: 512, minZ: -512, maxZ: 1152 },
      flagBases: [{ x: 0, z: 1000 }, { x: 0, z: 0 }],
    };
    const nav = new NavGrid(new CollisionWorld(map), map);
    const start = nav.nearest(0, 0, 1000);
    assert.ok(start && nav.reachableFrom(start).every((n) => overLift(map.lifts, n.x, n.z)), 'the floor reaches only shaft nodes');
    const spot = liftSafeDropSpot(nav, map, { x: 0, y: 0, z: 1000 });
    assert.ok(spot, 'it answers with a spot instead of leaving the caller the shaft');
    assert.equal(overLift(map.lifts, spot.x, spot.z), false, `${spot.x},${spot.y},${spot.z} is clear of the shaft`);
  });
});
