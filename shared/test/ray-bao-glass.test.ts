import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STORE_BRANDS, getMaps } from '../src/index.ts';
import { DECK3, FACADE_Z, Z } from '../src/maps/shopping-levels.ts';
import type { Box } from '../src/maps/types.ts';

const shopping = getMaps().find((m) => m.id === 'shopping');
if (!shopping) throw new Error('no shopping map');

/** Planes closer than this are level: the depth buffer cannot tell them apart. */
const COPLANAR_UNITS = 0.05;
const MIN_OVERLAP_UNITS = 0.05;
/** Surfaces that write depth. Glass, water and ice do not, and a screen is a thin sheet sunk into its bezel on purpose. */
const SEE_THROUGH = new Set(['glass', 'water', 'ice']);

const overlap = (a: Box, b: Box, axis: 'x' | 'z') =>
  Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]) > MIN_OVERLAP_UNITS;

const landmark = shopping.features.find((f) => f.kind === 'landmark' && f.name === `${STORE_BRANDS['ray-bao'].name} (Mirante)`);
assert.ok(landmark && landmark.kind === 'landmark', 'Ray-Bão has a landmark');
const mine = shopping.boxes.filter((box) => box.min.y >= DECK3 && Math.abs((box.min.x + box.max.x) / 2 - landmark.x) < 152 &&
  Math.sign((box.min.z + box.max.z) / 2) === Math.sign(landmark.z) && Math.abs((box.min.z + box.max.z) / 2) > Math.abs(FACADE_Z) - 40 &&
  Math.abs((box.min.z + box.max.z) / 2) < Z);

describe('Ray-Bão glass', () => {
  it('has lenses and a glass table top to check', () => {
    assert.ok(mine.filter((box) => box.mat === 'glass').length > 80);
  });

  it('never lies level with a surface that writes depth, which flickers as the camera moves', () => {
    const glass = mine.filter((box) => box.mat === 'glass');
    // Drawn surfaces only: an undrawn copy (`carveCoplanarOverlaps`) writes no depth.
    const surfaces = mine.filter((box) => box.visible && !SEE_THROUGH.has(box.mat));
    const clashes: string[] = [];
    for (const lens of glass) {
      for (const other of surfaces) {
        if (!overlap(lens, other, 'x') || !overlap(lens, other, 'z')) continue;
        const bottomOnTop = Math.abs(lens.min.y - other.max.y) < COPLANAR_UNITS;
        const topUnderBottom = Math.abs(lens.max.y - other.min.y) < COPLANAR_UNITS;
        if (bottomOnTop || topUnderBottom) clashes.push(`glass at x ${lens.min.x}, z ${lens.min.z}, y ${lens.min.y} on ${other.mat}`);
      }
    }
    assert.deepEqual(clashes.slice(0, 5), []);
  });
});
