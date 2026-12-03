import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BTN, CollisionWorld, JAM_RAPS_TO_CLEAR, JAM_RAP_MIN_TICKS, MapBuilder, WEAPON, NO_JAMS, applyCmd, giveWeapon, weaponDef, createPlayerState, getMaps, spawnState, type SimRules } from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';
import { NavGrid } from '../src/nav.ts';

const JAM_ON: SimRules = { weaponJam: true };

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
  const enemy = agent(1, -400);
  const env: BotEnv = {
    world, nav: new NavGrid(world, map), players: [self, enemy],
    airdrops: [], mode: 'tdm', random: () => 0.5, tick: 0, now: 0,
  };
  return { brain: new BotBrain(0.5), self, env };
}

test('a jammed bot taps fire once every JAM_RAP_MIN_TICKS and clears the jam without holding it', () => {
  const { brain, self, env } = arena();
  self.state.jam[WEAPON.RIFLE] = JAM_RAPS_TO_CLEAR;
  const presses: number[] = [];
  let held = false;
  for (let i = 0; i < 20 * JAM_RAP_MIN_TICKS && self.state.jam[WEAPON.RIFLE] > 0; i++) {
    env.tick++;
    const cmd = brain.think(self, env);
    const press = (cmd.buttons & BTN.ATTACK) !== 0;
    if (press && held) assert.fail('the bot held fire across two commands, which would not rap');
    if (press) presses.push(self.state.tick + 1);
    held = press;
    applyCmd(env.world, self.state, cmd, self.id, JAM_ON);
  }
  assert.equal(self.state.jam[WEAPON.RIFLE], 0, 'the raps cleared the jam');
  assert.equal(presses.length, JAM_RAPS_TO_CLEAR, 'one tap per rap');
  for (let k = 1; k < presses.length; k++) assert.equal(presses[k] - presses[k - 1], JAM_RAP_MIN_TICKS);
});

test('a bot empties the Freyr with repeated trigger pulls, including the partial burst', () => {
  const { brain, self, env } = arena();
  giveWeapon(self.state, WEAPON.FREYR);
  const def = weaponDef(WEAPON.FREYR);
  const rounds: number[] = [];
  for (let i = 0; i < 600 && self.state.mag[def.id] > 0; i++) {
    env.tick++;
    const cmd = brain.think(self, env);
    const shot = applyCmd(env.world, self.state, cmd, self.id, NO_JAMS);
    if (shot?.weapon === def.id) rounds.push(shot.dirs.length / 3);
  }
  assert.deepEqual(rounds, [3, 3, 3, 3, 3, 3, 3, 3, 1]);
  assert.equal(self.state.mag[def.id], 0);
});
