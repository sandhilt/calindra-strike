import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CollisionWorld, getMap, createPlayerState, spawnState, applyCmd, anglesToward, wrapAngle, WEAPON, BTN, NO_JAMS, SPAWN_PROTECT_TICKS, TICK_RATE,
} from '@calindra-strike/shared';
import { BotBrain, pickEliminationGoal, type BotAgent, type BotEnv } from '../src/bot.ts';
import { NavGrid } from '../src/nav.ts';
import { seededRandom } from './helpers.ts';

/** The bot at (500, -600) facing -z, one enemy 200 units ahead in clear sight; nobody hurts anybody here, only shots are read. */
function fixture() {
  const map = getMap(0);
  const world = new CollisionWorld(map);
  const nav = new NavGrid(world, map);
  const random = seededRandom(12345);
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

const GRACE_TICKS = SPAWN_PROTECT_TICKS + TICK_RATE;

/** A third player, `dx` east and `dz` south of the bot, as a rival of the bot's (team 1). */
function addRival(f: Fixture, id: number, dx: number, dz: number): BotAgent {
  const rival = { id, team: 1, alive: true, state: createPlayerState() };
  spawnState(rival.state, f.self.state.x + dx, 0, f.self.state.z + dz, 0, WEAPON.RIFLE);
  Object.assign(rival.state, { dropping: false, onGround: true, protect: 0 });
  f.env.players = [...f.env.players, rival];
  return rival;
}

/** The yaw a gliding bot settles on, which points at the player its goal picked (no objective in tdm). */
function glideYaw(f: Fixture): number {
  f.self.state.dropping = true;
  let yaw = 0;
  for (f.env.tick++; f.env.tick <= 60; f.env.tick++) yaw = f.brain.think(f.self, f.env).yaw;
  return yaw;
}

const yawTo = (from: BotAgent, to: BotAgent): number => anglesToward(from.state, to.state).yaw;

test('the glide goal prefers an enemy a bullet can hurt over a nearer one in a lift cab', () => {
  const f = fixture(); // f.enemy: 200 units north, in a cab
  const far = addRival(f, 3, 1200, 0);
  f.env.inCab = (s) => s === f.enemy.state;
  assert.ok(Math.abs(wrapAngle(glideYaw(f) - yawTo(f.self, far))) < 0.1, 'glides to the far enemy');
});

test('with every enemy untouchable the nearest one is still the goal, as before', () => {
  const f = fixture();
  addRival(f, 3, 1200, 0);
  f.env.inCab = () => true;
  assert.ok(Math.abs(wrapAngle(glideYaw(f) - yawTo(f.self, f.enemy))) < 0.1, 'glides to the nearest enemy');
});

test('an elimination round hunts the nearest rival a bullet can hurt, not a nearer one in a cab', () => {
  const f = fixture();
  const far = addRival(f, 3, 1200, 0);
  Object.assign(f.env, { mode: 'lms', roundLive: true, inCab: (s: BotAgent['state']) => s === f.enemy.state });
  assert.partialDeepStrictEqual(pickEliminationGoal(f.self, f.env), { x: far.state.x, z: far.state.z });
  f.env.inCab = (s) => s === f.enemy.state || s === far.state;
  assert.partialDeepStrictEqual(pickEliminationGoal(f.self, f.env), { x: f.enemy.state.x, z: f.enemy.state.z });
});

/** Ticks the brain one by one while `untouchable(tick)` says the enemy is in a cab; returns the first tick the directive ended, or null. */
function engageUntil(f: Fixture, from: number, to: number, untouchable: (tick: number) => boolean): number | null {
  for (let tick = from; tick <= to; tick++) {
    f.env.tick = tick;
    f.env.inCab = untouchable(tick) ? (s) => s === f.enemy.state : undefined;
    f.brain.think(f.self, f.env);
    if (f.brain.directiveEnded) return tick;
  }
  return null;
}

test('engage on a target in a lift cab ends after the grace and not a tick before', () => {
  const f = fixture();
  f.brain.setDirective({ kind: 'engage', targetId: f.enemy.id });
  const ended = engageUntil(f, 1, GRACE_TICKS * 2, () => true);
  assert.equal(ended, 1 + GRACE_TICKS);
});

test('the engage grace counts unbroken time: one hittable tick starts it over', () => {
  const f = fixture();
  f.brain.setDirective({ kind: 'engage', targetId: f.enemy.id });
  const G = GRACE_TICKS;
  assert.equal(engageUntil(f, 1, G - 1, () => true), null); // one tick short of the grace
  assert.equal(engageUntil(f, G, G, () => false), null); // hittable for a tick
  assert.equal(engageUntil(f, G + 1, 2 * G, () => true), null); // a cumulative counter would have ended by now
  assert.equal(engageUntil(f, 2 * G + 1, 3 * G, () => true), 2 * G + 1);
});

test('a respawn (reset) starts the engage grace over', () => {
  const f = fixture();
  f.brain.setDirective({ kind: 'engage', targetId: f.enemy.id });
  assert.equal(engageUntil(f, 1, GRACE_TICKS - 1, () => true), null);
  f.brain.reset();
  // without the reset the old count would end the directive on the first tick after it
  assert.equal(engageUntil(f, GRACE_TICKS, GRACE_TICKS + 5, () => true), null);
});
