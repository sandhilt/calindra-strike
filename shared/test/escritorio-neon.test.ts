import { MapBuilder } from '../src/maps/builder.ts';
import { soundPost } from '../src/maps/sound-post.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { buildEscritorio } from '../src/maps/escritorio.ts';
import { lightBand } from '../src/maps/light-band.ts';

const map = buildEscritorio();
const stripe = map.boxes.filter((box) => box.mat === 'glow');
const washes = map.props.filter((prop) => prop.kind === 'neonWash');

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

test('Escritório has no round halos, and one neon wash per baseboard facing into the room', () => {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  assert.deepEqual(map.lights.filter((light) => light.color === '#a5fa00'), []);
  assert.equal(washes.length, 4);
  const spans = washes.map((wash) => {
    assert.equal(wash.kind, 'neonWash');
    if (wash.kind !== 'neonWash') throw new Error('unreachable');
    assert.equal(wash.color, 0xa5fa00);
    // The wash faces the way a screen does: yaw 0 looks toward -z. It must face the middle of the room.
    const facing = [-Math.sin(wash.yaw), -Math.cos(wash.yaw)];
    assert.ok(facing[0] * -wash.x + facing[1] * -wash.z >= 0, `faces the wall at ${wash.x}, ${wash.z}`);
    return [Math.round(wash.x), Math.round(wash.z), wash.width];
  }).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  assert.deepEqual(spans, [
    [minX, 0, maxZ - minZ],
    [0, minZ, maxX - minX],
    [0, maxZ, maxX - minX],
    [maxX, 0, maxZ - minZ],
  ].sort((p, q) => p[0] - q[0] || p[1] - q[1]));
});

test('Escritório solid boxes, sound posts aside, match the layout before the neon change', () => {
  const posts = new MapBuilder();
  posts.mirrored(() => soundPost(posts, -672, 224, 'escritorio', 6));
  const added = new Set(posts.boxes.map((box) => JSON.stringify(box)));
  const solids = map.boxes.filter((box) => box.solid && !added.has(JSON.stringify(box)));
  // SHA-256 of the ordered solid boxes from ffad08d, including material and collision flags.
  assert.equal(
    createHash('sha256').update(JSON.stringify(solids)).digest('hex'),
    'df44bdd6fb377a41981be90bc86433af55fdd855794c133dcbb0ba91c6307423',
  );
});
