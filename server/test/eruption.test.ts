import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ERUPTION_BASE_HALF_UNITS, ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_SPREAD_SECONDS, ERUPTION_WARNING_SECONDS, ERUPTION_MIN_GAP_SECONDS, ERUPTION_TAIL_SECONDS, LAVA_BATCH_TICKS, MAX_HEALTH, PLANT_TICKS, SPAWN_PROTECT_TICKS, TICK_MS, TICK_RATE, WEAPON, floodReaches, getMaps, lavaAt,
  lavaBatchDamage, mulberry32, type EruptionState, type GameEvent, type MapDef,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';

const vulcao = getMaps().find((map) => map.id === 'forja-vulcao') as MapDef;
const WARNING_TICKS = ERUPTION_WARNING_SECONDS * TICK_RATE;
const FLOOD_TICKS = ERUPTION_FLOOD_SECONDS * TICK_RATE;
const SPREAD_TICKS = ERUPTION_SPREAD_SECONDS * TICK_RATE;
/** A dry floor spot on the Forja: Vulcão, 300 units from the middle: beyond the flood's start radius, inside its full reach. */
const DRY = { x: 0, z: -300 };

function setup(seed: number, opts: { matchMs?: number; maps?: string[]; modes?: 'ffa' | 'tdm' | 'defuse' | 'lms' | 'ctf' } = {}) {
  const game = new Game({
    maxPlayers: 8, matchMs: opts.matchMs ?? 600_000, podiumMs: 5000, warmupMinPlayers: 2,
    modes: opts.modes ?? 'ffa', maps: opts.maps ?? ['forja-vulcao'], requireReady: false, random: mulberry32(seed),
  });
  const box: { t: string; e?: GameEvent[]; er?: number[] }[] = [];
  const join = (name: string): ServerPlayer => {
    const p = game.join(name, 0, WEAPON.RIFLE, (data) => box.push(JSON.parse(data)));
    assert.ok(typeof p !== 'string');
    return p;
  };
  // Every player gets the global events, so one event arrives once per recipient: keep one of each.
  const events = (): GameEvent[] => {
    const out = new Map<string, GameEvent>();
    for (const m of box) if (m.t === 'ev') for (const e of m.e ?? []) out.set(JSON.stringify(e), e);
    box.length = 0;
    return [...out.values()];
  };
  const lastSnap = (): { er?: number[] } => {
    game['sendSnapshots']();
    const snaps = box.filter((m) => m.t === 'snap');
    box.length = 0;
    return snaps[snaps.length - 1] as { er?: number[] };
  };
  return { game, join, events, lastSnap, box };
}

/** Puts a player on foot at (x, feetY, z), unprotected and not gliding. */
function place(p: ServerPlayer, x: number, feetY: number, z: number): void {
  Object.assign(p.state, { x, y: feetY, z, dropping: false, onGround: true, protect: 0 });
}

/** Starts the flood now: the front runs from the volcano over ERUPTION_SPREAD_SECONDS. */
function startFlood(game: Game, fullSpread = false): void {
  const left = fullSpread ? FLOOD_TICKS - SPREAD_TICKS : FLOOD_TICKS;
  (game as unknown as { eruption: EruptionState }).eruption = { kind: 'flood', untilTick: game.tick + left };
}

const eruptionPhases = (events: GameEvent[]) => events.flatMap((e) => (e.k === 'eruption' ? [e.phase] : []));

