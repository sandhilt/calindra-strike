import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, TICK_RATE, WEAPON, applyCmd, createPlayerState, getMaps, liftAt, liftCab, spawnState, NO_JAMS } from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';
import { NavGrid } from '../src/nav.ts';

const shopping = getMaps().find((m) => m.id === 'shopping');
assert.ok(shopping);
const collision = new CollisionWorld(shopping);
const nav = new NavGrid(collision, shopping);

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

function agent(x: number, y: number, z: number): BotAgent {
  const state = createPlayerState();
  spawnState(state, x, y, z, 0, WEAPON.RIFLE);
  state.dropping = false;
  state.onGround = true;
  return { id: 1, team: 0, alive: true, state };
}

/** Sends a bot to a point and reports when it got there, and whether it rode a lift on the way. */
function trip(from: [number, number, number], to: [number, number, number], seed = 1) {
  const self = agent(...from);
  const env: BotEnv = { world: collision, nav, random: seeded(seed), players: [self], airdrops: [], tick: 0, now: 0, mode: 'tdm' };
  const brain = new BotBrain(0.5);
  brain.setDirective({ kind: 'goto', x: to[0], y: to[1], z: to[2] });
  let rode = 0;
  const shafts = new Set<unknown>();
  for (env.tick = 1; env.tick <= TICK_RATE * 60; env.tick++) {
    collision.liftTick = env.tick;
    applyCmd(collision, self.state, brain.think(self, env), 1, NO_JAMS);
    const shaft = liftAt(shopping!.lifts, self.state.x, self.state.y, self.state.z);
    if (shaft) {
      rode++;
      shafts.add(shaft);
    }
    if (brain.arrived) return { seconds: env.tick / TICK_RATE, rode, shafts, state: self.state };
  }
  return { seconds: Infinity, rode, shafts, state: self.state };
}

