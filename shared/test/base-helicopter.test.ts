import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  helicopterBox, initialHelicopterState, stepHelicopter,
  type HelicopterActor, type HelicopterInput, type HelicopterState,
} from '../src/base/helicopter.ts';
import { TICK_RATE } from '../src/constants.ts';
import { BASE_ESCAPE } from '../src/maps/base/escape.ts';

const pad = BASE_ESCAPE.helicopterPad;
const ticks = (seconds: number): number => seconds * TICK_RATE;
const person = (id: string, x = 110, y = pad.y): HelicopterActor => ({
  id, at: { x, y, z: pad.z }, alive: true, survivor: true, able: true, hasNeededPart: false,
});

function step(state: HelicopterState, tick: number, overrides: Partial<HelicopterInput> = {}) {
  return stepHelicopter(pad, state, {
    tick, active: true, actors: [], useBy: [], callRequested: false,
    rebooted: true, fuelReady: true, civiliansOutside: 0, random: () => 0, ...overrides,
  });
}

const call = (tick = 0): HelicopterState => step(initialHelicopterState(), tick, { callRequested: true }).state;
const landed = (random = () => 0): HelicopterState => step(step(call(), ticks(12)).state, ticks(25), { random }).state;

test('a calm round starts with an empty pad and cannot call or draw random numbers', () => {
  const state = initialHelicopterState();
  assert.equal(helicopterBox(pad, state), null);
  assert.deepEqual(step(state, 200, { active: false, callRequested: true, random: () => assert.fail('calm draw') }), { state, events: [] });
});

test('a call takes 12 seconds followed by 13 to land, then waits for a clear pad', () => {
  const state = initialHelicopterState();
  const { state: called, events } = step(state, 100, { callRequested: true });
  assert.deepEqual(events, [{ type: 'helicopterCalled', firstCall: true }]);
  assert.equal(step(called, 100 + ticks(12) - 1, { callRequested: true }).state, called);
  const landing = step(called, 100 + ticks(12));
  assert.deepEqual(landing.events, [{ type: 'landingStarted' }]);
  assert.equal(helicopterBox(pad, landing.state), null);
  assert.equal(step(landing.state, 100 + ticks(25) - 1).state, landing.state);
  const zombie = { ...person('zombie', 95), survivor: false };
  const belowRoof = person('under-pad', 0, 0);
  assert.equal(step(landing.state, 100 + ticks(25), { actors: [zombie, belowRoof] }).state, landing.state);
  const touchdown = step(landing.state, 101 + ticks(25), { actors: [{ ...zombie, alive: false }, belowRoof], random: () => 0.5 });
  assert.deepEqual(touchdown.events, [{ type: 'helicopterLanded' }]);
  assert.deepEqual(touchdown.state, {
    phase: 'ok', sinceTick: 101 + ticks(25), breakAtTick: 101 + ticks(325), takeOffAtTick: null,
  });
  assert.deepEqual(helicopterBox(pad, touchdown.state), { minX: -52, minY: 176, minZ: -72, maxX: 52, maxY: 270, maxZ: 72 });
});

test('a crash returned by the aircraft rules releases the pad for a replacement', () => {
  const landing = step(call(), ticks(12)).state;
  const crashed = step(landing, ticks(12) + 1, { rescueCrashed: true, random: () => assert.fail('aircraft owns the roll') });
  assert.deepEqual(crashed, { state: { phase: 'gone', firstCall: false }, events: [{ type: 'landingCrashed' }] });
  assert.deepEqual(step(crashed.state, ticks(13), { callRequested: true }).events, [{ type: 'helicopterCalled', firstCall: false }]);
});

test('the breakdown roll distinguishes a repairable fault and an immediate critical warning', () => {
  const state = landed();
  const due = ticks(265);
  assert.equal(step(state, due - 1, { random: () => assert.fail('early breakdown') }).state, state);
  const draws = [0.849, 0.95];
  const broken = step(state, due, { random: () => draws.shift() ?? assert.fail('unexpected draw') });
  assert.deepEqual(broken, {
    state: { phase: 'broken', sinceTick: due, part: 'vela', repair: null },
    events: [{ type: 'helicopterBroke', part: 'vela' }],
  });
  assert.equal(draws.length, 0);
  assert.deepEqual(step(state, due, { random: () => 0.85 }), {
    state: { phase: 'critical', sinceTick: due }, events: [{ type: 'helicopterCritical' }],
  });
});

