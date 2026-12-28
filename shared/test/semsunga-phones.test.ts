import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FOLDABLE_HINGE_TINT, GIANT_PHONE_TINT, PHONE_FINISHES, PHONE_SCREEN_TINT, PRICE_TAG_TINT, TOTEM_TINT,
} from '../src/maps/shopping-boutiques.ts';
import { frontTables, inRoom, MIRANTE_FLOOR_Y, near, onTable, ROOM_CENTRE_X, ROOM_MAX_X, ROOM_MIN_X, ROOM_MIN_Z, shopping, SLACK_UNITS } from './semsunga-room.ts';
import type { Box } from '../src/maps/types.ts';

type Table = Box;
const FINISH_TINTS: readonly number[] = Object.values(PHONE_FINISHES);
const SMALL_HEIGHT_UNITS = 13;
const BIG_HEIGHT_UNITS = 17;
const BOOK_HEIGHT_UNITS = 14;
const STAND_PLATE_HEIGHT_UNITS = 0.8;
const FLIP_FOLD_HEIGHT_UNITS = 12.8;
/** Gap between a card and the stand it stands beside, from the stand's front edge (units). */
const CARD_GAP_UNITS = 2;
/** The screens on a front table: each slab has one, the flip one, the book two. The left table has 4 + 1 + 2 and the right 7. */
const SCREENS_PER_TABLE = 7;
/** A case is 2.4 units deep, so a case is told apart from a charger by its height. */
const CASE_HEIGHT_UNITS = 2.4;
/** The back wall's paint, from the wall face inward: TVs stand on it within this depth. */
const BACK_WALL_UNITS = 10;
/** The lowest TV is 84 units above the Mirante floor. */
const TV_BOTTOM_Y = MIRANTE_FLOOR_Y + 84;
/** The tablet body tint on the side wall (the tablet helper's charcoal). */
const TABLET_TINT = 0x2b2f36;
/** The solids of the Semsunga room as they were before the phone change: the till and its cubby walls, the two front
 * tables and the front desk. Their footprints must not move: a change to them needs a protocol bump. */
const SOLID_FOOTPRINTS = [
  [677, 384, -1501, 787, 434, -1467],
  [676, 384, -1532, 678, 434, -1501],
  [786, 384, -1532, 788, 434, -1501],
  [601.48, 384, -1424, 695.48, 418, -1368],
  [768.52, 384, -1424, 862.52, 418, -1368],
  [602.48, 384, -1340, 694.48, 422, -1312],
] as const;

const bodiesOf = (t: Table): Box[] =>
  shopping.boxes.filter((b) => onTable(b, t) && b.mat === 'white' && FINISH_TINTS.includes(b.tint ?? -1));
const platesOf = (t: Table): Box[] =>
  shopping.boxes.filter((b) => onTable(b, t) && b.mat === 'metal' && near(b.max.y - b.min.y, STAND_PLATE_HEIGHT_UNITS));
const cardsOf = (t: Table): Box[] => shopping.boxes.filter((b) => onTable(b, t) && b.tint === PRICE_TAG_TINT);
const centreX = (b: Box): number => (b.min.x + b.max.x) / 2;
const heightOf = (b: Box): number => Math.round((b.max.y - b.min.y) * 10) / 10;

