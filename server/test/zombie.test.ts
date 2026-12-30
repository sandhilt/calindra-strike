import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BTN, ELIMINATION_ENTRY_MS, ELIMINATION_PAUSE_MS, ELIMINATION_WIN_ROUNDS, INFECTION_COUGH_TICKS, INFECTION_FALLEN_TICKS, RF_COUGH, RF_FALLEN, SNAPSHOT_EVERY_TICKS, TICK_MS, WEAPON,
  ZOMBIE_CALM_TICKS, ZOMBIE_CLAW_DAMAGE, ZOMBIE_ESCAPE_ROUND_MS, ZOMBIE_HEALTH, ZOMBIE_HORDE_GAP_TICKS, ZOMBIE_REBOOT_HOLD_TICKS, ZOMBIE_REBOOT_MS, ZOMBIE_RESPAWN_TICKS,
  ZOMBIE_SCATTER_UNITS, ZOMBIE_SURVIVE_MS, zombieCount, type GameEvent, type ServerMsg,
  ANTIDOTE_COOLDOWN_TICKS, SURVIVOR_TEAM, ZOMBIE_TEAM,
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

/** Runs the calm to the first rise: the cough from 18 s, the 12 s fall and the 4 s on the floor. */
function untilRise(game: Game, run: (n: number) => void): void {
  for (let i = 0; i < ticks(120_000) && game['zombieObjective'].phase === 'calm'; i++) run(1);
  assert.notEqual(game['zombieObjective'].phase, 'calm');
}

/** The first ill of the calm, or null while none is drawn (and after the rise, when there is no calm to draw in). */
function drawnIll(game: Game): number | null {
  const objective = game['zombieObjective'];
  return objective.phase === 'calm' ? objective.ill : null;
}

/** Runs the calm until the first ill is drawn, then returns that player. */
function untilIll(game: Game, run: (n: number) => void): ServerPlayer {
  for (let i = 0; i < ticks(ZOMBIE_CALM_TICKS * TICK_MS) && drawnIll(game) === null; i++) run(1);
  const p = game.players.get(drawnIll(game) ?? -1);
  assert.ok(p, 'the first ill is drawn at 18 seconds');
  return p;
}

/** Every player on the zombie side, bots included (`side` in a test only lists the people it set up). */
const zombiesOf = (game: Game): ServerPlayer[] => [...game.players.values()].filter((p) => p.team === 1 && p.alive);

/** Runs until the match reaches its podium, or `limitMs` passes. */
function untilPodium(game: Game, run: (n: number) => void, limitMs: number): void {
  for (let i = 0; i < ticks(limitMs) && game.phase !== 'podium'; i++) run(1);
}