test('one eligible carrier starts a repair and spends the part once after seven seconds', () => {
  const due = ticks(265);
  const broken = step(landed(), due).state;
  const carrier = { ...person('carrier'), hasNeededPart: true };
  const actors = [person('empty'), carrier, { ...person('zombie'), survivor: false, hasNeededPart: true }];
  const start = due + 1;
  const done = start + ticks(7);
  const repairing = step(broken, start, { actors, useBy: ['empty', 'zombie', 'carrier'] });
  assert.deepEqual(repairing.events, [
    { type: 'padUseRefused', actorId: 'empty', why: 'part' },
    { type: 'repairStarted', actorId: 'carrier', doneAtTick: done },
  ]);
  assert.equal(step(repairing.state, done - 1, { actors }).state, repairing.state);
  const repaired = step(repairing.state, done, { actors, random: () => 0.5 });
  assert.deepEqual(repaired.events, [{ type: 'helicopterRepaired', actorId: 'carrier', part: 'pa' }]);
  assert.deepEqual(repaired.state, { phase: 'ok', sinceTick: done, breakAtTick: done + ticks(175), takeOffAtTick: null });
  assert.deepEqual(step(repaired.state, done + 1, { actors }).events, []);
});

test('leaving range, dying, turning, leaving the match or losing the part cancels a repair', () => {
  const due = ticks(265);
  const broken = step(landed(), due).state;
  const actor = { ...person('carrier'), hasNeededPart: true };
  const state = step(broken, due + 1, { actors: [actor], useBy: [actor.id] }).state;
  const cases = [
    { actors: [{ ...actor, at: { ...actor.at, x: 151 } }], why: 'moved' },
    { actors: [{ ...actor, at: { ...actor.at, y: 0 } }], why: 'moved' },
    { actors: [{ ...actor, alive: false }], why: 'unavailable' },
    { actors: [{ ...actor, survivor: false }], why: 'unavailable' },
    { actors: [{ ...actor, able: false }], why: 'unavailable' },
    { actors: [], why: 'unavailable' },
    { actors: [{ ...actor, hasNeededPart: false }], why: 'part' },
  ];
  for (const { actors, why } of cases) {
    const stopped = step(state, due + 1 + ticks(7), { actors });
    assert.deepEqual(stopped.events, [{ type: 'repairCancelled', actorId: actor.id, why }]);
    assert.equal(stopped.state.phase, 'broken');
    assert.deepEqual(step(stopped.state, due + 2 + ticks(7), { actors: [actor] }).events, []);
  }
});

test('the 200-second deadline allows an ongoing repair to finish but cannot start a late one', () => {
  const due = ticks(265);
  const broken = step(landed(), due).state;
  const expiry = due + ticks(200);
  const actor = { ...person('carrier'), hasNeededPart: true };
  const use = { actors: [actor], useBy: [actor.id] };
  assert.equal(step(broken, expiry - 1).state, broken);
  assert.deepEqual(step(broken, expiry, use).events, [{ type: 'helicopterCritical' }]);
  const ongoing = step(broken, expiry - 1, use).state;
  assert.equal(step(ongoing, expiry, { actors: [actor] }).state, ongoing);
  assert.equal(step(ongoing, expiry - 1 + ticks(7), { actors: [actor] }).state.phase, 'ok');
  assert.deepEqual(step(ongoing, expiry).events, [
    { type: 'repairCancelled', actorId: actor.id, why: 'unavailable' }, { type: 'helicopterCritical' },
  ]);
});

