import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, MapBuilder, WEAPON, applyCmd, createPlayerState, getMaps, spawnState, NO_JAMS } from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';
import { NavGrid } from '../src/nav.ts';

// A 200 unit block with no stair: its top is on the nav grid, but no walk reaches it from the ground.
function towerArena(randomValues: (call: number) => number) {
  const builder = new MapBuilder();
  builder.add(-512, -32, -512, 512, 0, 512, 'ground');
  builder.add(100, 0, 100, 200, 200, 200, 'concrete');
  const map = { ...getMaps()[0], boxes: builder.boxes };
  const world = new CollisionWorld(map);
  const nav = new NavGrid(world, map);
  const state = createPlayerState();
  spawnState(state, 0, 0, 0, 0, WEAPON.RIFLE);
  state.dropping = false;
  state.onGround = true;
  const self: BotAgent = { id: 0, team: 0, alive: true, state };
  let call = 0;
  const env: BotEnv = {
    world, nav, players: [self], airdrops: [], mode: 'tdm', random: () => randomValues(call++), tick: 0, now: 0,
  };
  return { brain: new BotBrain(0.5), self, env, nav };
}

test('a bot whose random goal has no walk to it picks another goal and walks off instead of standing still', () => {
  // Pick order: the roam roll, the random node (the tower top), then every later roll lands on a ground node.
  const nodeRoll = (index: number, total: number) => (index + 0.5) / total;
  const probe = towerArena(() => 0);
  const top = probe.nav.nodes.find(n => n.y > 150 && n.x >= 100 && n.x <= 200 && n.z >= 100 && n.z <= 200);
  const ground = probe.nav.nearest(0, 0, 0);
  assert.ok(top && ground);
  assert.equal(probe.nav.findPath(ground, top), null);
  const total = probe.nav.nodes.length;
  const topRoll = nodeRoll(probe.nav.nodes.indexOf(top), total);
  const far = probe.nav.nearest(-300, 0, -300);
  assert.ok(far && far !== ground);
  const groundRoll = nodeRoll(probe.nav.nodes.indexOf(far), total);
  const { brain, self, env } = towerArena((call) => (call < 2 ? topRoll : groundRoll));
  for (let i = 0; i < 150; i++) {
    applyCmd(env.world, self.state, brain.think(self, env), self.id, NO_JAMS);
    env.tick++;
  }
  assert.ok(Math.hypot(self.state.x, self.state.z) > 100, `stood at (${Math.round(self.state.x)}, ${Math.round(self.state.z)})`);
});
