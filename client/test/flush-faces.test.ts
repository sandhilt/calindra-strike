import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coplanarOverlaps, getMaps, type Box } from '@calindra-strike/shared';
import { FLUSH_LIFT_UNITS, flushLifts, liftOf } from '../src/game/render/flush-faces.ts';

const normal = (axis: 'x' | 'y' | 'z', side: 'min' | 'max'): [number, number, number] => {
  const s = side === 'max' ? 1 : -1;
  return [axis === 'x' ? s : 0, axis === 'y' ? s : 0, axis === 'z' ? s : 0];
};

test('no two flush faces of different looks are drawn on one plane, on any map', () => {
  for (const map of getMaps()) {
    const lifts = flushLifts(map.boxes);
    for (const { axis, side, boxes: [a, b] } of coplanarOverlaps(map.boxes)) {
      const n = normal(axis, side);
      const apart = Math.abs(liftOf(lifts, a, n) - liftOf(lifts, b, n));
      assert.ok(apart > FLUSH_LIFT_UNITS - 1e-9, `${map.id} ${axis}-${side} at ${a.min.x},${a.min.y},${a.min.z}: ${apart}`);
    }
  }
});

// The deepest stack is the baubles of the Natal tree, eleven flush boxes.
test('the lift stays under a unit, and the boxes are not changed', () => {
  for (const map of getMaps()) {
    const before = structuredClone(map.boxes.slice(0, 50));
    for (const faces of flushLifts(map.boxes).values()) for (const lift of Object.values(faces)) assert.ok(lift < 0.6, `${map.id}: ${lift}`);
    assert.deepEqual(map.boxes.slice(0, 50), before);
  }
});

test('a small band wins over the wall it is flush with', () => {
  const [sample] = getMaps()[0].boxes;
  const wall: Box = { ...sample, visible: true, mat: 'concrete', min: { x: 0, y: 0, z: 0 }, max: { x: 100, y: 100, z: 10 } };
  const band: Box = { ...wall, mat: 'lime', min: { x: 20, y: 40, z: 2 }, max: { x: 60, y: 50, z: 10 } };
  const lifts = flushLifts([band, wall]);
  assert.equal(liftOf(lifts, band, [0, 0, 1]), FLUSH_LIFT_UNITS);
  assert.equal(liftOf(lifts, wall, [0, 0, 1]), 0);
  assert.equal(liftOf(lifts, band, [0, 0, -1]), 0, 'its hidden back stays');
});
