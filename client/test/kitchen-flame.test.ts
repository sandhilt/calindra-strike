import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type Box, type MapDef } from '@calindra-strike/shared';
import {
  coneTouchesBox,
  flameCone,
  flamePoses,
  flameSites,
  FLAME_RING_HALF_UNITS,
  type Flame,
  type FlameSite,
} from '../src/game/render/kitchen-flame.ts';

/**
 * A box's underside this far above a flame's foot is cookware standing over the fire. Boxes at the foot's level or only
 * just above it are the fire's own bed: the coal, the burner ring, the griddle plate, the grill bars the flames rise through.
 */
const OVER_FIRE_UNITS = 0.5;
/** Masonry (grill walls, oven mouths and their glowing embers) is the fire's housing, not cookware, so a flame may come out of it. */
const MASONRY = 'brick';

const corners = (box: Box) => ({ min: [box.min.x, box.min.y, box.min.z] as const, max: [box.max.x, box.max.y, box.max.z] as const });

/** Boxes that stand over a site: visible cookware or fittings whose underside clears the fire, not its bed or its masonry. */
function overSite(map: MapDef, site: FlameSite): Box[] {
  return map.boxes.filter((box) => box.visible && box.mat !== 'clip' && box.mat !== MASONRY && box.min.y > site.y + OVER_FIRE_UNITS);
}

/** The axis-aligned bounds of a set of points. */
function bounds(points: readonly (readonly [number, number, number])[]): { min: readonly [number, number, number]; max: readonly [number, number, number] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
    }
  }
  return { min: min as [number, number, number], max: max as [number, number, number] };
}

function overlapsBounds(box: { min: readonly number[]; max: readonly number[] }, reach: { min: readonly number[]; max: readonly number[] }): boolean {
  return [0, 1, 2].every((i) => box.min[i] <= reach.max[i] && box.max[i] >= reach.min[i]);
}

function flamesOf(map: MapDef): Flame[] {
  return map.props.filter((prop): prop is Flame => prop.kind === 'flame');
}

test('a plain flame keeps its place and size; a ring flame stands round the cookware, one tongue per share', () => {
  const plain: Flame = { kind: 'flame', x: 10, y: 35, z: 20, size: 13 };
  assert.deepEqual(flameSites(plain), [{ x: 10, y: 35, z: 20, size: 13, burner: false }]);
  const ring: Flame = { kind: 'flame', x: 0, y: 36, z: 0, size: 4, burner: true, ring: 'all' };
  const sites = flameSites(ring);
  assert.equal(sites.length, 8);
  assert.equal(flameSites({ ...ring, ring: 'sides' }).length, 2, 'sides has the two ends only');
  assert.ok(sites.every((site) => site.burner && site.y === 36));
  for (const site of sites) {
    // Every foot stands clear of the square footprint: the cone's widest spread from the foot is 0.59 of its size.
    const outside = Math.max(Math.abs(site.x), Math.abs(site.z));
    assert.ok(outside >= FLAME_RING_HALF_UNITS + 0.59 * site.size, `tongue at ${site.x.toFixed(2)},${site.z.toFixed(2)} stands off the footprint`);
  }
});

test('a cone touches a box it passes through and misses one beside, above or below it', () => {
  const site: FlameSite = { x: 0, y: 0, z: 0, size: 10, burner: false };
  const pose = { height: 1, width: 1, sway: 0 };
  const cone = flameCone(site, pose);
  assert.ok(coneTouchesBox(cone, { min: [-1, 1, -1], max: [1, 2, 1] }), 'a box across the cone at height 1 is hit');
  assert.ok(!coneTouchesBox(cone, { min: [6, 1, -1], max: [8, 2, 1] }), 'a box beside the cone at height 1 is missed');
  assert.ok(!coneTouchesBox(cone, { min: [-1, 12, -1], max: [1, 13, 1] }), 'a box above the tip is missed');
  assert.ok(coneTouchesBox(cone, { min: [-0.5, 9, -0.5], max: [0.5, 9.5, 0.5] }), 'the tip is inside the tip box');
});

for (const map of getMaps()) {
  test(`${map.id}: no flame reaches into the cookware or cooking surface over it`, () => {
    const poses = flamePoses();
    const failures: string[] = [];
    for (const flame of flamesOf(map)) {
      for (const site of flameSites(flame)) {
        const cones = poses.map((pose) => flameCone(site, pose));
        const reach = bounds(cones.flatMap((cone) => [...cone.foot, cone.tip]));
        const boxes = overSite(map, site).filter((box) => overlapsBounds(corners(box), reach));
        for (const cone of cones) {
          for (const box of boxes) {
            if (coneTouchesBox(cone, corners(box))) {
              failures.push(`flame at ${site.x.toFixed(1)},${site.y},${site.z.toFixed(1)} size ${site.size.toFixed(1)} reaches ${box.mat} ${box.min.x},${box.min.y},${box.min.z}..${box.max.x},${box.max.y},${box.max.z}`);
            }
          }
        }
      }
    }
    assert.deepEqual([...new Set(failures)].slice(0, 20), []);
  });
}
