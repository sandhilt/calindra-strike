import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BTN, ELIMINATION_PAUSE_MS, ELIMINATION_WIN_ROUNDS, INFECTION_COUGH_TICKS, INFECTION_FALLEN_TICKS, RF_COUGH, RF_FALLEN, SNAPSHOT_EVERY_TICKS, TICK_MS, WEAPON,
  ZOMBIE_CLAW_DAMAGE, ZOMBIE_HEALTH, ZOMBIE_REBOOT_HOLD_TICKS, ZOMBIE_REBOOT_MS, ZOMBIE_RESPAWN_TICKS, ZOMBIE_SURVIVE_MS, type GameEvent, type ServerMsg,
  ANTIDOTE_COOLDOWN_TICKS,
} from '@calindra-strike/shared';
import { Game, type GameOptions, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

const ticks = (ms: number) => Math.round(ms / TICK_MS);
type Snap = Extract<ServerMsg, { t: 'snap' }>;

/** A round of `people` humans on the Sala, started as soon as they are in. */
function setup(people: number, options: Partial<GameOptions> = {}) {
  const game = new Game({ maxPlayers: 12, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: people, modes: 'zumbi', maps: ['servidores'], random: seededRandom(4), ...options });
  const inbox = new Map<ServerPlayer, ServerMsg[]>();
  function join(name: string): ServerPlayer {
    const messages: ServerMsg[] = [];
    const p = game.join(name, 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data)));
    assert.ok(typeof p !== 'string');
    inbox.set(p, messages);
    return p;
  }
  const everyone = Array.from({ length: people }, (_, i) => join(`P${i}`));
  const run = (n: number) => { for (let i = 0; i < n; i++) game.update(); };
  const events = (p: ServerPlayer): GameEvent[] => (inbox.get(p) ?? []).flatMap((m) => (m.t === 'ev' ? m.e : []));
  const snap = (p: ServerPlayer): Snap => {
    run(SNAPSHOT_EVERY_TICKS);
    const last = inbox.get(p)?.findLast((m) => m.t === 'snap');
    assert.ok(last?.t === 'snap');
    return last;
  };
  run(1);
  const side = (team: number) => everyone.filter((p) => p.team === team);
  return { game, join, run, events, snap, everyone, inbox, side };
}

/** Puts the zombie in reach of the victim and swings once. */
function claw(game: Game, zombie: ServerPlayer, victim: ServerPlayer): void {
  Object.assign(zombie.state, { x: victim.state.x, y: victim.state.y, z: victim.state.z + 40, yaw: 0, pitch: 0 });
  zombie.history.length = 0;
  victim.history.length = 0;
  game['handleShot'](zombie, {
    weapon: WEAPON.HAMMER, heavy: false, ox: zombie.state.x, oy: zombie.state.y + 50, oz: zombie.state.z, dirs: [0, 0, -1], tick: zombie.state.tick,
  }, game.now());
}

/** Holds USE at the terminal for `count` ticks, one command per tick. */
function holdTerminal(game: Game, p: ServerPlayer, count: number, buttons: number = BTN.USE): void {
  for (let i = 0; i < count; i++) {
    game.input(p, [{ seq: p.lastSeq + 1, buttons, yaw: 0, pitch: 0, weapon: 0, interp: game.now() }]);
    game.update();
  }
}

const atTerminal = (p: ServerPlayer) => Object.assign(p.state, { x: 0, y: 0, z: 60, vx: 0, vz: 0, onGround: true });

