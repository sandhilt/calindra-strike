import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { buildEscritorio } from '../src/maps/escritorio.ts';
import { lightBand } from '../src/maps/light-band.ts';

const map = buildEscritorio();
const stripe = map.boxes.filter((box) => box.mat === 'glow');
const halos = map.lights.filter((light) => light.color === '#a5fa00');

test('Escritório has one green, shoot-through neon baseboard per perimeter wall', () => {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  assert.deepEqual(stripe.map(({ min, max }) => [min.x, min.z, max.x, max.z]), [
    [minX, minZ, maxX, minZ + 3],
    [minX, minZ, minX + 3, maxZ],
    [minX, maxZ - 3, maxX, maxZ],
    [maxX - 3, minZ, maxX, maxZ],
  ]);
  for (const box of stripe) {
    assert.equal(box.tint, 0xa5fa00);
    assert.equal(box.min.y, 0);
    assert.equal(box.max.y, 6);
    assert.ok(box.visible && !box.solid && box.shootThrough);
  }
});

test('Escritório neon halos sit over each baseboard inside the perimeter', () => {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  assert.equal(halos.length, 12);
  const lit = new Set();
  for (const light of halos) {
    assert.ok(light.x > minX && light.x < maxX && light.z > minZ && light.z < maxZ);
    const strip = stripe.find((box) =>
      light.x >= box.min.x && light.x <= box.max.x &&
      light.z >= box.min.z && light.z <= box.max.z &&
      light.y === box.max.y + 1,
    );
    assert.ok(strip);
    lit.add(strip);
    assert.equal(lightBand(map.boxes, light).floor, 0);
  }
  assert.equal(lit.size, stripe.length);
});

test('Escritório solid boxes match the layout before the neon change', () => {
  const solids = map.boxes.filter((box) => box.solid);
  // SHA-256 of the ordered solid boxes from ffad08d, including material and collision flags.
  assert.equal(
    createHash('sha256').update(JSON.stringify(solids)).digest('hex'),
    'df44bdd6fb377a41981be90bc86433af55fdd855794c133dcbb0ba91c6307423',
  );
});
