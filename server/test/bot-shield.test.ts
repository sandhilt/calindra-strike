import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BTN, CollisionWorld, MapBuilder, NO_JAMS, WEAPON, applyCmd, createPlayerState, getMaps, giveWeapon, spawnState } from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';
import { NavGrid } from '../src/nav.ts';

function arena() {
  const builder = new MapBuilder();
  builder.add(-512, -32, -512, 512, 0, 512, 'ground');
  const map = { ...getMaps()[0], boxes: builder.boxes };
  const world = new CollisionWorld(map);
  function agent(id: number, z: number): BotAgent {
    const state = createPlayerState();
    spawnState(state, 0, 0, z, 0, WEAPON.RIFLE);
    state.dropping = false;
    state.onGround = true;
    return { id, team: id, alive: true, state };
  }
  const self = agent(0, 0);
  const enemy = agent(1, -300);
  const env: BotEnv = {
    world, nav: new NavGrid(world, map), players: [self, enemy],
    airdrops: [], mode: 'ffa', random: () => 0.5, tick: 0, now: 0,
  };
  return { brain: new BotBrain(0.5), self, env };
}

test('a bot that carries the shield never fires it and plays with its pistol', () => {
  const { brain, self, env } = arena();
  giveWeapon(self.state, WEAPON.SHIELD);
  assert.equal(self.state.weapon, WEAPON.SHIELD);
  const shots: number[] = [];
  let reloads = 0;
  for (let i = 0; i < 600; i++) {
    env.tick++;
    const cmd = brain.think(self, env);
    if (cmd.buttons & BTN.RELOAD) reloads++;
    const shot = applyCmd(env.world, self.state, cmd, self.id, NO_JAMS);
    if (shot) shots.push(shot.weapon);
  }
  assert.equal(self.state.weapon, WEAPON.PISTOL, 'the bot switched to the pistol');
  assert.equal(shots.includes(WEAPON.SHIELD), false, 'the shield never fired');
  assert.ok(shots.includes(WEAPON.PISTOL), 'the pistol fired at the enemy');
  assert.equal(reloads, 0, 'the bot did not reload the shield');
  assert.equal(self.state.mag[WEAPON.SHIELD], 0);
  assert.equal(self.state.reserve[WEAPON.SHIELD], 0);
});
