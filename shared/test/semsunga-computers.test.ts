import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { COMPUTER_TINTS, LAPTOP_SCREEN_TINT } from '../src/maps/shopping-boutiques.ts';
import { frontTables, inRoom, near, onTable, ROOM_CENTRE_X, shopping } from './semsunga-room.ts';

/** The back service counter's top, in world units (the Mirante floor plus the counter height). */
const COUNTER_TOP_Y = 432;
/** The laptop base: a plate 20 wide, 13 deep and 1 high, the same as the laptop body draws it. */
const LAPTOP_BASE = { width: 20, depth: 13, height: 1 } as const;

/** Semsunga sells phones, so no desk computer stands on the front tables; one laptop sits in the back service zone. */
describe('Semsunga service zone', () => {
  it('the two front tables carry no computer parts', () => {
    const tables = frontTables();
    assert.equal(tables.length, 2, 'two front tables');
    for (const t of tables) {
      for (const part of Object.values(COMPUTER_TINTS)) {
        const found = shopping.boxes.filter((b) => onTable(b, t) && b.tint === part);
        assert.equal(found.length, 0, `a ${part.toString(16)} on a front table`);
      }
    }
  });

  it('exactly one laptop is in the store, on the back service counter', () => {
    const laptops = shopping.boxes.filter((b) => inRoom(b) && b.tint === LAPTOP_SCREEN_TINT);
    assert.equal(laptops.length, 1, 'one laptop screen');
    const [screen] = laptops;
    const frontZ = Math.min(...frontTables().map((t) => t.min.z));
    assert.ok(screen.max.z < frontZ, 'the laptop is behind the front tables');
    assert.ok(screen.min.x > ROOM_CENTRE_X, 'the laptop is on the right-hand service counter');
  });

  it('the laptop base rests on the counter top, under its screen', () => {
    const [screen] = shopping.boxes.filter((b) => inRoom(b) && b.tint === LAPTOP_SCREEN_TINT);
    const centreX = (screen.min.x + screen.max.x) / 2;
    const bases = shopping.boxes.filter((b) => inRoom(b) && b.mat === 'metal' &&
      near(b.max.x - b.min.x, LAPTOP_BASE.width) && near(b.max.z - b.min.z, LAPTOP_BASE.depth) &&
      near(b.max.y - b.min.y, LAPTOP_BASE.height) && near(b.min.y, COUNTER_TOP_Y) &&
      Math.abs((b.min.x + b.max.x) / 2 - centreX) < 0.01);
    assert.equal(bases.length, 1, 'one laptop base on the counter top');
  });
});
