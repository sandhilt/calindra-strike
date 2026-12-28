import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_WARNING_SECONDS, TICK_MS, TICK_RATE, WEAPON, getMaps, lavaAt, lavaBatchDamage, mulberry32, underFlood,
  type GameEvent, type MapDef,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';

const vulcao = getMaps().find((map) => map.id === 'forja-vulcao') as MapDef;
const WARNING_TICKS = ERUPTION_WARNING_SECONDS * TICK_RATE;
const FLOOD_TICKS = ERUPTION_FLOOD_SECONDS * TICK_RATE;
/** A dry spot on the Forja: Vulcão floor, away from the pools (the lava tests use the same point). */
const DRY = { x: 0, z: -300 };

function setup(seed: number, opts: { matchMs?: number; maps?: string[]; modes?: 'ffa' | 'tdm' | 'defuse' } = {}) {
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
  /** The game events sent since the last call. */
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

function startFlood(game: Game, ticks = 100_000): void {
  (game as unknown as { eruption: unknown }).eruption = { kind: 'flood', untilTick: game.tick + ticks };
}

describe('the volcano in the server', () => {
  it('draws one or two eruptions in a match, and never two at once', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const matchMs = 180_000;
      const { game, join, events } = setup(seed, { matchMs });
      join('A');
      join('B');
      const queued = game['eruptionQueue'].length;
      assert.ok(queued >= 1 && queued <= 2, `seed ${seed}: ${queued} eruptions drawn`);
      const kinds: string[] = [];
      for (let t = 0; t < matchMs / TICK_MS; t++) {
        game.update();
        for (const e of events()) if (e.k === 'eruption') kinds.push(e.phase);
      }
      const warnings = kinds.filter((k) => k === 'warning').length;
      assert.ok(warnings >= 1 && warnings <= 2, `seed ${seed}: ${warnings} warnings`);
      assert.equal(warnings, queued, `seed ${seed}: every drawn eruption ran`);
      // Each warning is followed by its flood and then the quiet, before the next warning.
      for (let i = 0; i < kinds.length; i++) {
        if (kinds[i] === 'warning') assert.deepEqual(kinds.slice(i, i + 3), ['warning', 'flood', 'quiet'], `seed ${seed}`);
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
    assert.equal(warning.length, 1);
    assert.equal(warning[0].k === 'eruption' && warning[0].phase, 'warning');
    const during = lastSnap();
    assert.equal(during.er?.[0], 0);
    assert.ok((during.er?.[1] ?? 0) > 0);
    for (let t = 0; t < WARNING_TICKS; t++) game.update();
    const flood = events().filter((e) => e.k === 'eruption');
    assert.deepEqual(flood.map((e) => (e.k === 'eruption' ? e.phase : '')), ['flood']);
    assert.equal(lastSnap().er?.[0], 1);
    for (let t = 0; t < FLOOD_TICKS; t++) game.update();
    assert.deepEqual(events().filter((e) => e.k === 'eruption').map((e) => (e.k === 'eruption' ? e.phase : '')), ['quiet']);
    assert.equal(lastSnap().er, undefined);
  });

  it('holds a due eruption while a bug is planted, and starts it once the bug is gone', () => {
    const { game, join } = setup(4);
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

  it('burns a player standing on the floor in the flood, and spares one on a 28 unit crate', () => {
    const { game, join } = setup(5);
    const a = join('A');
    join('B');
    startFlood(game);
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

  it('spares a player in the air over the flood, and a glider', () => {
    const { game, join } = setup(6);
    const a = join('A');
    join('B');
    startFlood(game);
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
    startFlood(game);
    place(a, DRY.x, 0, DRY.z);
    a.state.health = 1;
    game['burnInLava']();
    assert.equal(a.alive, false);
    game.update();
    const kills = events().filter((e) => e.k === 'kill');
    assert.deepEqual(kills.map((e) => (e.k === 'kill' ? [e.by === e.to, e.lava] : [])), [[true, 1]]);
  });

  it('drops a spawn in the flood on a dry spot above the lava, or makes it wait for the end', () => {
    const { game, join } = setup(8);
    const a = join('A');
    join('B');
    startFlood(game, 5000);
    const until = (game['eruption'] as { untilTick: number }).untilTick;
    for (let i = 0; i < 200; i++) {
      game['spawn'](a);
      if (a.alive) {
        assert.ok(!underFlood(game['eruption'], game['groundY'](a.state.x, a.state.y, a.state.z)), `drop ${i} lands in the flood`);
        assert.equal(lavaAt(vulcao, a.state.x, a.state.y, a.state.z), false);
      } else assert.equal(a.respawnAt, until, 'waits for the end of the flood');
    }
  });

  it('lets a late joiner see the flood in the snapshot', () => {
    const { game, join, lastSnap } = setup(9);
    join('A');
    join('B');
    startFlood(game);
    const until = (game['eruption'] as { untilTick: number }).untilTick;
    const late = join('C');
    assert.ok(late);
    assert.deepEqual(lastSnap().er, [1, game['msAt'](until)]);
  });

  it('clears the volcano when a match ends and when the map changes', () => {
    const { game, join, events } = setup(10);
    join('A');
    join('B');
    startFlood(game);
    game['eruptionQueue'] = [game.tick + 1000];
    events();
    game['endMatch']();
    game.update();
    assert.equal(game['eruption'].kind, 'quiet');
    assert.deepEqual(game['eruptionQueue'], []);
    assert.deepEqual(events().filter((e) => e.k === 'eruption').map((e) => (e.k === 'eruption' ? e.phase : '')), ['quiet']);
    startFlood(game);
    game['resetObjectives']();
    assert.equal(game['eruption'].kind, 'quiet');
    game.update();
    assert.deepEqual(events().filter((e) => e.k === 'eruption').map((e) => (e.k === 'eruption' ? e.phase : '')), ['quiet']);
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
});
