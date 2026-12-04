import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOMB_SITE_RADIUS_UNITS, BTN, CollisionWorld, MapBuilder, WEAPON, applyCmd, createPlayerState, getMaps, spawnState, NO_JAMS } from '@calindra-strike/shared';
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
  const enemy = agent(1, -150);
  const env: BotEnv = {
    world, nav: new NavGrid(world, map), players: [self, enemy],
    airdrops: [], mode: 'tdm', random: () => 0.5, tick: 0, now: 0,
  };
  return { brain: new BotBrain(0.5), self, enemy, env };
}

test('a bot charges at 150 units after taking damage and respawns calm', () => {
  const { brain, self, env } = arena();
  assert.equal(brain.think(self, env).weapon, 0);
  env.tick++;
  self.state.health -= 40;
  const cmd = brain.think(self, env);
  assert.equal(cmd.weapon, 3);
  assert.ok(cmd.buttons & BTN.FWD);
  assert.equal(cmd.buttons & BTN.ATTACK2, 0);
  brain.reset();
  env.tick = 6;
  assert.equal(brain.think(self, env).weapon, 0);
});

test('reload and manual control defer a rush, then a retreat waits for the swing and falls back to pistol', () => {
  const { brain, self, enemy, env } = arena();
  brain.think(self, env);
  self.state.health -= 40;
  env.tick++;
  self.state.reload = 10;
  assert.equal(brain.think(self, env).weapon, 0);
  self.state.reload = 0;
  env.manualWeaponControl = true;
  assert.equal(brain.think(self, env).weapon, 0);
  env.manualWeaponControl = false;
  const rush = brain.think(self, env);
  assert.equal(rush.weapon, 3);
  applyCmd(env.world, self.state, rush, self.id, NO_JAMS);
  assert.equal(self.state.weapon, WEAPON.HAMMER);
  self.state.mag[self.state.primary] = 0;
  self.state.reserve[self.state.primary] = 0;
  enemy.state.z = -350;
  self.state.nextFire = self.state.tick + 1;
  assert.equal(brain.think(self, env).weapon, 0);
  self.state.tick++;
  assert.equal(brain.think(self, env).weapon, 2);
});

test('a bot uses light swings and allows a brief gap before holstering the hammer', () => {
  const { brain, self, enemy, env } = arena();
  brain.think(self, env);
  self.state.health -= 40;
  enemy.state.z = -65;
  let swung = false;
  for (env.tick = 1; env.tick <= 60 && !swung; env.tick++) {
    const shot = applyCmd(env.world, self.state, brain.think(self, env), self.id, NO_JAMS);
    if (shot?.weapon !== WEAPON.HAMMER) continue;
    assert.equal(shot.heavy, false);
    swung = true;
  }
  assert.ok(swung);
  env.players = [self];
  self.state.nextFire = self.state.tick;
  assert.equal(brain.think(self, env).weapon, 0);
  env.tick += 30;
  assert.equal(brain.think(self, env).weapon, 1);
});

test('a bot keeps its gun while holding USE to plant', () => {
  const { brain, self, env } = arena();
  const site = { x: 0, y: 0, z: 0 };
  env.mode = 'defuse';
  env.bomb = { kind: 'carried', carrier: self.id };
  env.bombPlaces = { home: site, sites: [{ ...site, radius: BOMB_SITE_RADIUS_UNITS, label: 'A' }], attackers: self.team };
  brain.think(self, env);
  self.state.health -= 40;
  env.tick++;
  const cmd = brain.think(self, env);
  assert.equal(cmd.weapon, 0);
  assert.ok(cmd.buttons & BTN.USE);
  assert.equal(cmd.buttons & BTN.FWD, 0);
});

test('a laptop carrier far from the site keeps walking instead of rushing', () => {
  const { brain, self, env } = arena();
  const site = { x: 0, y: 0, z: 300 };
  env.mode = 'defuse';
  env.bomb = { kind: 'carried', carrier: self.id };
  env.bombPlaces = { home: site, sites: [{ ...site, radius: BOMB_SITE_RADIUS_UNITS, label: 'A' }], attackers: self.team };
  brain.think(self, env);
  self.state.health -= 40;
  env.tick++;
  assert.notEqual(brain.think(self, env).weapon, 3);
});

test('a calm bot that picked up the hammer switches back to its gun', () => {
  const { brain, self, env } = arena();
  self.state.weapon = WEAPON.HAMMER;
  brain.think(self, env);
  env.tick++;
  assert.equal(brain.think(self, env).weapon, 1);
});

function ledgeArena() {
  const builder = new MapBuilder();
  builder.add(-512, -32, -512, 512, 0, 512, 'ground');
  builder.add(-300, 0, -60, 300, 40, -40, 'concrete');
  const map = { ...getMaps()[0], boxes: builder.boxes };
  const world = new CollisionWorld(map);
  const agent = (id: number, z: number): BotAgent => {
    const state = createPlayerState();
    spawnState(state, 0, 0, z, 0, WEAPON.RIFLE);
    state.dropping = false;
    state.onGround = true;
    return { id, team: id, alive: true, state };
  };
  const self = agent(0, 0);
  self.state.yaw = Math.PI;
  const enemy = agent(1, -400);
  const env: BotEnv = {
    world, nav: new NavGrid(world, map), players: [self, enemy],
    airdrops: [], mode: 'tdm', random: () => 0.5, tick: 0, now: 0,
  };
  return { brain: new BotBrain(0.5), self, enemy, env };
}

test('an unarmed bot with a hammer walks around a ledge it can see over instead of pushing into it', () => {
  const { brain, self, env } = ledgeArena();
  self.state.weapon = WEAPON.HAMMER;
  for (const slot of [WEAPON.PISTOL, WEAPON.RIFLE] as const) {
    self.state.mag[slot] = 0;
    self.state.reserve[slot] = 0;
  }
  for (let i = 0; i < 900 && self.state.z > -100; i++) {
    applyCmd(env.world, self.state, brain.think(self, env), self.id, NO_JAMS);
    env.tick++;
  }
  assert.ok(self.state.z < -100, `stuck at z=${Math.round(self.state.z)}`);
});
