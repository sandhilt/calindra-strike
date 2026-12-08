import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CollisionWorld, getMap, createPlayerState, spawnState, applyCmd, WEAPON, BTN, NO_JAMS, SPAWN_PROTECT_TICKS,
} from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';
import { NavGrid } from '../src/nav.ts';

/** The bot at (500, -600) facing -z, one enemy 200 units ahead in clear sight; nobody hurts anybody here, only shots are read. */
function fixture() {
  const map = getMap(0);
  const world = new CollisionWorld(map);
  const nav = new NavGrid(world, map);
  let seed = 12345;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const make = (id: number, team: number, x: number, z: number): BotAgent => {
    const state = createPlayerState();
    spawnState(state, x, 0, z, 0, WEAPON.RIFLE);
    state.dropping = false;
    state.onGround = true;
    state.protect = 0;
    return { id, team, alive: true, state };
  };
  const self = make(1, 0, 500, -600);
  const enemy = make(2, 1, 500, -800);
  const env: BotEnv = { world, nav, random, players: [self, enemy], airdrops: [], tick: 0, now: 0, mode: 'tdm' };
  return { self, enemy, env, brain: new BotBrain(1) };
}

type Fixture = ReturnType<typeof fixture>;

/** Runs `ticks` ticks from the current one and returns the ticks where the bot pulled the trigger. */
function run({ self, env, brain }: Fixture, ticks: number, each?: (tick: number) => void): number[] {
  const fired: number[] = [];
  const end = env.tick + ticks;
  for (env.tick++; env.tick <= end; env.tick++) {
    each?.(env.tick);
    const cmd = brain.think(self, env);
    if (cmd.buttons & BTN.ATTACK) fired.push(env.tick);
    applyCmd(env.world, self.state, cmd, 1, NO_JAMS);
  }
  return fired;
}

test('control: a bot shoots an unprotected enemy in sight', () => {
  const f = fixture();
  assert.ok(run(f, 120).length > 0);
});

test('a bot never targets or shoots an enemy under landing protection', () => {
  const f = fixture();
  f.enemy.state.protect = SPAWN_PROTECT_TICKS;
  const fired = run(f, 120, () => { f.enemy.state.protect = SPAWN_PROTECT_TICKS; });
  assert.deepEqual(fired, []);
  assert.equal(f.brain.diagnosis.target, -1);
});

test('a bot never shoots an enemy riding a lift cab', () => {
  const f = fixture();
  f.env.inCab = (s) => s === f.enemy.state;
  assert.deepEqual(run(f, 120), []);
  f.env.inCab = undefined;
  assert.ok(run(f, 120).length > 0);
});

test('a target that becomes protected is dropped at once and not shot while protected', () => {
  const f = fixture();
  let fired = run(f, 120);
  assert.ok(fired.length > 0);
  assert.equal(f.brain.diagnosis.target, f.enemy.id);
  f.enemy.state.protect = 40;
  fired = run(f, 1);
  assert.deepEqual(fired, []);
  assert.equal(f.brain.diagnosis.target, -1);
  assert.deepEqual(run(f, 30, () => { f.enemy.state.protect = 40; }), []);
});

test('when the protection ends the bot fires only after it notices the enemy again and reacts', () => {
  const f = fixture();
  assert.ok(run(f, 120).length > 0); // locked on, aim settled, so a stale lock would fire at once
  f.enemy.state.protect = 40;
  run(f, 60, () => { f.enemy.state.protect = 40; });
  f.enemy.state.protect = 0;
  const end = f.env.tick;
  const fired = run(f, 120);
  assert.ok(fired.length > 0);
  // The scan runs every few ticks and the reaction delay is at least 9 ticks (the best aim skill).
  assert.ok(fired[0] - end >= 9, `fired ${fired[0] - end} ticks after the protection ended`);
});

test('a protected bot with no target it can hurt keeps its protection until it expires', () => {
  const f = fixture();
  f.self.state.protect = SPAWN_PROTECT_TICKS;
  const fired = run(f, SPAWN_PROTECT_TICKS - 1, () => { f.enemy.state.protect = SPAWN_PROTECT_TICKS; });
  assert.deepEqual(fired, []);
  assert.equal(f.self.state.protect, 1);
});

test('engage stays alive while the target is protected, walks on without shooting, then shoots after the reaction time', () => {
  const f = fixture();
  f.brain.setDirective({ kind: 'engage', targetId: f.enemy.id });
  f.enemy.state.protect = 40;
  const fired = run(f, 60, () => { f.enemy.state.protect = 40; });
  assert.deepEqual(fired, []);
  assert.equal(f.brain.directiveEnded, false);
  f.enemy.state.protect = 0;
  const end = f.env.tick;
  const after = run(f, 120);
  assert.ok(after.length > 0);
  assert.ok(after[0] - end >= 9);
});
