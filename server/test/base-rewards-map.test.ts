import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BOON_REACH_UNITS, CACHE_REACH_UNITS, CollisionWorld, getMaps, LOCKER_REACH_UNITS, PLAYER_RADIUS,
  REACTOR_ITEM_REACH_UNITS, REACTOR_REACH_UNITS, STAND_HEIGHT, atReactorPlace, insideBox, type Vec3,
} from '@calindra-strike/shared';
import { BASE_REWARDS } from '../../shared/src/maps/base/rewards.ts';
import { NavGrid } from '../src/nav.ts';

test('every reward has standing room in reach on a route inside the base', () => {
  const map = getMaps().find((candidate) => candidate.id === 'base');
  assert.ok(map?.terminal && map.rewards && map.hazards);
  const { rewards: places, hazards: { rooms } } = map;
  assert.equal(places, BASE_REWARDS);
  const world = new CollisionWorld(map);
  // The static nav world proves footing and routes when access doors and lifts are available.
  const nav = new NavGrid(world, map);
  const foot = nav.nearestOnFloor(map.terminal.x, map.terminal.y, map.terminal.z);
  assert.ok(foot);
  const seen = new Set([foot.id]);
  const reachable = [foot];
  for (const node of reachable) {
    for (const { to } of node.edges) {
      if (seen.has(to)) continue;
      seen.add(to);
      reachable.push(nav.nodes[to]);
    }
  }

  // Patients are scenery. Use the loot reach as a distance to stand beside their beds.
  const points: readonly (readonly [name: string, at: Vec3, reach: number, floor: number])[] = [
    ...places.lockers.map(({ at }, i) => [`locker ${i}`, at, LOCKER_REACH_UNITS, at.y] as const),
    ...places.caches.map(({ at, kind }) => [`cache ${kind}`, at, CACHE_REACH_UNITS, at.y] as const),
    ...places.nooks.map((at, i) => [`nook ${i}`, at, BOON_REACH_UNITS, at.y] as const),
    ...places.beds.map(({ at, ward }, i) => [`${ward} bed ${i}`, at, BOON_REACH_UNITS, 0] as const),
    ['core', places.core, REACTOR_REACH_UNITS, 0],
    ['tank', places.tank, REACTOR_REACH_UNITS, 0],
    ['boron', places.boron, REACTOR_ITEM_REACH_UNITS, 0],
    ['reagent', places.reagent, REACTOR_ITEM_REACH_UNITS, 0],
  ];
  const floorY = Math.min(...reachable.map((node) => node.y));
  const roofY = Math.max(...map.boxes.map((box) => box.max.y));
  for (const [name, at, reach, floor] of points) {
    assert.ok(at.x > map.bounds.minX && at.x < map.bounds.maxX && at.z > map.bounds.minZ && at.z < map.bounds.maxZ
      && at.y >= floorY && at.y <= roofY, `${name} is outside the base`);
    const onFloor = { ...at, y: floor };
    const near = reachable.find((node) => atReactorPlace(node, onFloor, reach)
      && !world.hullOverlaps(node.x, node.y, node.z, STAND_HEIGHT)
      && world.groundBelow(node.x, node.y, node.z, PLAYER_RADIUS) === node.y);
    assert.ok(near, `no standing route to ${name}`);
  }

  const { core } = places;
  for (const side of [-1, 1]) {
    for (const axis of ['x', 'z'] as const) {
      const across = axis === 'x' ? 'z' : 'x';
      const approach = reachable.some((node) => node.y === core.y && (node[axis] - core[axis]) * side > 0
        && Math.abs(node[across] - core[across]) < 72 && atReactorPlace(node, core, REACTOR_REACH_UNITS)
        && !world.hullOverlaps(node.x, node.y, node.z, STAND_HEIGHT));
      assert.ok(approach, 'standing USE route to reactor from ' + side + axis);
    }
  }

  const serum = places.caches.find((cache) => cache.kind === 'serum');
  assert.ok(serum);
  assert.ok(insideBox(rooms[4], serum.at));
  assert.ok(map.antidotes?.length);
  assert.ok(map.antidotes.every((cabinet) => insideBox(rooms[1], cabinet)));
  assert.ok(insideBox(rooms[places.reactorRoom], places.core));
  for (const at of [...places.nooks, places.boron, places.reagent]) {
    assert.equal(world.hullOverlaps(at.x, at.y, at.z, STAND_HEIGHT), false, `pickup overlaps at ${JSON.stringify(at)}`);
  }
});
