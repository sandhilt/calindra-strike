import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { OUTFITS } from '@calindra-strike/shared';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { FESTIVE_KITS, festiveKitFor } from '../src/game/render/festive-kits.ts';
import { outfitGeometry, outfitKitFor, type OutfitKit } from '../src/game/render/outfit-kits.ts';

/** The same face as festive-kits.test.ts: the visor on the front of the head, in head units. */
const VISOR = { minX: -6, maxX: 6, minY: 5.5, maxY: 10.5, frontZ: -7.4 };

/** The top of the tallest festive kit above the head origin (the Santa hat), and the widest reach past the torso sides a kit may take. */
const FESTIVE_TOP_UNITS = Math.max(...FESTIVE_KITS.flatMap((k) => k.boxes.map((b) => b.y + b.h / 2)));
const TORSO_HALF_WIDTH = 12;
const SIDE_REACH_UNITS = 4;

interface Region { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }

/** Where the body colour must stay visible: head sides, torso sides, shoulder pads and the arms in front of the chest, and the back. */
const HEAD_KEEP_CLEAR: readonly Region[] = [
  { minX: 6.2, maxX: 8, minY: 3, maxY: 10.5, minZ: -5, maxZ: 5 },
];
const TORSO_KEEP_CLEAR: readonly Region[] = [
  { minX: 9, maxX: 13, minY: 4, maxY: 24, minZ: -6, maxZ: 6 },
  { minX: 10, maxX: 18, minY: 17, maxY: 26, minZ: -4, maxZ: 4 },
  { minX: 3.5, maxX: 14, minY: 15.5, maxY: 22.5, minZ: -15, maxZ: 1 },
  { minX: -14, maxX: -3.5, minY: 15.5, maxY: 22.5, minZ: -15, maxZ: 1 },
  { minX: 9, maxX: 11, minY: 6, maxY: 22, minZ: 6, maxZ: 8 },
];

const overlaps = (b: { x: number; y: number; z: number; w: number; h: number; d: number }, r: Region): boolean =>
  b.x - b.w / 2 < r.maxX && b.x + b.w / 2 > r.minX && b.y - b.h / 2 < r.maxY && b.y + b.h / 2 > r.minY
  && b.z - b.d / 2 < r.maxZ && b.z + b.d / 2 > r.minZ;

const allKeys = OUTFITS.map((o) => o.key);
const kits = (): OutfitKit[] => OUTFITS.flatMap((o, id) => {
  const kit = outfitKitFor(id);
  return kit ? [kit] : [];
});

test('every outfit has a kit and the plain soldier has none', () => {
  assert.equal(outfitKitFor(0), null, 'none has no kit');
  for (const [id, o] of OUTFITS.entries()) {
    if (o.key === 'none') continue;
    const kit = outfitKitFor(id);
    assert.ok(kit, `${o.key} has a kit`);
    assert.equal(kit.key, o.key);
    assert.ok(kit.head.length > 0 && kit.torso.length > 0, `${o.key} has head and torso boxes`);
  }
  assert.equal(outfitKitFor(allKeys.length), null, 'an id past the table has no kit');
});

test('the visor stays clear in every outfit', () => {
  for (const kit of kits()) {
    for (const b of kit.head) {
      const covers = b.x - b.w / 2 < VISOR.maxX && b.x + b.w / 2 > VISOR.minX && b.y - b.h / 2 < VISOR.maxY && b.y + b.h / 2 > VISOR.minY
        && b.z - b.d / 2 < VISOR.frontZ - 1;
      assert.ok(!covers, `${kit.key} box at ${b.x}, ${b.y}, ${b.z} hides the visor`);
    }
  }
});

test('the body colour stays visible on the head sides, torso sides, pads, arms and back', () => {
  for (const kit of kits()) {
    for (const b of kit.head) {
      for (const r of HEAD_KEEP_CLEAR) assert.ok(!overlaps(b, r), `${kit.key} head box at ${b.x}, ${b.y}, ${b.z} covers the body colour`);
    }
    for (const b of kit.torso) {
      for (const r of TORSO_KEEP_CLEAR) assert.ok(!overlaps(b, r), `${kit.key} torso box at ${b.x}, ${b.y}, ${b.z} covers the body colour`);
    }
  }
});

test('no outfit is taller above the head or wider past the torso than the limits allow', () => {
  for (const kit of kits()) {
    for (const b of kit.head) {
      assert.ok(b.y + b.h / 2 <= FESTIVE_TOP_UNITS, `${kit.key} head box reaches ${b.y + b.h / 2} above the head`);
      assert.ok(Math.abs(b.x) + b.w / 2 <= TORSO_HALF_WIDTH + SIDE_REACH_UNITS, `${kit.key} head box is too wide`);
    }
    for (const b of kit.torso) {
      assert.ok(Math.abs(b.x) + b.w / 2 <= TORSO_HALF_WIDTH + SIDE_REACH_UNITS, `${kit.key} torso box sticks out ${Math.abs(b.x) + b.w / 2 - TORSO_HALF_WIDTH} past the sides`);
    }
  }
});

test('each part builds as one shared, vertex-coloured mesh with no coplanar visible faces', () => {
  for (const kit of kits()) {
    const geometry = outfitGeometry(kit);
    assert.equal(outfitGeometry(kit), geometry, 'built once and shared');
    for (const part of [geometry.head, geometry.torso]) {
      assert.ok(part.getAttribute('color'), `${kit.key} has vertex colours`);
      assert.ok(part.getAttribute('position').count > 0);
      assert.equal(part.index, null);
      const group = new THREE.Group();
      group.add(new THREE.Mesh(part, new THREE.MeshStandardMaterial({ vertexColors: true })));
      group.updateMatrixWorld(true);
      assert.deepEqual(coplanarFaces(group), [], `${kit.key} has coplanar faces`);
    }
  }
});
