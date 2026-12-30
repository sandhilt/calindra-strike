import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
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
  proxy(1411.2, 0, 0, 100, 150, 100);
  proxy(-1411.2, 0, 120, 36, 150, 36);
});