describe('processo zumbi round', () => {
  it('splits the sides, puts both on foot at their base with their kit, and sounds the alarm', () => {
    const { game, side, events, everyone } = setup(5);
    assert.deepEqual([side(0).length, side(1).length], [2, 3]);
    assert.deepEqual(game['matchInfo']().realms, [100, 101]);
    for (const p of everyone) {
      const base = game.map.flagBases[p.team];
      assert.ok(p.alive && !p.state.dropping && p.state.onGround);
      assert.ok(Math.hypot(p.state.x - base.x, p.state.z - base.z) < 200, `${p.name} is far from its base`);
      assert.equal(p.state.health, p.team === 1 ? ZOMBIE_HEALTH : 100);
      assert.equal(p.state.primary, p.team === 1 ? WEAPON.HAMMER : WEAPON.RIFLE);
    }
    assert.equal(new Set(everyone.map((p) => `${p.state.x},${p.state.z}`)).size, 5, 'nobody stands inside another');
    assert.ok(events(everyone[0]).some((e) => e.k === 'alarm' && e.what === 'round'));
  });

  it('gives people the survivors when bots are there', () => {
    const { game, side } = setup(2, { botFill: 6 });
    assert.equal(side(0).length, 2);
    assert.equal([...game.players.values()].filter((p) => p.team === 1).length, 3);
  });

  it('brings a dead zombie back out of a duct mouth after 5 seconds, and never a dead survivor', () => {
    const { game, run, side } = setup(5);
    const [survivor, other] = side(0);
    const [zombie] = side(1);
    game['kill'](zombie, survivor, WEAPON.RIFLE, false);
    game['kill'](other, zombie, WEAPON.HAMMER, false);
    run(ZOMBIE_RESPAWN_TICKS - 1);
    assert.equal(zombie.alive, false);
    run(1);
    assert.equal(zombie.alive, true);
    assert.equal(zombie.state.health, ZOMBIE_HEALTH);
    assert.ok(game.map.ductMouths!.some((m) => Math.hypot(m.x - zombie.state.x, m.z - zombie.state.z) <= 24.1), 'outside every mouth');
    run(ZOMBIE_RESPAWN_TICKS);
    assert.equal(other.alive, false);
  });

  it('unlocks the terminal after 45 seconds, and three seconds of USE win the round', () => {
    const { game, run, side, events, snap } = setup(3);
    const [survivor] = side(0);
    assert.partialDeepStrictEqual(snap(survivor).zu, { phase: 'survive' });
    run(ticks(ZOMBIE_SURVIVE_MS));
    assert.ok(events(survivor).some((e) => e.k === 'alarm' && e.what === 'reboot'));
    atTerminal(survivor);
    holdTerminal(game, survivor, 6);
    assert.partialDeepStrictEqual(snap(survivor).zu, { phase: 'reboot', reboot: { by: survivor.id } });
    atTerminal(survivor);
    holdTerminal(game, survivor, ZOMBIE_REBOOT_HOLD_TICKS + 1);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'pause', winner: 0 });
    assert.deepEqual(game.teamScores, [1, 0]);
    run(ticks(ELIMINATION_PAUSE_MS) + 1);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'playing', number: 2 });
  });

  it('starts the hold again when the operator is hurt', () => {
    const { game, run, side } = setup(3);
    const [survivor] = side(0);
    run(ticks(ZOMBIE_SURVIVE_MS));
    atTerminal(survivor);
    holdTerminal(game, survivor, ZOMBIE_REBOOT_HOLD_TICKS - 5);
    claw(game, side(1)[0], survivor);
    holdTerminal(game, survivor, 10);
    assert.equal(game['eliminationSnapshot']()?.kind, 'playing');
  });

  it('gives the round to the zombies when the clock runs out or no survivor is left', () => {
    const late = setup(3);
    late.run(ticks(ZOMBIE_SURVIVE_MS + ZOMBIE_REBOOT_MS));
    assert.partialDeepStrictEqual(late.game['eliminationSnapshot'](), { kind: 'pause', winner: 1 });

    const wiped = setup(3);
    for (const p of wiped.side(0)) wiped.game['kill'](p, wiped.side(1)[0], WEAPON.HAMMER, false);
    wiped.run(1);
    assert.partialDeepStrictEqual(wiped.game['eliminationSnapshot'](), { kind: 'pause', winner: 1 });
  });

  it('voids a round whose last zombie leaves, then makes a new one', () => {
    const { game, run, side } = setup(3);
    game.leave(side(1)[0].id);
    run(1);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'pause', winner: null });
    assert.deepEqual(game.teamScores, [0, 0]);
    run(ticks(ELIMINATION_PAUSE_MS) + 1);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'playing', teamsAlive: [1, 1] });
  });

  it('scores nobody for a round the match clock cuts', () => {
    const { game, run } = setup(3, { matchMs: 60_000 });
    run(ticks(60_000));
    assert.equal(game.phase, 'podium');
    assert.deepEqual(game.teamScores, [0, 0]);
  });

  it('ends the match at five rounds', () => {
    const { game, run, side } = setup(3);
    game.teamScores[1] = ELIMINATION_WIN_ROUNDS - 1;
    for (const p of side(0)) game['kill'](p, side(1)[0], WEAPON.HAMMER, false);
    run(2);
    assert.equal(game.phase, 'podium');
    assert.equal(game['winner'], 1);
  });

  it('lets a late zombie in at any time and nobody change side', () => {
    const { game, join, run, side } = setup(4);
    run(ticks(40_000));
    const late = join('Late');
    run(1);
    assert.deepEqual([late.team, late.alive], [1, true]);
    game.switchTeam(late, 0);
    assert.equal(late.team, 1);
    assert.equal(side(0).length, 2);
  });

  it('drops no crates and keeps the supply stands from the zombies', () => {
    const { game, run, side } = setup(3);
    run(ticks(40_000));
    assert.equal(game['airdrops'].length, 0);
    const [stand] = game.map.supplies;
    const [zombie] = side(1);
    Object.assign(zombie.state, { ...stand, health: 50 });
    run(2);
    assert.equal(zombie.state.health, 50);
  });
});

