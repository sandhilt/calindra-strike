import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_HAZARDS } from '../src/maps/base/hazards.ts';
import { hazardRows, readHazards, type HazardRows, type HazardState } from '../src/base/hazard-wire.ts';
import { AIR_MAX_TICKS } from '../src/base/hazards/flood.ts';
import { DUCT_KINDS } from '../src/base/hazards/duct-events.ts';

const resting = (): HazardState => readHazards({}, BASE_HAZARDS);

test('nothing at rest costs no rows', () => {
  assert.deepStrictEqual(hazardRows(resting()), {});
});

test('the water level goes over the wire exactly', () => {
  const level = 0.1234567890123;
  const state = { ...resting(), flood: { level, filling: true } };
  const rows = hazardRows(state);
  assert.deepStrictEqual(rows.f, [level, 1]);
  assert.equal(readHazards(rows, BASE_HAZARDS).flood.level, level);
});

test('rows read back to the same state they describe', () => {
  const rows: HazardRows = {
    f: [0.5, 0],
    s: [2, 2, 310],
    p: [4, 1, 12],
    h: [7, 90, 1],
    q: [45, 1, 0, 30, 1, 2],
    v: [1234, 1],
    d: [3, 4, 77],
    n: [1, 400],
    a: [[0, 5, 300], [1, 9, 12]],
    m: [[3, 1, 20], [7, 2, 3500]],
    l: [1, 40, 1200.5, 0, -300.25, 2, 9],
    b: [[1, 33.5, 0, AIR_MAX_TICKS, 0, 0, 0], [2, 0, 12.25, 540, 120, 0, 50]],
  };
  const state = readHazards(rows, BASE_HAZARDS);
  assert.deepStrictEqual(hazardRows(state), rows);
});

test('only the rows that are not at rest are sent', () => {
  const rows = hazardRows({ ...resting(), short: { phase: 'sealed', next: 1, room: 1, age: 200 } });
  assert.deepStrictEqual(rows, { s: [1, 2, 200] });
});

test('mines that are not armed are sent, armed ones are not', () => {
  const armed = BASE_HAZARDS.mines.map(() => ({ phase: 'armed' as const }));
  const mines = armed.map((m, i) => (i === 4 ? { phase: 'fuse' as const, left: 9 } : m));
  const rows = hazardRows({ ...resting(), mines });
  assert.deepStrictEqual(rows.m, [[4, 1, 9]]);
  assert.equal(readHazards(rows, BASE_HAZARDS).mines.length, BASE_HAZARDS.mines.length);
});

test('a duct event keeps its kind as an index into DUCT_KINDS', () => {
  const rows = hazardRows({ ...resting(), duct: { phase: 'running', next: 1, spot: 2, kind: 'rad', age: 60 } });
  assert.deepStrictEqual(rows.d, [2, DUCT_KINDS.indexOf('rad'), 60]);
  const back = readHazards(rows, BASE_HAZARDS).duct;
  assert.equal(back.phase === 'running' && back.kind, 'rad');
});

test('a body at rest is left out, and a body in the cloud is sent with its numbers', () => {
  const state = {
    ...resting(),
    bodies: [
      { id: 1, dose: 0, cold: 0, air: AIR_MAX_TICKS, ice: 0, stun: 0, slow: 0 },
      { id: 2, dose: 12.345, cold: 99.999, air: 10, ice: 7, stun: 0, slow: 0 },
    ],
  };
  assert.deepStrictEqual(hazardRows(state).b, [[2, 12.35, 100, 10, 7, 0, 0]]);
});