/** Server ms the round runs out, or undefined outside a round. */
function roundEnd(game: Game): number | undefined {
  const round = game['elimination'];
  return round.kind === 'playing' ? round.endsAt : undefined;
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

describe('zombie process calm', () => {
  it('opens calm: everyone on foot as a survivor, scattered over the floor, with no alarm and no zombie', () => {
    const { game, side, events, everyone, snap } = setup(5);
    assert.equal(game['zombieObjective'].phase, 'calm');
    assert.deepEqual([side(0).length, side(1).length], [5, 0]);
    for (const p of everyone) {
      assert.ok(p.alive && !p.state.dropping && p.state.onGround, `${p.name} is on foot`);
      assert.deepEqual([p.state.health, p.state.primary], [100, WEAPON.RIFLE]);
    }
    const gaps = everyone.flatMap((a, i) => everyone.slice(i + 1).map((b) => Math.hypot(a.state.x - b.state.x, a.state.z - b.state.z)));
    assert.ok(Math.min(...gaps) >= ZOMBIE_SCATTER_UNITS, `closest pair ${Math.min(...gaps)} units`);
    assert.ok(!events(everyone[0]).some((e) => e.k === 'alarm'), 'no siren before the rise');
    assert.partialDeepStrictEqual(snap(everyone[0]).zu, { phase: 'calm', until: 0 });
    assert.equal(snap(everyone[0]).zu?.dusk, undefined, 'the day lasts until the rise');
  });

  it('draws the first ill after 18 seconds, who coughs rooted, and nobody else', () => {
    const { game, run, everyone, snap } = setup(3);
    run(ticks(17_000));
    assert.equal(drawnIll(game), null);
    const ill = untilIll(game, run);
    assert.ok(ill.alive && ill.state.coughing && ill.state.rooted);
    assert.equal(everyone.filter((p) => p.state.coughing).length, 1);
    assert.partialDeepStrictEqual(snap(everyone[0]).zu, { phase: 'calm', coughing: true });
  });

  it('the horde waits out of the world until the first zombie rises, then comes out 2.5 seconds apart', () => {
    const { game, run } = setup(2, { botFill: 6 });
    const size = game['zombieHorde'].length;
    assert.ok(size >= 1, 'bots wait in the horde');
    for (const id of game['zombieHorde']) {
      const p = game.players.get(id);
      assert.ok(p && p.brain && !p.alive && p.team === 0, 'a bot, out of the world, not a survivor standing');
    }
    const standing = [...game.players.values()].filter((p) => p.alive).length;
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { alive: standing, teamsAlive: [standing, 0] }, 'the bench is not alive');
    untilRise(game, run);
    assert.equal(zombiesOf(game).length, 1, 'only the first ill is out');
    assert.equal(game['zombieHorde'].length, size);
    run(ZOMBIE_HORDE_GAP_TICKS - 1);
    assert.equal(game['zombieHorde'].length, size, 'not before 2.5 seconds');
    run(1);
    assert.equal(game['zombieHorde'].length, size - 1);
    run(ZOMBIE_HORDE_GAP_TICKS);
    assert.equal(game['zombieHorde'].length, Math.max(0, size - 2));
  });

  it('people are never in the horde, and with no bots the first zombie starts alone', () => {
    const bots = setup(2, { botFill: 6 });
    assert.ok((bots.game['zombieHorde'] as number[]).every((id) => bots.game.players.get(id)?.brain));
    const humans = setup(5);
    assert.deepEqual(humans.game['zombieHorde'], []);
    untilRise(humans.game, humans.run);
    assert.equal(humans.side(1).length, 1);
  });

  it('the first zombie rises to the siren and the survive clock, and dusk starts from that tick', () => {
    const { game, run, events, everyone, snap } = setup(3);
    untilRise(game, run);
    assert.equal(game['zombieObjective'].phase, 'survive');
    assert.ok(events(everyone[0]).some((e) => e.k === 'alarm' && e.what === 'round'), 'the siren sounds at the rise');
    assert.equal(game['duskAt'], game.now());
    assert.partialDeepStrictEqual(snap(everyone[0]).zu, { phase: 'survive', dusk: game['duskAt'] });
  });

  it('the first ill falls and rises with nobody credited, and no death is counted for them', () => {
    const { game, run, events, everyone } = setup(3);
    const ill = untilIll(game, run);
    const before = everyone.map((p) => [p.kills, p.deaths]);
    run(INFECTION_COUGH_TICKS + 1);
    assert.deepEqual([ill.state.fallen, ill.alive, ill.team, ill.deaths], [true, true, 0, 0]);
    assert.deepEqual(everyone.map((p) => [p.kills, p.deaths]), before, 'the fall is nobody\'s kill');
    run(INFECTION_FALLEN_TICKS);
    assert.deepEqual([ill.state.fallen, ill.team, ill.deaths, ill.kills], [false, 1, 0, 0]);
    assert.deepEqual(events(everyone[0]).flatMap((e) => (e.k === 'infection' ? [[e.what, e.by]] : [])), [['cough', null], ['fall', null], ['rise', null]]);
  });

  it('a first ill who leaves is replaced at once, and the one who leaves takes their cough with them', () => {
    const { game, run, join } = setup(3);
    const first = untilIll(game, run);
    game.leave(first.id);
    run(1);
    const next = game.players.get(drawnIll(game) ?? -1);
    assert.ok(next && next !== first && next.state.coughing && next.state.rooted, 'another survivor coughs');
    assert.equal(game['infections'].has(first.id), false);
    join('Late');
    run(1);
    assert.equal(drawnIll(game), next.id, 'the cough stays with the one drawn');
  });

  it('a first ill killed in calm is replaced, and that death is a plain death', () => {
    const { game, run, side } = setup(3);
    const first = untilIll(game, run);
    const other = side(0).find((p) => p !== first) ?? side(0)[0];
    game['kill'](first, other, WEAPON.RIFLE, false);
    assert.equal(first.deaths, 1);
    run(1);
    const next = drawnIll(game);
    assert.ok(next !== null && next !== first.id, 'another is drawn');
  });

  it('the rooted first ill cannot move or jump, but turns and shoots, with real commands', () => {
    const { game, run } = setup(3);
    const ill = untilIll(game, run);
    const at = [ill.state.x, ill.state.y, ill.state.z];
    const rounds = ill.state.mag[ill.state.weapon];
    for (let i = 0; i < 60; i++) {
      game.input(ill, [{ seq: ill.lastSeq + 1, buttons: BTN.FWD | BTN.JUMP | BTN.SPRINT, yaw: 1.2, pitch: 0, weapon: 0, interp: game.now() }]);
      game.update();
    }
    assert.deepEqual([ill.state.x, ill.state.y, ill.state.z], at);
    assert.ok(Math.abs(ill.state.yaw - 1.2) < 0.01, 'the view turns');
    game.input(ill, [{ seq: ill.lastSeq + 1, buttons: BTN.ATTACK, yaw: 1.2, pitch: 0, weapon: 0, interp: game.now() }]);
    for (let i = 0; i < 30; i++) game.update();
    assert.ok(ill.state.mag[ill.state.weapon] < rounds, 'the rifle fires');
  });

  it('a round the match clock passes is not cut while it is under way, and the match ends once it is over', () => {
    const { game, run } = setup(3, { matchMs: 60_000 });
    run(ticks(60_000) + 1);
    assert.equal(game.phase, 'live');
    assert.equal(game['eliminationSnapshot']()?.kind, 'playing');
    untilPodium(game, run, 120_000);
    assert.equal(game.phase, 'podium', 'the match ends as soon as the round is over');
    assert.deepEqual(game.teamScores, [0, 1], 'the clock ran out on the survivors after the rise');
  });

  it('no round is void while a zombie can still rise, and a round left with one player is void', () => {
    const { game, run, everyone } = setup(3);
    game.leave(everyone[0].id);
    run(1);
    assert.equal(game['eliminationSnapshot']()?.kind, 'playing', 'two players left is still a round');
    game.leave(everyone[1].id);
    run(1);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'pause', winner: null });
    assert.deepEqual(game.teamScores, [0, 0]);
  });

  it('a calm round with nobody left alive is void, not a zombie win', () => {
    const { game, run, side } = setup(2);
    for (const p of side(0)) game['kill'](p, p, WEAPON.RIFLE, false);
    run(1);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'pause', winner: null });
  });

  it('the horde still in the bench is not a survivor: the last people standing lose the round', () => {
    const { game, run } = setup(2, { botFill: 6 });
    untilRise(game, run);
    assert.ok(game['zombieHorde'].length > 0, 'the horde has not come out yet');
    const [zombie] = zombiesOf(game);
    for (const p of [...game.players.values()].filter((q) => q.team === 0 && q.alive)) game['kill'](p, zombie, WEAPON.HAMMER, false);
    run(1);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'pause', winner: 1 });
  });
});

