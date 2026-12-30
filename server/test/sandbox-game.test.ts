import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BTN, WEAPON, ZOMBIE_TEAM, becomeZombie, getMaps,
  type BaseRewards, type GameEvent, type MapDef, type ServerMsg, type Vec3,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

const map = getMaps().find((m) => m.id === 'base') as MapDef;
const desk = (map.rewards as BaseRewards).sandbox.console;
const atDesk: Vec3 = { x: desk.x + 50, y: desk.y, z: desk.z };
const doorIndex = (map.barriers ?? []).findIndex((def) => def.card === 'sandbox');
const door = (map.barriers ?? [])[doorIndex];
const inHall: Vec3 = { x: door.x + 40, y: door.y, z: door.z };

/** A live round on the base with the first zombie up, and a survivor the test walks about. */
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
  other.team = ZOMBIE_TEAM;
  becomeZombie(other.state);
  game['startOutbreak']();
  const stand = (at: Vec3): void => {
    Object.assign(survivor.state, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, dropping: false, protect: 0 });
    Object.assign(other.state, { x: 1500, y: 0, z: 1000, vx: 0, vz: 0, dropping: false });
  };
  const press = (at: Vec3): void => {
    for (const buttons of [BTN.USE, 0]) {
      stand(at);
      game.input(survivor, [{ seq: survivor.lastSeq + 1, buttons, yaw: 0, pitch: 0, weapon: 0, interp: game.now() }]);
      run(1);
    }
  };
  const wait = (at: Vec3, ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      stand(at);
      run(1);
    }
  };
  const events = (): GameEvent[] => inbox.flatMap((m) => (m.t === 'ev' ? m.e : []));
  const base = game['base'];
  const rewards = game['rewards'];
  assert.ok(base && rewards);
  const card = base.cardsOnFloor().find((item) => item.card === 'sandbox');
  assert.ok(card, 'the card is dealt');
  /** The survivor fetches the card, opens the door with it and walks to the console. */
  const enter = (): void => {
    press(card.at);
    assert.ok(base.held(survivor.id).includes('sandbox'));
    press(inHall);
    assert.equal(base.barrierStates[doorIndex].open, true);
  };
  return { base, rewards, survivor, run, press, wait, events, enter };
}

const phases = (events: readonly GameEvent[]) =>
  events.flatMap((e) => (e.k === 'reward' && e.ev.kind === 'sandbox' ? [e.ev.phase] : []));

describe('the Sandbox in a match', () => {
  it('keeps its door shut to a survivor with no card, and opens it for the card', () => {
    const { base, press, events, enter } = round();
    press(inHall);
    assert.equal(base.barrierStates[doorIndex].open, false);
    assert.ok(events().some((e) => e.k === 'denied' && e.card === 'sandbox'));
    enter();
  });

  it('plays the Escalonador to a win: they sleep deep, the player is immune and the creature calms', () => {
    const { rewards, survivor, run, press, wait, events, enter } = round();
    enter();
    rewards['reactor'] = { kind: 'hot', heat: 60, items: { boron: null, reagent: null, sample: null }, game: null };
    press(atDesk);
    for (let tick = 0; tick < 2000 && rewards['sandbox'].kind === 'game'; tick++) {
      const state = rewards['sandbox'];
      if (state.lamp === state.stirring) press(atDesk);
      else wait(atDesk, 1);
    }
    assert.equal(rewards['sandbox'].kind, 'soothed');
    assert.ok(rewards.immune(survivor.id));
    assert.equal(rewards['reactor'].kind, 'calm');
    assert.ok(rewards.turretsCool());
    run(2);
    assert.equal(phases(events()).at(-1), 'won');
  });

  it('plays it to a loss: everybody hears, they wake, and the reactor creature turns hot', () => {
    const { rewards, run, press, events, enter } = round();
    enter();
    for (let presses = 0; presses < 4; presses++) press(atDesk);
    assert.equal(rewards['sandbox'].kind, 'awake');
    assert.equal(rewards['reactor'].kind, 'hot');
    run(2);
    assert.deepEqual(phases(events()), ['started', 'miss', 'miss', 'lost']);
    assert.ok(events().some((e) => e.k === 'reward' && e.ev.kind === 'reactor' && e.ev.phase === 'hot'));
  });
});
