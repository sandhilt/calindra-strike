import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, getMaps, STAND_HEIGHT } from '@calindra-strike/shared';
import { BASE_FURNITURE } from '../../shared/src/maps/base/furniture.ts';
import { BARRACKS_OPEN_FURNITURE } from '../../shared/src/maps/base/rooms.ts';

const map = getMaps().find((candidate) => candidate.id === 'base');
if (!map) throw new Error('the Base Militar map is registered');
const baseMap = map;

function hasSolid(min: readonly [number, number, number], max: readonly [number, number, number]): boolean {
  return baseMap.boxes.some((box) => box.solid
    && box.min.x === min[0] && box.min.y === min[1] && box.min.z === min[2]
    && box.max.x === max[0] && box.max.y === max[1] && box.max.z === max[2]);
}

test('Base Militar furniture and S2 equipment have matching collision solids', () => {
  for (const side of [1, -1] as const) {
    for (const [x, z, hx, hz, low, high] of [
      [-1335, -965, 22, 22, 0, 28],
      [-1691, -1240, 18, 10, 0, 15],
      [-1565, -1240, 18, 11, 0, 15],
      [-1752, -1012, 18, 10, 0, 15],
    ] as const) {
      const cx = x * side;
      const cz = z * side;
      assert.ok(hasSolid([cx - hx, low, cz - hz], [cx + hx, high, cz + hz]), `furniture at ${cx}, ${cz}`);
    }
    for (const x of [-1752, -1652]) {
      const cx = x * side;
      const cz = -944 * side;
      for (const [low, high] of [[22, 30], [68, 76]] as const) {
        assert.ok(hasSolid([cx - 32, low, cz - 45], [cx + 32, high, cz + 45]), `south bunk at ${cx}, ${cz}, ${low}`);
      }
    }
    for (const [x, z] of [[658, -182], [826, 168]] as const) {
      const cx = x * side;
      const cz = z * side;
      assert.ok(hasSolid([cx - 32, -420, cz - 22], [cx + 32, -300, cz + 22]), `vaporizer at ${cx}, ${cz}`);
    }
  }

  const tanks = baseMap.boxes.filter((box) => box.solid && box.min.y === -420 && box.max.y === -300
    && box.max.x - box.min.x <= 68 && box.max.x - box.min.x >= 52 && box.max.z - box.min.z === 68);
  assert.equal(tanks.length, 22, 'all nitrogen tanks are solid');
});

test('furniture, both barracks, the reactor and specimen tank have collision-only proxies', () => {
  function proxy(x: number, y: number, z: number, w: number, h: number, d: number): void {
    const matches = baseMap.boxes.filter((b) => b.solid && b.min.x === x - w && b.max.x === x + w
      && b.min.z === z - d && b.max.z === z + d && b.min.y === y && b.max.y === y + h);
    assert.deepEqual(matches.map((b) => b.visible), [false], JSON.stringify({ x, y, z }));
  }
  for (const { x, y, z, solid } of BASE_FURNITURE) if (solid) proxy(x, y, z, ...solid);
  for (const k of [-1, 1]) for (const { x, z, minY, maxY, halfX, halfZ } of BARRACKS_OPEN_FURNITURE) {
    proxy(x * k, minY, z * k, halfX, maxY - minY, halfZ);
  }
  for (const x of [1411.2, -1411.2]) {
    proxy(x, 0, 0, 72, 150, 84);
    const touching = baseMap.boxes.filter((b) => b.min.y < 150 && b.max.y > 0
      && b.min.x < x + 72 && b.max.x > x - 72 && b.min.z < 84 && b.max.z > -84);
    assert.equal(touching.length, 1, 'one vessel without overlapping props or duplicate solids');
  }
});

test('escape equipment blocks a standing hull with a collision-only footprint', () => {
  const escape = baseMap.rescue!;
  const world = new CollisionWorld(baseMap);
  for (const [items, hx, hz, height] of [
    [escape.codeRedPosts, 14, 14, 53],
    [[escape.satellite], 32, 28, 73],
    [escape.fuelTanks, 26, 44, 58],
  ] as const) {
    for (const { x, y, z } of items) {
      assert.ok(baseMap.boxes.some((box) => box.solid && !box.visible
        && box.min.x === x - hx && box.max.x === x + hx
        && box.min.z === z - hz && box.max.z === z + hz
        && box.min.y === y && box.max.y === y + height), `collision footprint at ${x}, ${y}, ${z}`);
      assert.ok(world.hullOverlaps(x, y + 0.1, z, STAND_HEIGHT));
    }
  }
});

test('S4 containment cage blocks the intact sides and rear and allows entry through the broken front', () => {
  const world = new CollisionWorld(baseMap);
  for (const [x, z] of [[-11, -92], [-92, 11], [92, -11]]) {
    assert.ok(world.hullOverlaps(x, -859.9, z, STAND_HEIGHT), `intact cage wall at ${x}, ${z}`);
  }
  for (let z = 120; z >= 0; z -= 4) {
    assert.ok(!world.hullOverlaps(Math.tan(0.12) * z, -859.9, z, STAND_HEIGHT), `front approach at z=${z}`);
  }
});

test('every fuse cabinet can be reached on the floor where its model hangs', () => {
  const cabinets = BASE_FURNITURE.filter((place) => place.kind === 'fuseBox');
  const breakers = baseMap.hazards!.breakers;
  assert.equal(cabinets.length, breakers.length);
  for (const [i, { at }] of breakers.entries()) {
    const cabinet = cabinets[i];
    assert.equal(at.y, cabinet.y - 56, `floor of cabinet ${i}`);
    assert.ok(Math.hypot(at.x - cabinet.x, at.z - cabinet.z) < 20, `reach of cabinet ${i}`);
  }
});