describe('infection', () => {
  it('fills six claws deep, coughs, falls, and rises on the zombie side', () => {
    const { game, run, side, events, snap } = setup(5);
    const [victim, other] = side(0);
    const [zombie] = side(1);
    claw(game, zombie, victim);
    assert.equal(victim.state.health, 100 - ZOMBIE_CLAW_DAMAGE);
    assert.deepEqual(snap(victim).inf, [18, 0]);
    assert.equal(snap(other).inf, undefined, 'the meter is private');
    for (let i = 0; i < 5; i++) claw(game, zombie, victim);
    const started = game.tick;
    assert.equal(victim.state.coughing, true);
    const row = (p: ServerPlayer) => snap(other).ps.find(([id]) => id === p.id)![6];
    assert.ok(row(victim) & RF_COUGH);
    assert.equal(snap(victim).inf?.[0], 100);

    run(started + INFECTION_COUGH_TICKS - game.tick);
    assert.deepEqual([victim.state.fallen, victim.alive, victim.team], [true, true, 0]);
    assert.ok(row(victim) & RF_FALLEN);
    assert.equal(game['eliminationSnapshot']()?.teamsAlive?.[0], 1, 'the fallen no longer count');
    assert.equal(zombie.kills, 1);
    const { health } = victim.state;
    claw(game, zombie, victim);
    assert.equal(victim.state.health, health, 'nobody hurts the fallen');

    run(started + INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS - game.tick);
    assert.deepEqual([victim.state.fallen, victim.team, victim.state.health, victim.state.weapon], [false, 1, ZOMBIE_HEALTH, WEAPON.HAMMER]);
    assert.deepEqual(events(other).flatMap((e) => (e.k === 'infection' ? [e.what] : [])), ['cough', 'fall', 'rise']);
  });

  it('wins the round for the zombies when the last survivor falls, and gives the infected back to their side', () => {
    const { game, run, side } = setup(3);
    const [first, second] = side(0);
    const [zombie] = side(1);
    for (let i = 0; i < 6; i++) claw(game, zombie, first);
    run(INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS);
    assert.equal(first.team, 1);
    for (let i = 0; i < 6; i++) claw(game, zombie, second);
    run(INFECTION_COUGH_TICKS);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'pause', winner: 1 });
    run(ticks(ELIMINATION_PAUSE_MS) + 1);
    assert.deepEqual([first.team, second.team, zombie.team], [0, 0, 1]);
    assert.deepEqual([second.state.fallen, second.state.health], [false, 100]);
  });

  it('shows the infected on their own side on the podium', () => {
    const { game, run, side } = setup(3);
    const [victim] = side(0);
    for (let i = 0; i < 6; i++) claw(game, side(1)[0], victim);
    run(INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS);
    assert.equal(victim.team, 1);
    game['endMatch']();
    assert.equal(game['results'].find((r) => r.id === victim.id)?.team, 0);
  });

  it('is over for somebody killed while coughing', () => {
    const { game, run, side } = setup(5);
    const [victim] = side(0);
    for (let i = 0; i < 6; i++) claw(game, side(1)[0], victim);
    game['kill'](victim, side(1)[0], WEAPON.HAMMER, false);
    run(INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS);
    assert.deepEqual([victim.alive, victim.team], [false, 0]);
  });
});

