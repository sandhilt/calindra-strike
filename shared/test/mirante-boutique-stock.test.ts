import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STORE_BRANDS, getMaps, type BoutiqueBrand } from '../src/index.ts';
import { DECK3, FACADE_Z, Z } from '../src/maps/shopping-levels.ts';
import type { Box } from '../src/maps/types.ts';

const shopping = getMaps().find((m) => m.id === 'shopping');
if (!shopping) throw new Error('no shopping map');

/** The boutiques whose side walls and tables used to read as bare, checked on the built map. */
const STOCKED: readonly BoutiqueBrand[] = ['pandorgas', 'lucciano', 'pe-leve', 'linha-fina', 'papel-e-cor', 'multishop', 'ipera'];
/** Table tops and the floor-level plinths sit below this; a wall display's goods sit on boards above it. */
const TABLE_TOP_UNITS = 40;
const GOODS_TOP_UNITS = 150;
/** Goods nearer the back wall than this are the back shelves, not the side displays. */
const BACK_BAND_UNITS = 20;
/** A side display's goods stand within this distance of the side wall. */
const WALL_BAND_UNITS = 14;
/** The display's panel is 1 unit thick; a box whose centre is nearer the wall than that is the panel itself. */
const PANEL_UNITS = 1;
/** Each side of the room, in the aisle in front of the back wall, has at least this many goods boxes. */
const MIN_GOODS_PER_SIDE = 6;
/** A player's hull is 32 units wide. */
const HULL_HALF_UNITS = 16;
const SLACK_UNITS = 0.5;

/**
 * Every solid box inside each stocked shop's footprint on the built map, as HEAD builds it, in map order. The stock is
 * look only: a solid added to a boutique would be something a player can stand on and jump onto a till from. The wall
 * shelves' core (y 384..488) is no such thing: it fills the goods to the top of their back panel, out of a jump's reach.
 */
const HEAD_SOLIDS: Readonly<Record<string, readonly string[]>> = {
  pandorgas: [
    'white x -1198..-1128 z -1501..-1467 y 384..434',
    'white x -1199..-1197 z -1532..-1501 y 384..434',
    'white x -1129..-1127 z -1532..-1501 y 384..434',
    'white x -1232..-1184 z -1406..-1366 y 384..420',
  ],
  lucciano: [
    'desk x 1097..1229 z 1519..1533 y 384..392',
    'desk x 1097..1229 z 1519..1533 y 384..488',
    'white x 1128..1198 z 1467..1501 y 384..434',
    'white x 1197..1199 z 1501..1532 y 384..434',
    'white x 1127..1129 z 1501..1532 y 384..434',
    'wood x 1186..1232 z 1344..1400 y 384..414',
  ],
  'pe-leve': [
    'white x -284..-184 z -1501..-1467 y 384..434',
    'white x -285..-283 z -1532..-1501 y 384..434',
    'white x -185..-183 z -1532..-1501 y 384..434',
    'wood x -157..-107 z -1409..-1319 y 384..400',
  ],
  'linha-fina': [
    'desk x -76..76 z -1533..-1519 y 384..392',
    'desk x -76..76 z -1533..-1519 y 384..488',
    'white x -35..35 z -1501..-1467 y 384..434',
    'white x -36..-34 z -1532..-1501 y 384..434',
    'white x 34..36 z -1532..-1501 y 384..434',
    'wood x 48..76 z -1394..-1306 y 384..418',
  ],
  'papel-e-cor': [
    'desk x -76..76 z 1519..1533 y 384..392',
    'desk x -76..76 z 1519..1533 y 384..488',
    'white x -35..35 z 1467..1501 y 384..434',
    'white x 34..36 z 1501..1532 y 384..434',
    'white x -36..-34 z 1501..1532 y 384..434',
    'wood x -76..-48 z 1306..1394 y 384..418',
  ],
  multishop: [
    'desk x 900..1172 z -1533..-1519 y 384..392',
    'desk x 900..1172 z -1533..-1519 y 384..488',
    'white x 1001..1071 z -1501..-1467 y 384..434',
    'white x 1000..1002 z -1532..-1501 y 384..434',
    'white x 1070..1072 z -1532..-1501 y 384..434',
    'white x 942..986 z -1391..-1341 y 384..414',
    'white x 1086..1130 z -1391..-1341 y 384..414',
  ],
  ipera: [
    'desk x -1172..-900 z 1519..1533 y 384..392',
    'desk x -1172..-900 z 1519..1533 y 384..488',
    'white x -1071..-1001 z 1467..1501 y 384..434',
    'white x -1002..-1000 z 1501..1532 y 384..434',
    'white x -1072..-1070 z 1501..1532 y 384..434',
    'wood x -986..-942 z 1358..1414 y 384..414',
    'wood x -1130..-1086 z 1358..1414 y 384..414',
  ],
};

