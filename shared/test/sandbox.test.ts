import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agitateReactor, calmReactor, REACTOR_COOL_TICKS, RESTING_REACTOR } from '../src/base/reactor.ts';
import {
  everyoneAlive, pressSandbox, RESTING_SANDBOX, sandboxThisRound, tubeSolid, sandboxOccupants, SANDBOX_IDLE, sandboxView, startSandbox, stepSandbox, wakefulness,
  SANDBOX_AWAKE_TICKS, SANDBOX_DEAD, SANDBOX_HITS, SANDBOX_LAMP_TICKS, SANDBOX_MISSES, SANDBOX_SOOTHED_TICKS, SANDBOX_TUBES,
  type SandboxClock, type SandboxResult,
} from '../src/base/sandbox.ts';
import { SPECIMEN_NAMES } from '../src/base/specimens.ts';
import { BASE_SANDBOX } from '../src/maps/base/sandbox.ts';
import { TICK_RATE } from '../src/constants.ts';
import { BASE_REWARDS } from '../src/maps/base/rewards.ts';

const PLAYER = 7;

/** A repeatable random source in [0, 1). */
function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

type Game = Extract<SandboxClock, { kind: 'game' }>;

function game(state: SandboxClock): Game {
  assert.equal(state.kind, 'game');
  return state as Game;
}

/** Steps until the lamp sits on `tube`, having just arrived. */
function runTo(state: SandboxClock, tube: number): Game {
  let now = game(state);
  while (now.lamp !== tube || now.ticks !== 0) now = game(stepSandbox(now, true).state);
  return now;
}

/**
 * A player who only reacts: `reaction` ticks after the lamp arrives on the stirring tube, the press reaches the server.
 * Answers how the game ended and how many tubes late the lamp was at each press.
 */
function reactAfter(reaction: number, seed: number): { readonly end: SandboxResult | null; readonly late: readonly number[] } {
  const random = seeded(seed);
  let state = startSandbox(SANDBOX_IDLE, PLAYER, random);
  const late: number[] = [];
  let due = Infinity;
  for (let tick = 0; tick < 120 * TICK_RATE && state.kind === 'game'; tick++) {
    const step = stepSandbox(state, true);
    state = step.state;
    if (step.result === 'lost') return { end: 'lost', late };
    if (state.kind !== 'game') break;
    if (state.ticks === 0 && state.lamp === state.stirring) due = tick + reaction;
    if (tick !== due) continue;
    late.push((state.lamp - state.stirring + SANDBOX_TUBES) % SANDBOX_TUBES);
    const press = pressSandbox(state, PLAYER, random);
    state = press.state;
    if (press.result === 'won' || press.result === 'lost') return { end: press.result, late };
  }
  return { end: null, late };
}

test('the Sandbox holds every creature but the one in the reactor', () => {
  for (const drawn of SPECIMEN_NAMES.keys()) {
    const there = sandboxOccupants(drawn);
    assert.equal(there.length, SPECIMEN_NAMES.length - 1);
    assert.ok(!there.includes(drawn));
    assert.equal(new Set(there).size, there.length);
  }
});

test('the lamp walks every tube in order, faster with each hit, and four hits put them in a deep sleep', () => {
  const random = seeded(3);
  let state: SandboxClock = startSandbox(SANDBOX_IDLE, PLAYER, random);
  const visited = [game(state).lamp];
  for (let tube = 1; tube < 4; tube++) {
    for (let tick = 0; tick < SANDBOX_LAMP_TICKS[0]; tick++) state = stepSandbox(state, true).state;
    visited.push(game(state).lamp);
  }
  assert.deepEqual(visited, [0, 1, 2, 3]);
  for (let hit = 0; hit < SANDBOX_HITS; hit++) {
    const { stirring, hits } = game(state);
    assert.equal(hits, hit);
    const at = runTo(state, stirring);
    let onward: SandboxClock = at;
    for (let tick = 0; tick < SANDBOX_LAMP_TICKS[hit]; tick++) onward = stepSandbox(onward, true).state;
    assert.equal(game(onward).lamp, (stirring + 1) % SANDBOX_TUBES, `${SANDBOX_LAMP_TICKS[hit]} ticks a tube`);
    const press = pressSandbox(at, PLAYER, random);
    assert.equal(press.result, hit + 1 < SANDBOX_HITS ? 'hit' : 'won');
    state = press.state;
    if (state.kind === 'game') assert.notEqual(state.stirring, stirring, 'another one stirs');
  }
  assert.deepEqual(state, { kind: 'soothed', left: SANDBOX_SOOTHED_TICKS });
  for (let tick = 0; tick < SANDBOX_SOOTHED_TICKS; tick++) state = stepSandbox(state, false).state;
  assert.deepEqual(state, RESTING_SANDBOX);
});