test('warning, blast, fire and wreck removal run on ticks and apply the preview damage bands', () => {
  const criticalAt = ticks(265);
  const critical = step(landed(), criticalAt, { random: () => 0.99 }).state;
  const blastAt = criticalAt + ticks(6);
  const actors = [person('near', 60), { ...person('zombie', 100), survivor: false, able: false },
    { ...person('high-zombie', 0, pad.y + 90), survivor: false }, person('far', 260), person('under', 0, 0),
    { ...person('dead', 0), alive: false }];
  assert.equal(step(critical, blastAt - 1, { actors }).state, critical);
  const blast = step(critical, blastAt, { actors });
  assert.deepEqual(blast.events, [
    { type: 'helicopterExploded' },
    { type: 'helicopterDamage', actorId: 'near', damage: 104, cause: 'blast' },
    { type: 'helicopterDamage', actorId: 'zombie', damage: 900, cause: 'blast' },
  ]);
  assert.ok(helicopterBox(pad, blast.state));
  assert.deepEqual(step(blast.state, blastAt + ticks(0.5), { actors }).events, [
    { type: 'helicopterDamage', actorId: 'near', damage: 12 / TICK_RATE, cause: 'fire' },
  ]);
  assert.deepEqual(step(blast.state, blastAt + ticks(20), { actors }).events, [
    { type: 'helicopterDamage', actorId: 'near', damage: 24 / TICK_RATE, cause: 'fire' },
  ]);
  assert.deepEqual(step(blast.state, blastAt + ticks(29), { actors }).events, []);
  assert.equal(step(blast.state, blastAt + ticks(35) - 1).state, blast.state);
  const gone = step(blast.state, blastAt + ticks(35));
  assert.deepEqual(gone, { state: { phase: 'gone', firstCall: false }, events: [{ type: 'wreckGone' }] });
  assert.equal(helicopterBox(pad, gone.state), null);
});

test('a last call requires the reboot, enough fuel and no living civilians outside', () => {
  const state = landed();
  const use = { actors: [person('caller')], useBy: ['caller'] };
  const cases = [
    { input: { rebooted: false }, why: 'reboot' },
    { input: { fuelReady: false }, why: 'fuel' },
    { input: { civiliansOutside: 1 }, why: 'civilians' },
  ];
  for (const { input, why } of cases) {
    assert.deepEqual(step(state, ticks(26), { ...use, ...input }), {
      state, events: [{ type: 'padUseRefused', actorId: 'caller', why }],
    });
  }
  assert.equal(step(state, ticks(26), { actors: [person('caller', 0, 0)], useBy: ['caller'] }).state, state);
});

test('ten seconds later only the eligible survivors now in reach take off, even if the caller left', () => {
  const state = landed();
  const start = ticks(26);
  const actors = [person('caller'), person('second')];
  const called = step(state, start, { actors, useBy: ['caller', 'second'] });
  const takeOffAtTick = start + ticks(10);
  assert.deepEqual(called.events, [{ type: 'lastCallStarted', actorId: 'caller', takeOffAtTick }]);
  assert.equal(step(called.state, takeOffAtTick - 1, { actors, useBy: ['second'] }).state, called.state);
  const tookOff = step(called.state, takeOffAtTick, { actors: [person('second'), person('last'), person('outside', 150),
    person('under', 0, 0), { ...person('zombie'), survivor: false }, { ...person('fallen'), able: false }] });
  assert.deepEqual(tookOff, {
    state: { phase: 'departed', sinceTick: takeOffAtTick }, events: [{ type: 'helicopterTookOff', survivorIds: ['second', 'last'] }],
  });
  assert.equal(helicopterBox(pad, tookOff.state), null);
  assert.deepEqual(step(tookOff.state, takeOffAtTick + 1, { callRequested: true }), { state: tookOff.state, events: [] });
});

test('an empty last call can be made again, and a breakdown cancels it even on its last tick', () => {
  const state = landed();
  const use = { actors: [person('caller')], useBy: ['caller'] };
  const pending = step(state, ticks(26), use).state;
  const expired = step(pending, ticks(36));
  assert.deepEqual(expired.events, [{ type: 'lastCallCancelled', why: 'empty' }]);
  assert.deepEqual(step(expired.state, ticks(37), use).events, [
    { type: 'lastCallStarted', actorId: 'caller', takeOffAtTick: ticks(47) },
  ]);
  assert.deepEqual(step(pending, ticks(27), { civiliansOutside: 1 }).events, [{ type: 'lastCallCancelled', why: 'civilians' }]);
  const justBeforeBreak = step(state, ticks(255), use).state;
  assert.deepEqual(step(justBeforeBreak, ticks(265), use).events, [
    { type: 'lastCallCancelled', why: 'not-ready' }, { type: 'helicopterBroke', part: 'pa' },
  ]);
});
