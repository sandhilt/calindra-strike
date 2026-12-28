import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { OUTFITS } from '@calindra-strike/shared';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { FESTIVE_KITS } from '../src/game/render/festive-kits.ts';
import { NORDIC_OUTFIT_KITS } from '../src/game/render/outfit-kits-nordic.ts';
import { outfitGeometry, outfitKitFor, type OutfitKit } from '../src/game/render/outfit-kits.ts';

/**
 * The aiming part of the visor on the front of the head, in head units: the middle, which no outfit may cover. A strap or a
 * patch may sit over the outer sides of the visor (the Odin patch), so only this part is kept clear. The soldier's trousers and boots, which no outfit may copy.
 */
const VISOR = { minX: -3, maxX: 3, minY: 5.5, maxY: 10.5, frontZ: -7.4 };
const SOLDIER_PANTS = '#30302e';
const SOLDIER_BOOTS = '#151515';
/** The top of the tallest festive kit above the head origin, and the reach a kit may take past the torso sides (units). */
const FESTIVE_TOP_UNITS = Math.max(...FESTIVE_KITS.flatMap((k) => k.boxes.map((b) => b.y + b.h / 2)));
const TORSO_HALF_WIDTH = 12;
const SIDE_REACH_UNITS = 4;
/** A plain boot is 10 units wide, so a kit's feet must be wider than that to read as feet. */
const BOOT_WIDTH_UNITS = 10;

interface Region { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
interface Box { x: number; y: number; z: number; w: number; h: number; d: number }

/**
 * Where the player colour must stay visible on the torso: the torso sides, the shoulder pads, the arms in front of the chest
 * (mirrored to both sides) and part of the back. The head is the costume and carries no such rule.
 */
const TORSO_KEEP_CLEAR: readonly Region[] = [
  { minX: 9, maxX: 13, minY: 4, maxY: 24, minZ: -6, maxZ: 6 },
  { minX: 10, maxX: 18, minY: 17, maxY: 26, minZ: -4, maxZ: 4 },
  { minX: 3.5, maxX: 14, minY: 15.5, maxY: 22.5, minZ: -15, maxZ: 1 },
  { minX: -14, maxX: -3.5, minY: 15.5, maxY: 22.5, minZ: -15, maxZ: 1 },
  { minX: 9, maxX: 11, minY: 6, maxY: 22, minZ: 6, maxZ: 8 },
];

const overlaps = (b: Box, r: Region): boolean =>
  b.x - b.w / 2 < r.maxX && b.x + b.w / 2 > r.minX && b.y - b.h / 2 < r.maxY && b.y + b.h / 2 > r.minY
  && b.z - b.d / 2 < r.maxZ && b.z + b.d / 2 > r.minZ;

const kits = (): OutfitKit[] => OUTFITS.flatMap((_, id) => {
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
  assert.equal(outfitKitFor(OUTFITS.length), null, 'an id past the table has no kit');
});

test('the head is the costume: every outfit colours its helmet', () => {
  for (const kit of kits()) assert.match(kit.helmet, /^#[0-9a-f]{6}$/i, `${kit.key} has a helmet colour`);
});

test('the trousers and boots of every outfit differ from the soldier\'s', () => {
  for (const kit of kits()) {
    assert.notEqual(kit.pants, SOLDIER_PANTS, `${kit.key} trousers`);
    assert.notEqual(kit.boots, SOLDIER_BOOTS, `${kit.key} boots`);
  }
});

test('feet that are drawn on are wider than the boots', () => {
  const byKey = new Map(kits().map((k) => [k.key, k]));
  for (const key of ['honey-bear', 'frog', 'debug-duck'] as const) {
    const feet = byKey.get(key)?.feet ?? [];
    assert.ok(feet.length > 0, `${key} has feet`);
    assert.ok(Math.max(...feet.map((b) => b.w)) > BOOT_WIDTH_UNITS + 2, `${key} feet are wider than the boots`);
  }
});

test('the visor\'s aiming part stays clear in every outfit', () => {
  for (const kit of kits()) {
    for (const b of kit.head) {
      const covers = b.x - b.w / 2 < VISOR.maxX && b.x + b.w / 2 > VISOR.minX && b.y - b.h / 2 < VISOR.maxY && b.y + b.h / 2 > VISOR.minY
        && b.z - b.d / 2 < VISOR.frontZ - 1;
      assert.ok(!covers, `${kit.key} box at ${b.x}, ${b.y}, ${b.z} hides the visor`);
    }
  }
});

test('the torso keeps the player colour on its sides, shoulder pads, arms and back', () => {
  for (const kit of kits()) {
    for (const b of kit.torso) {
      for (const r of TORSO_KEEP_CLEAR) assert.ok(!overlaps(b, r), `${kit.key} torso box at ${b.x}, ${b.y}, ${b.z} covers the player colour`);
    }
  }
});

test('no outfit is taller above the head or wider past the torso than the limits allow', () => {
  for (const kit of kits()) {
    for (const b of kit.head) {
      assert.ok(b.y + b.h / 2 <= FESTIVE_TOP_UNITS, `${kit.key} head box reaches ${b.y + b.h / 2} above the head`);
      assert.ok(Math.abs(b.x) + b.w / 2 <= TORSO_HALF_WIDTH + SIDE_REACH_UNITS, `${kit.key} head box is too wide`);
    }
    for (const b of [...kit.torso, ...kit.feet]) {
      assert.ok(Math.abs(b.x) + b.w / 2 <= TORSO_HALF_WIDTH + SIDE_REACH_UNITS, `${kit.key} box sticks out past the sides`);
    }
  }
});

test('each part builds as one shared, vertex-coloured mesh with no coplanar visible faces', () => {
  for (const kit of kits()) {
    const geometry = outfitGeometry(kit);
    assert.equal(outfitGeometry(kit), geometry, 'built once and shared');
    const parts = [geometry.head, geometry.torso, geometry.feet].filter((p): p is THREE.BufferGeometry => p !== null);
    for (const part of parts) {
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

test('the Christmas outfits wear the festive boxes of their kit, not a copy', () => {
  for (const id of ['santa', 'elf', 'reindeer'] as const) {
    const festive = FESTIVE_KITS.find((k) => k.id === id);
    assert.ok(festive, `${id} has a festive kit`);
    assert.equal(outfitKitFor(OUTFITS.findIndex((o) => o.key === id))?.head, festive.boxes, `${id} shares the festive boxes`);
  }
});

test('the Nordic outfits are in the table and each has its own boxes', () => {
  const nordic = OUTFITS.filter((o) => o.group === 'nordic' && o.key !== 'viking');
  assert.equal(nordic.length, Object.keys(NORDIC_OUTFIT_KITS).length, 'six Nordic outfits beside the viking');
  const shapes = new Set<string>();
  for (const kit of kits()) shapes.add(JSON.stringify([kit.head, kit.torso, kit.feet]));
  assert.equal(shapes.size, kits().length, 'no two outfits share the same boxes');
});
