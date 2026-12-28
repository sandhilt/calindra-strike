import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_SPREAD_SECONDS, ERUPTION_WARNING_SECONDS, SPAWN_PROTECT_TICKS, TICK_MS, TICK_RATE, WEAPON, floodReaches, getMaps, lavaAt,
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
  it('draws one or two eruptions in a match, never two at once, and each runs its warning and flood', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const matchMs = 180_000;
      const { game, join, events } = setup(seed, { matchMs });
      join('A');
      join('B');
      const queued = game['eruptionQueue'].length;
      assert.ok(queued <= 2, `seed ${seed}: ${queued} drawn`);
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
});
