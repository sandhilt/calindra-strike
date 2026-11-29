import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STORE_BRANDS, brandMat, getMaps, type BoutiqueBrand } from '../src/index.ts';
import { DECK3, FACADE_Z, ROOF, Z } from '../src/maps/shopping-levels.ts';
import type { Box } from '../src/maps/types.ts';

const shopping = getMaps().find((m) => m.id === 'shopping');
assert.ok(shopping);
const BOUTIQUES = Object.entries(STORE_BRANDS).flatMap(([id, brand]) => (brand.kind === 'boutique' ? [id as BoutiqueBrand] : []));

describe('the shops of the Mirante', () => {
  it('has fourteen boutiques, the two new ones with the twelve before', () => {
    assert.equal(BOUTIQUES.length, 14);
    assert.ok(BOUTIQUES.includes('ipera'));
    assert.ok(BOUTIQUES.includes('multishop'));
  });

  for (const brand of BOUTIQUES) {
    it(`${brand} stands once on the top floor, with its sign over the doorway and a spot for bots to browse`, () => {
      const name = `${STORE_BRANDS[brand].name} (Mirante)`;
      const landmarks = shopping.features.filter((f) => f.kind === 'landmark' && f.name === name);
      assert.equal(landmarks.length, 1, 'one landmark');
      const sign = shopping.boxes.filter((b) => b.mat === brandMat(brand) && b.min.y >= DECK3 && b.max.y <= ROOF);
      assert.equal(sign.length, 1, 'one sign on the top floor');
      const { x, z } = landmarks[0];
      assert.ok(shopping.interiors.some((i) => i.y === DECK3 && Math.abs(i.x - x) < 40 && Math.abs(i.z - z) < 20), 'a browse spot in front of the counter');
    });
  }

  it('puts seven boutiques in the north half, the other seven in the south one', () => {
    const north = BOUTIQUES.filter((brand) => shopping.features.some((f) => f.kind === 'landmark' && f.name === `${STORE_BRANDS[brand].name} (Mirante)` && f.z < 0));
    assert.equal(north.length, 7, 'seven boutiques in the north half');
  });

  it('gives each half exactly one of the two new boutiques, Multishop in the north and iPera in the south', () => {
    const at = (brand: BoutiqueBrand) => shopping.features.flatMap((f) => (f.kind === 'landmark' && f.name === `${STORE_BRANDS[brand].name} (Mirante)` ? [f] : []));
    const multishop = at('multishop');
    const ipera = at('ipera');
    assert.equal(multishop.length, 1);
    assert.equal(ipera.length, 1);
    assert.ok(multishop[0].z < 0, 'Multishop in the north half');
    assert.ok(ipera[0].z > 0, 'iPera in the south half');
  });
});

/** The partitions of the back wall of the Mirante, as the x of each wall's centre line: the edges of the three large slots of each half. */
const LARGE_SLOT_EDGES = [276, 580, 884, 1188] as const;
/** Half the thickness of a partition (units). */
const PARTITION_HALF_UNITS = 8;
/** Overlaps thinner than this (units) are faces that merely touch. */
const SLACK_UNITS = 0.5;

/** A solid partition running from the back wall to the storefront line, centred on `x`. */
const partitionAt = (x: number): Box | undefined => shopping.boxes.find((box) => box.solid &&
    Math.abs(box.min.x - (x - PARTITION_HALF_UNITS)) < SLACK_UNITS && Math.abs(box.max.x - (x + PARTITION_HALF_UNITS)) < SLACK_UNITS &&
    Math.abs(Math.max(Math.abs(box.min.z), Math.abs(box.max.z)) - Z) < 1 &&
    Math.abs(Math.min(Math.abs(box.min.z), Math.abs(box.max.z)) - Math.abs(FACADE_Z)) < 1);

describe('the large slots of the Mirante back wall', () => {
  it('has a partition on every edge of the three large slots, in both halves', () => {
    for (const edge of LARGE_SLOT_EDGES) {
      assert.ok(partitionAt(edge), `partition at x ${edge}`);
      assert.ok(partitionAt(-edge), `partition at x ${-edge}`);
    }
  });

  it('keeps every fixture of a large boutique inside its own slot, short of the neighbours\' partitions', () => {
    for (let slot = 0; slot < LARGE_SLOT_EDGES.length - 1; slot++) {
      const [x1, x2] = [LARGE_SLOT_EDGES[slot], LARGE_SLOT_EDGES[slot + 1]];
      // The north half's slot sits at +x and the south half's at -x, its 180 degree turn.
      for (const [lo, hi, half] of [[x1, x2, -1], [-x2, -x1, 1]] as const) {
        const inside: Box[] = shopping.boxes.filter((box) => {
          const c = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 };
          return box.min.y >= DECK3 - SLACK_UNITS && Math.sign(c.z) === half && c.x > lo && c.x < hi &&
            Math.abs(c.z) > Math.abs(FACADE_Z) - SLACK_UNITS && Math.abs(c.z) < Z;
        });
        assert.ok(inside.length > 0, `slot ${lo}..${hi} has fixtures`);
        const past: Box | undefined = inside.find((box) => box.min.x < lo - SLACK_UNITS || box.max.x > hi + SLACK_UNITS);
        assert.equal(past, undefined, `${past?.mat} at x ${past?.min.x}..${past?.max.x} reaches past slot ${lo}..${hi}`);
      }
    }
  });
});

describe('the walk into the new Mirante boutiques', () => {
  /** A player's hull is 32 units wide, so a lane this wide (half-width, units) from the storefront to the browse spot must be clear. */
  const HULL_HALF_UNITS = 16;
  for (const brand of ['ipera', 'multishop'] as const) {
    it(`${brand} keeps a hull-wide lane from its storefront to the browse spot with no solid in the way`, () => {
      const name = `${STORE_BRANDS[brand].name} (Mirante)`;
      const landmark = shopping.features.find((f) => f.kind === 'landmark' && f.name === name);
      assert.ok(landmark && landmark.kind === 'landmark');
      const spot = shopping.interiors.find((i) => i.y === DECK3 && Math.abs(i.x - landmark.x) < 40 && Math.abs(i.z - landmark.z) < 20);
      assert.ok(spot, 'a browse spot');
      // The storefront is at |z| = |FACADE_Z| on the side of the half the shop stands in.
      const front = Math.sign(spot.z) * Math.abs(FACADE_Z);
      const [zNear, zFar] = [Math.min(spot.z, front), Math.max(spot.z, front)];
      const blocker = shopping.boxes.find((box) => box.solid && box.min.y < DECK3 + 112 && box.max.y > DECK3 &&
        box.min.x < spot.x + HULL_HALF_UNITS && box.max.x > spot.x - HULL_HALF_UNITS &&
        box.min.z < zFar && box.max.z > zNear);
      assert.equal(blocker, undefined, `solid ${blocker?.mat} at x ${blocker?.min.x}..${blocker?.max.x}, z ${blocker?.min.z}..${blocker?.max.z} blocks the lane`);
    });
  }
});
