import { applyCmd, CollisionWorld, createPlayerState, getMaps, inSiteReach, NO_JAMS, PLANT_HOLD_MARGIN_UNITS, spawnState, TICK_MS, WEAPON, type MapDef } from '@calindra-strike/shared';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NavGrid } from '../src/nav.ts';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';

const natal = getMaps().find((m: MapDef) => m.id === 'shopping-natal') as MapDef;
const world = new CollisionWorld(natal);
const nav = new NavGrid(world, natal);
const LOWER_ICE = 28;

function route(a: [number, number, number], b: [number, number, number]) {
  const s = nav.nearest(...a);
  const g = nav.nearest(...b);
  assert.ok(s && g);
  return nav.findPath(s!, g!);
}

describe('NavGrid on the frozen fountain', () => {
  it('puts walking nodes on the lower ice, at its top', () => {
    const onIce = nav.nodes.filter((n) => Math.abs(n.x) <= 120 && Math.abs(n.z) <= 120 && n.y === LOWER_ICE);
    assert.ok(onIce.length >= 16, `got ${onIce.length} nodes on the ice`);
  });

  it('never routes a bot through the ice: no node under its top', () => {
    const under = nav.nodes.filter((n) => Math.abs(n.x) <= 120 && Math.abs(n.z) <= 120 && n.y < LOWER_ICE);
    assert.deepEqual(under, []);
  });

  it('reaches the lower ice from the ground and from the rim', () => {
    const fromGround = route([0, 0, -480], [0, LOWER_ICE, 0]);
    assert.equal(fromGround?.at(-1)?.y, LOWER_ICE);
    const fromRing = route([-148, 36, 0], [0, LOWER_ICE, 0]);
    assert.equal(fromRing?.at(-1)?.y, LOWER_ICE);
  });

  for (const side of [-1, 1]) {
    it(`climbs the present steps and returns to the atrium on side ${side}`, () => {
      const ground = nav.nodes.find((n) => n.x === side * 216 && n.y === 0 && n.z === side * -24);
      const low = nav.nodes.find((n) => n.x === side * 120 && n.y === 58 && n.z === side * -24);
      const high = nav.nodes.find((n) => n.x === side * 120 && n.y === 82 && n.z === side * 24);
      const top = nav.nodes.find((n) => n.x === side * 72 && n.y === 108 && n.z === side * 24);
      assert.ok(ground && low && high && top, 'each landing has a node');
      const ascent = nav.findPath(ground, top);
      assert.ok(ascent);
      assert.deepEqual(ascent.filter((n) => n === low || n === high), [low, high]);
      assert.equal(nav.edgeBetween(low, high)?.jump, true);
      assert.equal(nav.edgeBetween(high, top)?.jump, true);
      assert.ok(nav.edgeBetween(top, high));
      assert.ok(nav.edgeBetween(high, low));
      assert.equal(nav.findPath(low, ground)?.at(-1), ground);
    });

    it(`lets a bot jump from the atrium onto the upper ice on side ${side}`, () => {
      const state = createPlayerState();
      spawnState(state, side * 216, 0, side * -24, side * Math.PI / 2, WEAPON.RIFLE);
      state.dropping = false;
      state.onGround = true;
      const bot: BotAgent = { id: 1, team: -1, alive: true, state };
      // Give the bot a single browse target on the upper ice so its normal navigation pursues the climb.
      const env: BotEnv = {
        world, nav, players: [bot], airdrops: [], mode: 'tdm', roundLive: false, random: () => 0.95,
        tick: 0, now: 0, interiors: [{ x: side * 72, y: 108, z: side * 24 }],
      };
      const brain = new BotBrain(0.5);
      for (env.tick = 1; env.tick <= 600; env.tick++) {
        env.now = env.tick * TICK_MS;
        applyCmd(world, state, brain.think(bot, env), 1, NO_JAMS);
        if (state.onGround && Math.abs(state.y - 108) < 0.1) break;
      }
      assert.ok(state.onGround && Math.abs(state.y - 108) < 0.1, `bot stopped at (${state.x}, ${state.y}, ${state.z})`);
    });
  }

  it('walks from each ground base to a node inside the bot hold radius of every plant disc', () => {
    const sites = natal.defuseSites?.flat() ?? [];
    assert.equal(sites.length, 4);
    for (const base of natal.flagBases) {
      const start = nav.nearest(base.x, 0, base.z);
      assert.ok(start);
      const reachable = nav.reachableFrom(start);
      for (const site of sites) {
        assert.ok(reachable.some((node) => inSiteReach(site, site.radius - PLANT_HOLD_MARGIN_UNITS, node)), `disc ${site.label} at (${site.x}, ${site.z}) is out of reach`);
      }
    }
  });
});
