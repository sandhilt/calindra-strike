import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MapBuilder } from '../src/maps/builder.ts';
import { lavaDrains, type LavaDrain } from '../src/maps/lava-drains.ts';
import { buildForja } from '../src/maps/forja.ts';
import { allBombSites } from '../src/defuse.ts';
import { buildForjaVulcao } from '../src/maps/forja-vulcao.ts';
import type { Box, MapDef } from '../src/maps/types.ts';

const variant = buildForjaVulcao();
const drains = lavaDrains(variant);

/** Footprint of a grate or box as [minX, maxX, minZ, maxZ]. */
type Rect = [number, number, number, number];
const rect = (d: LavaDrain): Rect => [d.x - d.width / 2, d.x + d.width / 2, d.z - d.depth / 2, d.z + d.depth / 2];
const boxRect = (box: Box): Rect => [box.min.x, box.max.x, box.min.z, box.max.z];

function overlaps(a: Rect, b: Rect): boolean {
  return a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];
}

describe('lava grates (look only)', () => {
  it('returns the props of the kind, in order, and none on maps without them', () => {
    assert.equal(drains.length, 8);
    assert.deepEqual(lavaDrains(buildForja()), []);
    const fake = { props: [{ kind: 'lavaDrain', x: 0, y: 0, z: 0, width: 1, depth: 1 }] } as unknown as Pick<MapDef, 'props'>;
    assert.equal(lavaDrains(fake).length, 1);
  });

  it('turns width and depth with the block: a quarter turn swaps them', () => {
    const b = new MapBuilder();
    b.rotated(() => b.prop({ kind: 'lavaDrain', x: 0, y: 0, z: -100, width: 160, depth: 56 }));
    const turned = lavaDrains({ props: b.props });
    assert.deepEqual(turned.map((d) => [d.width, d.depth]), [[160, 56], [56, 160], [160, 56], [56, 160]]);
    for (const d of turned) assert.equal(Math.hypot(d.x, d.z), 100);
  });

  it('lies flat on the floor, with no box under it but the ground', () => {
    for (const d of drains) {
      assert.equal(d.y, 0);
      const under = variant.boxes.filter((box) => box.mat !== 'ground' && box.max.y > 0 && overlaps(boxRect(box), rect(d)));
      assert.deepEqual(under.map((box) => box.mat), [], `grate at ${d.x},${d.z} is under a box`);
    }
  });

  it('is clear of the defuse sites, the flag bases and the delivery points', () => {
    for (const d of drains) {
      const [x1, x2, z1, z2] = rect(d);
      const near = (x: number, z: number, r: number) => x > x1 - r && x < x2 + r && z > z1 - r && z < z2 + r;
      for (const site of allBombSites(variant, [{ x: 0, y: 0, z: -1400 }, { x: 0, y: 0, z: 1400 }])) assert.equal(near(site.x, site.z, site.radius), false, `grate near site ${site.label}`);
      for (const base of variant.flagBases) assert.equal(near(base.x, base.z, 48), false, 'grate near a flag base');
      for (const spot of variant.deliveries) assert.equal(near(spot.x, spot.z, 48), false, `grate near ${spot.name}`);
    }
  });

  it('is the same on all four sides: a quarter turn maps the set onto itself with width and depth swapped', () => {
    const key = (x: number, z: number, w: number, d: number) => [x, z, w, d].join(',');
    const have = new Set(drains.map((d) => key(d.x, d.z, d.width, d.depth)));
    for (const d of drains) {
      assert.ok(have.has(key(-d.z, d.x, d.depth, d.width)), `no quarter turn of ${key(d.x, d.z, d.width, d.depth)}`);
    }
  });

  it('adds no solid lava: the variant keeps only its own lava boxes', () => {
    assert.equal(variant.boxes.some((box) => box.mat === 'lava' && box.solid), false);
  });
});