describe('antidote', () => {
  /** Stands the player at the first cabinet of the map and holds USE for `count` ticks. */
  function dose(game: Game, p: ServerPlayer, count = 2): void {
    const cabinet = game.map.antidotes![0];
    Object.assign(p.state, { x: cabinet.x - 40 * Math.sin(cabinet.yaw), y: cabinet.y, z: cabinet.z - 40 * Math.cos(cabinet.yaw), vx: 0, vz: 0, onGround: true });
    holdTerminal(game, p, count);
  }

  it('washes a started meter out, empties the cabinet and refills it', () => {
    const { game, run, side, events, snap } = setup(3);
    const [survivor] = side(0);
    claw(game, side(1)[0], survivor);
    assert.equal(snap(survivor).inf?.[0], 18);
    dose(game, survivor);
    assert.equal(snap(survivor).inf, undefined, 'the meter is clean again');
    assert.partialDeepStrictEqual(events(survivor).findLast((e) => e.k === 'antidote'), { k: 'antidote', id: survivor.id, at: 0 });
    assert.ok((snap(survivor).an ?? [])[0] > 0, 'the cabinet mixes the next dose');
    run(ANTIDOTE_COOLDOWN_TICKS);
    assert.equal((snap(survivor).an ?? [])[0], 0);
  });

  it('gives nothing to a zombie, to a full meter or to a clean one', () => {
    const { game, side, snap } = setup(3);
    const [survivor] = side(0);
    const [zombie] = side(1);
    dose(game, survivor);
    assert.equal((snap(survivor).an ?? [])[0], 0, 'a clean meter wastes no dose');
    dose(game, zombie);
    assert.equal((snap(survivor).an ?? [])[0], 0, 'a zombie takes none');
    for (let i = 0; i < 6; i++) claw(game, zombie, survivor);
    assert.equal(survivor.state.coughing, true);
    dose(game, survivor);
    assert.equal(survivor.state.coughing, true, 'the cough is past curing');
    assert.equal((snap(survivor).an ?? [])[0], 0);
  });

  it('serves nobody who walks past without pressing use', () => {
    const { game, run, side, snap } = setup(3);
    const [survivor] = side(0);
    claw(game, side(1)[0], survivor);
    const cabinet = game.map.antidotes![0];
    Object.assign(survivor.state, { x: cabinet.x - 40 * Math.sin(cabinet.yaw), y: cabinet.y, z: cabinet.z - 40 * Math.cos(cabinet.yaw), onGround: true });
    run(4);
    assert.equal(snap(survivor).inf?.[0], 18);
  });
});
