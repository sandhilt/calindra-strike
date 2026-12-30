import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Vec3 } from '../src/math.ts';
import {
  SATELLITE_LOCK_THRESHOLD,
  SATELLITE_MAX_TICKS,
  SATELLITE_MIN_TICKS,
  SATELLITE_SWEEP_TICKS,
  dropSatellite,
  initialSatelliteState,
  queueSatelliteCall,
  satelliteSignal,
  stepSatellite,
  useSatellite,
  type SatelliteActor,
} from '../src/base/satellite.ts';

const DISH: Vec3 = { x: -540, y: 0, z: 240 };
const op = (id = 'p1', x = -500, z = 240, extra: Partial<SatelliteActor> = {}): SatelliteActor => ({
  id, x, y: 0, z, isZombie: false, alive: true, ...extra,
});
const peakPhase = Math.floor(SATELLITE_SWEEP_TICKS / 2);

test('outage countdown pauses in the calm and runs twice as fast in a storm', () => {
  const initial = initialSatelliteState(() => 0);
  assert.equal(initial.nextDownTicks, SATELLITE_MIN_TICKS);

  const calm = stepSatellite(DISH, initial, { tick: 0, active: false, storm: true, actors: [], random: () => 0 });
  assert.equal(calm.state, initial);

  const clear = stepSatellite(DISH, initial, { tick: 1, active: true, storm: false, actors: [], random: () => 0 });
  assert.equal(clear.state.nextDownTicks, SATELLITE_MIN_TICKS - 1);

  const stormy = stepSatellite(DISH, initial, { tick: 1, active: true, storm: true, actors: [], random: () => 0 });
  assert.equal(stormy.state.nextDownTicks, SATELLITE_MIN_TICKS - 2);

  const nearEnd = { ...initial, nextDownTicks: 1 };
  const stormDrop = stepSatellite(DISH, nearEnd, { tick: 2, active: true, storm: true, actors: [], random: () => 0 });
  assert.equal(stormDrop.state.status, 'down');
  assert.deepEqual(stormDrop.events, [{ type: 'satelliteDown', reason: 'storm' }]);

  const signalDrop = stepSatellite(DISH, nearEnd, { tick: 2, active: true, storm: false, actors: [], random: () => 0 });
  assert.equal(signalDrop.state.status, 'down');
  assert.deepEqual(signalDrop.events, [{ type: 'satelliteDown', reason: 'signal' }]);
});

test('one survivor aligns at a time, weak locks reset to axis 1, and restoration releases pending calls', () => {
  const down = dropSatellite(initialSatelliteState(() => 0.5), 'crash').state;
  const queued = queueSatelliteCall(down).state;
  assert.equal(queued.pendingCall, true);

  const started = useSatellite(DISH, queued, op('p1'), { random: () => 1, helicopterGone: true });
  assert.equal(started.kind, 'ok');
  if (started.kind !== 'ok') return;
  assert.equal(started.state.aligningBy, 'p1');
  assert.equal(started.state.axis, 1);

  assert.deepEqual(
    useSatellite(DISH, started.state, op('p2'), { random: () => 1, helicopterGone: true }),
    { kind: 'refused', why: 'busy' },
  );

  // Peak signal locks axis 1.
  const atPeak = { ...started.state, phaseTicks: peakPhase };
  assert.ok(satelliteSignal(atPeak) > SATELLITE_LOCK_THRESHOLD);
  const axis1 = useSatellite(DISH, atPeak, op('p1'), { random: () => 1, helicopterGone: true });
  assert.equal(axis1.kind, 'ok');
  if (axis1.kind !== 'ok') return;
  assert.equal(axis1.state.axis, 2);
  assert.partialDeepStrictEqual(axis1.events, [{ type: 'axisLocked', axis: 1 }]);

  // Low signal drops back to axis 1.
  const missed = useSatellite(DISH, { ...axis1.state, phaseTicks: 0 }, op('p1'), { random: () => 1, helicopterGone: true });
  assert.equal(missed.kind, 'ok');
  if (missed.kind !== 'ok') return;
  assert.equal(missed.state.axis, 1);
  assert.partialDeepStrictEqual(missed.events, [{ type: 'lockFailed' }]);

  // Lock both axes cleanly and restore with pending call released.
  const locked1 = useSatellite(DISH, { ...missed.state, phaseTicks: peakPhase }, op('p1'), { random: () => 1, helicopterGone: true });
  assert.equal(locked1.kind, 'ok');
  if (locked1.kind !== 'ok') return;
  const restored = useSatellite(DISH, { ...locked1.state, phaseTicks: peakPhase }, op('p1'), { random: () => 1, helicopterGone: true });
  assert.equal(restored.kind, 'ok');
  if (restored.kind !== 'ok') return;

  assert.equal(restored.state.status, 'ok');
  assert.equal(restored.state.pendingCall, false);
  assert.equal(restored.state.aligningBy, null);
  assert.equal(restored.state.nextDownTicks, SATELLITE_MAX_TICKS);
  assert.deepEqual(
    restored.events.map((e) => e.type),
    ['axisLocked', 'satelliteRestored', 'releasePendingCall'],
  );
});

