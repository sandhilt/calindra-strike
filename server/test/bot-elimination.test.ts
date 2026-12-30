import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, MapBuilder, TICK_RATE, WEAPON, createPlayerState, getMaps, mulberry32, spawnState, type GameMode } from '@calindra-strike/shared';
import { BotBrain, pickDealGoal, pickEliminationGoal, type BotAgent, type BotEnv } from '../src/bot.ts';
import { Game } from '../src/game.ts';
import { NavGrid } from '../src/nav.ts';

function agent(id: number, team: number, x: number, z: number, alive = true): BotAgent {
  const state = createPlayerState();
  spawnState(state, x, 0, z, 0, WEAPON.RIFLE);
  state.dropping = false;
  state.onGround = true;
  return { id, team, alive, state };
}

function env(players: BotAgent[], mode: GameMode, roundLive: boolean, extra: Partial<BotEnv> = {}, pillar = false): BotEnv {
  const builder = new MapBuilder();
  builder.add(-512, -32, -512, 512, 0, 512, 'ground');
  // A pillar between two bots keeps them out of sight of each other, so the bot navigates instead of fighting.
  if (pillar) builder.add(-40, 0, -220, 40, 200, -180, 'concrete');
  const map = { ...getMaps()[0], boxes: builder.boxes };
  const world = new CollisionWorld(map);
  return {
    world, nav: new NavGrid(world, map), players, airdrops: [], mode, roundLive, random: () => 0.5, tick: 0, now: 0, ...extra,
  };
}

describe('bots in an elimination round', () => {
  it('splits the guards and hunters by side in a deal, leaving the VIP to advance', () => {
    const client = agent(1, 0, 40, 0);
    const players = [client, agent(2, 1, 0, 0), agent(3, 0, 0, 0), agent(4, 1, 0, 0), agent(5, 0, 0, 0)];
    const state = env(players, 'negocio', true, { deal: { escort: 0, vip: 1, exit: 0 } });
    const room = state.world.map.deliveries[0];
    const vip = { x: 40, y: 0, z: 0 };
    assert.deepEqual(players.map(p => pickDealGoal(p, state)), [room, room, vip, null, room]);
    assert.equal(pickEliminationGoal(client, state), null);
  });

  it('hunt the nearest living rival in LMS, whatever team it is on', () => {
    const self = agent(1, -1, 0, 0);
    const near = agent(2, -1, 0, -200);
    const far = agent(3, -1, 0, -600);
    const e = env([self, far, near], 'lms', true);
    assert.deepEqual(pickEliminationGoal(self, e), { x: 0, y: 0, z: -200 });
  });

  it('hunt only the other team in Gincana, and skip the dead and the gliding', () => {
    const self = agent(1, 0, 0, 0);
    const mate = agent(2, 0, 0, -100);
    const deadFoe = agent(3, 1, 0, -150, false);
    const glidingFoe = agent(4, 1, 0, -180);
    glidingFoe.state.dropping = true;
    const foe = agent(5, 1, 0, -400);
    assert.deepEqual(pickEliminationGoal(self, env([self, mate, deadFoe, glidingFoe, foe], 'gincana', true)), { x: 0, y: 0, z: -400 });
  });

  it('pick nothing outside a live round or outside LMS and Gincana', () => {
    const self = agent(1, 0, 0, 0);
    const foe = agent(2, 1, 0, -300);
    assert.equal(pickEliminationGoal(self, env([self, foe], 'lms', false)), null, 'the pause and the join window are not a round');
    assert.equal(pickEliminationGoal(self, env([self, foe], 'tdm', true)), null, 'team deathmatch keeps its roaming');
  });

  it('go for the rival over a shop, an airdrop or a random node, and roam as before when no round is live', () => {
    const self = agent(1, -1, 0, 0);
    const rival = agent(2, -1, 0, -400);
    const interior = { x: 300, y: 0, z: 300 };
    const brain = new BotBrain(0.5);
    brain.think(self, env([self, rival], 'lms', true, { interiors: [interior], random: () => 0.95 }, true));
    assert.deepEqual(brain.diagnosis.goal, { x: 0, y: 0, z: -400 });
    // The roll that sends a bot to a landed airdrop nearby (below 0.6) does not win over the rival either.
    const drop = { x: 200, y: 0, z: 200, landed: true };
    const airdropBot = new BotBrain(0.5);
    airdropBot.think(self, env([self, rival], 'lms', true, { airdrops: [drop], random: () => 0.5 }, true));
    assert.deepEqual(airdropBot.diagnosis.goal, { x: 0, y: 0, z: -400 });

    const browser = new BotBrain(0.5);
    browser.think(self, env([self, rival], 'lms', false, { interiors: [interior], random: () => 0.95 }, true));
    assert.deepEqual(browser.diagnosis.goal, interior, 'with no round on, the same roll sends the bot into the shop');
  });
});

describe('bots between elimination rounds', () => {
  it('stand still through the pause between rounds', () => {
    const game = new Game({
      maxPlayers: 8, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'lms', maps: ['forja'],
      requireReady: true, botFill: 4, botSkill: 0.5, random: mulberry32(7),
    });
    game.join('Human', 0, WEAPON.RIFLE, () => {});
    const status = () => game.publicStatus().elimination as { kind: string } | undefined;
    const runUntil = (kind: string, cap: number) => {
      for (let i = 0; i < cap && status()?.kind !== kind; i++) game.update();
      assert.equal(status()?.kind, kind);
    };
    runUntil('playing', 5 * TICK_RATE * 60);
    runUntil('pause', 100 * TICK_RATE);
    // The queue drains every tick, so count what the bots send: a command processed is one that was queued.
    game.update();
    const bots = [...game.players.values()].filter((p) => p.brain && p.alive);
    const sent = new Map(bots.map((bot) => [bot.id, bot.lastSeq]));
    for (let i = 0; i < 2 * TICK_RATE; i++) game.update();
    assert.equal(status()?.kind, 'pause', 'the pause lasts the whole check');
    assert.ok(bots.length > 0);
    for (const bot of bots) assert.equal(bot.lastSeq, sent.get(bot.id), 'a surviving bot sends no command while the round is paused');
  });
});
