import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, TICK_RATE, WEAPON, applyCmd, createPlayerState, getMaps, spawnState, NO_JAMS } from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';
import { NavGrid } from '../src/nav.ts';

function agent(x: number, y: number, z: number): BotAgent {
  const state = createPlayerState();
  spawnState(state, x, y, z, 0, WEAPON.RIFLE);
  state.dropping = false;
  state.onGround = true;
  return { id: 1, team: 0, alive: true, state };
}

const shopping = getMaps().find((m) => m.id === 'shopping');
assert.ok(shopping);
const collision = new CollisionWorld(shopping);
const nav = new NavGrid(collision, shopping);

/** Walks a bot from a point to a point on foot, the way it plays: its own repaths, no lift directive. */
function walk(from: [number, number, number], to: [number, number, number], limitSeconds: number) {
  const state = createPlayerState();
  spawnState(state, from[0], from[1], from[2], 0, WEAPON.RIFLE);
  state.dropping = false;
  state.onGround = true;
  const self: BotAgent = { id: 1, team: 0, alive: true, state };
  const env: BotEnv = { world: collision, nav, random: () => 0.5, players: [self], airdrops: [], tick: 0, now: 0, mode: 'tdm' };
  const brain = new BotBrain(0.5);
  brain.setDirective({ kind: 'goto', x: to[0], y: to[1], z: to[2] });
  for (env.tick = 1; env.tick <= TICK_RATE * limitSeconds; env.tick++) {
    collision.liftTick = env.tick;
    applyCmd(collision, state, brain.think(self, env), 1, NO_JAMS);
    if (brain.arrived) return { seconds: env.tick / TICK_RATE, at: [state.x, state.y, state.z].map(Math.round) };
  }
  return { seconds: Infinity, at: [state.x, state.y, state.z].map(Math.round) };
}

describe('bots walking down from the Mirante', () => {
    it('keeps its route while it stands on a moving lift cab between floors', () => {
    // Between two stops no node is within reach of the cab floor: the repath must still find a start, not drop the goal.
    const self = agent(0, 288, 616);
    const env: BotEnv = { world: collision, nav, random: () => 0.5, players: [self], airdrops: [], tick: 0, now: 0, mode: 'tdm' };
    const brain = new BotBrain(0.5);
    brain.setDirective({ kind: 'goto', x: 0, y: 0, z: -480 });
    env.tick = 1;
    brain.think(self, env);
    assert.ok(brain.diagnosis.goal !== null || brain.diagnosis.pathLeft > 0, 'the bot lost its goal on the cab');
  });


  // Each start is a Mirante nav node and each goal is on the ground floor; the trip used to stall on a pillar when the
  // bot repathed from a spot whose nearest node was on the food court floor 192 units below.
  const trips: [string, [number, number, number], [number, number, number]][] = [
    ['the east stair bay', [1272, 384, 1272], [1032, 0, 888]],
    ['the middle of the north half', [0, 384, 800], [0, 0, -480]],
    ['the south-west corner', [24, 384, 648], [216, 0, -648]],
  ];
  for (const [name, from, to] of trips) {
    it(`reaches the ground floor from ${name} within 30 seconds`, () => {
      const r = walk(from, to, 90);
      assert.ok(r.seconds <= 30, `took ${r.seconds}s, stopped at ${r.at}`);
      assert.ok(Math.abs(r.at[1] - to[1]) <= 20, `ended at y ${r.at[1]}, not on the ground floor`);
    });
  }
});
