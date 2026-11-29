import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildShopping } from '../src/maps/shopping.ts';
import { RAY_STAND_POLE_TINT } from '../src/maps/shopping-boutiques.ts';
import { STORE_BRANDS } from '../src/maps/brands.ts';
import { DECK3, FACADE_Z, Z } from '../src/maps/shopping-levels.ts';
import type { Box } from '../src/maps/types.ts';

const shopping = buildShopping();

/** Faces this close (units) only touch; anything deeper is an overlap. */
const SLACK_UNITS = 0.5;
/** Half-size of the box around a stand's pole that collects the stand's parts (units). */
const STAND_REACH_X_UNITS = 12;
const STAND_REACH_Z_UNITS = 8;
/** Two stands on each side wall. */
const STANDS_PER_STORE = 4;
/** Three tiers, each with one pair of frames, so six lenses per stand. */
const LENSES_PER_STAND = 6;
/** The storefront aisle clearance the storefront test keeps free (units). */
const STOREFRONT_CLEARANCE_UNITS = 64;
/** Stands stay this far from the central aisle, which holds the browse spot and the table (units). The 304 unit slot leaves 100. */
const AISLE_CLEARANCE_UNITS = 100;

function overlaps(a: Box, b: Box): boolean {
  const reach = (lo: number, hi: number, lo2: number, hi2: number) => Math.min(hi, hi2) - Math.max(lo, lo2) > SLACK_UNITS;
  return reach(a.min.x, a.max.x, b.min.x, b.max.x) && reach(a.min.y, a.max.y, b.min.y, b.max.y) && reach(a.min.z, a.max.z, b.min.z, b.max.z);
}

function centre(b: Box): { x: number; y: number; z: number } {
  return { x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: (b.min.z + b.max.z) / 2 };
}

/** The Ray-Bão landmark on the Mirante, whose x is the store's centre line. */
function rayBaoLandmark() {
  const name = STORE_BRANDS['ray-bao'].name;
  const landmark = shopping.features.find((f) => f.kind === 'landmark' && f.name.startsWith(name));
  assert.ok(landmark && landmark.kind === 'landmark', `${name} has a Mirante landmark`);
  return landmark;
}

/** The stands: each pole, and every box whose centre sits in its reach on the Mirante floor. */
function stands(): { pole: Box; parts: Box[] }[] {
  const poles = shopping.boxes.filter((b) => b.tint === RAY_STAND_POLE_TINT);
  return poles.map((pole) => {
    const p = centre(pole);
    const parts = shopping.boxes.filter((b) => {
      const c = centre(b);
      return b.min.y >= DECK3 - SLACK_UNITS && Math.abs(c.x - p.x) <= STAND_REACH_X_UNITS && Math.abs(c.z - p.z) <= STAND_REACH_Z_UNITS;
    });
    return { pole, parts };
  });
}

describe('Ray-Bão eyeglass stands', () => {
  it('the store has four stands, two on each side wall', () => {
    const { x } = rayBaoLandmark();
    const found = stands();
    assert.equal(found.length, STANDS_PER_STORE);
    const sides = found.map(({ pole }) => Math.sign(centre(pole).x - x)).sort();
    assert.deepEqual(sides, [-1, -1, 1, 1]);
  });

  it('each stand carries three tiers of frames', () => {
    for (const { parts } of stands()) {
      const lenses = parts.filter((b) => b.mat === 'glass');
      assert.equal(lenses.length, LENSES_PER_STAND);
      const tiers = new Set(lenses.map((b) => b.min.y));
      assert.equal(tiers.size, 3, 'three tiers of lenses');
    }
  });

  it('every stand part is look only', () => {
    for (const { parts } of stands()) {
      for (const b of parts) assert.equal(b.solid, false, `solid stand part at ${JSON.stringify(b.min)}`);
    }
  });

  it('no stand part overlaps any box that is not part of the same stand', () => {
    for (const { parts } of stands()) {
      const others = shopping.boxes.filter((b) => !parts.includes(b));
      for (const part of parts) {
        const hit = others.find((other) => overlaps(part, other));
        assert.equal(hit, undefined, `stand part at ${JSON.stringify(part.min)} inside ${hit?.mat} at ${JSON.stringify(hit?.min)}`);
      }
    }
  });

  it('stands keep out of the central aisle and the storefront strip', () => {
    const { x } = rayBaoLandmark();
    const storefrontLine = Math.abs(FACADE_Z) - STOREFRONT_CLEARANCE_UNITS;
    for (const { pole } of stands()) {
      const p = centre(pole);
      assert.ok(Math.abs(p.x - x) > AISLE_CLEARANCE_UNITS, `stand at x ${p.x} is in the central aisle`);
      assert.ok(Math.abs(p.z) > storefrontLine && Math.abs(p.z) < Z, `stand at z ${p.z} is outside the store`);
    }
  });
});