describe('Semsunga phones', () => {
  it('both front tables carry phones and foldables', () => {
    const tables = frontTables();
    assert.equal(tables.length, 2, 'two front tables');
    for (const t of tables) assert.ok(bodiesOf(t).length >= 6, `only ${bodiesOf(t).length} bodies on a table`);
  });

  it('the phones come in five finishes across the two tables', () => {
    const tints = new Set(frontTables().flatMap((t) => bodiesOf(t).map((b) => b.tint)));
    assert.equal(tints.size, Object.keys(PHONE_FINISHES).length);
  });

  it('each table has both a small and a big slab phone', () => {
    for (const t of frontTables()) {
      const heights = new Set(bodiesOf(t).map(heightOf));
      assert.ok(heights.has(SMALL_HEIGHT_UNITS), 'a small phone');
      assert.ok(heights.has(BIG_HEIGHT_UNITS), 'a big phone');
    }
  });

  it('every stand carries a phone or foldable body resting on its plate', () => {
    for (const t of frontTables()) {
      const plates = platesOf(t);
      assert.ok(plates.length >= 6, `${plates.length} stands on a table`);
      for (const plate of plates) {
        const resting = bodiesOf(t).filter((b) => near(b.min.y, plate.max.y) && centreX(b) > plate.min.x && centreX(b) < plate.max.x);
        assert.ok(resting.length >= 1, `a stand at x ${centreX(plate)} holds no phone`);
      }
    }
  });

  it('every price card stands in front of a stand, and every stand has one card', () => {
    for (const t of frontTables()) {
      const plates = platesOf(t);
      const cards = cardsOf(t);
      assert.equal(cards.length, plates.length, 'one card per stand');
      for (const card of cards) {
        const beside = plates.some((p) => card.min.z >= p.max.z - SLACK_UNITS && card.min.z - p.max.z < CARD_GAP_UNITS);
        assert.ok(beside, `a card at x ${centreX(card)} stands in front of no stand`);
      }
    }
  });

  it('each front table has seven lit screens: four slabs, a flip and a book, or seven slabs', () => {
    for (const t of frontTables()) {
      const screens = shopping.boxes.filter((b) => onTable(b, t) && b.mat === 'phoneScreen' && b.tint === PHONE_SCREEN_TINT);
      assert.equal(screens.length, SCREENS_PER_TABLE, 'screens on a front table');
    }
  });

  it('every slab phone and book panel has a lit screen on its face', () => {
    for (const t of frontTables()) {
      const screens = shopping.boxes.filter((b) => onTable(b, t) && b.mat === 'phoneScreen' && b.tint === PHONE_SCREEN_TINT);
      for (const body of bodiesOf(t).filter((b) => [SMALL_HEIGHT_UNITS, BIG_HEIGHT_UNITS, BOOK_HEIGHT_UNITS].includes(heightOf(b)))) {
        const face = screens.find((s) => near(centreX(s), centreX(body)) && s.min.y >= body.min.y && s.max.y <= body.max.y && near(s.min.z, body.max.z));
        assert.ok(face, `a phone at x ${centreX(body)} has no screen on its face`);
      }
    }
  });

  it('one foldable is open like a book and one is half open like a flip', () => {
    const hinges = frontTables().flatMap((t) => shopping.boxes.filter((b) => onTable(b, t) && b.tint === FOLDABLE_HINGE_TINT));
    assert.equal(hinges.length, 1, 'one book hinge');
    const flipScreens = frontTables().flatMap((t) => shopping.boxes.filter((b) => onTable(b, t) &&
      b.mat === 'phoneScreen' && b.tint === PHONE_SCREEN_TINT && b.min.y - t.max.y >= FLIP_FOLD_HEIGHT_UNITS));
    assert.equal(flipScreens.length, 1, 'one flip with its upper half folded up');
  });

  it('the TV wall has three screens above the till', () => {
    const tvs = shopping.boxes.filter((b) => inRoom(b) && b.mat === 'screen' && b.min.z < ROOM_MIN_Z + BACK_WALL_UNITS && b.min.y >= TV_BOTTOM_Y);
    assert.equal(tvs.length, 3, 'three TVs');
  });

  it('a giant phone and a launch totem stand by the door, clear of the tables and not solid', () => {
    const frontZ = Math.max(...frontTables().map((t) => t.max.z));
    const giant = shopping.boxes.filter((b) => inRoom(b) && b.tint === GIANT_PHONE_TINT);
    const totem = shopping.boxes.filter((b) => inRoom(b) && b.tint === TOTEM_TINT);
    assert.equal(giant.length, 1, 'one giant phone body');
    assert.equal(totem.length, 1, 'one launch totem body');
    assert.ok(giant[0].min.x > ROOM_CENTRE_X, 'giant phone on the right');
    assert.ok(totem[0].max.x < ROOM_CENTRE_X, 'launch totem on the left');
    for (const b of [giant[0], totem[0]]) {
      assert.equal(b.solid, false, 'not solid');
      assert.ok(b.min.z > frontZ, 'stands in front of the tables, by the door');
    }
    const giantScreen = shopping.boxes.filter((b) => inRoom(b) && b.mat === 'phoneScreen' && b.min.x > ROOM_CENTRE_X && b.min.z > frontZ);
    assert.equal(giantScreen.length, 1, 'the giant phone has its screen');
  });

  it('the solids are the tables, the till and the front desk, with their footprints as before', () => {
    const solids = shopping.boxes.filter((b) => inRoom(b) && b.solid && b.min.y >= MIRANTE_FLOOR_Y);
    assert.equal(solids.length, SOLID_FOOTPRINTS.length, 'solid count');
    for (const [x1, y1, z1, x2, y2, z2] of SOLID_FOOTPRINTS) {
      const found = solids.some((b) => near(b.min.x, x1) && near(b.min.y, y1) && near(b.min.z, z1) &&
        near(b.max.x, x2) && near(b.max.y, y2) && near(b.max.z, z2));
      assert.ok(found, `no solid at ${x1},${y1},${z1} to ${x2},${y2},${z2}`);
    }
  });

  it('the side walls carry cases and chargers on the left and watches and tablets on the right', () => {
    const cases = shopping.boxes.filter((b) => inRoom(b) && b.min.x < ROOM_MIN_X + 12 && FINISH_TINTS.includes(b.tint ?? -1) && heightOf(b) === CASE_HEIGHT_UNITS);
    const chargers = shopping.boxes.filter((b) => inRoom(b) && b.min.x < ROOM_MIN_X + 12 && b.tint === 0xffffff);
    const watches = shopping.boxes.filter((b) => inRoom(b) && b.min.x > ROOM_MAX_X - 16 && b.mat === 'glass');
    const tablets = shopping.boxes.filter((b) => inRoom(b) && b.min.x > ROOM_MAX_X - 16 && b.tint === TABLET_TINT);
    assert.ok(cases.length >= 8, `${cases.length} cases`);
    assert.ok(chargers.length >= 2, `${chargers.length} chargers`);
    assert.ok(watches.length >= 2, `${watches.length} watches`);
    assert.ok(tablets.length >= 2, `${tablets.length} tablets`);
  });
});
