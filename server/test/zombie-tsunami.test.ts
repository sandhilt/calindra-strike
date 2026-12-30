import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getMap, SNAPSHOT_EVERY_TICKS, SURVIVOR_TEAM, TICK_MS, WEAPON, ZOMBIE_TEAM, ZOMBIE_TSUNAMI_HEALTH, ZOMBIE_TSUNAMI_ROOM_CAP, ZOMBIE_TSUNAMI_WARNING_MS,
  ZOMBIE_TSUNAMI_WAVE_MS, type GameEvent, type RosterEntry, type ServerMsg,
} from '@calindra-strike/shared';
import { Game, type GameOptions, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

const ticks = (ms: number) => Math.round(ms / TICK_MS);
type Snap = Extract<ServerMsg, { t: 'snap' }>;
const WARNING = ticks(ZOMBIE_TSUNAMI_WARNING_MS);
const WAVE = ticks(ZOMBIE_TSUNAMI_WAVE_MS);

/**
 * A risen round of two people and the bots that fill it to `fill`, with the survivors kept on their feet: the wave's
 * claws neither hurt nor infect, so a test reads the wave and not the fight.
 */
function risen(options: Partial<GameOptions> & { map?: string; fill?: number } = {}) {
  const { map = 'base', fill = 6, ...rest } = options;
  const game = new Game({ maxPlayers: 12, matchMs: 3_600_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'zumbi', maps: [map], botFill: fill, random: seededRandom(4), ...rest });
  game['damage'] = () => {};
  const inbox = new Map<ServerPlayer, ServerMsg[]>();
  const join = (name: string): ServerPlayer => {
    const messages: ServerMsg[] = [];
    const p = game.join(name, 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data)));
    assert.ok(typeof p !== 'string', String(p));
    inbox.set(p, messages);
    return p;
  };
  const people = [join('P0'), join('P1')];
  const run = (n: number) => { for (let i = 0; i < n; i++) game.update(); };
  for (let i = 0; i < ticks(120_000) && game['zombieObjective'].phase === 'calm'; i++) run(1);
  assert.notEqual(game['zombieObjective'].phase, 'calm');
  const events = (p: ServerPlayer): GameEvent[] => (inbox.get(p) ?? []).flatMap((m) => (m.t === 'ev' ? m.e : []));
  const snap = (p: ServerPlayer): Snap => {
    run(SNAPSHOT_EVERY_TICKS);
    const last = inbox.get(p)?.findLast((m) => m.t === 'snap');
    assert.ok(last?.t === 'snap');
    return last;
  };
  const roster = (p: ServerPlayer): RosterEntry[] => {
    const last = inbox.get(p)?.findLast((m) => m.t === 'roster');
    assert.ok(last?.t === 'roster');
    return last.roster;
  };
  const wave = () => [...game.players.values()].filter((p) => p.wave);
  /** Makes the next wave due now and runs through its warning and until `out` of its zombies are in. */
  const flood = (out = 4) => {
    game['tsunami'] = { phase: 'idle', nextAt: game.tick };
    run(1 + WARNING);
    for (let i = 0; i < WAVE && wave().length < out; i++) run(1);
    assert.equal(wave().length, out);
  };
  return { game, join, run, events, snap, roster, wave, flood, people };
}

describe('tsunami schedule in a round', () => {
  it('is set at the first rise: 120 to 180 s later on a map with an escape', () => {
    const { game } = risen();
    const t = game['tsunami'];
    assert.ok(t.phase === 'idle' && t.nextAt !== null);
    const after = (t.nextAt - game.tick) * TICK_MS;
    assert.ok(after >= 119_000 && after <= 180_000, String(after));
  });

  it('is at most one wave, 25 to 40 s after the rise, on a map without one', () => {
    const due = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
      const { game } = risen({ map: 'servidores', random: seededRandom(seed) });
      const t = game['tsunami'];
      assert.equal(t.phase, 'idle');
      return t.phase === 'idle' && t.nextAt !== null ? (t.nextAt - game.tick) * TICK_MS : null;
    });
    assert.ok(due.includes(null) && due.some((ms) => ms !== null), 'some rounds get one and some do not');
    for (const ms of due) assert.ok(ms === null || (ms >= 24_000 && ms <= 40_000), String(ms));
  });
});