describe('zombie process round', () => {
  it('brings a dead zombie back out of a duct mouth after 5 seconds, and never a dead survivor', () => {
    const { game, run, side } = setup(5);
    untilRise(game, run);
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

  it('unlocks the terminal 45 seconds after the rise, and three seconds of USE win the round', () => {
    const { game, run, side, events, snap } = setup(3);
    untilRise(game, run);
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
    untilRise(game, run);
    const [survivor] = side(0);
    run(ticks(ZOMBIE_SURVIVE_MS));
    atTerminal(survivor);
    holdTerminal(game, survivor, ZOMBIE_REBOOT_HOLD_TICKS - 5);
    claw(game, side(1)[0], survivor);
    holdTerminal(game, survivor, 10);
    assert.equal(game['eliminationSnapshot']()?.kind, 'playing');
  });

  it('gives the round to the zombies when the clock runs out 75 seconds after the rise, or no survivor is left', () => {
    const late = setup(3);
    untilRise(late.game, late.run);
    late.run(ticks(ZOMBIE_SURVIVE_MS + ZOMBIE_REBOOT_MS) + 1);
    assert.partialDeepStrictEqual(late.game['eliminationSnapshot'](), { kind: 'pause', winner: 1 });

    const wiped = setup(3);
    untilRise(wiped.game, wiped.run);
    for (const p of wiped.side(0)) wiped.game['kill'](p, wiped.side(1)[0], WEAPON.HAMMER, false);
    wiped.run(1);
    assert.partialDeepStrictEqual(wiped.game['eliminationSnapshot'](), { kind: 'pause', winner: 1 });
  });

  it('runs the round 75 seconds after the rise, or 8 minutes on a map with an escape point', () => {
    const plain = setup(3);
    untilRise(plain.game, plain.run);
    assert.equal(roundEnd(plain.game), plain.game.now() + ZOMBIE_SURVIVE_MS + ZOMBIE_REBOOT_MS);
    const escape = setup(3);
    Object.assign(escape.game, { map: { ...escape.game.map, escape: { x: 500, y: 200, z: 0 } } });
    untilRise(escape.game, escape.run);
    assert.equal(roundEnd(escape.game), escape.game.now() + ZOMBIE_ESCAPE_ROUND_MS);
  });

  it('lets a late player into the calm at any moment as a survivor, once', () => {
    const { game, join, run } = setup(4);
    untilIll(game, run);
    run(ticks(ELIMINATION_ENTRY_MS) - ticks(ZOMBIE_CALM_TICKS * TICK_MS) + 1);
    assert.equal(game['zombieObjective'].phase, 'calm', 'past the usual entry window, still calm');
    const late = join('Late');
    assert.deepEqual([late.team, late.alive, late.state.dropping], [0, true, false]);
    game['kill'](late, late, WEAPON.RIFLE, false);
    game.leave(late.id);
    const back = game.join('Late', 0, WEAPON.RIFLE, () => {}, late.token);
    assert.ok(typeof back === 'string' || !back.alive, 'a reconnect does not revive them');
  });

  it('lets a player who arrives after the first zombie rose join the horde at once, as a zombie', () => {
    const { game, join, run, side } = setup(4);
    untilRise(game, run);
    run(ticks(ELIMINATION_ENTRY_MS));
    const zombies = game['teamSize'](ZOMBIE_TEAM);
    const late = join('Late');
    assert.deepEqual([late.team, late.alive], [ZOMBIE_TEAM, true]);
    assert.equal(late.state.health, ZOMBIE_HEALTH, 'a zombie health, not a survivor one');
    assert.equal(game['teamSize'](ZOMBIE_TEAM), zombies + 1, 'the side count takes them');
    assert.equal(game['elimination'].kind, 'playing', 'the arrival does not end the round');
  });

  it('keeps the survivors alive and the round running when a zombie arrives', () => {
    const { game, join, run, side } = setup(4);
    untilRise(game, run);
    const survivors = side(SURVIVOR_TEAM).filter((p) => p.alive).length;
    join('Late');
    run(ticks(5000));
    assert.equal(side(SURVIVOR_TEAM).filter((p) => p.alive).length, survivors);
    assert.equal(game['elimination'].kind, 'playing');
  });

  it('still ends a round whose survivors are all gone, when a zombie arrives first', () => {
    const { game, join, run, side } = setup(3);
    untilRise(game, run);
    const late = join('Late');
    for (const p of side(SURVIVOR_TEAM)) game['kill'](p, late, WEAPON.HAMMER, false);
    run(1);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'pause', winner: 1 });
  });

  it('does not bring a survivor back at once when they leave and return after the rise', () => {
    const { game, run, everyone } = setup(4);
    untilRise(game, run);
    const survivor = everyone.find((p) => p.team === SURVIVOR_TEAM && p.alive);
    assert.ok(survivor);
    game.leave(survivor.id);
    const back = game.join(survivor.name, 0, WEAPON.RIFLE, () => {}, survivor.token);
    assert.ok(typeof back !== 'string');
    run(1);
    assert.equal(back.alive, false, 'no survivor comes back, and a zombie waits out its respawn');
    run(ZOMBIE_RESPAWN_TICKS);
    if (back.alive) assert.deepEqual([back.team, back.state.health], [ZOMBIE_TEAM, ZOMBIE_HEALTH], 'a return is only ever a zombie');
  });

  it('keeps a player on the ready screen out of the horde until they confirm', () => {
    const { game, run } = setup(3);
    untilRise(game, run);
    Object.assign(game['opts'], { requireReady: true });
    const late = game.join('Late', 0, WEAPON.RIFLE, () => {}, undefined);
    assert.ok(typeof late !== 'string');
    assert.equal(late.alive, false);
    game.ready(late);
    assert.deepEqual([late.team, late.alive], [ZOMBIE_TEAM, true]);
  });

  it('takes a third player and more once two have started the round', () => {
    const { game, join, run } = setup(2);
    assert.equal(game['zombieObjective'].phase, 'calm', 'two players are enough to start');
    run(ticks(5000));
    const late = ['C', 'D', 'E'].map((name) => {
      const p = join(name);
      run(ticks(5000));
      return p;
    });
    assert.deepEqual(late.map((p) => p.alive), [true, true, true]);
  });

  it('lets a late zombie in after the rise, with nobody changing side', () => {
    const { game, join, run, side } = setup(4);
    untilRise(game, run);
    const late = join('Late');
    run(1);
    assert.deepEqual([late.team, late.alive], [1, true]);
    game.switchTeam(late, 0);
    assert.equal(late.team, 1);
    assert.equal(side(0).length, 3, 'the four who started, less the first ill');
  });

  it('drops no crates and keeps the supply stands from the zombies', () => {
    const { game, run, side } = setup(3);
    untilRise(game, run);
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
    untilRise(game, run);
    const [victim, other] = side(0);
    const [zombie] = side(1);
    const seen = events(other).length;
    const standing = game['eliminationSnapshot']()?.teamsAlive?.[0] ?? 0;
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
    assert.equal(game['eliminationSnapshot']()?.teamsAlive?.[0], standing - 1, 'the fallen no longer count');
    assert.equal(zombie.kills, 1);
    const { health } = victim.state;
    claw(game, zombie, victim);
    assert.equal(victim.state.health, health, 'nobody hurts the fallen');

    run(started + INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS - game.tick);
    assert.deepEqual([victim.state.fallen, victim.team, victim.state.health, victim.state.weapon], [false, 1, ZOMBIE_HEALTH, WEAPON.HAMMER]);
    assert.deepEqual(events(other).slice(seen).flatMap((e) => (e.k === 'infection' ? [e.what] : [])), ['cough', 'fall', 'rise']);
  });

  it('wins the round for the zombies when the last survivor falls, and gives the infected back to their side', () => {
    const { game, run, side } = setup(3);
    untilRise(game, run);
    const [first, second] = side(0);
    const [zombie] = side(1);
    for (let i = 0; i < 6; i++) claw(game, zombie, first);
    run(INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS);
    assert.equal(first.team, 1);
    for (let i = 0; i < 6; i++) claw(game, zombie, second);
    run(INFECTION_COUGH_TICKS);
    assert.partialDeepStrictEqual(game['eliminationSnapshot'](), { kind: 'pause', winner: 1 });
    run(ticks(ELIMINATION_PAUSE_MS) + 1);
    assert.deepEqual([first.team, second.team, zombie.team], [0, 0, 0], 'the risen go back to their side, the first ill too');
    assert.deepEqual([second.state.fallen, second.state.health], [false, 100]);
  });

  it('shows the infected on their own side on the podium', () => {
    const { game, run, side } = setup(3);
    untilRise(game, run);
    const [victim] = side(0);
    for (let i = 0; i < 6; i++) claw(game, side(1)[0], victim);
    run(INFECTION_COUGH_TICKS + INFECTION_FALLEN_TICKS);
    assert.equal(victim.team, 1);
    game['endMatch']();
    assert.equal(game['results'].find((r) => r.id === victim.id)?.team, 0);
  });

  it('is over for somebody killed while coughing', () => {
    const { game, run, side } = setup(5);
    untilRise(game, run);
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
    untilRise(game, run);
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
    const { game, run, side, snap } = setup(3);
    untilRise(game, run);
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

  it('gives the first ill no dose: a drawn cough is past curing', () => {
    const { game, run, snap } = setup(3);
    const ill = untilIll(game, run);
    dose(game, ill);
    assert.equal(ill.state.coughing, true);
    assert.equal(game['infections'].get(ill.id)?.kind, 'cough');
    assert.equal((snap(ill).an ?? [])[0], 0, 'the cabinet serves nobody');
  });

  it('serves nobody who walks past without pressing use', () => {
    const { game, run, side, snap } = setup(3);
    untilRise(game, run);
    const [survivor] = side(0);
    claw(game, side(1)[0], survivor);
    const cabinet = game.map.antidotes![0];
    Object.assign(survivor.state, { x: cabinet.x - 40 * Math.sin(cabinet.yaw), y: cabinet.y, z: cabinet.z - 40 * Math.cos(cabinet.yaw), onGround: true });
    run(4);
    assert.equal(snap(survivor).inf?.[0], 18);
  });
});