interface Shop {
  readonly name: string;
  readonly cx: number;
  /** The side of the map the shop stands on: -1 in the north half, +1 in the south one. */
  readonly sign: number;
  readonly half: number;
  readonly floor: Box;
  readonly browse: { readonly x: number; readonly z: number };
}

const centre = (box: Box) => ({ x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2 });

const within = (floor: Box, p: { x: number; z: number }) =>
  p.x > floor.min.x && p.x < floor.max.x && p.z > floor.min.z && p.z < floor.max.z;

const describeBox = (box: Box) =>
  `${box.mat} x ${box.min.x}..${box.max.x} z ${box.min.z}..${box.max.z} y ${box.min.y}..${box.max.y}`;

/** The shop's footprint from its landmark and its floor tile, and the browse spot the bots stand on. */
const shopAt = (brand: BoutiqueBrand): Shop => {
  const name = `${STORE_BRANDS[brand].name} (Mirante)`;
  const landmark = shopping.features.find((f) => f.kind === 'landmark' && f.name === name);
  assert.ok(landmark && landmark.kind === 'landmark', `${name} has a landmark`);
  const sign = Math.sign(landmark.z);
  const floor = shopping.boxes.find((box) => box.mat === 'tile' && Math.abs(box.min.y - DECK3) < SLACK_UNITS &&
    Math.abs(centre(box).x - landmark.x) < 2 && Math.sign(centre(box).z) === sign && Math.abs(centre(box).z) > Math.abs(FACADE_Z) - 40);
  assert.ok(floor, `${name} has a floor`);
  const browse = shopping.interiors.find((i) => i.y === DECK3 && Math.abs(i.x - landmark.x) < 40 && Math.abs(i.z - landmark.z) < 20);
  assert.ok(browse, `${name} has a browse spot`);
  return { name, cx: landmark.x, sign, half: (floor.max.x - floor.min.x) / 2, floor, browse };
};

/**
 * Goods boxes of a shop on one side of its centre line: look-only, above the tables, within the wall band, in front of
 * the panel and in front of the back shelves. Boards, panels, screens and tabletop goods are not counted.
 */
const goodsOnSide = (shop: Shop, side: -1 | 1): Box[] => {
  const backZ = shop.sign * Z;
  const frontZ = shop.sign * Math.abs(FACADE_Z);
  return shopping.boxes.filter((box) => {
    if (box.solid || box.mat === 'desk' || box.mat === 'screen') return false;
    if (box.min.y < DECK3 + TABLE_TOP_UNITS || box.max.y > DECK3 + GOODS_TOP_UNITS) return false;
    const c = centre(box);
    const fromWall = shop.half - Math.abs(c.x - shop.cx);
    const inRoom = Math.min(backZ, frontZ) <= c.z && c.z <= Math.max(backZ, frontZ);
    return inRoom && Math.abs(c.z - backZ) >= BACK_BAND_UNITS && Math.sign(c.x - shop.cx) === side &&
      fromWall > PANEL_UNITS && fromWall <= WALL_BAND_UNITS;
  });
};

describe('the Mirante boutiques that used to look empty', () => {
  for (const brand of STOCKED) {
    const shop = shopAt(brand);

    it(`${shop.name} has goods on both side walls of its room, not only on the back shelves`, () => {
      for (const side of [-1, 1] as const) {
        const goods = goodsOnSide(shop, side);
        assert.ok(goods.length >= MIN_GOODS_PER_SIDE,
          `${side < 0 ? 'left' : 'right'} side has ${goods.length} goods boxes, needs ${MIN_GOODS_PER_SIDE}`);
      }
    });

    it(`${shop.name} keeps the hull footprint at its browse spot clear of solids`, () => {
      const blocker = shopping.boxes.find((box) => box.solid && box.min.y < DECK3 + 112 && box.max.y > DECK3 &&
        box.min.x < shop.browse.x + HULL_HALF_UNITS && box.max.x > shop.browse.x - HULL_HALF_UNITS &&
        box.min.z < shop.browse.z + HULL_HALF_UNITS && box.max.z > shop.browse.z - HULL_HALF_UNITS);
      assert.equal(blocker, undefined, `solid ${blocker?.mat} at x ${blocker?.min.x}..${blocker?.max.x} blocks the browse spot`);
    });

    it(`${shop.name} adds no solid to its footprint beyond HEAD's fixtures`, () => {
      const solids = shopping.boxes
        .filter((box) => box.solid && box.min.y >= DECK3 - SLACK_UNITS && within(shop.floor, centre(box)))
        .map(describeBox);
      assert.deepEqual(solids, HEAD_SOLIDS[brand]);
    });
  }
});
