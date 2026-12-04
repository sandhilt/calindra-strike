import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CTF_PICKUP_RADIUS_UNITS, CollisionWorld, PLAYER_RADIUS, STAND_HEIGHT, getMaps, type MapDef } from '@calindra-strike/shared';
import { reachableDropSpot } from '../src/carrapeta-drop.ts';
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

  for (const map of getMaps()) {
    it(`never moves a drop that already lies on ground a walker can reach on ${map.id}`, () => {
      const { world, nav } = navOf(map.id);
      const base = map.flagBases[0];
      const start = nav.nearest(base.x, 0, base.z);
      assert.ok(start);
      const walkable = nav.reachableFrom(start);
      for (const node of walkable.filter((_, i) => i % 40 === 0)) {
        const at = drop(world, node.x, node.y + 1, node.z);
        assert.deepEqual(reachableDropSpot(nav, map, at), at, `node ${node.x},${node.y},${node.z}`);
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
