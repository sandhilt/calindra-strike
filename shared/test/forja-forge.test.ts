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

  it('keeps the yard lane south of the warehouse open, with the furnace and the anvil against the wall', () => {
    const solids = quadrant().filter((box) => box.solid);
    // The warehouse's south wall faces the yard at z -768 and the container's north face is at z -560. The lane between
    // them is the way across the quadrant, so nothing stands in its middle: only the wall's own band (the nearest 64
    // units of it) is furnished.
    const laneMiddle = { x1: 704, x2: 1290, z1: -704, z2: -560 };
    const blocking = solids.filter((box) => box.min.x < laneMiddle.x2 && box.max.x > laneMiddle.x1 && box.min.z < laneMiddle.z2 && box.max.z > laneMiddle.z1);
    assert.deepEqual(blocking.map((box) => box.mat), []);
  });

  it('keeps the corridor along the warehouse\'s east wall open', () => {
    const solids = quadrant().filter((box) => box.solid);
    // From the warehouse's east face (x 1216) to the concrete wall's start (x 1290) is the busiest way north to south.
    const corridor = { x1: 1216, x2: 1290, z1: -1536, z2: -300 };
    const blocking = solids.filter((box) => box.min.x < corridor.x2 && box.max.x > corridor.x1 && box.min.z < corridor.z2 && box.max.z > corridor.z1);
    assert.deepEqual(blocking.map((box) => box.mat), []);
  });

  it('adds no coplanar faces of different finishes', () => {
    const faults = coplanarOverlaps(map.boxes).filter(({ boxes }) => boxes.some((box) => forge.has(key(box))));
    assert.deepEqual(faults, []);
  });

  it('burns in every furnace mouth: two flames standing on the glowing coal bed, outside every solid, with a crackle by them', () => {
    const flames = map.props.filter((prop) => prop.kind === 'flame');
    const crackles = map.props.filter((prop) => prop.kind === 'cook');
    assert.equal(flames.length, 8, 'two per quadrant');
    assert.equal(crackles.length, 4, 'one per quadrant');
    const panels = map.boxes.filter((box) => box.mat === 'lamp' && !box.solid && box.min.y === 14.5 && box.max.y === 19.5);
    const solids = map.boxes.filter((box) => box.solid);
    for (const flame of flames) {
      assert.ok(panels.some((p) => flame.x >= p.min.x - 1 && flame.x <= p.max.x + 1 && flame.z >= p.min.z - 1 && flame.z <= p.max.z + 1 && flame.y >= p.min.y && flame.y <= p.max.y), `a flame at ${flame.x},${flame.z} does not stand on a coal bed`);
      assert.equal(solids.find((s) => flame.x > s.min.x && flame.x < s.max.x && flame.z > s.min.z && flame.z < s.max.z && flame.y > s.min.y && flame.y < s.max.y), undefined, 'a flame buried in a solid');
    }
    for (const crackle of crackles) {
      assert.ok(flames.some((f) => Math.hypot(f.x - crackle.x, f.z - crackle.z) < 12), 'a crackle with no fire beside it');
    }
  });

  it('sends soot up from every chimney and smokestack, from the top of the solid it stands on', () => {
    const smokes = map.props.filter((prop) => prop.kind === 'chimneySmoke');
    assert.equal(smokes.length, 8, 'a chimney and a smokestack per quadrant');
    const solids = map.boxes.filter((box) => box.solid);
    for (const smoke of smokes) {
      const under = solids.find((s) => Math.abs(s.max.y - smoke.y) < 1e-9 && smoke.x >= s.min.x && smoke.x <= s.max.x && smoke.z >= s.min.z && smoke.z <= s.max.z);
      assert.ok(under, `soot at ${smoke.x},${smoke.z} has no chimney under it`);
      assert.ok(smoke.radius * 2 < under.max.x - under.min.x, 'the column starts narrower than its chimney');
    }
  });

  it('marks the smokestacks, not the furnace chimneys, for the eruption\'s dense soot', () => {
    const smokes = map.props.filter((prop) => prop.kind === 'chimneySmoke');
    const stacks = smokes.filter((prop) => prop.kind === 'chimneySmoke' && prop.stack === true);
    assert.equal(stacks.length, 4, 'one smokestack per quadrant');
    assert.equal(smokes.length - stacks.length, 4, 'one furnace chimney per quadrant, unmarked');
    for (const stack of stacks) assert.equal(stack.y, 156, 'the smokestack\'s top is 144 + its 12 unit cap');
  });

  it('is in Forja: Vulcão too, because the variant builds on the base map', () => {
    const variant = buildForjaVulcao();
    const keys = new Set(variant.boxes.map(key));
    assert.ok([...forge].every((k) => keys.has(k)));
  });
});
