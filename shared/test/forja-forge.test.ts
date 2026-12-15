import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MapBuilder } from '../src/maps/builder.ts';
import { forgeYard } from '../src/maps/forja-forge.ts';
import { buildForja } from '../src/maps/forja.ts';
import { buildForjaVulcao } from '../src/maps/forja-vulcao.ts';
import { coplanarOverlaps } from '../src/maps/coplanar.ts';
import type { Box } from '../src/maps/types.ts';

const key = (box: Box): string => JSON.stringify(box);
/** The tallest piece is the smokestack with its cap; a glider that lands on one must be able to drop off it. */
const MAX_FORGE_HEIGHT_UNITS = 160;
const PLANT_CLEARANCE_UNITS = 32;

/** One quadrant's furniture, in the quadrant's own frame. */
function quadrant(): Box[] {
  const b = new MapBuilder();
  forgeYard(b);
  return b.boxes;
}

const map = buildForja();
const forge = new Set<string>();
{
  const b = new MapBuilder();
  b.rotated(() => forgeYard(b));
  for (const box of b.boxes) forge.add(key(box));
}
const forgeBoxes = map.boxes.filter((box) => forge.has(key(box)));
const others = map.boxes.filter((box) => !forge.has(key(box)));

const overlaps = (a: Box, b: Box): boolean =>
  a.min.x < b.max.x && a.max.x > b.min.x && a.min.y < b.max.y && a.max.y > b.min.y && a.min.z < b.max.z && a.max.z > b.min.z;

describe('the forge furniture of Forja', () => {
  it('stands in every quadrant, four copies of the same set', () => {
    const one = quadrant().length;
    assert.ok(one >= 20, `only ${one} boxes in a quadrant`);
    assert.equal(forgeBoxes.length, one * 4);
    // A landmark repeated in the four quadrants gets its corner appended to the name.
    assert.equal(map.features.filter((f) => f.kind === 'landmark' && f.name.startsWith('Fornalha')).length, 4);
  });

  it('keeps the solid pieces low enough to drop off, and every piece inside the walls', () => {
    const { minX, maxX, minZ, maxZ } = map.bounds;
    for (const box of forgeBoxes) {
      assert.ok(box.max.y <= MAX_FORGE_HEIGHT_UNITS, `a ${box.mat} piece is ${box.max.y} tall`);
      assert.ok(box.min.x >= minX && box.max.x <= maxX && box.min.z >= minZ && box.max.z <= maxZ);
    }
  });

  it('does not overlap any other box of the map, solid or decoration', () => {
    for (const box of forgeBoxes) {
      const hit = others.find((other) => overlaps(box, other));
      assert.equal(hit, undefined, `a ${box.mat} piece at ${box.min.x},${box.min.z} overlaps a ${hit?.mat}`);
    }
  });

  it('keeps clear of every plant disc, both teams', () => {
    for (const site of map.defuseSites?.flat() ?? []) {
      for (const box of forgeBoxes.filter((b) => b.solid)) {
        const dx = Math.max(box.min.x - site.x, 0, site.x - box.max.x);
        const dz = Math.max(box.min.z - site.z, 0, site.z - box.max.z);
        assert.ok(Math.hypot(dx, dz) >= site.radius + PLANT_CLEARANCE_UNITS, `a ${box.mat} piece reaches site ${site.label}`);
      }
    }
  });

  it('leaves the warehouse doorways open', () => {
    const solids = quadrant().filter((box) => box.solid);
    // The south door (x 880 to 976) and the west door (z -1072 to -976), with a walkway's depth in front of each.
    const south = { x1: 860, x2: 996, z1: -800, z2: -700 };
    const west = { x1: 640, x2: 740, z1: -1092, z2: -956 };
    for (const door of [south, west]) {
      const blocking = solids.filter((box) => box.min.x < door.x2 && box.max.x > door.x1 && box.min.z < door.z2 && box.max.z > door.z1);
      assert.deepEqual(blocking.map((box) => box.mat), []);
    }
  });

  it('adds no coplanar faces of different finishes', () => {
    const faults = coplanarOverlaps(map.boxes).filter(({ boxes }) => boxes.some((box) => forge.has(key(box))));
    assert.deepEqual(faults, []);
  });

  it('is in Forja: Vulcão too, because the variant builds on the base map', () => {
    const variant = buildForjaVulcao();
    const keys = new Set(variant.boxes.map(key));
    assert.ok([...forge].every((k) => keys.has(k)));
  });
});
