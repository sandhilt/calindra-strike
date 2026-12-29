import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import {
  BITE_SECONDS, TRAIL_MAX_POINTS, allAboard, callCivilian, countCivilians, startCivilians, stepCivilians,
  type Biter, type CallAttempt, type CivilianEvent, type CivilianInput, type CiviliansState,
} from '../src/base/civilians.ts';
import type { PresentPerson } from '../src/base/helicopter-supplies.ts';
import type { Vec3 } from '../src/math.ts';

const SPOTS: readonly Vec3[] = [{ x: 1000, y: 0, z: 0 }, { x: 1000, y: 0, z: 60 }];
const HELI: Vec3 = { x: 0, y: 0, z: 0 };
const grounded = { ready: true, flying: false, at: HELI };

const person = (id: string, at: Vec3, extra: Partial<PresentPerson> = {}): PresentPerson =>
  ({ id, at, survivor: true, able: true, ...extra });

function called(state: CiviliansState, id: number, by: PresentPerson, tick = 0): CiviliansState {
  const attempt: CallAttempt = callCivilian(state, id, by, tick);
  if (attempt.kind === 'refused') assert.fail(`refused: ${attempt.why}`);
  return attempt.state;
}

/** Runs ticks with the same input each tick, starting at `from`. */
function run(
  state: CiviliansState,
  ticks: number,
  input: Omit<CivilianInput, 'tick'>,
  from = 0,
): { state: CiviliansState; events: CivilianEvent[] } {
  const events: CivilianEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const step = stepCivilians(state, { ...input, tick: from + i });
    state = step.state;
    events.push(...step.events);
  }
  return { state, events };
}

test('every civilian starts waiting where the map puts them', () => {
  const counts = countCivilians(startCivilians(SPOTS));
  assert.deepEqual(counts, { living: 2, aboard: 0, following: 0, waiting: 2, lost: 0 });
});

test('a survivor on foot in reach calls a civilian; far, down and zombie callers are refused', () => {
  const state = startCivilians(SPOTS);
  assert.deepEqual(callCivilian(state, 0, person('a', { x: 1000 - 86, y: 0, z: 0 }), 0), { kind: 'refused', why: 'far' });
  assert.deepEqual(callCivilian(state, 0, person('a', { x: 990, y: 0, z: 0 }, { able: false }), 0), { kind: 'refused', why: 'not-able' });
  assert.deepEqual(callCivilian(state, 0, person('z', { x: 990, y: 0, z: 0 }, { survivor: false }), 0), { kind: 'refused', why: 'not-survivor' });
  const after = called(state, 0, person('a', { x: 950, y: 0, z: 0 }), 5);
  assert.partialDeepStrictEqual(after.civilians[0], { status: 'follow', guide: 'a', since: 5 });
  assert.deepEqual(callCivilian(after, 0, person('b', { x: 950, y: 0, z: 0 }), 6), { kind: 'refused', why: 'not-waiting' });
});

test('a follower walks to its guide and keeps about three trail points behind as the guide walks', () => {
  let state = called(startCivilians(SPOTS), 0, person('a', { x: 950, y: 0, z: 0 }));
  const walk = Array.from({ length: 100 }, (_, i) => person('a', { x: 950, y: 0, z: i * 5 }));
  for (const [i, guide] of walk.entries()) {
    state = run(state, 1, { people: [guide], heli: { ready: false, flying: false, at: HELI }, zombies: [] }, i).state;
  }
  const rest = person('a', { x: 950, y: 0, z: 495 });
  state = run(state, 600, { people: [rest], heli: { ready: false, flying: false, at: HELI }, zombies: [] }, 100).state;
  const gap = Math.hypot(state.civilians[0].at.x - rest.at.x, state.civilians[0].at.z - rest.at.z);
  assert.equal(state.civilians[0].status, 'follow');
  assert.ok(gap > 13 && gap < 80, `follower should trail by a few points, was ${gap}`);
  assert.ok((state.trails.a?.length ?? 0) > 0);
});

test('a follower waits where it is when its guide goes', () => {
  const state = called(startCivilians(SPOTS), 0, person('a', { x: 950, y: 0, z: 0 }));
  const before = state.civilians[0].at;
  const out = run(state, 3, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [] });
  assert.deepEqual(out.events, [{ kind: 'waiting', id: 0, why: 'guide-gone' }]);
  assert.equal(out.state.civilians[0].status, 'wait');
  assert.deepEqual(out.state.civilians[0].at, before);
  assert.deepEqual(out.state.trails, {});
});

test('a guide who teleports leaves the followers behind', () => {
  const state = called(startCivilians(SPOTS), 0, person('a', { x: 950, y: 0, z: 0 }));
  const out = run(state, 1, { people: [person('a', { x: 950, y: 0, z: 500 })], heli: { ready: false, flying: false, at: HELI }, zombies: [] });
  assert.deepEqual(out.events, [{ kind: 'waiting', id: 0, why: 'teleported' }]);
  assert.equal(out.state.civilians[0].status, 'wait');
});

