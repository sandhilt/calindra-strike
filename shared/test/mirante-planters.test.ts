import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getMaps } from '../src/index.ts';
import { DECK3 } from '../src/maps/shopping-levels.ts';
import type { Box } from '../src/maps/types.ts';

/** The tint `planter` in shopping-top.ts gives its tiled base. */
const PLANTER_BASE_TINT = 0xd8d2c4;
/** Boxes closer than this along an axis only touch. */
const TOUCH_UNITS = 0.5;
/** The shops start further out than this from the middle; their plants are small goods and are not planters. */
const GALLERY_HALF_DEPTH_UNITS = 1300;

const overlap = (a: Box, b: Box, axis: 'x' | 'y' | 'z') => Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);

for (const id of ['shopping', 'shopping-natal']) {
  describe(`${id}: Mirante planters`, () => {
    const map = getMaps().find((candidate) => candidate.id === id);
    assert.ok(map);
    const planters = map.boxes.filter((box) => box.min.y >= DECK3 && Math.abs(box.min.z) < GALLERY_HALF_DEPTH_UNITS &&
      (box.mat === 'plant' || box.tint === PLANTER_BASE_TINT));

    it('has planters to check', () => {
      assert.ok(planters.length >= 20);
    });

    it('stands clear of every ad board, pillar and other planter, so no hedge is buried in a wall', () => {
      const buried: string[] = [];
      for (const planter of planters) {
        const hit = map.boxes.find((other) => other !== planter && other.mat !== 'plant' && other.tint !== PLANTER_BASE_TINT &&
          other.min.y >= DECK3 - TOUCH_UNITS && overlap(planter, other, 'x') > TOUCH_UNITS && overlap(planter, other, 'y') > TOUCH_UNITS &&
          overlap(planter, other, 'z') > TOUCH_UNITS);
        if (hit) buried.push(`${planter.mat} at x ${planter.min.x}..${planter.max.x}, z ${planter.min.z}..${planter.max.z} inside ${hit.mat} at x ${hit.min.x}..${hit.max.x}, z ${hit.min.z}..${hit.max.z}`);
      }
      assert.deepEqual(buried, []);
    });
  });
}
