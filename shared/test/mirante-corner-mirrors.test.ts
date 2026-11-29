import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildShopping } from '../src/maps/shopping.ts';
import { buildShoppingNatal } from '../src/maps/shopping-natal.ts';
import { MIRROR_GLASS_TINT } from '../src/maps/room.ts';
import { DECK3, ROOF, TOP_X, Z } from '../src/maps/shopping-levels.ts';
import type { Box, MapDef } from '../src/maps/types.ts';

/** The tint the Mirante lounge wainscot used before the corner mirrors replaced it. */
const WAINSCOT_TINT = 0xbfd8d0;
/** Overlaps thinner than this (units) are faces that merely touch. */
const SLACK_UNITS = 0.5;
/** A panel this close to the back wall (units) is one of the corner pieces. */
const WALL_REACH_UNITS = 4;
/** Each corner mirror is a whole height panel, so it needs this much glass (units). */
const FULL_LENGTH_UNITS = 150;
/** Nothing solid may stand this close in front of a corner mirror (units): the walkway stays open. */
const WALKWAY_UNITS = 96;

function overlaps(a: Box, b: Box): boolean {
  const reach = (lo: number, hi: number, lo2: number, hi2: number) => Math.min(hi, hi2) - Math.max(lo, lo2) > SLACK_UNITS;
  return reach(a.min.x, a.max.x, b.min.x, b.max.x) && reach(a.min.y, a.max.y, b.min.y, b.max.y) && reach(a.min.z, a.max.z, b.min.z, b.max.z);
}

/** Distance (units) from the Mirante back wall at z = ±Z, measured into the room. */
function fromBackWall(box: Box): number {
  return box.min.z < 0 ? box.min.z + Z : Z - box.max.z;
}

/** A box's distance from its back wall, [near, far] in units, on the side (-1 north, 1 south) the glass hangs on. */
function wallRange(box: Box, side: number): readonly [number, number] {
  return side < 0 ? [box.min.z + Z, box.max.z + Z] : [Z - box.max.z, Z - box.min.z];
}

/** The Mirante back wall pieces: anything standing on the gallery floor against the back wall. */
function onGalleryBackWall(box: Box): boolean {
  return box.visible && box.min.y >= DECK3 && box.min.y < DECK3 + 4 && fromBackWall(box) < WALL_REACH_UNITS;
}

for (const build of [buildShopping, buildShoppingNatal]) {
  const map: MapDef = build();
  describe(`${map.id}: Mirante back wall corners`, () => {
    const glass = map.boxes.filter((box) => box.tint === MIRROR_GLASS_TINT && box.min.y >= DECK3 && fromBackWall(box) < WALL_REACH_UNITS);

    it('hangs two full-length mirrors on each half of the back wall, one per corner', () => {
      assert.equal(glass.length, 4);
      for (const sign of [-1, 1]) {
        const half = glass.filter((g) => Math.sign(g.min.z) === sign);
        assert.equal(half.length, 2, `one mirror per corner on the ${sign < 0 ? 'north' : 'south'} half`);
      }
    });

    it('makes each mirror a full-length panel raised off the gallery floor and under the roof', () => {
      for (const g of glass) {
        assert.ok(g.max.y - g.min.y >= FULL_LENGTH_UNITS, `mirror is ${g.max.y - g.min.y} units tall`);
        assert.ok(g.min.y - DECK3 >= 8, `mirror bottom is ${g.min.y - DECK3} units above the floor`);
        assert.ok(g.max.y < DECK3 + 240 && g.max.y < ROOF, 'mirror stays under the roof');
      }
    });

    it('frames each mirror in a dark plate that shows on all four sides, look only', () => {
      for (const g of glass) {
        const side = Math.sign(g.min.z);
        const [glassNear] = wallRange(g, side);
        const frame = map.boxes.find((box) => box !== g && box.visible && !box.solid && box.mat === 'charcoal' &&
          box.min.x <= g.min.x - 2 && box.max.x >= g.max.x + 2 &&
          box.min.y <= g.min.y - 2 && box.max.y >= g.max.y + 2 &&
          wallRange(box, side)[0] < glassNear && wallRange(box, side)[1] >= glassNear - SLACK_UNITS);
        assert.ok(frame, `a dark frame with a margin around the glass at x ${g.min.x}..${g.max.x}`);
        assert.equal(g.solid, false, 'glass is look only');
      }
    });

    it('keeps each mirror inside its corner, short of the partitions and the stair bay', () => {
      for (const g of glass) {
        assert.ok(g.min.x > -TOP_X && g.max.x < TOP_X, `mirror x ${g.min.x}..${g.max.x} is inside the Mirante`);
        const neighbour = map.boxes.find((box) => box !== g && box.solid && overlaps(g, box));
        assert.equal(neighbour, undefined, `mirror inside solid ${neighbour?.mat} at x ${neighbour?.min.x}`);
      }
    });

    it('overlaps no other box, so nothing z-fights with the mirror face', () => {
      for (const g of glass) {
        const hit = map.boxes.find((box) => box !== g && overlaps(g, box) && !onGalleryBackWall(box) && !box.solid);
        assert.equal(hit, undefined, `mirror overlaps ${hit?.mat} at x ${hit?.min.x}, y ${hit?.min.y}`);
      }
    });

    it('leaves the walkway in front of each mirror open', () => {
      for (const g of glass) {
        const side = Math.sign(g.min.z);
        const blocker = map.boxes.find((box) => box.solid && box.min.y < DECK3 + 112 && box.max.y > DECK3 &&
          box.min.x < g.max.x && box.max.x > g.min.x &&
          wallRange(box, side)[0] < WALKWAY_UNITS && wallRange(box, side)[1] > 2);
        assert.equal(blocker, undefined, `solid ${blocker?.mat} stands in front of the mirror`);
      }
    });

    it('no longer paints the pale green wainscot along the back wall', () => {
      const wainscot = map.boxes.filter((box) => box.tint === WAINSCOT_TINT && onGalleryBackWall(box));
      assert.deepEqual(wainscot.map((box) => box.min.x), []);
    });
  });
}
