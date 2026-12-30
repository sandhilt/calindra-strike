import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, MapBuilder, WEAPON, createPlayerState, getMaps, spawnState } from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';
import { NavGrid } from '../src/nav.ts';

const BROWSE_WINDOW_LIMIT_TICKS = 600; // the longest browse window is 7 s, about 420 ticks

function agent(x: number, z: number): BotAgent {
  const state = createPlayerState();
  spawnState(state, x, 0, z, 0, WEAPON.RIFLE);
  state.dropping = false;
  state.onGround = true;
  return { id: 1, team: -1, alive: true, state };
}

function flatEnv(bot: BotAgent, interior: { x: number; y: number; z: number }, random: () => number): BotEnv {
  const builder = new MapBuilder();
  builder.add(-512, -32, -512, 512, 0, 512, 'ground');
  const map = { ...getMaps()[0], boxes: builder.boxes };
  const world = new CollisionWorld(map);
  return {
    world, nav: new NavGrid(world, map), players: [bot], airdrops: [], mode: 'tdm', roundLive: false,
    random, tick: 0, now: 0, interiors: [interior],
  };
}

describe('bots browsing a shop interior', () => {
  it('pick a new goal when the browse window ends just outside the arrival radius on the same nav node', () => {
    // The shop and the bot's push-off point share one nav node, so the path is empty and no waypoint is left.
    const shop = { x: 290, y: 0, z: 290 };
    const bot = agent(300, 300);
    const env = flatEnv(bot, shop, () => 0.95);
    const brain = new BotBrain(0.5);
    env.tick = 1;
    brain.think(bot, env);
    assert.equal(brain.browsing, true, 'inside the arrival radius, the bot starts browsing');

    // A shove takes the bot 62 units from the shop: past the arrival radius, so browsing never ends by itself.
    bot.state.x = 334;
    bot.state.z = 334;
    env.random = () => 0.5; // the re-pick goes to a plain node, not the shop again
    for (env.tick = 2; env.tick <= BROWSE_WINDOW_LIMIT_TICKS; env.tick++) brain.think(bot, env);

    assert.equal(brain.browsing, false, 'the browse window is over, so the bot stops browsing');
    assert.notDeepEqual(brain.diagnosis.goal, shop, 'the bot moves on to another goal');
  });
});
