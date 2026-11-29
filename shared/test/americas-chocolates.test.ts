import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildShopping } from '../src/maps/shopping.ts';
import { STORE_HALF_WIDTH } from '../src/maps/shopping-stores.ts';
import type { Box } from '../src/maps/types.ts';

const shopping = buildShopping();
/** The KitKat wrapper red and the chocolate brown, as the store paints them. */
const KITKAT_RED = 0xd50f25;
const KITKAT_BROWN = 0x5a2e1a;
const GONDOLA_WIDTH = 80;
const GONDOLA_HEIGHT = 90;
/** The store's ceiling, in units from its floor. */
const CEILING_UNITS = 176;

function centreX(b: Box): number {
  return (b.min.x + b.max.x) / 2;
}

function centreZ(b: Box): number {
  return (b.min.z + b.max.z) / 2;
}

const stores = shopping.features.flatMap((f) => (f.kind === 'landmark' && f.name === 'Américas' ? [f] : []));

/** The free-standing gondola cores of one store on the ground floor. */
function gondolasOf(store: { x: number; z: number }): Box[] {
  return shopping.boxes.filter((b) => b.solid && b.min.y === 0 && b.max.y === GONDOLA_HEIGHT &&
    Math.abs(b.max.x - b.min.x - GONDOLA_WIDTH) < 0.01 &&
    Math.abs(centreX(b) - store.x) < STORE_HALF_WIDTH && Math.abs(centreZ(b) - store.z) < 300);
}

/** Goods stacked on one face (-1 toward the aisle before it, +1 after it) of a gondola core. */
function goodsOn(core: Box, face: -1 | 1): Box[] {
  const zc = centreZ(core);
  return shopping.boxes.filter((b) => !b.solid && b.min.y >= 0 && b.max.y <= GONDOLA_HEIGHT &&
    b.min.x >= core.min.x - 0.5 && b.max.x <= core.max.x + 0.5 &&
    Math.sign(centreZ(b) - zc) === face && Math.abs(centreZ(b) - zc) > 5);
}

describe('the KitKat gondola in the Américas store', () => {
  it('the Américas store is on the ground floor of the built map', () => {
    assert.ok(stores.length > 0);
  });

  for (const store of stores) {
    it(`${store.name} at (${store.x}, ${store.z}) has the middle gondola on both faces, red wrappers and brown fingers`, () => {
      const rows = gondolasOf(store).toSorted((a, b) => centreZ(a) - centreZ(b));
      assert.equal(rows.length, 3, 'three gondolas');
      const middle = rows[1];
      for (const face of [-1, 1] as const) {
        const tints = new Set(goodsOn(middle, face).map((b) => b.tint));
        assert.ok(tints.has(KITKAT_RED), `red wrappers on face ${face}`);
        assert.ok(tints.has(KITKAT_BROWN), `brown fingers on face ${face}`);
      }
    });

    it(`${store.name} has an oversized KitKat display on the cap of that gondola, under the ceiling`, () => {
      const middle = gondolasOf(store).toSorted((a, b) => centreZ(a) - centreZ(b))[1];
      const display = shopping.boxes.filter((b) => !b.solid && b.min.y >= GONDOLA_HEIGHT &&
        b.min.x >= middle.min.x - 0.5 && b.max.x <= middle.max.x + 0.5 &&
        Math.abs(centreZ(b) - centreZ(middle)) < 5);
      assert.ok(display.some((b) => b.tint === KITKAT_RED), 'a red wrapper half');
      assert.ok(display.some((b) => b.tint === KITKAT_BROWN), 'bare fingers');
      assert.ok(display.every((b) => b.max.y < CEILING_UNITS), 'below the ceiling');
    });
  }

  it('KitKat colours are only used on look-only boxes', () => {
    const kitKat = shopping.boxes.filter((b) => b.tint === KITKAT_RED || b.tint === KITKAT_BROWN);
    assert.ok(kitKat.length > 0);
    assert.ok(kitKat.every((b) => !b.solid));
  });

  it('the KitKat goods add no collision: none of their boxes is solid, however the rest of the map changes', () => {
    const kitKat = shopping.boxes.filter((b) => b.tint === KITKAT_RED || b.tint === KITKAT_BROWN);
    assert.ok(kitKat.length > 0, 'KitKat boxes are on the map');
    assert.deepEqual(kitKat.filter((b) => b.solid).map((b) => b.min), []);
  });
});

/** The white band across each KitKat wrapper and the display's wrapper half (`shopping-stores.ts`). */
const KITKAT_WHITE = 0xf4efe6;
/** A closed pack is 10 units tall and the display 14. An open pack is a 2 unit tray with fingers standing out, and has no band. */
const PACK_UNITS = 10;
const DISPLAY_UNITS = 14;

function heightOf(b: Box): number {
  return b.max.y - b.min.y;
}

/** Whether the centre of `inner` lies inside `outer`. */
function centreInside(outer: Box, inner: Box): boolean {
  const cy = (inner.min.y + inner.max.y) / 2;
  return outer.min.x <= centreX(inner) && centreX(inner) <= outer.max.x
    && outer.min.y <= cy && cy <= outer.max.y
    && outer.min.z <= centreZ(inner) && centreZ(inner) <= outer.max.z;
}

describe('the KitKat wrappers keep their white band', () => {
  const wrapped = shopping.boxes.filter((b) => b.tint === KITKAT_RED && heightOf(b) >= PACK_UNITS);

  it('the Américas gondolas carry closed packs and the oversized display', () => {
    assert.ok(wrapped.some((b) => Math.abs(heightOf(b) - PACK_UNITS) < 0.01), 'closed packs');
    assert.ok(wrapped.some((b) => Math.abs(heightOf(b) - DISPLAY_UNITS) < 0.01), 'the display');
  });

  it('every closed pack and the display have their white band across the wrapper', () => {
    const bands = shopping.boxes.filter((b) => b.tint === KITKAT_WHITE);
    assert.ok(bands.length > 0, 'white bands are on the map');
    const bare = wrapped.filter((w) => !bands.some((band) => centreInside(w, band)));
    assert.deepEqual(bare.map((b) => JSON.stringify(b.min)), []);
  });
});