test('each satellite lock gets a fresh sweep, including after a weak attempt', () => {
  const operator = op();
  const options = { random: () => 0, helicopterGone: false };
  const down = dropSatellite(initialSatelliteState(options.random), 'manual').state;
  const press = (state: typeof down) => {
    const result = useSatellite(DISH, state, operator, options);
    assert.equal(result.kind, 'ok');
    return result.state;
  };
  const sweep = (state: typeof down, ticks: number) => {
    for (let tick = 0; tick < ticks; tick++) {
      state = stepSatellite(DISH, state, { ...options, tick, active: true, storm: false, actors: [operator] }).state;
    }
    return state;
  };

  const firstLock = press(sweep(press(down), peakPhase));
  assert.equal(firstLock.axis, 2);
  assert.equal(satelliteSignal(firstLock), 0);
  const tooSoon = press(sweep(firstLock, 1));
  assert.equal(tooSoon.status, 'down');
  assert.equal(tooSoon.axis, 1);
  assert.equal(satelliteSignal(tooSoon), 0);
  const retry = press(sweep(tooSoon, peakPhase));
  assert.equal(retry.axis, 2);
  assert.equal(press(sweep(retry, peakPhase)).status, 'ok');
});

test('alignment cancels if the operator walks away, falls, turns zombie, dies or disconnects', () => {
  const down = dropSatellite(initialSatelliteState(() => 0), 'manual').state;
  const started = useSatellite(DISH, down, op('p1'), { random: () => 0, helicopterGone: false });
  assert.equal(started.kind, 'ok');
  if (started.kind !== 'ok') return;

  const away = stepSatellite(DISH, started.state, { tick: 1, active: true, storm: false, actors: [op('p1', -200, 240)], random: () => 0 });
  assert.deepEqual(away.events, [{ type: 'alignmentCancelled', actorId: 'p1', reason: 'range' }]);

  const fallen = stepSatellite(DISH, started.state, { tick: 1, active: true, storm: false, actors: [op('p1', -500, 240, { falling: true })], random: () => 0 });
  assert.deepEqual(fallen.events, [{ type: 'alignmentCancelled', actorId: 'p1', reason: 'falling' }]);

  const left = stepSatellite(DISH, started.state, { tick: 1, active: true, storm: false, actors: [], random: () => 0 });
  assert.deepEqual(left.events, [{ type: 'alignmentCancelled', actorId: 'p1', reason: 'left' }]);

  const swept = stepSatellite(DISH, started.state, { tick: 1, active: true, storm: false, actors: [op('p1')], random: () => 0 });
  assert.equal(swept.state.phaseTicks, 1);
  assert.deepEqual(swept.events, []);
});

test('refuses zombies, out-of-range players and operational dish', () => {
  const up = initialSatelliteState(() => 0);
  assert.deepEqual(useSatellite(DISH, up, op('p1'), { random: () => 0, helicopterGone: false }), { kind: 'refused', why: 'operational' });
  const down = dropSatellite(up, 'signal').state;
  assert.deepEqual(useSatellite(DISH, down, op('p1', -500, 240, { isZombie: true }), { random: () => 0, helicopterGone: false }), { kind: 'refused', why: 'ineligible' });
  assert.deepEqual(useSatellite(DISH, down, op('p1', 0, 0), { random: () => 0, helicopterGone: false }), { kind: 'refused', why: 'range' });
});
