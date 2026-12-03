import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CollisionWorld, LAVA_BATCH_TICKS, LAVA_MARGIN_UNITS, TICK_RATE, WEAPON, getMaps, lavaAt, lavaBatchDamage, lavaWithin, mulberry32, overLava, type GameEvent, type MapDef,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { NavGrid } from '../src/nav.ts';

const vulcao = getMaps().find((map) => map.id === 'forja-vulcao') as MapDef;
/** A point over the south-east pool, on the platform (feet at y 96). */
const POOL_X = 190;
const POOL_Z = 190;
const PLATFORM_Y = 96;

function setup(modes: 'ffa' | 'tdm' | 'defuse' = 'ffa') {
  const game = new Game({ maxPlayers: 8, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 2, modes, maps: ['forja-vulcao'], requireReady: false });
  const box: unknown[] = [];
  const join = (name: string): ServerPlayer => {
    const p = game.join(name, 0, WEAPON.RIFLE, (data) => {
      if (name === 'A') box.push(JSON.parse(data));
    });
    assert.ok(typeof p !== 'string');
    return p;
  };
  /** Runs one tick and returns the events player A was sent since the last call. */
  const events = (): GameEvent[] => {
    game.update();
    const out = box.flatMap((m) => ((m as { t: string; e?: GameEvent[] }).t === 'ev' ? (m as { e: GameEvent[] }).e : []));
    box.length = 0;
    return out;
  };
  return { game, join, events };
}

/** Puts a player on foot over the lava pool, with no protection and no glide. */
function standInLava(p: ServerPlayer): void {
  Object.assign(p.state, { x: POOL_X, y: PLATFORM_Y, z: POOL_Z, dropping: false, onGround: true, protect: 0 });
}

describe('lava damage in the server', () => {
  it('takes the tuned health per second from a player standing in lava', () => {
    const { game, join } = setup();
    const a = join('A');
    join('B');
    standInLava(a);
    const start = a.state.health;
    for (let i = 0; i < LAVA_BATCH_TICKS * 6; i++) game.update();
    assert.ok(a.alive);
    assert.ok(Math.abs((start - a.state.health) - 6 * lavaBatchDamage()) < 1e-6);
  });

  it('ignores armour', () => {
    const { game, join } = setup();
    const a = join('A');
    join('B');
    standInLava(a);
    a.state.armor = 100;
    const start = a.state.health;
    for (let i = 0; i < LAVA_BATCH_TICKS; i++) game.update();
    assert.equal(a.state.armor, 100);
    assert.ok(Math.abs((start - a.state.health) - lavaBatchDamage()) < 1e-6);
  });

  it('spares a player who is above the rock, over a jump', () => {
    const { game, join } = setup();
    const a = join('A');
    join('B');
    standInLava(a);
    a.state.y = PLATFORM_Y + 20;
    const start = a.state.health;
    game['burnInLava']();
    assert.equal(a.state.health, start);
    assert.equal(lavaAt(vulcao, POOL_X, a.state.y, POOL_Z), false);
  });

  it('spares a protected player and a glider', () => {
    const { game, join } = setup();
    const a = join('A');
    join('B');
    standInLava(a);
    const start = a.state.health;
    a.state.protect = 10;
    game['burnInLava']();
    a.state.protect = 0;
    a.state.dropping = true;
    game['burnInLava']();
    assert.equal(a.state.health, start);
  });

  it('kills with no killer: no kill credit, no streak, no first blood, and the event says lava', () => {
    const { game, join, events } = setup();
    const a = join('A');
    const b = join('B');
    standInLava(a);
    a.state.health = 1;
    game['burnInLava']();
    assert.equal(a.alive, false);
    assert.equal(a.deaths, 1);
    assert.equal(a.kills, 0);
    assert.equal(b.kills, 0);
    const kills = events().filter((e) => e.k === 'kill');
    assert.equal(kills.length, 1);
    assert.deepEqual(kills[0], { k: 'kill', by: a.id, to: a.id, w: a.state.weapon, hs: 0, streak: 0, lava: 1 });
  });

  it('leaves the first blood for the next real kill', () => {
    const { game, join, events } = setup();
    const a = join('A');
    const b = join('B');
    standInLava(a);
    a.state.health = 1;
    game['burnInLava']();
    game['kill'](a, b, WEAPON.RIFLE, false);
    const kills = events().filter((e) => e.k === 'kill') as { fb?: 1; lava?: 1 }[];
    assert.equal(kills.length, 2);
    assert.equal(kills[0].lava, 1);
    assert.equal(kills[1].fb, 1);
    assert.equal(kills[1].lava, undefined);
  });

  it('counts as a death in a team mode without scoring for the other team', () => {
    const { game, join } = setup('tdm');
    const a = join('A');
    join('B');
    standInLava(a);
    a.state.health = 1;
    const before = [...game.players.values()].map((p) => p.kills);
    game['burnInLava']();
    assert.equal(a.deaths, 1);
    assert.deepEqual([...game.players.values()].map((p) => p.kills), before);
    assert.deepEqual(game.teamScores, [0, 0]);
  });

  it('never drops a player over the lava', () => {
    const { game, join } = setup();
    const a = join('A');
    join('B');
    for (let i = 0; i < 300; i++) {
      game['spawn'](a);
      assert.equal(overLava(vulcao, a.state.x, a.state.z), false, `drop at ${a.state.x}, ${a.state.z}`);
    }
  });

  it('does not burn during a round pause in an elimination mode', () => {
    const { game, join } = setup('ffa');
    const a = join('A');
    standInLava(a);
    a.state.health = 1;
    game['burnInLava']();
    assert.equal(a.alive, false);
  });
});