test('a follower near a grounded, ready helicopter walks to it and boards', () => {
  const guide = person('a', { x: 200, y: 0, z: 20 });
  const state = called(startCivilians([{ x: 200, y: 0, z: 0 }]), 0, guide);
  const walking = run(state, 20, { people: [guide], heli: grounded, zombies: [] });
  assert.equal(walking.state.civilians[0].status, 'follow');
  assert.equal(walking.events.length, 0, 'still walking: 210 units a second is about 70 units in 20 ticks');
  const boarded = run(walking.state, 60, { people: [guide], heli: grounded, zombies: [] }, 20);
  assert.deepEqual(boarded.events, [{ kind: 'boarded', id: 0 }]);
  assert.equal(boarded.state.civilians[0].status, 'aboard');
  assert.deepEqual(countCivilians(boarded.state), { living: 1, aboard: 1, following: 0, waiting: 0, lost: 0 });
  assert.ok(allAboard(boarded.state));
});

test('a helicopter that is not ready puts the aboard civilians out round it, and they wait', () => {
  const guide = person('a', { x: 200, y: 0, z: 20 });
  const aboard = run(called(startCivilians([{ x: 200, y: 0, z: 0 }]), 0, guide), 120, { people: [guide], heli: grounded, zombies: [] });
  assert.equal(aboard.state.civilians[0].status, 'aboard');
  const out = run(aboard.state, 1, { people: [guide], heli: { ready: false, flying: false, at: HELI }, zombies: [] }, 120);
  assert.deepEqual(out.events, [{ kind: 'waiting', id: 0, why: 'heli-not-ready' }]);
  const civ = out.state.civilians[0];
  assert.equal(civ.status, 'wait');
  assert.ok(Math.abs(Math.hypot(civ.at.x - HELI.x, civ.at.z - HELI.z) - 188) < 1e-9);
  assert.equal(allAboard(out.state), false);
});

test('a zombie that keeps biting a civilian loses it after two and a half seconds; it recovers when the zombie leaves', () => {
  // Within reach of the first civilian only.
  const biter: Biter = { at: { x: 1000, y: 0, z: -30 }, biting: true };
  const state = startCivilians(SPOTS);
  const seconds = BITE_SECONDS * TICK_RATE;
  const before = run(state, seconds - 1, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [biter] });
  assert.equal(before.state.civilians[0].status, 'wait');
  const after = run(before.state, 2, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [biter] }, seconds - 1);
  assert.ok(after.events.some((e) => e.kind === 'lost' && e.id === 0));
  assert.equal(after.state.civilians[0].status, 'lost');
  assert.deepEqual(countCivilians(after.state), { living: 1, aboard: 0, following: 0, waiting: 1, lost: 1 });

  const bitten = run(startCivilians(SPOTS), TICK_RATE, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [biter] });
  assert.deepEqual(bitten.events.filter((e) => e.id === 0), [{ kind: 'bitten', id: 0 }]);
  const recovered = run(bitten.state, TICK_RATE, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [] }, TICK_RATE);
  const bite = recovered.state.civilians[0].bite;
  assert.ok(bite > 0.4 && bite < 0.6, `a second of bite recovers at 0.5 a second, left ${bite}`);
});

test('a lost civilian no longer counts for the helicopter', () => {
  const guide = person('a', { x: 200, y: 0, z: 20 });
  const state = startCivilians([{ x: 200, y: 0, z: 0 }, { x: 1000, y: 0, z: 0 }]);
  const lost: CiviliansState = { ...state, civilians: state.civilians.map((c, i) => (i === 1 ? { ...c, status: 'lost' as const } : c)) };
  const onboard = run(called(lost, 0, guide), 120, { people: [guide], heli: grounded, zombies: [] });
  assert.ok(allAboard(onboard.state));
  assert.equal(countCivilians(onboard.state).living, 1);
});

test('a trail keeps at most its newest points', () => {
  const guide = (i: number): PresentPerson => person('a', { x: 950, y: 0, z: i * 14 });
  let state = called(startCivilians(SPOTS), 0, guide(0));
  for (let i = 1; i <= TRAIL_MAX_POINTS + 50; i++) {
    state = run(state, 1, { people: [guide(i)], heli: { ready: false, flying: false, at: HELI }, zombies: [] }, i).state;
  }
  assert.equal(state.trails.a.length, TRAIL_MAX_POINTS);
});

test('a follower stops following a guide who falls ill or rises as a zombie', () => {
  for (const change of [{ able: false }, { survivor: false }]) {
    const state = called(startCivilians(SPOTS), 0, person('a', { x: 950, y: 0, z: 0 }));
    const { state: after, events } = run(state, 1, { people: [person('a', { x: 950, y: 0, z: 0 }, change)], heli: grounded, zombies: [] });
    assert.partialDeepStrictEqual(after.civilians[0], { status: 'wait', guide: null });
    assert.deepEqual(events, [{ kind: 'waiting', id: 0, why: 'guide-gone' }]);
  }
});
