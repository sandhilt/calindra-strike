import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildShopping } from '../src/maps/shopping.ts';
import { COMPUTER_TINTS } from '../src/maps/shopping-boutiques.ts';
import type { Box } from '../src/maps/types.ts';

const shopping = buildShopping();

/** The Semsunga display table's footprint, from its solid box (the same size and tint on both halves). */
const TABLE_WIDTH_UNITS = 94;
const TABLE_DEPTH_UNITS = 56;
const TABLE_TINT = 0xf2f4f8;
/** Faces closer than this (units) are treated as touching rather than overlapping. */
const SLACK_UNITS = 0.01;
/** The computers on one table: three, each with a keyboard, a mouse and a tower. */
const COMPUTERS_PER_TABLE = 3;

const near = (a: number, b: number): boolean => Math.abs(a - b) < SLACK_UNITS;

function tables(): Box[] {
  return shopping.boxes.filter((b) => b.solid && b.mat === 'white' && b.tint === TABLE_TINT &&
    near(b.max.x - b.min.x, TABLE_WIDTH_UNITS) && near(b.max.z - b.min.z, TABLE_DEPTH_UNITS));
}

/** The Semsunga store's two display tables: the left one holds shelves, the right one the three computers. */
function tablesOrFail(): Box[] {
  const found = tables();
  assert.equal(found.length, 2, 'two Semsunga display tables');
  return found;
}

/** The table that carries the computers: the one with a tower in its footprint. Exactly one must exist. */
function computerTableOrFail(): Box {
  const withTowers = tablesOrFail().filter((t) => shopping.boxes.some((b) => insideTable(b, t) && b.tint === COMPUTER_TINTS.tower));
  assert.equal(withTowers.length, 1, 'exactly one Semsunga table carries computers');
  return withTowers[0];
}

function centreX(b: Box): number {
  return (b.min.x + b.max.x) / 2;
}

function insideTable(b: Box, t: Box): boolean {
  return b.min.x >= t.min.x - SLACK_UNITS && b.max.x <= t.max.x + SLACK_UNITS &&
    b.min.z >= t.min.z - SLACK_UNITS && b.max.z <= t.max.z + SLACK_UNITS;
}

function overlaps(a: Box, b: Box): boolean {
  const reach = (lo: number, hi: number, lo2: number, hi2: number) => Math.min(hi, hi2) - Math.max(lo, lo2) > SLACK_UNITS;
  return reach(a.min.x, a.max.x, b.min.x, b.max.x) && reach(a.min.y, a.max.y, b.min.y, b.max.y) && reach(a.min.z, a.max.z, b.min.z, b.max.z);
}

/** Every non-solid box standing on one table: the three computers and nothing else. */
function computerBoxes(t: Box): Box[] {
  return shopping.boxes.filter((b) => insideTable(b, t) && !b.solid && b.min.y >= t.max.y - SLACK_UNITS);
}

describe('Semsunga computers', () => {
  it('the Semsunga store has its computer table', () => {
    computerTableOrFail();
  });

  for (const part of ['tower', 'keyboard', 'mouse'] as const) {
    it(`the computer table carries three ${part}s`, () => {
      const t = computerTableOrFail();
      const parts = shopping.boxes.filter((b) => insideTable(b, t) && b.tint === COMPUTER_TINTS[part]);
      assert.equal(parts.length, COMPUTERS_PER_TABLE, `${part} count`);
    });
  }

  it('the computer table carries three monitor screens', () => {
    const t = computerTableOrFail();
    const screens = shopping.boxes.filter((b) => insideTable(b, t) && b.mat === 'screen');
    assert.equal(screens.length, COMPUTERS_PER_TABLE);
  });

  it('every computer box is non-solid and stands on its table top within the footprint', () => {
    const t = computerTableOrFail();
    const parts = computerBoxes(t);
    assert.ok(parts.length > 0);
    for (const b of parts) {
      assert.equal(b.solid, false, `solid computer box at ${JSON.stringify(b.min)}`);
      assert.ok(insideTable(b, t), `box outside the table at ${JSON.stringify(b.min)}`);
    }
  });

  it('computers on one table do not overlap their neighbours', () => {
    const t = computerTableOrFail();
    {
      const parts = computerBoxes(t);
      const screens = parts.filter((b) => b.mat === 'screen').map(centreX).sort((a, b) => a - b);
      assert.equal(screens.length, COMPUTERS_PER_TABLE);
      const groupOf = (b: Box): number => {
        const x = centreX(b);
        return screens.reduce((best, s, i) => (Math.abs(x - s) < Math.abs(x - screens[best]) ? i : best), 0);
      };
      for (let i = 0; i < parts.length; i++) {
        for (let j = i + 1; j < parts.length; j++) {
          if (groupOf(parts[i]) === groupOf(parts[j])) continue;
          assert.equal(overlaps(parts[i], parts[j]), false, `computers overlap at ${JSON.stringify(parts[i].min)}`);
        }
      }
    }
  });

  it('no solid box is added over the table top', () => {
    const t = computerTableOrFail();
    const above = shopping.boxes.filter((b) => b.solid && b !== t && insideTable(b, t) && b.min.y >= t.max.y - SLACK_UNITS);
    assert.deepEqual(above, []);
  });
});
