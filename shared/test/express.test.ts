import { it } from 'node:test';
import assert from 'node:assert/strict';
import { capturePoints, expressAtTicks, stepExpress, TICK_RATE, type ExpressState } from '../src/index.ts';

it('schedules one Express start per slice and leaves room for its 40 seconds when possible', () => {
  const start = 10;
  const matchTicks = 300 * TICK_RATE;
  assert.deepEqual(expressAtTicks(start, matchTicks, [0, 0]), [start + 75 * TICK_RATE, start + 150 * TICK_RATE]);
  assert.deepEqual(expressAtTicks(start, matchTicks, [0.99999, 0.99999]), [start + 110 * TICK_RATE, start + 185 * TICK_RATE]);
});

it('doubles capture points from its start up to its deadline', () => {
  const off: ExpressState = { kind: 'off' };
  assert.equal(stepExpress(off, 99, 100), off);
  assert.equal(stepExpress(off, 100), off);
  assert.equal(capturePoints(off), 1);
  const on = stepExpress(off, 100, 100);
  const end = 100 + 40 * TICK_RATE;
  assert.deepEqual(on, { kind: 'on', untilTick: end });
  assert.equal(capturePoints(stepExpress(on, end - 1)), 2);
  assert.equal(capturePoints(stepExpress(on, end)), 1);
});
