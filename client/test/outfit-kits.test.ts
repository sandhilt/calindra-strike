import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { OUTFITS } from '@calindra-strike/shared';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { type KitBox, FESTIVE_KITS } from '../src/game/render/festive-kits.ts';
import { NORDIC_OUTFIT_KITS } from '../src/game/render/outfit-kits-nordic.ts';
import { outfitKitFor, outfitParts, type OutfitKit } from '../src/game/render/outfit-kits.ts';

/** The visor on the front of the head, in head units. The soldier's trousers and boots, which no outfit may copy. */
/** The aiming middle of the visor. A strap or a patch may sit over its outer sides (the Odin patch), so only this part stays clear. */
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

const overlaps = (b: KitBox, r: Region): boolean =>
  b.x - b.w / 2 < r.maxX && b.x + b.w / 2 > r.minX && b.y - b.h / 2 < r.maxY && b.y + b.h / 2 > r.minY
  && b.z - b.d / 2 < r.maxZ && b.z + b.d / 2 > r.minZ;

const kits = (): OutfitKit[] => OUTFITS.flatMap((_, id) => {
  const kit = outfitKitFor(id);
  return kit ? [kit] : [];
});
const kitNamed = (key: string): OutfitKit => {
  const kit = kits().find((k) => k.key === key);
  assert.ok(kit, `${key} has a kit`);
  return kit;
};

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
  for (const key of ['honey-bear', 'frog', 'debug-duck', 'capybara']) {
    const feet = kitNamed(key).feet;
    assert.ok(feet.length > 0, `${key} has feet`);
    assert.ok(Math.max(...feet.map((b) => b.w)) > BOOT_WIDTH_UNITS + 2, `${key} feet are wider than the boots`);
  }
});

test('only the honey bear has a shirt of its own colour', () => {
  assert.equal(kitNamed('honey-bear').shirt?.color, '#d3202c');
  for (const key of ['frog', 'capybara', 'debug-duck', 'viking']) {
    assert.equal(kitNamed(key).shirt, null, `${key} has no shirt`);
  }
});

test('the chest keeps the player colour on both sides of its patch', () => {
  for (const key of ['frog', 'capybara', 'debug-duck']) {
    const kit = kitNamed(key);
    assert.ok(kit.body.length > 0, `${key} paints its chest in the player colour`);
    const reach = kit.body.map((b) => [b.x - b.w / 2, b.x + b.w / 2]).flat();
    assert.ok(Math.min(...reach) <= -8 && Math.max(...reach) >= 8, `${key} body colour runs past both sides of the chest`);
    const patch = kit.torso.filter((b) => b.z < -11);
    assert.ok(patch.length > 0, `${key} has a chest patch`);
    for (const b of patch) assert.ok(b.w <= 7, `${key} patch is narrow (${b.w} wide)`);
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
    const painted = [...kit.torso, ...kit.body, ...(kit.shirt?.boxes ?? [])];
    for (const b of painted) {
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
    for (const b of [...kit.torso, ...kit.body, ...(kit.shirt?.boxes ?? []), ...kit.feet]) {
      assert.ok(Math.abs(b.x) + b.w / 2 <= TORSO_HALF_WIDTH + SIDE_REACH_UNITS, `${kit.key} box sticks out past the sides`);
    }
  }
});

test('each part builds as one shared mesh with no coplanar visible faces', () => {
  for (const kit of kits()) {
    const geometry = outfitParts(kit, false);
    assert.equal(outfitParts(kit, false), geometry, 'built once and shared');
    const parts = [geometry.helmet, geometry.head, geometry.torso, geometry.playerTorso, geometry.shirt, geometry.feet].filter((p): p is THREE.BufferGeometry => p !== null);
    for (const part of parts) {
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
  assert.equal(nordic.length, Object.keys(NORDIC_OUTFIT_KITS).length, 'nine Nordic outfits beside the viking');
  const shapes = new Set<string>();
  for (const kit of kits()) shapes.add(JSON.stringify([kit.head, kit.torso, kit.feet]));
  assert.equal(shapes.size, kits().length, 'no two outfits share the same boxes');
});

test('the forge dwarf has a moustache, a beard in two ginger shades and two braids with iron rings', () => {
  const kit = kitNamed('forge-dwarf');
  const GINGER = 0xc8642a;
  const GINGER_LIGHT = 0xe39a4f;
  const IRON_RING = 0x8e979e;
  const colours = new Set(kit.head.map((b) => b.color));
  assert.ok(colours.has(GINGER) && colours.has(GINGER_LIGHT), 'the beard has two shades of ginger');
  const beard = kit.head.filter((b) => b.color === GINGER || b.color === GINGER_LIGHT);
  assert.ok(beard.every((b) => b.y + b.h / 2 <= VISOR.minY), 'the beard stays under the visor');
  const braids = kit.head.filter((b) => b.color === GINGER_LIGHT && b.y < -20);
  assert.equal(braids.length, 2, 'two braid tips');
  assert.ok(Math.abs(braids[0].x + braids[1].x) < 0.01, 'the braids mirror each other');
  const rings = kit.head.filter((b) => b.color === IRON_RING && b.y < -15);
  assert.equal(rings.length, 2, 'each braid has an iron ring');
  const widest = Math.max(...beard.map((b) => b.w));
  assert.ok(Math.min(...beard.filter((b) => b.y < -20).map((b) => b.w)) < widest / 2, 'the beard tapers to the braids');
});

test('the forge dwarf belt is as wide as the body, so the waist line is straight', () => {
  const kit = kitNamed('forge-dwarf');
  const belt = kit.torso.find((b) => b.y === 1.4 && b.h === 3.2);
  assert.ok(belt, 'the forge dwarf has a belt');
  assert.ok(belt.w <= TORSO_HALF_WIDTH * 2 + 0.6, `the belt (${belt.w} wide) does not stick out past the body`);
});

test('the browser wheel shows its blades in three colours round a white ring and a blue eye', () => {
  const front = kitNamed('browser-orb').head.filter((b) => b.z - b.d / 2 <= -10);
  const colorAt = (x: number, y: number) => front.find((b) => Math.abs(x - b.x) < b.w / 2 && Math.abs(y - b.y) < b.h / 2)?.color;
  // Seen from the front, +x is on the left.
  const [top, right, left] = [colorAt(0.1, 18.1), colorAt(-9.1, 5.1), colorAt(9.1, 5.1)];
  assert.equal(new Set([top, right, left, colorAt(0.1, 14.3), colorAt(0.1, 12.3)]).size, 5);
  assert.equal(colorAt(0.1, 8.1), undefined, 'the visor is the pupil');
});