describe('the volcano in the server', () => {
  it('draws two eruptions in a match that has room for them, never two at once, and each runs its warning and flood', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const matchMs = 180_000;
      const { game, join, events } = setup(seed, { matchMs });
      join('A');
      join('B');
      const queued = game['eruptionQueue'].length;
      assert.equal(queued, 2, `seed ${seed}: ${queued} drawn`);
      const phases: string[] = [];
      for (let t = 0; t < matchMs / TICK_MS; t++) {
        game.update();
        phases.push(...eruptionPhases(events()));
      }
      const warnings = phases.filter((p) => p === 'warning').length;
      assert.equal(warnings, queued, `seed ${seed}: every drawn eruption ran`);
      for (let i = 0; i < phases.length; i++) {
        if (phases[i] === 'warning') assert.deepEqual(phases.slice(i, i + 3), ['warning', 'flood', 'quiet'], `seed ${seed}`);
      }
    }
  });

  it('warns as soon as the leading team passes a quarter of the score limit, long before the drawn tick', () => {
    const { game, join, events } = setup(21, { modes: 'tdm' });
    join('A');
    join('B');
    events();
    const quarter = game.tdmLimit / 4;
    game['eruptionQueue'] = [game.tick + 4 * 60 * TICK_RATE];
    game.teamScores[0] = Math.ceil(quarter) - 1; // the highest score still below a quarter, whole kills
    for (let t = 0; t < 10 * TICK_RATE; t++) game.update();
    assert.deepEqual(eruptionPhases(events()), [], 'below a quarter nothing warns');
    game.teamScores[0] = Math.ceil(quarter);
    game.update();
    assert.deepEqual(eruptionPhases(events()), ['warning']);
  });

  it('warns again at 60 percent of the score limit, once the quiet gap after the first eruption has passed', () => {
    const { game, join, events } = setup(22, { modes: 'tdm' });
    join('A');
    join('B');
    events();
    const limit = game.tdmLimit;
    game['eruptionQueue'] = [game.tick + 4 * 60 * TICK_RATE, game.tick + 5 * 60 * TICK_RATE];
    game.teamScores[0] = Math.ceil(limit / 4);
    game.update();
    assert.deepEqual(eruptionPhases(events()), ['warning']);
    for (let t = 0; t < WARNING_TICKS; t++) game.update();
    assert.deepEqual(eruptionPhases(events()), ['flood']);
    for (let t = 0; t < FLOOD_TICKS; t++) game.update();
    assert.deepEqual(eruptionPhases(events()), ['quiet']);
    const quietAt = game.tick;
    game.teamScores[0] = Math.ceil(limit * 0.6);
    let warnedAt = -1;
    for (let t = 0; t < 2 * 60 * TICK_RATE && warnedAt < 0; t++) {
      game.update();
      if (eruptionPhases(events()).includes('warning')) warnedAt = game.tick;
    }
    assert.ok(warnedAt >= 0, 'the second eruption warned');
    assert.ok(warnedAt - quietAt >= ERUPTION_MIN_GAP_SECONDS * TICK_RATE - 1, `${warnedAt - quietAt} ticks after the quiet`);
  });

  it('still draws two eruptions over the clock of a match with no kills', () => {
    const matchMs = 300_000;
    const { game, join, events } = setup(23, { modes: 'tdm', matchMs });
    join('A');
    join('B');
    events();
    const phases: string[] = [];
    for (let t = 0; t < matchMs / TICK_MS; t++) {
      game.update();
      phases.push(...eruptionPhases(events()));
    }
    assert.equal(phases.filter((p) => p === 'warning').length, 2);
  });

  it('sends the warning, the flood and the quiet once each, with the snapshot field er while it runs', () => {
    const { game, join, events, lastSnap } = setup(3);
    join('A');
    join('B');
    events();
    game['eruptionQueue'] = [game.tick + 1];
    game.update();
    const warning = events().filter((e) => e.k === 'eruption');
    assert.deepEqual(eruptionPhases(warning), ['warning']);
    assert.equal(lastSnap().er?.[0], 0);
    for (let t = 0; t < WARNING_TICKS; t++) game.update();
    assert.deepEqual(eruptionPhases(events()), ['flood']);
    assert.equal(lastSnap().er?.[0], 1);
    for (let t = 0; t < FLOOD_TICKS; t++) game.update();
    assert.deepEqual(eruptionPhases(events()), ['quiet']);
    assert.equal(lastSnap().er, undefined);
  });

  it('holds a due eruption while a bug is planted in a defusion, and starts it once the bug is gone', () => {
    const { game, join } = setup(4, { modes: 'defuse' });
    join('A');
    join('B');
    // An ordinary round: a Black Friday one would cut the fuse to 15 s and free the eruption inside this wait.
    game['bombRound'] = { variant: 0, blackFriday: false };
    game['bomb'] = { kind: 'planted', siteLabel: 'A', explodeAtTick: 1e9, variant: 0, defuse: null, x: 0, y: 0, z: 0 } as never;
    game['eruptionQueue'] = [game.tick + 1];
    for (let t = 0; t < 3 * WARNING_TICKS; t++) game.update();
    assert.equal(game['eruption'].kind, 'quiet');
    game['bomb'] = { kind: 'home' } as never;
    game.update();
    assert.equal(game['eruption'].kind, 'warning');
  });

  it('pushes the defusion plant deadline by every tick the warning blocks the plant', () => {
    const { game, join } = setup(12, { modes: 'defuse' });
    join('A');
    join('B');
    const before = game['bombRound'].plantByTick;
    assert.notEqual(before, undefined, 'the round has a plant window');
    game['eruption'] = { kind: 'warning', untilTick: game.tick + 100_000 };
    for (let t = 0; t < 120; t++) game.update();
    assert.equal((game['bombRound'].plantByTick ?? 0) - (before ?? 0), 120);
  });

  it('burns a player standing on the floor in the flood, and spares one on a 28 unit crate', () => {
    const { game, join } = setup(5);
    const a = join('A');
    join('B');
    startFlood(game, true);
    assert.equal(lavaAt(vulcao, DRY.x, 0, DRY.z), false, 'the test spot is dry');
    place(a, DRY.x, 0, DRY.z);
    const start = a.state.health;
    game['burnInLava']();
    assert.ok(Math.abs((start - a.state.health) - lavaBatchDamage()) < 1e-6);
    place(a, DRY.x, 28, DRY.z);
    const crate = a.state.health;
    game['burnInLava']();
    assert.equal(a.state.health, crate);
  });

  it('does not burn bare floor ahead of the front at the start of the flood, and burns it once the front has run out', () => {
    const { game, join } = setup(13);
    const a = join('A');
    join('B');
    startFlood(game);
    place(a, DRY.x, 0, DRY.z);
    const start = a.state.health;
    game['burnInLava']();
    assert.equal(a.state.health, start, 'ahead of the front');
    startFlood(game, true);
    game['burnInLava']();
    assert.ok(a.state.health < start, 'reached by the spread');
  });

  it('spares a player in the air over the flood, and a glider', () => {
    const { game, join } = setup(6);
    const a = join('A');
    join('B');
    startFlood(game, true);
    place(a, DRY.x, ERUPTION_FLOOD_HEIGHT_UNITS, DRY.z);
    a.state.onGround = false;
    const start = a.state.health;
    game['burnInLava']();
    assert.equal(a.state.health, start, 'at the flood line in the air is safe');
    place(a, DRY.x, ERUPTION_FLOOD_HEIGHT_UNITS - 1, DRY.z);
    a.state.onGround = false;
    game['burnInLava']();
    assert.ok(a.state.health < start, 'just under the line in the air is in the flood');
    a.state.health = start;
    place(a, DRY.x, 0, DRY.z);
    a.state.dropping = true;
    game['burnInLava']();
    assert.equal(a.state.health, start, 'a glider is safe');
  });

  it('kills a player the flood burns with no killer, the same as the rock', () => {
    const { game, join, events } = setup(7);
    const a = join('A');
    join('B');
    startFlood(game, true);
    place(a, DRY.x, 0, DRY.z);
    a.state.health = 1;
    game['burnInLava']();
    assert.equal(a.alive, false);
    game.update();
    const kills = events().filter((e) => e.k === 'kill');
    assert.ok(kills.length > 0 && kills.every((e) => e.k === 'kill' && e.by === e.to && e.lava === 1));
  });

  it('lets a spawn in the flood land on dry ground (checked at the landing) or wait for the end', () => {
    const { game, join } = setup(8);
    const a = join('A');
    join('B');
    startFlood(game, true);
    for (let i = 0; i < 30; i++) {
      game['spawn'](a);
      if (!a.alive) {
        assert.equal(a.respawnAt, (game['eruption'] as { untilTick: number }).untilTick, 'waits for the end');
        continue;
      }
      for (let t = 0; t < 1200 && (a.state.dropping || !a.state.onGround); t++) game.update();
      if (a.state.dropping) continue;
      assert.equal(floodReaches(vulcao, game['eruption'], game.tick, a.state), false, `spawn ${i} landed in the flood`);
    }
  });

  it('lets a late joiner see the flood in the snapshot', () => {
    const { game, join, lastSnap } = setup(9);
    join('A');
    join('B');
    startFlood(game);
    const until = (game['eruption'] as { untilTick: number }).untilTick;
    join('C');
    assert.deepEqual(lastSnap().er, [1, game['msAt'](until)]);
  });

  it('gives a player\'s shelter back when the player dies or respawns', () => {
    const { game, join } = setup(14);
    const a = join('A');
    const b = join('B');
    game['shelterClaims'].set(0, a.id);
    game['shelterClaims'].set(1, b.id);
    game['kill'](a, b, WEAPON.RIFLE, false);
    assert.deepEqual([...game['shelterClaims'].keys()], [1], 'a death frees the claim');
    game['spawn'](b);
    assert.equal(game['shelterClaims'].size, 0, 'a respawn frees its claim');
  });

  it('drops a held eruption that no longer fits before the match ends', () => {
    const { game, join, events } = setup(15, { matchMs: 180_000 });
    join('A');
    join('B');
    game['bomb'] = { kind: 'planted', siteLabel: 'A', explodeAtTick: 1e9, variant: 0, defuse: null, x: 0, y: 0, z: 0 } as never;
    game['eruptionQueue'] = [game.tick];
    game['eruptionEnd'] = game.tick + 10;
    events();
    game.update();
    game['bomb'] = { kind: 'home' } as never;
    game.update();
    assert.equal(game['eruption'].kind, 'quiet');
    assert.deepEqual(game['eruptionQueue'], []);
  });

  it('clears the volcano at the match end and through a real map change', () => {
    const { game, join, events } = setup(10, { maps: ['forja-vulcao', 'escritorio'] });
    join('A');
    join('B');
    startFlood(game);
    game['eruptionQueue'] = [game.tick + 1000];
    events();
    game['endMatch']();
    game.update();
    assert.equal(game['eruption'].kind, 'quiet');
    assert.deepEqual(game['eruptionQueue'], []);
    assert.deepEqual(eruptionPhases(events()), ['quiet']);
    startFlood(game);
    game['phaseEnds'] = 0;
    game.update();
    assert.equal(game.phase, 'live', 'the map changed and a new match began');
    assert.equal(game['eruption'].kind, 'quiet');
    assert.equal(game['shelterClaims'].size, 0);
  });

  it('never erupts on a map that does not set erupts', () => {
    for (const map of ['forja', 'escritorio']) {
      const { game, join } = setup(11, { maps: [map] });
      join('A');
      join('B');
      assert.deepEqual(game['eruptionQueue'], [], map);
      for (let t = 0; t < 3000; t++) {
        game.update();
        assert.equal(game['eruption'].kind, 'quiet', map);
      }
    }
  });

  it('never starts an eruption in a pause or while a round waits, and a round never opens in one (LMS)', () => {
    const { game, join } = setup(16, { modes: 'lms', matchMs: 180_000 });
    join('A');
    join('B');
    for (let t = 0; t < 10_800; t++) {
      game.update();
      const playing = game['elimination'].kind === 'playing';
      if (game['eruption'].kind !== 'quiet') assert.ok(playing, `tick ${t}: eruption outside a round`);
      if (game['eruption'].kind === 'warning' || game['eruption'].kind === 'flood') assert.ok(playing);
    }
  });

  it('runs an eruption again when its round ends during the siren, so the match does not lose one', () => {
    const { game, join, events } = setup(16, { modes: 'lms', matchMs: 180_000 });
    join('A');
    join('B');
    const later = game.tick + 100_000;
    for (let t = 0; t < 3000 && game['elimination'].kind !== 'playing'; t++) game.update();
    game['eruptionQueue'] = [game.tick, later];
    for (let t = 0; t < 60 && game['eruption'].kind !== 'warning'; t++) game.update();
    assert.equal(game['eruption'].kind, 'warning');
    events();
    game['elimination'] = { kind: 'pause', number: 1, nextAt: game.tick * TICK_MS + 1000, winner: null };
    const phases: string[] = [];
    for (let t = 0; t < 3000 && !phases.includes('flood'); t++) {
      game.update();
      phases.push(...eruptionPhases(events()));
    }
    assert.ok(phases.includes('flood'), phases.join());
  });

  it('takes spawn protection off a landed player who sends nothing, by server ticks, in the flood', () => {
    const { game, join } = setup(17);
    const a = join('A');
    join('B');
    startFlood(game, true);
    place(a, DRY.x, 0, DRY.z);
    a.state.protect = SPAWN_PROTECT_TICKS;
    for (let t = 0; t < SPAWN_PROTECT_TICKS; t++) game.update();
    assert.equal(a.state.protect, 0);
  });
  it('burns in the tick the flood starts and not in the tick it ends, so the lava agrees with the phase of that tick', () => {
    const { game, join } = setup(19);
    const a = join('A');
    join('B');
    const cx = (vulcao.bounds.minX + vulcao.bounds.maxX) / 2;
    const cz = (vulcao.bounds.minZ + vulcao.bounds.maxZ) / 2;
    let spot: { x: number; z: number } | undefined;
    for (let r = 120; r < ERUPTION_BASE_HALF_UNITS && !spot; r += 10) {
      for (let k = 0; k < 16 && !spot; k++) {
        const x = cx + r * Math.cos((k * Math.PI) / 8);
        const z = cz + r * Math.sin((k * Math.PI) / 8);
        if (!lavaAt(vulcao, x, 0, z)) spot = { x, z };
      }
    }
    assert.ok(spot, 'a dry spot inside the flood front');
    // Batches run on ticks that are multiples of LAVA_BATCH_TICKS: the warning, the flood and the quiet all fall on one.
    while ((game.tick + 1) % LAVA_BATCH_TICKS !== 0) game.update();
    game['eruptionQueue'] = [game.tick + 1];
    let firstFlood = -1;
    let quietAt = -1;
    const burnedAt: { tick: number; kind: string }[] = [];
    for (let t = 0; t < WARNING_TICKS + FLOOD_TICKS + 2 * LAVA_BATCH_TICKS; t++) {
      place(a, spot.x, 0, spot.z);
      a.state.health = MAX_HEALTH;
      game.update();
      const kind = game['eruption'].kind;
      if (kind === 'flood' && firstFlood < 0) firstFlood = game.tick;
      if (kind === 'quiet' && firstFlood >= 0 && quietAt < 0) quietAt = game.tick;
      if (a.state.health < MAX_HEALTH) burnedAt.push({ tick: game.tick, kind });
    }
    assert.ok(firstFlood > 0 && quietAt > firstFlood, 'the flood ran and ended');
    assert.ok(burnedAt.some((b) => b.tick === firstFlood), 'the tick the flood starts burns');
    assert.ok(burnedAt.every((b) => b.kind === 'flood'), 'no burn after the flood has ended');
    assert.ok(!burnedAt.some((b) => b.tick === quietAt), 'the tick the flood ends does not burn');
  });

  it('keeps 30 s of quiet after an eruption a planted bug held back, so the next one never warns right after it', () => {
    const { game, join, events } = setup(20, { modes: 'defuse' });
    join('A');
    join('B');
    game['bomb'] = { kind: 'planted', siteLabel: 'A', explodeAtTick: 1e9, variant: 0, defuse: null, x: 0, y: 0, z: 0 } as never;
    game['eruptionQueue'] = [game.tick, game.tick + 1];
    for (let t = 0; t < 3; t++) game.update();
    game['bomb'] = { kind: 'home' } as never;
    game['bombRound'] = { ...game['bombRound'], plantByTick: undefined } as never;
    events();
    const phases: { tick: number; phase: string }[] = [];
    for (let t = 0; t < 2 * (WARNING_TICKS + FLOOD_TICKS) + ERUPTION_MIN_GAP_SECONDS * TICK_RATE + WARNING_TICKS; t++) {
      game.update();
      for (const e of events()) if (e.k === 'eruption') phases.push({ tick: game.tick, phase: e.phase });
    }
    const quiet = phases.find((p) => p.phase === 'quiet');
    const second = phases.filter((p) => p.phase === 'warning')[1];
    assert.ok(quiet && second, 'two eruptions ran');
    assert.ok(second.tick - quiet.tick >= ERUPTION_MIN_GAP_SECONDS * TICK_RATE, `${second.tick - quiet.tick} ticks of quiet`);
  });

  it('drops the next eruption when the 30 s of quiet after a held one leaves it no room before the match ends', () => {
    const { game, join, events } = setup(21, { modes: 'defuse' });
    join('A');
    join('B');
    game['bomb'] = { kind: 'planted', siteLabel: 'A', explodeAtTick: 1e9, variant: 0, defuse: null, x: 0, y: 0, z: 0 } as never;
    game['eruptionQueue'] = [game.tick, game.tick + 1];
    for (let t = 0; t < 3; t++) game.update();
    game['bomb'] = { kind: 'home' } as never;
    game['bombRound'] = { ...game['bombRound'], plantByTick: undefined } as never;
    events();
    let warnings = 0;
    let ended = false;
    for (let t = 0; t < 2 * (WARNING_TICKS + FLOOD_TICKS) + WARNING_TICKS; t++) {
      game.update();
      for (const e of events()) {
        if (e.k !== 'eruption') continue;
        if (e.phase === 'warning') warnings++;
        // The second one would start 30 s after this end and then need its warning, flood and the tail: one tick short.
        if (e.phase === 'quiet' && !ended) {
          ended = true;
          game['eruptionEnd'] = game.tick + ERUPTION_MIN_GAP_SECONDS * TICK_RATE + WARNING_TICKS + FLOOD_TICKS + ERUPTION_TAIL_SECONDS * TICK_RATE - 1;
        }
      }
    }
    assert.ok(ended, 'the first eruption ended');
    assert.equal(warnings, 1, 'the second eruption does not warn');
    assert.deepEqual(game['eruptionQueue'], []);
  });

  it('gives a plant under way at the warning its time back, so the round does not go to the defenders at once', () => {
    const { game, join, events } = setup(22, { modes: 'defuse' });
    join('A');
    join('B');
    const attackers = game['bombPlaces']().attackers;
    const carrier = [...game.players.values()].find((p) => p.team === attackers);
    assert.ok(carrier, 'an attacker is in the round');
    Object.assign(carrier.state, { dropping: false, onGround: true });
    // The plant began before its deadline and the deadline has come by the time the warning sounds.
    game['bombRound'] = { ...game['bombRound'], plantByTick: game.tick } as never;
    game['bomb'] = { kind: 'planting', carrier: carrier.id, doneAtTick: game.tick + PLANT_TICKS } as never;
    const warning = { kind: 'warning' as const, untilTick: game.tick + WARNING_TICKS + 1 };
    game['eruption'] = warning;
    events();
    game.update();
    assert.equal((game as unknown as { bomb: { kind: string } }).bomb.kind, 'carried', 'the plant is cancelled while the lava runs, the bug is not lost');
    assert.equal(events().filter((e) => e.k === 'bomb' && e.what === 'expired').length, 0, 'the round does not end');
    assert.ok(game['bombRound'].plantByTick !== undefined && game['bombRound'].plantByTick >= warning.untilTick + FLOOD_TICKS + PLANT_TICKS, 'the window stays open one full plant past the flood');
  });
});
