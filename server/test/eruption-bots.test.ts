import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BOMB_SITE_RADIUS_UNITS, BTN, CollisionWorld, PLANT_TICKS, TICK_RATE, WEAPON, createPlayerState, floodReaches, getMaps, lavaAt, mulberry32, type BombPlaces, type GameEvent, type MapDef } from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv } from '../src/bot.ts';
import { Game } from '../src/game.ts';
import { NavGrid } from '../src/nav.ts';
import { shelterFieldOf } from '../src/shelter-field.ts';

const forja = getMaps().find((map) => map.id === 'forja-vulcao') as MapDef;
export const MODES = ['ffa', 'tdm', 'defuse', 'lms', 'ctf'] as const;
export const SEEDS = [1, 2, 3, 4];

/**
 * Ten bots play 150 s on the Forja: Vulcão with the volcano running. `damage` off skips the lava burns, so the bots that
 * would die stay on the floor and their time there counts; with it on, the deaths count.
 */
export function botMatch(seed: number, mode: (typeof MODES)[number], damage: boolean) {
  const seconds = 150;
  const game = new Game({
    maxPlayers: 24, matchMs: seconds * 1000, podiumMs: 15_000, warmupMinPlayers: 2, maps: ['forja-vulcao'], modes: mode,
    botFill: 10, botSkill: 0.5, random: mulberry32(seed),
  });
  if (!damage) game['burnInLava'] = () => {};
  let lavaDeaths = 0;
  let floodSeconds = 0;
  let botSecondsOnFloor = 0;
  let maxBotsOnFloor = 0;
  game.join('Observer', 0, WEAPON.RIFLE, (data) => {
    const m = JSON.parse(data) as { t: string; e?: GameEvent[] };
    if (m.t !== 'ev') return;
    for (const e of m.e ?? []) if (e.k === 'kill' && (e as { lava?: 1 }).lava === 1) lavaDeaths++;
  });
  for (let t = 0; t < seconds * TICK_RATE; t++) {
    game.update();
    const eruption = game['eruption'];
    if (eruption.kind !== 'flood') continue;
    floodSeconds += 1 / TICK_RATE;
    let onFloor = 0;
    for (const p of game.players.values()) {
      if (p.brain && p.alive && !p.state.dropping && floodReaches(forja, eruption, game.tick, p.state)) onFloor++;
    }
    botSecondsOnFloor += onFloor / TICK_RATE;
    maxBotsOnFloor = Math.max(maxBotsOnFloor, onFloor);
  }
  return { lavaDeaths, floodSeconds, botSecondsOnFloor, maxBotsOnFloor };
}

describe('bots during the volcano', () => {
  it('leave the floor for a standing place above the flood, so few die in the lava (damage on, five modes, four seeds)', (t) => {
    let deaths = 0;
    let floods = 0;
    for (const mode of MODES) {
      for (const seed of SEEDS) {
        const r = botMatch(seed, mode, true);
        t.diagnostic(`${mode} seed ${seed}: ${r.lavaDeaths} lava deaths, flood ${r.floodSeconds.toFixed(0)} s`);
        deaths += r.lavaDeaths;
        floods += r.floodSeconds;
      }
    }
    assert.ok(floods > 0, 'a flood ran in the matches');
    assert.ok(deaths <= 2, `${deaths} bots died in the lava over ${MODES.length * SEEDS.length} matches`);
  });

  it('spend little time on the flood floor (damage off, so the time counts to the end)', (t) => {
    let bot = 0;
    let flood = 0;
    for (const mode of MODES) {
      for (const seed of SEEDS) {
        const r = botMatch(seed, mode, false);
        t.diagnostic(`${mode} seed ${seed}: ${r.botSecondsOnFloor.toFixed(1)} bot-seconds on the floor, at most ${r.maxBotsOnFloor} at once`);
        bot += r.botSecondsOnFloor;
        flood += r.floodSeconds;
      }
    }
    assert.ok(flood > 0);
    assert.ok(bot / flood < 2, `${(bot / flood).toFixed(2)} bots on the flood floor on average`);
  });
});

describe('a bot on the volcano map when the volcano runs', () => {
  const world = new CollisionWorld(forja);
  const nav = new NavGrid(world, forja);
  const field = shelterFieldOf(nav);
  const cx = (forja.bounds.minX + forja.bounds.maxX) / 2;
  const cz = (forja.bounds.minZ + forja.bounds.maxZ) / 2;
  const range = (p: { x: number; z: number }) => Math.hypot(p.x - cx, p.z - cz);
  const agent = (id: number, team: number, x: number, y: number, z: number): BotAgent => ({
    id, team, alive: true, state: { ...createPlayerState(), x, y, z, onGround: true, dropping: false },
  });
  /** A walkable floor node on the dry floor, 150 to 400 units from the middle of the map. */
  const floorNode = () => {
    const n = nav.nodes.find((m) => m.y < 4 && !lavaAt(forja, m.x, m.y, m.z) && range(m) > 150 && range(m) < 400);
    assert.ok(n, 'a dry floor node');
    return n;
  };

  it('a bug carrier inside the disc lets go of USE and climbs at the warning', () => {
    const site = floorNode();
    const carrier = agent(2, 0, site.x, site.y, site.z);
    const places: BombPlaces = {
      home: { x: site.x, y: site.y, z: site.z }, sites: [{ x: site.x, y: site.y, z: site.z, radius: BOMB_SITE_RADIUS_UNITS, label: 'A' }], attackers: 0,
    };
    const env: BotEnv = {
      world, nav, tick: 600, now: 0, mode: 'defuse', random: () => 0.5, players: [carrier], airdrops: [],
      bomb: { kind: 'planting', carrier: carrier.id, doneAtTick: 600 + PLANT_TICKS }, bombPlaces: places,
      eruption: { kind: 'quiet' }, shelterField: field, shelterClaims: new Map(),
    };
    const brain = new BotBrain(0.5);
    assert.equal(brain.think(carrier, env).buttons & BTN.USE, BTN.USE, 'quiet: the carrier holds USE in the disc');
    env.eruption = { kind: 'warning' };
    env.tick += 1;
    assert.equal(brain.think(carrier, env).buttons & BTN.USE, 0, 'warning: USE is let go');
    assert.ok((env.shelterClaims?.size ?? 0) > 0, 'and the carrier claims a shelter above the flood');
  });

  it('a bot caught on the floor when the flood runs takes a shelter beyond the front, not one nearer the volcano', () => {
    const start = floorNode();
    const bot = agent(5, 0, start.x, start.y, start.z);
    const env: BotEnv = {
      world, nav, tick: 600, now: 0, mode: 'ffa', random: () => 0.5, players: [bot], airdrops: [],
      eruption: { kind: 'flood' }, shelterField: field, shelterClaims: new Map(),
    };
    const brain = new BotBrain(0.5);
    brain.think(bot, env);
    const k = brain['shelterSite'];
    assert.ok(k >= 0, 'a shelter is picked');
    assert.ok(range(field.sites[k]) >= range(start), `shelter at ${range(field.sites[k]).toFixed(0)} units from the middle, bot at ${range(start).toFixed(0)}`);
  });
});
