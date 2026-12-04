/**
 * Dev-only: how far from the plant sites do debug defusion spawns land?
 *   node tools/spawn-distance.ts [--map shopping] [--draws 400] [--seed 1]
 *
 * Runs the real `Game.spawn` in-process (seeded random) for each map that plays debug defusion, for both sides attacking, and
 * prints for the attackers and for the defenders the minimum and median horizontal distance from the landing point to the
 * nearest plant site (the active pair, and all four sites of both teams) and to the attackers' laptop home, plus how many
 * landings fall inside BOMB_SPAWN_KEEPOUT_UNITS of any site. The same landing is used for the first glider drop and for a respawn.
 */
import { parseArgs } from 'node:util';
import { BOMB_SPAWN_KEEPOUT_UNITS, bombPlaces, CollisionWorld, defuseBases, getMaps, modeFitsMap, mulberry32, PLAYER_RADIUS, WEAPON, type MapDef } from '../shared/src/index.ts';
import { Game, type ServerPlayer } from '../server/src/game.ts';

export interface SpawnDistances { active: number; anySite: number; home: number }

const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)] ?? NaN;

/** Draws `draws` landings for `p` with `attackers` on the offence and returns their distances. */
export function sampleSpawns(game: Game, p: ServerPlayer, attackers: number, draws: number): SpawnDistances[] {
  const internals = game as unknown as { attackers: number; spawn(p: ServerPlayer): void };
  internals.attackers = attackers;
  const world = new CollisionWorld(game.map);
  const bases = defuseBases(game.map, (x, z) => Math.max(0, world.groundBelow(x, game.map.dropHeight, z, PLAYER_RADIUS)));
  const { home, sites } = bombPlaces(game.map, bases, attackers);
  const everySite = [...bombPlaces(game.map, bases, 0).sites, ...bombPlaces(game.map, bases, 1).sites];
  const nearest = (points: readonly { x: number; z: number }[], x: number, z: number) => Math.min(...points.map(s => Math.hypot(s.x - x, s.z - z)));
  const out: SpawnDistances[] = [];
  for (let i = 0; i < draws; i++) {
    internals.spawn(p);
    const { x, z } = p.state;
    out.push({ active: nearest(sites, x, z), anySite: nearest(everySite, x, z), home: Math.hypot(home.x - x, home.z - z) });
  }
  return out;
}

export function newGame(map: MapDef, seed: number): { game: Game; players: ServerPlayer[] } {
  const game = new Game({ maxPlayers: 16, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'defuse', maps: [map.id], defuseLimit: 5, random: mulberry32(seed) });
  const players: ServerPlayer[] = [];
  for (let i = 0; i < 6; i++) {
    const p = game.join('P' + i, 0, WEAPON.RIFLE, () => {});
    if (typeof p === 'string') throw new Error(p);
    players.push(p);
  }
  return { game, players };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { map: { type: 'string' }, draws: { type: 'string', default: '400' }, seed: { type: 'string', default: '1' } } });
  const draws = Number(values.draws);
  const maps = getMaps().filter(m => modeFitsMap('defuse', m) && (!values.map || m.id === values.map));
  console.log(`keep-out ${BOMB_SPAWN_KEEPOUT_UNITS}; distances in units, horizontal, ${draws} draws per row`);
  console.log('map              attackers role       min(active) med(active) min(any) med(any) min(home) inside-keepout');
  for (const map of maps) {
    for (const attackers of [0, 1]) {
      const { game, players } = newGame(map, Number(values.seed));
      for (const role of ['attacker', 'defender'] as const) {
        const p = players.find(q => (q.team === attackers) === (role === 'attacker'));
        if (!p) throw new Error('no ' + role);
        const rows = sampleSpawns(game, p, attackers, draws);
        const inside = rows.filter(r => r.anySite < BOMB_SPAWN_KEEPOUT_UNITS).length;
        const f = (n: number) => String(Math.round(n)).padStart(8);
        console.log(`${map.id.padEnd(16)} ${String(attackers).padStart(9)} ${role.padEnd(9)}${f(Math.min(...rows.map(r => r.active)))}${f(median(rows.map(r => r.active)))}${f(Math.min(...rows.map(r => r.anySite)))}${f(median(rows.map(r => r.anySite)))}${f(Math.min(...rows.map(r => r.home)))}  ${inside}/${draws}`);
      }
    }
  }
}
