import { soundPost } from '../src/maps/sound-post.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { coplanarOverlaps } from '../src/maps/coplanar.ts';
import { MapBuilder } from '../src/maps/builder.ts';
import { forgeYard } from '../src/maps/forja-forge.ts';
import { buildForja } from '../src/maps/forja.ts';

const map = buildForja();
const { minX, maxX, minZ, maxZ } = map.bounds;
const stripes = map.boxes.filter(({ mat, min, max }) =>
  mat === 'glow' && (min.x === minX || max.x === maxX || min.z === minZ || max.z === maxZ));
const washes = map.props.filter((prop) => prop.kind === 'neonWash');

test('Forja has four shoot-through lime baseboards that tile the perimeter', () => {
  assert.deepEqual(stripes.map(({ min, max }) => [min.x, min.z, max.x, max.z]), [
    [minX, minZ, maxX - 3, minZ + 3],
    [maxX - 3, minZ, maxX, maxZ - 3],
    [minX + 3, maxZ - 3, maxX, maxZ],
    [minX, minZ + 3, minX + 3, maxZ],
  ]);
  for (const box of stripes) {
    assert.equal(box.tint, 0xa5fa00);
    assert.equal(box.min.y, 0);
    assert.equal(box.max.y, 6);
    assert.ok(box.visible && !box.solid && box.shootThrough);
  }
  assert.deepEqual(coplanarOverlaps(map.boxes).filter(({ boxes }) =>
    boxes.some((box) => stripes.includes(box))), []);
});

test('Forja has one inward-facing neon wash per baseboard and no lime halos', () => {
  assert.deepEqual(map.lights.filter(({ color }) => color.toLowerCase() === '#a5fa00'), []);
  assert.deepEqual(washes.map(({ x, y, z, width, color }) => [x, y, z, width, color]), [
    [0, 0, minZ, maxX - minX - 3, 0xa5fa00],
    [maxX, 0, 0, maxZ - minZ - 3, 0xa5fa00],
    [0, 0, maxZ, maxX - minX - 3, 0xa5fa00],
    [minX, 0, 0, maxZ - minZ - 3, 0xa5fa00],
  ]);
  for (const { x, z, yaw } of washes) {
    // A screen at yaw 0 faces -z. Each wash points straight toward the centre.
    const inward = (x * Math.sin(yaw) + z * Math.cos(yaw)) / Math.hypot(x, z);
    assert.ok(Math.abs(inward - 1) < 1e-10, `wrong facing at ${x}, ${z}`);
  }
});

test('Forja solid boxes, the forge furniture and sound posts aside, match the layout before the neon change', () => {
  const furniture = new MapBuilder();
  furniture.rotated(() => forgeYard(furniture));
  furniture.rotated(() => soundPost(furniture, -96, -816, 'forja', 8));
  const furnished = new Set(furniture.boxes.map((box) => JSON.stringify(box)));
  const solids = map.boxes.filter((box) => box.solid && !furnished.has(JSON.stringify(box)));
  // SHA-256 of the ordered solid boxes from 67f5632, including material and collision flags.
  assert.equal(
    createHash('sha256').update(JSON.stringify(solids)).digest('hex'),
    'c2ebac3f64cdb48c05fab3d6e39644cada57bfc4499953a51ce00698c6a7ffa9',
  );
});
