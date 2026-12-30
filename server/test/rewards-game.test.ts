import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BTN, MAX_HEALTH, SNAPSHOT_EVERY_TICKS, WEAPON, ZOMBIE_CLAW_DAMAGE, ZOMBIE_TEAM, becomeZombie, getMaps, readRewards,
  type BaseRewards, type GameEvent, type MapDef, type ServerMsg, type Vec3,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

type Snap = Extract<ServerMsg, { t: 'snap' }>;
const places = (getMaps().find((m) => m.id === 'base') as MapDef).rewards as BaseRewards;
const barracks = places.lockers.findIndex((l) => l.barracks);
const kit = places.caches.findIndex((c) => c.kind === 'kit');

/** A round on the base with a survivor and a second player, still in its calm. */
function round() {
  const game = new Game({ maxPlayers: 12, matchMs: 900_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'zumbi', maps: ['base'], random: seededRandom(4) });
  const inbox: ServerMsg[] = [];
  const join = (name: string, send: (data: string) => void): ServerPlayer => {
    const p = game.join(name, 0, WEAPON.RIFLE, send);
    assert.ok(typeof p !== 'string');
    return p;
  };
  const survivor = join('S', (data) => inbox.push(JSON.parse(data)));
  const other = join('Z', () => {});
  const run = (n: number): void => { for (let i = 0; i < n; i++) game.update(); };
  run(1);
  const outbreak = (): void => {
    other.team = ZOMBIE_TEAM;
    becomeZombie(other.state);
    game['startOutbreak']();
  };
  const press = (at: Vec3): void => {
    for (const buttons of [BTN.USE, 0]) {
      stand(survivor, at);
      game.input(survivor, [{ seq: survivor.lastSeq + 1, buttons, yaw: 0, pitch: 0, weapon: 0, interp: game.now() }]);
      run(1);
    }
  };
  /** Both stand still long enough for the lag compensation to agree. */
  const face = (gap: number): void => {
    for (let i = 0; i < 20; i++) {
      stand(survivor, { x: -600, y: 0, z: 1000 });
      stand(other, { x: -600, y: 0, z: 1000 + gap });
      run(1);
    }
  };
  const events = (): GameEvent[] => inbox.flatMap((m) => (m.t === 'ev' ? m.e : []));
  const view = () => {
    run(SNAPSHOT_EVERY_TICKS);
    const last = inbox.findLast((m): m is Snap => m.t === 'snap');
    assert.ok(last?.rw, 'the rewards are in the snapshot');
    return readRewards(last.rw, places);
  };
  const rewards = game['rewards'];
  assert.ok(rewards);
  return { game, rewards, survivor, other, run, outbreak, press, face, events, view };
}

function stand(p: ServerPlayer, at: Vec3): void {
  Object.assign(p.state, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, dropping: false, protect: 0 });
}

describe('the rewards of the base in a match', () => {
  it('a round starts with the sidearm, and a barracks locker arms people in the calm', () => {
    const { game, survivor, press, events, view } = round();
    assert.equal(game['zombieObjective'].phase, 'calm');
    assert.equal(survivor.state.primary, WEAPON.HAMMER, 'no primary yet');
    assert.equal(survivor.state.weapon, survivor.state.secondary);
    press(places.lockers[barracks].at);
    assert.equal(survivor.state.primary, places.lockers[barracks].weapon);
    assert.ok(survivor.state.mag[survivor.state.primary] > 0);
    assert.ok(events().some((e) => e.k === 'reward' && e.ev.kind === 'armed'));
    assert.ok(view().lockers[barracks] > 0, 'the locker is empty for a while');
  });

  it('the kit gives a rifle to who has none, and halves claws and the harm of the base', () => {
    const { game, survivor, other, press, face, outbreak } = round();
    outbreak();
    press(places.caches[kit].at);
    assert.equal(survivor.state.primary, WEAPON.RIFLE);
    survivor.state.health = MAX_HEALTH;
    survivor.state.protect = 0;
    game['hurtByBase'](survivor.id, 20, 'fire');
    assert.equal(survivor.state.health, MAX_HEALTH - 10);
    face(40);
    survivor.state.health = MAX_HEALTH;
    survivor.state.armor = 0;
    game['handleShot'](other, { weapon: WEAPON.HAMMER, ox: -600, oy: 50, oz: 1040, dirs: [0, 0, -1], heavy: false, tick: 0 }, game.now());
    assert.equal(survivor.state.health, MAX_HEALTH - ZOMBIE_CLAW_DAMAGE / 2);
  });

  it('the serum cures a cough, and claws pass nothing on for a while', () => {
    const { game, survivor, other, press, outbreak } = round();
    outbreak();
    game['contaminate'](survivor.id);
    assert.equal(survivor.state.coughing, true);
    press(places.caches[places.caches.findIndex((c) => c.kind === 'serum')].at);
    assert.equal(survivor.state.coughing, false);
    game['infect'](survivor, other);
    assert.equal(game['infections'].get(survivor.id), undefined);
  });

  it('piercing rounds double what a bullet does', () => {
    const { game, survivor, other, press, face, outbreak } = round();
    outbreak();
    const shoot = (): number => {
      face(200);
      const before = other.state.health;
      game['handleShot'](survivor, { weapon: WEAPON.RIFLE, ox: -600, oy: 40, oz: 1000, dirs: [0, 0, 1], heavy: false, tick: 0 }, game.now());
      return before - other.state.health;
    };
    const plain = shoot();
    assert.ok(plain > 0);
    press(places.caches[places.caches.findIndex((c) => c.kind === 'ammo')].at);
    assert.ok(Math.abs(shoot() - 2 * plain) < 0.01);
  });

  it('the dog bites the zombie beside its friend, with no kill credit', () => {
    const { game, rewards, survivor, other, run, outbreak } = round();
    outbreak();
    run(1);
    stand(survivor, { x: -600, y: 0, z: 1000 });
    rewards['give']('dog', { ...game['rewardPlayer'](survivor) }, { events: [], harm: [], orders: [] });
    for (let i = 0; i < 600 && other.alive; i++) {
      stand(survivor, { x: -600, y: 0, z: 1000 });
      stand(other, { x: -600, y: 0, z: 1150 });
      run(1);
    }
    assert.equal(other.alive, false);
    assert.equal(survivor.kills, 0);
  });

  it('a reactor past its limit cuts the power and leaks into its room', () => {
    const { game, rewards, outbreak, run, events } = round();
    outbreak();
    rewards['reactor'] = { kind: 'hot', heat: 99.999, items: { boron: null, reagent: null, sample: null }, game: null };
    run(2);
    assert.equal(game['base']?.powered, false);
    assert.ok(events().some((e) => e.k === 'hazard' && e.ev.kind === 'seal' && e.ev.by === 'spill' && e.ev.room === places.reactorRoom));
  });
});
