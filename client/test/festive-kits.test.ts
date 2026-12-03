import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import { FESTIVE_KITS, festiveGeometry, festiveKitFor } from '../src/game/render/festive-kits.ts';

/** The face: the visor on the front of the head, in the head frame (the box the avatar draws is 12 wide, y 5.5 to 10.5, at z -7.4). */
const VISOR = { minX: -6, maxX: 6, minY: 5.5, maxY: 10.5, frontZ: -7.4 };

test('every player and colleague gets the same kit on every screen, and the three kits all turn up', () => {
  assert.equal(festiveKitFor('Ana').id, festiveKitFor('Ana').id);
  const names = Array.from({ length: 60 }, (_, i) => `colega ${i}`);
  assert.deepEqual(new Set(names.map((n) => festiveKitFor(n).id)), new Set(FESTIVE_KITS.map((k) => k.id)));
});

test('a kit leaves the visor clear and builds as one coloured mesh', () => {
  for (const kit of FESTIVE_KITS) {
    for (const b of kit.boxes) {
      const covers = b.x - b.w / 2 < VISOR.maxX && b.x + b.w / 2 > VISOR.minX && b.y - b.h / 2 < VISOR.maxY && b.y + b.h / 2 > VISOR.minY
        && b.z - b.d / 2 < VISOR.frontZ - 1;
      assert.ok(!covers, `${kit.id} box at ${b.x}, ${b.y}, ${b.z} hides the visor`);
    }
    const geometry = festiveGeometry(kit);
    assert.equal(geometry, festiveGeometry(kit), 'built once and shared');
    assert.ok(geometry.getAttribute('color') && geometry.getAttribute('position').count > 0);
    assert.equal(geometry.index, null);
  }
});

test('only the Christmas map is festive', () => {
  assert.deepEqual(getMaps().filter((map) => map.festive).map((map) => map.id), ['shopping-natal']);
});