describe('bots and the glass lift', () => {
  for (const side of [-1, 1]) {
    const half = side < 0 ? 'north' : 'south';
    it(`rides the ${half} lift from the atrium to the Mirante`, () => {
      const r = trip([0, 0, side * 520], [0, 384, side * 800]);
      assert.ok(r.seconds < 20, `took ${r.seconds}s, stopped at ${[r.state.x, r.state.y, r.state.z].map(Math.round)}`);
      assert.ok(r.rode > 60, 'rode the lift for ' + r.rode + ' ticks');
      assert.ok(Math.abs(r.state.y - 384) <= 20);
    });

    it(`rides the ${half} lift from the Mirante down to the atrium`, () => {
      const r = trip([0, 384, side * 760], [0, 0, side * 450]);
      assert.ok(r.seconds < 25, `took ${r.seconds}s, stopped at ${[r.state.x, r.state.y, r.state.z].map(Math.round)}`);
      assert.ok(r.rode > 60, 'rode the lift for ' + r.rode + ' ticks');
      assert.ok(Math.abs(r.state.y) <= 20);
    });

    it(`gets off the ${half} lift at the food court when that is where it is going`, () => {
      const r = trip([0, 0, side * 520], [0, 192, side * 800]);
      assert.ok(r.seconds < 20, `took ${r.seconds}s, stopped at ${[r.state.x, r.state.y, r.state.z].map(Math.round)}`);
      assert.ok(Math.abs(r.state.y - 192) <= 20);
    });
  }

  it('crosses the mall from one top floor to the other, riding down one shaft and up the other', () => {
    const r = trip([0, 384, -616], [0, 384, 800]);
    assert.equal(r.shafts.size, 2, 'rode both shafts');
    assert.ok(r.seconds < 40, `took ${r.seconds}s, stopped at ${[r.state.x, r.state.y, r.state.z].map(Math.round)}`);
    assert.ok(Math.abs(r.state.y - 384) <= 20);
  });

  it('does not wait in the cab forever when its goal changes mid-ride', () => {
    const self = agent(0, 0, -520);
    const env: BotEnv = { world: collision, nav, random: seeded(3), players: [self], airdrops: [], tick: 0, now: 0, mode: 'tdm' };
    const brain = new BotBrain(0.5);
    brain.setDirective({ kind: 'goto', x: 0, y: 384, z: -800 });
    for (env.tick = 1; env.tick <= TICK_RATE * 3; env.tick++) {
      collision.liftTick = env.tick;
      applyCmd(collision, self.state, brain.think(self, env), 1, NO_JAMS);
    }
    assert.ok(self.state.y > 40, 'is riding, at ' + self.state.y);
    brain.setDirective({ kind: 'goto', x: 0, y: 0, z: -420 });
    let arrived = -1;
    for (; env.tick <= TICK_RATE * 40 && arrived < 0; env.tick++) {
      collision.liftTick = env.tick;
      applyCmd(collision, self.state, brain.think(self, env), 1, NO_JAMS);
      if (brain.arrived) arrived = env.tick;
    }
    assert.ok(arrived > 0, 'stopped at ' + [self.state.x, self.state.y, self.state.z].map(Math.round));
    assert.ok(Math.abs(self.state.y) <= 20);
  });

  it('a goto inside the shaft is never reached from the cab, and a goto at its doorway stays reached while the cab passes', () => {
    const [shaft] = shopping.lifts;
    const inside = (st: { x: number; y: number; z: number }) => liftAt(shopping.lifts, st.x, st.y, st.z) !== undefined;
    // standing in the cab at the food court level is not arriving at a point in the shaft
    const rider = agent(0, 192, -616);
    const env: BotEnv = { world: collision, nav, random: seeded(5), players: [rider], airdrops: [], tick: 0, now: 0, mode: 'ffa' };
    const brain = new BotBrain(0.5);
    brain.setDirective({ kind: 'goto', x: 0, y: 192, z: -590 });
    brain.think(rider, env);
    assert.ok(inside(rider.state));
    assert.equal(brain.arrived, false);

    // the doorway node the session picks instead
    const exit = nav.liftExit(nav.nearest(0, 192, -590)!, 0, -590);
    assert.ok(exit);
    const self = agent(0, 0, -450);
    env.players = [self];
    brain.setDirective({ kind: 'goto', x: exit.x, y: exit.y, z: exit.z });
    let arrivedAt = -1;
    // a real pass is the cab arriving at the exit's floor and waiting there, counted once per arrival
    let passes = 0;
    let cabAtExit = false;
    for (env.tick = 1; env.tick <= TICK_RATE * 90; env.tick++) {
      collision.liftTick = env.tick;
      applyCmd(collision, self.state, brain.think(self, env), 1, NO_JAMS);
      if (arrivedAt < 0 && brain.arrived) arrivedAt = env.tick;
      if (arrivedAt >= 0) {
        assert.ok(!inside(self.state), `back in the shaft at tick ${env.tick}`);
        assert.ok(brain.arrived, `lost arrival at tick ${env.tick}`);
      }
      // count the cab arriving at the exit's floor from elsewhere, after the pilot got there (an arrival already under way when
      // the pilot arrives is not a pass yet)
      const cab = liftCab(shaft, collision.liftTick);
      const atExit = cab.moving === 0 && Math.abs(cab.y - exit.y) < 1;
      if (arrivedAt < 0) cabAtExit = atExit;
      else if (atExit && !cabAtExit) passes++;
      cabAtExit = atExit;
    }
    assert.ok(arrivedAt > 0, 'arrived');
    assert.ok(Math.abs(self.state.y - exit.y) <= 20);
    // Independent oracle: the cab is a pure function of the tick, so count from liftCab alone, in a loop of its own over the
    // same ticks after the arrival, the rising edges of "cab stopped at the exit's floor"
    const stoppedAtExit = (tick: number) => {
      const cab = liftCab(shaft, tick);
      return cab.moving === 0 && Math.abs(cab.y - exit.y) < 1;
    };
    let expected = 0;
    for (let tick = arrivedAt; tick <= TICK_RATE * 90; tick++) if (stoppedAtExit(tick) && !stoppedAtExit(tick - 1)) expected++;
    const secondsAfterArrival = (TICK_RATE * 90 - arrivedAt) / TICK_RATE;
    assert.equal(passes, expected, 'the count is one per arrival of the cab at the exit floor');
    assert.ok(expected > 0, 'the cab stopped at the exit floor while the pilot stood outside');
    assert.ok(expected < secondsAfterArrival, `${expected} passes is not a per-second count (${secondsAfterArrival} s after arriving)`);
  });
});
