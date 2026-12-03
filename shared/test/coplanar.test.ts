import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, MapBuilder } from '../src/maps/index.ts';
import { coplanarOverlaps } from '../src/maps/coplanar.ts';
import { DECK } from '../src/maps/shopping-levels.ts';

test('coplanar faces must share an outward direction and positive area', () => {
  const b = new MapBuilder();
  b.deco(0, 1, 0, 4, 4, 4, 'white');
  b.deco(4, 2, 0, 6, 4, 4, 'charcoal'); // touches the edge, with opposite-facing sides
  b.deco(1, 4, 1, 3, 5, 3, 'charcoal'); // bottom against top
  b.add(1, 2, 1, 3, 4, 3, 'white', { visible: false, tint: 0x000000 });
  b.add(1, 2, 1, 3, 4, 3, 'clip');
  b.deco(1, 2, 1, 3, 4, 3, 'white', 0xffffff);
  assert.deepEqual(coplanarOverlaps(b.boxes), []);
});

test('coplanar checker reports near-equal planes and subtracts opaque cover', () => {
  const b = new MapBuilder();
  b.deco(0, 1, 0, 4, 4, 4, 'white');
  b.deco(1, 2, 1, 3, 4.005, 3, 'white', 0x2a2522);
  b.deco(1, 3, 1, 2, 5, 3, 'white');
  const topOverlaps = () => coplanarOverlaps(b.boxes)
    .filter(hit => hit.axis === 'y' && hit.side === 'max')
    .flatMap(hit => hit.exposed);
  assert.deepEqual(topOverlaps(), [{ u1: 2, u2: 3, v1: 1, v2: 3 }]);
  b.deco(2, 3, 1, 3, 5, 3, 'glass');
  assert.deepEqual(topOverlaps(), [{ u1: 2, u2: 3, v1: 1, v2: 3 }]);
  b.deco(2, 3, 1, 3, 6, 3, 'white');
  assert.deepEqual(topOverlaps(), []);
});

for (const map of getMaps().filter(map => map.id === 'shopping' || map.id === 'shopping-natal')) {
  test(`${map.id} food court menu boards and partitions have a single exposed top finish`, () => {
    const conflicts = coplanarOverlaps(map.boxes).filter(hit =>
      hit.axis === 'y' && hit.side === 'max'
      && hit.boxes.some(box => box.solid && box.min.y === DECK && box.mat === 'white')
      && hit.boxes.some(box => !box.solid && box.mat === 'white' && box.tint === 0x2a2522),
    );
    const locations = conflicts.map(({ boxes: [box], plane }) => `(${box.min.x}, ${plane}, ${box.min.z})`);
    assert.equal(conflicts.length, 0, `Conflicting tops: ${locations.join(', ')}`);
  });
}
