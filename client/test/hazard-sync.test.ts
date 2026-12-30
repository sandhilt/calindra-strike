import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AIR_MAX_TICKS, QUAKE_SHAKE_TICKS, SHORT_TIMING, TICK_RATE, getMaps, hazardRows, readHazards,
  type BaseHazards, type HazardRows, type HazardState,
} from '@calindra-strike/shared';
import {
  HazardSync, ageHazardRows, hazardMetersOf, hazardPicturesOf, hazardQuakeOffset, hazardSolidsOf, hazardStateOf, hulksOf, secondsLeft,
} from '../src/game/base/hazard-sync.ts';

function baseHazards(): BaseHazards {
  const places = getMaps().find((m) => m.id === 'base')?.hazards;
  if (!places) throw new Error('the base map has its hazard places');
  return places;
}
const places = baseHazards();

test('a snapshot without the hazard field holds nothing, and a new one replaces the last', () => {
  const sync = new HazardSync();
  assert.equal(sync.sample(0), null);
  sync.push({ s: [0, 1, 0] }, 1000);
  assert.ok(sync.sample(1000));
  sync.push(undefined, 2000);
  assert.equal(sync.sample(2000), null);
  sync.push({ s: [1, 2, 10] }, 3000);
  sync.clear();
  assert.equal(sync.sample(3000), null);
});

test('ages run on between snapshots from the server clock, so the views do not jump', () => {
  const sync = new HazardSync();
  sync.push({ s: [0, 2, 100] }, 5000);
  const oneSecondLater = 5000 + 1000;
  const aged = sync.sample(oneSecondLater);
  const row = aged?.s;
  assert.ok(row && Math.abs(row[2] - (100 + TICK_RATE)) < 1e-6, 'a second later the age has run on by a second');
  assert.deepEqual(sync.sample(5000)?.s, [0, 2, 100], 'at the snapshot time the age is the snapshot age');
});

test('a sealed room holds at the end of its phase, and a warning at its end, so the clock does not open a door early', () => {
  const warn = ageHazardRows({ s: [0, 1, 0] }, 10 * TICK_RATE).s;
  assert.deepEqual(warn, [0, 1, SHORT_TIMING.warnTicks]);
  const sealed = ageHazardRows({ s: [0, 2, 0] }, 1000 * TICK_RATE).s;
  assert.deepEqual(sealed, [0, 2, SHORT_TIMING.endTicks]);
});

test('the mine fuse counts down to zero and the body statuses wear off, while the dose stays', () => {
  const aged = ageHazardRows({
    m: [[0, 1, 30]],
    b: [[7, 40, 12, AIR_MAX_TICKS, 50, 0, 5]],
  }, 60);
  assert.deepEqual(aged.m, [[0, 1, 0]]);
  assert.deepEqual(aged.b, [[7, 40, 12, AIR_MAX_TICKS, 0, 0, 0]]);
});

test('the rubble that has landed and turned solid is the one solid, and only then', () => {
  const quakeRows: HazardRows = { q: [-1, 2, 1, 40, 1, 0] };
  const solid = hazardSolidsOf(hazardStateOf(quakeRows, places), places);
  assert.deepEqual(solid, [places.rubble[1]]);
  const falling: HazardRows = { q: [-1, 2, 1, 40, 0, 0] };
  assert.deepEqual(hazardSolidsOf(hazardStateOf(falling, places), places), []);
});

test('the collision hulks come in the server order: the escape solids, then the rubble', () => {
  const escape = [places.rubble[0]];
  const rubble = [places.rubble[2]];
  assert.deepEqual(hulksOf(escape, rubble), [places.rubble[0], places.rubble[2]]);
});

test('the viewer meters show only what is off its rest: air under water, dose and cold above zero', () => {
  const rest = { id: 1, dose: 0, cold: 0, air: AIR_MAX_TICKS, ice: 0, stun: 0, slow: 0 };
  assert.deepEqual(hazardMetersOf(undefined), []);
  assert.deepEqual(hazardMetersOf(rest), []);
  assert.deepEqual(hazardMetersOf({ ...rest, air: AIR_MAX_TICKS / 2 }), [{ key: 'air', share: 0.5 }]);
  assert.deepEqual(hazardMetersOf({ ...rest, dose: 30, cold: 5 }), [{ key: 'dose', share: 0.3 }, { key: 'cold', share: 0.05 }]);
});

test('the quake sways the view while it shakes, fades to nothing, and is still under reduced motion', () => {
  assert.deepEqual(hazardQuakeOffset(null, 1, false), { x: 0, y: 0, z: 0 });
  assert.deepEqual(hazardQuakeOffset(0, 1, true), { x: 0, y: 0, z: 0 });
  assert.deepEqual(hazardQuakeOffset(QUAKE_SHAKE_TICKS, 1, false), { x: 0, y: 0, z: 0 });
  const early = hazardQuakeOffset(0, 1, false);
  assert.ok(Math.hypot(early.x, early.y, early.z) > 0);
});

test('the view draws the rule state: the fire is the short circuit, the flood its level', () => {
  const state: HazardState = readHazards({ s: [2, 2, 30], f: [0.5, 1] }, places);
  const pictures = hazardPicturesOf(state, { tick: 99, powered: false });
  assert.deepEqual(pictures.fire, state.short);
  assert.deepEqual(pictures.flood, state.flood);
  assert.equal(pictures.tick, 99);
  assert.equal(pictures.powered, false);
  assert.equal(pictures.drips, undefined, 'drips are not on the wire, so they stay at rest');
});

test('a countdown reads whole seconds, never below zero', () => {
  assert.equal(secondsLeft(5.2 * TICK_RATE), 6);
  assert.equal(secondsLeft(-30), 0);
});

test('the rest state has no rows on the wire, so an idle base sends nothing', () => {
  assert.deepEqual(hazardRows(readHazards({}, places)), {});
});