describe('lava and the nav grid', () => {
  const world = new CollisionWorld(vulcao);
  const nav = new NavGrid(world, vulcao);

  it('builds no node over or beside lava', () => {
    assert.ok(nav.nodes.length > 0);
    for (const n of nav.nodes) assert.equal(lavaWithin(vulcao, n.x, n.y, n.z, LAVA_MARGIN_UNITS), false, `node at ${n.x}, ${n.y}, ${n.z}`);
  });

  it('builds no edge across lava', () => {
    for (const n of nav.nodes) {
      for (const e of n.edges) {
        const m = nav.nodes[e.to];
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const y = Math.min(n.y, m.y);
          const x = n.x + (m.x - n.x) * t;
          const z = n.z + (m.z - n.z) * t;
          assert.equal(lavaWithin(vulcao, x, y, z, LAVA_MARGIN_UNITS), false);
        }
      }
    }
  });

  it('still walks from the ground to the anvil platform, around the cone and the pools', () => {
    const ground = nav.nearest(0, 0, -300);
    assert.ok(ground);
    const reached = nav.reachableFrom(ground);
    assert.ok(reached.some((n) => n.y === PLATFORM_Y), 'the anvil platform is reachable');
    assert.ok(reached.some((n) => n.y === 0 && Math.hypot(n.x, n.z) > 400), 'the yard beyond the anvil is reachable');
  });
});

describe('bots in lava', () => {
  /** Runs the real game with bots for `seconds`, and counts the bot-seconds a bot stood in lava (feet landed in it). */
  function botLavaRun(seed: number, seconds: number, modes: 'tdm' | 'ffa' | 'ctf') {
    const game = new Game({
      maxPlayers: 24, matchMs: seconds * 1000 + 60_000, podiumMs: 15_000, warmupMinPlayers: 2, maps: ['forja-vulcao'], modes,
      botFill: 8, botSkill: 0.5, random: mulberry32(seed),
    });
    let lavaDeaths = 0;
    game.join('Observer', 0, WEAPON.RIFLE, (data) => {
      const m = JSON.parse(data) as { t: string; e?: GameEvent[] };
      if (m.t === 'ev') for (const e of m.e ?? []) if (e.k === 'kill' && (e as { lava?: 1 }).lava === 1) lavaDeaths++;
    });
    let lavaTicks = 0;
    for (let t = 0; t < seconds * TICK_RATE; t++) {
      game.update();
      for (const p of game.players.values()) {
        const s = p.state;
        if (p.brain && p.alive && !s.dropping && lavaAt(vulcao, s.x, s.y, s.z)) lavaTicks++;
      }
    }
    return { lavaSeconds: lavaTicks / TICK_RATE, lavaDeaths };
  }

  it('spend almost no time in lava in a minute of team play on several seeds', () => {
    for (const seed of [1, 2, 3]) {
      const { lavaSeconds, lavaDeaths } = botLavaRun(seed, 60, 'tdm');
      assert.equal(lavaDeaths, 0, `seed ${seed}`);
      assert.ok(lavaSeconds < 1, `seed ${seed}: ${lavaSeconds}s in lava`);
    }
  });
});
