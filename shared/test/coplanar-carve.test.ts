import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getMaps, vec3, type Box } from '../src/index.ts';
import { carveCoplanarOverlaps, coplanarOverlaps, subtractBox } from '../src/maps/coplanar.ts';

const box = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, mat: Box['mat'] = 'white', o: Partial<Box> = {}): Box =>
  ({ min: vec3(x1, y1, z1), max: vec3(x2, y2, z2), mat, solid: true, shootThrough: false, visible: true, ...o });

/** Whether a point lies in a box, as the solids and the bullet blockers see it. */
const inside = (b: Box, x: number, y: number, z: number) =>
  x >= b.min.x && x < b.max.x && y >= b.min.y && y < b.max.y && z >= b.min.z && z < b.max.z;

/** Whether a sample grid of the scene gives the same solids and the same bullet blockers before and after. */
function sameCoverage(before: readonly Box[], after: readonly Box[]): boolean {
  const step = 0.37;
  const low = Math.min(...before.map((b) => b.min.x)), high = Math.max(...before.map((b) => b.max.x));
  for (let x = low; x < high; x += step) for (let y = 0.1; y < 6; y += step) for (let z = low; z < high; z += step) {
    const solid = (set: readonly Box[]) => set.some((b) => b.solid && inside(b, x, y, z));
    const blocks = (set: readonly Box[]) => set.some((b) => !b.shootThrough && inside(b, x, y, z));
    if (solid(before) !== solid(after) || blocks(before) !== blocks(after)) return false;
  }
  return true;
}

describe('carving flush faces out of the map boxes', () => {
  it('a sign on a wall keeps its face and the wall gives up the overlap', () => {
    const wall = box(0, 0, 0, 4, 4, 4);
    const sign = box(1, 1, 1, 3, 3, 3, 'charcoal', { tint: 0x2a2522 });
    const carved = carveCoplanarOverlaps([wall, sign]);
    assert.deepEqual(coplanarOverlaps(carved), []);
    assert.ok(carved.some((b) => b.mat === 'charcoal' && b.visible && b.min.x === 1));
    assert.ok(sameCoverage([wall, sign], carved));
  });

  it('a decoration over a solid keeps the solid: the cut stays as an undrawn copy', () => {
    const wall = box(0, 0, 0, 4, 4, 4);
    const trim = box(0, 1, 0, 4, 2, 4, 'lime', { solid: false, shootThrough: true });
    const carved = carveCoplanarOverlaps([wall, trim]);
    assert.deepEqual(coplanarOverlaps(carved), []);
    assert.ok(carved.some((b) => b.mat === 'lime' && b.visible));
    assert.ok(carved.some((b) => b.mat === 'white' && !b.visible && b.solid));
    assert.ok(sameCoverage([wall, trim], carved));
  });

  it('two solids that share a face keep the solid and the bullet blockers they had', () => {
    const a = box(0, 0, 0, 4, 4, 4, 'white');
    const b = box(2, 0, 0, 6, 4, 4, 'desk', { shootThrough: true });
    const carved = carveCoplanarOverlaps([a, b]);
    assert.deepEqual(coplanarOverlaps(carved), []);
    assert.ok(sameCoverage([a, b], carved));
  });

  it('subtracting a box leaves its pieces, none of them empty', () => {
    const pieces = subtractBox(box(0, 0, 0, 4, 4, 4), box(1, 1, 1, 3, 3, 3));
    assert.equal(pieces.length, 6);
    assert.ok(pieces.every((p) => p.max.x > p.min.x && p.max.y > p.min.y && p.max.z > p.min.z));
    assert.deepEqual(subtractBox(box(0, 0, 0, 4, 4, 4), box(5, 5, 5, 6, 6, 6)).length, 1);
  });
});

for (const map of getMaps()) {
  it(`${map.id}: no flush faces of different looks are left after the carve, glass panes apart`, () => {
    const hits = coplanarOverlaps(map.boxes).filter((h) => h.boxes.every((b) => b.mat !== 'glass'));
    assert.deepEqual(hits.slice(0, 5).map((h) => `${h.axis}${h.side} at ${h.plane}`), []);
  });
}
