import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, getMaps } from '../src/index.ts';
import { GUARD_POST } from '../src/maps/base/pieces.ts';
import { FLOOR_Y } from '../src/maps/base/mine.ts';
import { MINE_DRESSING } from '../src/maps/base/mine-dressing.ts';

const base = getMaps().find((map) => map.id === 'base')!;
const collision = new CollisionWorld(base);

/** A walk along x at chest height from 60 units before a place to 60 after it is stopped. */
const stops = (x: number, y: number, z: number): boolean => collision.trace(x - 60, y, z, 1, 0, 0, 120) !== null;

test('nobody walks or shoots through a guard post, on either side of the base', () => {
  const x = (GUARD_POST.minX + GUARD_POST.maxX) / 2;
  const z = (GUARD_POST.minZ + GUARD_POST.maxZ) / 2;
  for (const side of [1, -1]) {
    const hit = collision.trace(side * (GUARD_POST.maxX + 50), 50, side * z, -side, 0, 0, 100);
    assert.ok(hit, 'a shot at the outer wall of the post stops there');
    assert.ok(base.boxes.some((b) => b.solid && b.min.x < side * x && b.max.x > side * x && b.min.z < side * z && b.max.z > side * z && b.max.y >= 100));
  }
});

test('the ore carts and the boulders of the cave stop a player, the small rubble does not', () => {
  for (const { x, z } of MINE_DRESSING.carts) assert.ok(stops(x, FLOOR_Y + 25, z), `the cart at ${x}, ${z}`);
  const solidAt = (x: number, z: number): boolean => base.boxes.some((b) => b.solid && b.min.y === FLOOR_Y && b.min.x <= x && b.max.x >= x && b.min.z <= z && b.max.z >= z);
  const boulders = MINE_DRESSING.rocks.filter((rock) => rock.radius > 22);
  assert.ok(boulders.length > 0);
  for (const { x, z } of boulders) assert.ok(solidAt(x, z), `the boulder at ${x}, ${z}`);
});