test('three wrong presses lose the game, and they are all awake for 45 s', () => {
  let state: SandboxClock = startSandbox(SANDBOX_IDLE, PLAYER, seeded(5));
  const results: (SandboxResult | null)[] = [];
  for (let miss = 0; miss < SANDBOX_MISSES; miss++) {
    const press = pressSandbox(state, PLAYER, seeded(1));
    results.push(press.result);
    state = press.state;
  }
  assert.deepEqual(results, ['miss', 'miss', 'lost']);
  assert.deepEqual(state, { kind: 'awake', left: SANDBOX_AWAKE_TICKS });
  assert.equal(pressSandbox(state, PLAYER, seeded(1)).result, null, 'a late press changes nothing');
  assert.equal(startSandbox(state, PLAYER, seeded(1)), state, 'the console rests while they are awake');
  for (let tick = 0; tick < SANDBOX_AWAKE_TICKS; tick++) state = stepSandbox(state, false).state;
  assert.deepEqual(state, RESTING_SANDBOX);
});

test('a whole lap of the lamp with no press is a miss', () => {
  let state: SandboxClock = startSandbox(SANDBOX_IDLE, PLAYER, seeded(9));
  const lap = SANDBOX_TUBES * SANDBOX_LAMP_TICKS[0];
  const missedAt: number[] = [];
  let tick = 0;
  while (state.kind === 'game') {
    const step = stepSandbox(state, true);
    tick++;
    if (step.result) missedAt.push(tick);
    state = step.state;
  }
  assert.deepEqual(missedAt, [lap, 2 * lap, 3 * lap]);
  assert.equal(state.kind, 'awake');
});

test('a wrong press restarts the lap without a second no-press miss', () => {
  const initial = game(startSandbox(SANDBOX_IDLE, PLAYER, seeded(9)));
  const nearLap: SandboxClock = { ...initial, lamp: SANDBOX_TUBES - 1, ticks: SANDBOX_LAMP_TICKS[0] - 1, lap: SANDBOX_TUBES - 1 };
  const wrong = pressSandbox(nearLap, PLAYER, seeded(10));
  assert.equal(wrong.result, 'miss');
  assert.equal(game(wrong.state).lap, 0);
  const atLapBoundary = stepSandbox(wrong.state, true);
  assert.equal(atLapBoundary.result, null);
  assert.equal(game(atLapBoundary.state).misses, 1);
});

test('only the player at the console presses, and walking away ends the game with no penalty', () => {
  const state = startSandbox(SANDBOX_IDLE, PLAYER, seeded(2));
  assert.equal(pressSandbox(state, PLAYER + 1, seeded(1)).state, state);
  assert.equal(startSandbox(state, PLAYER + 1, seeded(1)), state);
  assert.deepEqual(stepSandbox(state, false), { state: RESTING_SANDBOX, result: null });
  assert.deepEqual(sandboxView(state), { kind: 'game', player: PLAYER, lamp: 0, stirring: game(state).stirring, hits: 0, misses: 0 });
});

