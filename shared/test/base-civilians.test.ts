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

test('a follower waits at an empty shaft, rides the cab, and leaves at the trail’s floor', () => {
  const shaft = { minX: 980, maxX: 1020, minZ: -20, maxZ: 20 };
  const downstairs = (x: number) => person('a', { x, y: -200, z: 0 });
  const upstairs = (x: number) => person('a', { x, y: 0, z: 0 });
  const input = { heli: { ...grounded, ready: false }, zombies: [] };
  const cab = (y: number, moving: boolean) => [{ ...shaft, y, moving }];
  let tick = 0;
  let state = called(startCivilians([downstairs(950).at]), 0, downstairs(965));
  const advance = (guide: PresentPerson, y: number, moving: boolean, ticks: number) => {
    state = run(state, ticks, { ...input, people: [guide], cabs: cab(y, moving) }, tick).state;
    tick += ticks;
    return state.civilians[0];
  };

  advance(downstairs(1000), -200, false, 1);
  advance(person('a', { x: 1000, y: -100, z: 0 }), -100, true, 1);
  advance(upstairs(1000), 0, false, 1);
  for (const x of [1030, 1050, 1070, 1090, 1110]) advance(upstairs(x), 0, false, 1);
  const waiting = advance(upstairs(1110), -200, true, 60);
  assert.deepEqual(waiting.at, downstairs(shaft.minX).at);
  const aboard = advance(upstairs(1110), -200, false, 30);
  assert.ok(aboard.at.x > shaft.minX && aboard.at.x < shaft.maxX);
  assert.equal(aboard.at.y, -200);
  assert.equal(advance(upstairs(1110), -100, true, 30).at.y, -100);
  assert.equal(advance(upstairs(1110), -80, false, 30).at.x, aboard.at.x);
  const exited = advance(upstairs(1110), 0, false, 60);
  assert.ok(exited.at.x > shaft.maxX);
  assert.equal(exited.at.y, 0);
  assert.equal(exited.status, 'follow');
});

test('a follower boards beside a waiting guide and stays with them across a large cab step', () => {
  const shaft = { minX: 980, maxX: 1020, minZ: -20, maxZ: 20 };
  const at = { x: 1000, y: -200, z: 0 };
  const guide = person('a', { ...at, x: 965 });
  const state = called(startCivilians([{ ...at, x: 950 }]), 0, guide);
  const input = { heli: { ...grounded, ready: false }, zombies: [] };
  const boarded = run(state, 60, {
    ...input, people: [person('a', at)], cabs: [{ ...shaft, y: -200, moving: false }],
  }).state;
  assert.ok(boarded.civilians[0].at.x > shaft.minX);
  const arrived = run(boarded, 1, {
    ...input, people: [person('a', { ...at, y: 0 })], cabs: [{ ...shaft, y: 0, moving: false }],
  }, 60);
  assert.deepEqual(arrived.events, []);
  assert.partialDeepStrictEqual(arrived.state.civilians[0], { status: 'follow', at: { y: 0 } });

  const outside = person('a', { x: 970, y: 0, z: 0 });
  const exited = run(arrived.state, 60, {
    ...input, people: [outside], cabs: [{ ...shaft, y: 0, moving: false }],
  }, 61);
  assert.ok(exited.state.civilians[0].at.x < shaft.minX, 'the follower exits while its guide waits just past the door');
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

test('a civilian is lost on exactly the 150th bite tick and recovers at half speed between bites', () => {
  // Within reach of the first civilian only.
  const biter: Biter = { at: { x: 1000, y: 0, z: -30 }, biting: true };
  const state = startCivilians(SPOTS);
  const ticks = BITE_SECONDS * TICK_RATE;
  assert.equal(ticks, 150);
  const before = run(state, ticks - 1, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [biter] });
  assert.equal(before.state.civilians[0].status, 'wait');
  const after = run(before.state, 1, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [biter] }, ticks - 1);
  assert.deepEqual(after.events, [{ kind: 'lost', id: 0 }]);
  assert.equal(after.state.civilians[0].status, 'lost');
  assert.deepEqual(countCivilians(after.state), { living: 1, aboard: 0, following: 0, waiting: 1, lost: 1 });

  const bitten = run(startCivilians(SPOTS), TICK_RATE, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [biter] });
  assert.deepEqual(bitten.events.filter((e) => e.id === 0), [{ kind: 'bitten', id: 0 }]);
  const recovered = run(bitten.state, TICK_RATE, { people: [], heli: { ready: false, flying: false, at: HELI }, zombies: [] }, TICK_RATE);
  assert.equal(recovered.state.civilians[0].bite, 0.5);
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