describe('tsunami wave', () => {
  it('sounds the alarm, then tells the snapshot when it hits and ends, to a late arrival too', () => {
    const { game, run, events, snap, people, join } = risen();
    game['tsunami'] = { phase: 'idle', nextAt: game.tick };
    run(1);
    assert.ok(events(people[0]).some((e) => e.k === 'alarm' && e.what === 'tsunami'));
    const late = join('Tarde');
    const sent = snap(late).zu?.tsunami;
    assert.ok(sent);
    assert.equal(Math.round(sent.until - sent.hitsAt), ZOMBIE_TSUNAMI_WAVE_MS);
    assert.ok(sent.hitsAt > snap(late).time);
  });

  it('brings one-life zombies with little health and their own names, all out of the same side', () => {
    const { game, flood, wave, people, roster } = risen();
    flood(6);
    const side = game['tsunamiSide'];
    assert.equal(side.length, 3);
    assert.deepEqual(wave().map((p) => p.name), [1, 2, 3, 4, 5, 6].map((n) => `fork() #${n}`));
    for (const p of wave()) {
      assert.equal(p.team, ZOMBIE_TEAM);
      assert.equal(p.state.weapon, WEAPON.HAMMER);
    }
    const last = wave().at(-1)!;
    assert.equal(last.state.health, ZOMBIE_TSUNAMI_HEALTH);
    assert.ok(side.some((m) => Math.hypot(m.x - last.state.x, m.z - last.state.z) < 200), 'the newest is still by one of the three mouths');
    assert.deepEqual(roster(people[0]).filter((r) => r[6] === 1).map((r) => r[1]), wave().map((p) => p.name));
  });

  it('picks a side out of every survivor\'s reach', () => {
    const { game, flood } = risen();
    const survivors = [...game.players.values()].filter((p) => p.team === SURVIVOR_TEAM && p.alive).map((p) => ({ ...p.state }));
    flood(1);
    const [mouth] = game['tsunamiSide'];
    assert.ok(getMap(game.mapIndex).ductMouths?.includes(mouth));
    for (const s of survivors) assert.ok(Math.hypot(s.x - mouth.x, s.y - mouth.y, s.z - mouth.z) >= 400);
    for (const m of game['tsunamiSide']) assert.ok(survivors.some((s) => Math.abs(s.y - m.y) <= 110), 'on a floor a survivor stands on, not underground');
  });

  it('counts for nothing in the roster: bots, the room counts and joins stay as they were', () => {
    const { game, flood, wave, people, events, join } = risen({ maxPlayers: 3 });
    const bots = () => [...game.players.values()].filter((p) => p.brain && !p.wave).map((p) => p.id);
    const before = { bots: bots(), status: game.publicStatus().bots };
    flood(6);
    assert.deepEqual(bots(), before.bots);
    assert.equal(game.publicStatus().bots, before.status);
    join('P2');
    assert.equal(bots().length, before.bots.length - 1, 'one real bot gives its place to the person, as ever');
    assert.equal(wave().length >= 6, true);
    const ids = new Set(wave().map((p) => p.id));
    assert.ok(!events(people[0]).some((e) => (e.k === 'join' || e.k === 'leave') && ids.has(e.id)), 'no joined or left lines for them');
  });

  it('never takes the room past its cap', () => {
    const { game, run } = risen({ fill: ZOMBIE_TSUNAMI_ROOM_CAP - 2 });
    game['tsunami'] = { phase: 'idle', nextAt: game.tick };
    run(1 + WARNING + ticks(2000));
    assert.equal(game.players.size, ZOMBIE_TSUNAMI_ROOM_CAP);
  });

  it('removes a dead wave zombie two seconds later, and never brings it back', () => {
    const { game, run, flood, wave, people } = risen();
    flood(2);
    const [first] = wave();
    game['kill'](first, people[0], WEAPON.RIFLE, false);
    assert.equal(people[0].kills, 1, 'the kill counts');
    run(ticks(1900));
    assert.ok(game.players.has(first.id) && !first.alive);
    run(ticks(200));
    assert.ok(!game.players.has(first.id));
  });

  it('brings a dead zombie of the round back in 3 s while it lasts, and tells the victim', () => {
    const { game, run, flood, events, people } = risen({ fill: 8 });
    const horde = () => [...game.players.values()].filter((p) => !p.wave && p.team === ZOMBIE_TEAM);
    run(ticks(20_000));
    const [early, late] = horde().filter((p) => p.alive);
    game['kill'](early, people[0], WEAPON.RIFLE, false);
    assert.ok(early.respawnAt - game.tick > ticks(20_000), 'the base makes its zombies wait 30 s');
    flood(1);
    run(ticks(3000));
    assert.ok(early.alive, 'the one already down is back 3 s after the hit');
    game['kill'](late, people[0], WEAPON.RIFLE, false);
    run(1);
    const kill = events(people[0]).findLast((e) => e.k === 'kill' && e.to === late.id);
    assert.equal(kill?.k === 'kill' && kill.wait, 3000);
    run(ticks(3000));
    assert.ok(late.alive);
  });

  it('takes its zombies away when it ends', () => {
    const { run, flood, wave } = risen();
    flood(3);
    run(WAVE);
    assert.equal(wave().length, 0);
  });

  it('takes them away with the round, the match and the last person', () => {
    const round = risen({ map: 'servidores' });
    round.flood(3);
    round.game['closeRound'](1, SURVIVOR_TEAM);
    assert.equal(round.wave().length, 0, 'round');

    const match = risen();
    match.flood(3);
    const ids = new Set(match.wave().map((p) => p.id));
    match.game['endMatch']();
    assert.equal(match.wave().length, 0, 'match');
    assert.ok(!match.game['results'].some((r) => ids.has(r.id)), 'none of them on the podium');

    const empty = risen();
    empty.flood(3);
    for (const p of empty.people) empty.game.leave(p.id);
    assert.equal(empty.game.players.size, 0, 'room');
    assert.equal(empty.game.phase, 'warmup');
  });

  it('leaves a round with no zombie of its own connected void, wave or no wave', () => {
    const { game, run, flood, wave } = risen({ fill: 0 });
    flood(3);
    const own = [...game.players.values()].filter((p) => p.team === ZOMBIE_TEAM && !p.wave);
    assert.equal(own.length, 1);
    game.leave(own[0].id);
    run(1);
    assert.partialDeepStrictEqual(game['elimination'], { kind: 'pause', winner: null });
    assert.equal(wave().length, 0);
  });
});