test('a 250 ms reaction wins, with up to 200 ms of lag on top, only because the tube after counts too', () => {
  const reaction = Math.round(0.25 * TICK_RATE);
  for (const lag of [0, 6, 12]) {
    for (let seed = 1; seed <= 20; seed++) {
      const played = reactAfter(reaction + lag, seed);
      assert.equal(played.end, 'won', `lag ${lag} ticks, seed ${seed}`);
      assert.equal(played.late.at(-1), 1, 'at the fastest lamp the press lands one tube late');
    }
  }
  assert.equal(reactAfter(2 * SANDBOX_LAMP_TICKS[SANDBOX_HITS - 1], 1).end, 'lost', 'two tubes late is a miss');
});

test('the reactor creature calms on a win, and wakes or heats on a loss', () => {
  const calm = calmReactor(seeded(1));
  assert.deepEqual([calm.kind, calm.heat, calm.kind === 'calm' && calm.cool], ['calm', 0, REACTOR_COOL_TICKS]);
  const woken = agitateReactor(RESTING_REACTOR, BASE_REWARDS, 20);
  assert.equal(woken.event, 'hot');
  assert.equal(woken.state.kind, 'hot');
  const hotter = agitateReactor(woken.state, BASE_REWARDS, 20);
  assert.equal(hotter.event, null);
  assert.equal(hotter.state.heat, woken.state.heat + 20);
  assert.equal(agitateReactor(hotter.state, BASE_REWARDS, 1000).state.heat, 99);
});

test('they start asleep, one stirs in the game, and a lost game wakes them all', () => {
  assert.equal(wakefulness(RESTING_SANDBOX, 3), 0);
  const game = { kind: 'game', player: 1, lamp: 0, stirring: 3, hits: 0, misses: 0 } as const;
  assert.ok(wakefulness(game, 3) > 0);
  assert.equal(wakefulness(game, 4), 0);
  assert.equal(wakefulness({ kind: 'awake', left: 10 }, 4), 1);
  assert.equal(wakefulness({ kind: 'soothed', left: 10 }, 4), 0);
});

test('some rounds find everybody alive: the room is whole, with nothing on the floor and nothing broken', () => {
  const clean = SPECIMEN_NAMES.map((_, drawn) => drawn).filter(everyoneAlive);
  assert.equal(clean.length, SPECIMEN_NAMES.length / 3);
  for (let drawn = 0; drawn < SPECIMEN_NAMES.length; drawn++) {
    const { tubes, broken, spare } = sandboxThisRound(BASE_SANDBOX, drawn);
    assert.equal(tubes.length, BASE_SANDBOX.tubes.length);
    assert.equal(broken.length + spare.length, BASE_SANDBOX.broken.length);
    const lying = tubes.filter((tube) => tube.lying).length;
    if (clean.includes(drawn)) {
      assert.deepEqual([lying, broken.length], [0, 0]);
      assert.ok(spare.every((tube) => !tube.lying));
    } else assert.deepEqual([lying, spare.length], [SANDBOX_DEAD, 0]);
  }
});

test('a tube stood up again fills the solid of the spot, which is the same in every round', () => {
  const before = [...BASE_SANDBOX.tubes, ...BASE_SANDBOX.broken];
  const { tubes, spare } = sandboxThisRound(BASE_SANDBOX, 2);
  [...tubes, ...spare].forEach((tube, i) => {
    assert.deepEqual([tube.x, tube.z], [before[i].x, before[i].z]);
    assert.deepEqual(tube.crate ?? tubeSolid(tube), tubeSolid(before[i]));
  });
});

test('each round leaves other ones dead', () => {
  assert.equal(SANDBOX_TUBES + SANDBOX_DEAD, SPECIMEN_NAMES.length - 1);
  const dead = (drawn: number) => sandboxOccupants(drawn).slice(SANDBOX_TUBES);
  assert.notDeepEqual(dead(0), dead(5));
});

test('leaving after a miss wakes them all: stepping back does not wipe the misses', () => {
  const miss = pressSandbox(startSandbox(SANDBOX_IDLE, PLAYER, seeded(4)), PLAYER, seeded(1));
  assert.equal(miss.result, 'miss');
  assert.deepEqual(stepSandbox(miss.state, false), { state: { kind: 'awake', left: SANDBOX_AWAKE_TICKS }, result: 'lost' });
});
