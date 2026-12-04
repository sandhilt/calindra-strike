import assert from 'node:assert/strict';
import test from 'node:test';
import { buildShopping } from '../src/maps/shopping.ts';
import { coplanarOverlaps } from '../src/maps/coplanar.ts';

// The display car stands at x 860, z -250 (shopping-cover.ts). Glass whose face lies in the plane of another finish's face flickers as the camera moves.
test('no pane of the display car shares a face plane with another finish', () => {
  const map = buildShopping();
  const car = map.boxes.filter((b) => b.min.x > 700 && b.max.x < 1000 && b.min.z > -330 && b.max.z < -150);
  assert.ok(car.some((b) => b.mat === 'glass'), 'the car has glass');
  const flickering = coplanarOverlaps(car).filter((o) => o.boxes.some((b) => b.mat === 'glass') && o.boxes[0].mat !== o.boxes[1].mat);
  assert.deepEqual(flickering.map((o) => ({ axis: o.axis, side: o.side, plane: o.plane })), []);
});
