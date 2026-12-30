import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BTN, CARD_IDS, TICK_RATE, WEAPON, ZOMBIE_TEAM, SNAPSHOT_EVERY_TICKS, BARRIER_HEALTH_SECONDS, getMaps, type GameEvent, type MapDef, type ServerMsg,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

type Snap = Extract<ServerMsg, { t: 'snap' }>;
const baseMap = getMaps().find((m) => m.id === 'base') as MapDef;
const barriers = baseMap.barriers ?? [];

/** A zombie process round on the base with `people` players in it, each one's messages kept. */
function setup(people: number) {
  const game = new Game({ maxPlayers: 12, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: people, modes: 'zumbi', maps: ['base'], random: seededRandom(4) });
  const inbox = new Map<ServerPlayer, ServerMsg[]>();
  const players = Array.from({ length: people }, (_, i) => {
    const messages: ServerMsg[] = [];
    const p = game.join(`P${i}`, 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data)));
    assert.ok(typeof p !== 'string');
    inbox.set(p, messages);
    return p;
  });
  const run = (n: number): void => { for (let i = 0; i < n; i++) game.update(); };
  const events = (p: ServerPlayer): GameEvent[] => (inbox.get(p) ?? []).flatMap((m) => (m.t === 'ev' ? m.e : []));
  const snap = (p: ServerPlayer): Snap => {
    run(SNAPSHOT_EVERY_TICKS);
    const last = inbox.get(p)?.findLast((m) => m.t === 'snap');
    assert.ok(last?.t === 'snap');
    return last;
  };
  run(1);
  return { game, players, run, events, snap };
}

/** Puts a player on the spot, standing, so the test controls where they press. */
function standAt(p: ServerPlayer, x: number, y: number, z: number): void {
  p.state.x = x;
  p.state.y = y;
  p.state.z = z;
}

/** Holds or presses USE once, as the next command of the player. */
function press(game: Game, p: ServerPlayer, buttons: number): void {
  game.input(p, [{ seq: p.lastSeq + 1, buttons, yaw: 0, pitch: 0, weapon: 0, interp: game.now() }]);
}

describe('the base map runs its doors, cards and lifts through the game', () => {
  it('a survivor pressing USE at a panel door opens it for everyone, and the snapshot says so', () => {
    const { game, players, run, events, snap } = setup(2);
    const [p] = players;
    const index = barriers.findIndex((b) => b.kind === 'panel' && b.name === 'do bunker' && b.x < 0);
    const def = barriers[index];
    standAt(p, def.x + 30, 0, def.z);
    press(game, p, BTN.USE);
    run(1);
    assert.equal(game['base']?.barrierStates[index].open, true);
    const msg = snap(p);
    assert.ok(msg.ba?.b.some(([i]) => i === index), 'the open door is in the snapshot');
    assert.deepEqual(events(players[1]).filter((e) => e.k === 'denied' || e.k === 'refused'), [], 'opening a door is no refusal and no event of its own');
  });

  it('a zombie holding FIRE beside a shut grille pries it, and the other players hear the door', () => {
    const { game, players, run, events } = setup(2);
    const [zombie, other] = players;
    zombie.team = ZOMBIE_TEAM;
    const index = barriers.findIndex((b) => b.kind === 'grille' && b.name === 'do Ring 2' && b.x > 0);
    const def = barriers[index];
    standAt(zombie, def.x + 5, def.y, def.z);
    for (let t = 0; t < BARRIER_HEALTH_SECONDS * TICK_RATE + 20; t++) {
      press(game, zombie, BTN.ATTACK);
      run(1);
    }
    assert.equal(game['base']?.barrierStates[index].open, true, 'a grille clawed for 25 seconds gives way');
    assert.ok(events(other).some((e) => e.k === 'door' && e.index === index));
  });

  it('a survivor takes a lying card on USE, and the cards go to the snapshot of their holder only', () => {
    const { game, players, run, snap } = setup(2);
    const [p, other] = players;
    const base = game['base'];
    assert.ok(base);
    const [, x, y, z] = snap(p).ba?.c[0] ?? [0, 0, 0, 0, 0];
    standAt(p, x + 5, y, z);
    press(game, p, BTN.USE);
    run(1);
    assert.equal(base.heldIndices(p.id).length, 1);
    assert.deepEqual(snap(p).bc?.length, 1, 'the holder sees their card');
    assert.equal(snap(other).bc, undefined, 'the other player does not');
  });

  it('a player who leaves drops their cards where they stood', () => {
    const { game, players, run, snap } = setup(2);
    const [p] = players;
    const base = game['base'];
    assert.ok(base);
    const [, x, y, z] = snap(p).ba?.c[0] ?? [0, 0, 0, 0, 0];
    standAt(p, x + 5, y, z);
    press(game, p, BTN.USE);
    run(1);
    standAt(p, 0, 0, 0);
    game.leave(p.id);
    run(1);
    assert.deepEqual(base.heldIndices(p.id), []);
    assert.equal(snap(players[1]).ba?.c.length, CARD_IDS.length, 'all four cards lie on the floor again');
  });

  it('a zombie gets no lift: its order is refused and the cab stays put', () => {
    const { game, players, run, events } = setup(2);
    const [zombie] = players;
    zombie.team = ZOMBIE_TEAM;
    game.lift(zombie, 'call');
    run(1);
    assert.ok(events(zombie).some((e) => e.k === 'refused' && e.why === 'zombie'));
  });

  it('a survivor calls the cab from outside the shaft, and the snapshot lists its trip', () => {
    const { game, players, run, snap } = setup(2);
    const [p] = players;
    const lift = baseMap.lifts[0];
    standAt(p, lift.minX - 60, -860, (lift.minZ + lift.maxZ) / 2);
    game.lift(p, 'call');
    run(1);
    assert.ok(snap(p).ba?.l.some(([i, , to]) => i === 0 && to === -860));
  });

  it('a non-base map carries no base fields in its snapshot', () => {
    const game = new Game({ maxPlayers: 12, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'zumbi', maps: ['servidores'], random: seededRandom(4) });
    const messages: ServerMsg[] = [];
    const p = game.join('solo', 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data)));
    assert.ok(typeof p !== 'string');
    for (let i = 0; i < SNAPSHOT_EVERY_TICKS; i++) game.update();
    const last = messages.findLast((m) => m.t === 'snap');
    assert.ok(last?.t === 'snap');
    assert.equal(last.ba, undefined);
    assert.equal(game['base'], null);
  });
});
