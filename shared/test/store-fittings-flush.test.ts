import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STORE_BRANDS, type ShopBrand } from '../src/maps/brands.ts';
import { MapBuilder } from '../src/maps/builder.ts';
import { Room } from '../src/maps/room.ts';
import { dressStore } from '../src/maps/shopping-stores.ts';
import type { Box } from '../src/maps/types.ts';

/**
 * A shop's fittings stand against its walls, never through them. The shell's walls are thin (2 units), so a shelf
 * placed against the room's nominal edge instead of the wall's inner face fills the wall and reaches its far face.
 * Both Shopping maps dress their ground floor stores with `dressStore`, so one check over every brand covers both.
 */

/** A wall slab is this tall; the floor, the trim and the displays are shorter (units). */
const WALL_HEIGHT_UNITS = 100;
/** The back wall runs the full width of the store, a side wall most of its depth (units). */
const BACK_WALL_SPAN_UNITS = 600;
const SIDE_WALL_SPAN_UNITS = 200;
/** Faces nearer than this only touch the far face, they do not reach through it (units). */
const SLACK_UNITS = 1e-6;

const SHOPS = (Object.keys(STORE_BRANDS) as ShopBrand[]).filter((brand) => STORE_BRANDS[brand].kind === 'shop');

/** Each wall's two faces: `inner` is the surface a fitting stands on, `far` the one it must never reach. */
interface Shell {
  back: { inner: number; far: number };
  left: { inner: number; far: number };
  right: { inner: number; far: number };
  slabs: Set<Box>;
}

function dressing(brand: ShopBrand): Box[] {
  const b = new MapBuilder();
  dressStore(new Room(b, 0, 0, 0), brand);
  return b.boxes;
}

function shellOf(boxes: readonly Box[]): Shell {
  const tall = boxes.filter((b) => b.max.y - b.min.y > WALL_HEIGHT_UNITS);
  const back = tall.find((b) => b.max.x - b.min.x > BACK_WALL_SPAN_UNITS);
  const sides = tall.filter((b) => b.max.z - b.min.z > SIDE_WALL_SPAN_UNITS).toSorted((p, q) => p.min.x - q.min.x);
  assert.ok(back, 'the shell draws a back wall');
  assert.equal(sides.length, 2, 'the shell draws two side walls');
  const [left, right] = sides;
  return {
    back: { inner: back.max.z, far: back.min.z },
    left: { inner: left.max.x, far: left.min.x },
    right: { inner: right.min.x, far: right.max.x },
    slabs: new Set([back, left, right]),
  };
}

/** The fittings that reach a wall's far face. The wall itself and the shell duct, which is run through the wall, do not count. */
function through(boxes: readonly Box[], shell: Shell): Box[] {
  return boxes.filter((b) => !b.duct && !shell.slabs.has(b)
    && (b.min.z <= shell.back.far + SLACK_UNITS || b.min.x <= shell.left.far + SLACK_UNITS || b.max.x >= shell.right.far - SLACK_UNITS));
}

function label(b: Box): string {
  return `${b.mat} ${b.tint?.toString(16) ?? ''} x ${b.min.x}..${b.max.x} y ${b.min.y}..${b.max.y} z ${b.min.z}..${b.max.z}`;
}

describe('shop fittings stand against the walls', () => {
  for (const brand of SHOPS) {
    it(`${brand}: nothing reaches through a wall to its far face`, () => {
      const boxes = dressing(brand);
      assert.deepEqual(through(boxes, shellOf(boxes)).map(label), []);
    });
  }

  /** The three bookcases are the Livraria's only knee-high solid plinths, one per wall. */
  it('the Travessura bookcases stand on the wall faces', () => {
    const boxes = dressing('travessura');
    const shell = shellOf(boxes);
    const plinths = boxes.filter((b) => b.solid && b.mat === 'desk' && b.max.y - b.min.y === 6).toSorted((p, q) => p.min.x - q.min.x);
    assert.equal(plinths.length, 3);
    const [left, back, right] = plinths;
    assert.equal(left.min.x, shell.left.inner, 'the left bookcase stands on the side wall');
    assert.equal(right.max.x, shell.right.inner, 'the right bookcase stands on the side wall');
    assert.equal(back.min.z, shell.back.inner, 'the back bookcase stands on the back wall');
  });
});
