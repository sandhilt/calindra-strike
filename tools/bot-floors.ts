/**
 * Dev-only: where do server bots spend their time, and do they get stuck?
 *   node tools/bot-floors.ts [--map shopping] [--bots 8] [--seconds 300] [--seeds 3] [--modes tdm,ffa,ctf,defuse,almoco,lms,gincana,negocio] [--stuck 5] [--deal-vip-vest-pen 0.5]
 *
 * Fecha Negócio reserves an extra observer slot and reports all five outcomes from the round events.
 * LMS and Gincana also print one line of round stats: rounds, how many ended by elimination, round length, first contact,
 * kills per round, how long two survivors lasted, respawns inside a round (should be 0) and browsing. The observer of an
 * elimination run waits on "pronto", so it is not a survivor who would keep every round alive.
 *
 * Runs the real `Game` in-process (clock = ticks, seeded random), so a run is fast and repeatable. For every bot in
 * play it tallies time per floor, time inside the ground floor stores, and "stuck" episodes: the bot stayed within
 * STUCK_RADIUS_UNITS of one spot for `--stuck` seconds without firing, holding USE, guarding an objective or browsing.
 * A bot waiting for a lift cab is stuck like any other: the wait is the bug being counted, not an excuse.
 */
import { parseArgs } from 'node:util';
import { GAME_MODES, type GameMode, type ServerMsg, type DealOutcome, type EliminationSnapshot, CollisionWorld, ELIMINATION_ENTRY_MS, bombPlaces, ctfBases, defuseBases, inBombReach, isEliminationMode, PLAYER_RADIUS, TICK_RATE, WEAPON, getMap, getMaps, liftAt, modeFitsMap, mulberry32 } from '../shared/src/index.ts';
import { Game } from '../server/src/game.ts';
import type { BotDiagnosis } from '../server/src/bot.ts';

const STUCK_RADIUS_UNITS = 64;
const STUCK_RELEASE_UNITS = 96;
/** Height at which a bot counts as one floor higher: halfway to each floor of a mall. */
const FLOOR_SPLITS_UNITS = [96, 296] as const;
const STORE_DEPTH_UNITS = 880;
/** A bot this close to an objective base or a restaurant counter is guarding it or waiting at its goal (CTF, debug defusion, hora de almoçar), which is standing still on purpose. */
const GUARD_RADIUS_UNITS = 200;
/** A guard stands on the floor of its base: a bot 192 units lower, on the food court deck under a Mirante backpack, is not guarding it. */
const GUARD_FLOOR_TOLERANCE_UNITS = 24;
const SPOT_CELL_UNITS = 96;
const SAMPLE_TICKS = TICK_RATE;

interface Episode {
  mode: string;
  seed: number;
  bot: number;
  x: number;
  y: number;
  z: number;
  weapon: number;
  ammo: string;
  foe: number | null;
  diag: BotDiagnosis;
}

/** Elimination rounds (LMS, Gincana): how a round goes from its start to its end. */
interface RoundTally {
  rounds: number;
  endedByElimination: number;
  roundSeconds: number;
  kills: number;
  contactRounds: number;
  firstContactSeconds: number;
  midRoundSpawns: number;
  /** Rounds that came down to two survivors, and the seconds those two had left. */
  duels: number;
  duelSeconds: number;
}

interface Tally {
  outcomes: Record<DealOutcome['what'], number>;
  botSeconds: number;
  floorSeconds: number[];
  storeSeconds: number;
  browseSeconds: number;
  rounds: RoundTally;
  floorChanges: number;
  stuckEpisodes: number;
  stuckSpots: Map<string, number>;
  episodes: Episode[];
}

const floorOf = (y: number): number => FLOOR_SPLITS_UNITS.filter((split) => y > split).length;

function newTally(): Tally {
  return {
    outcomes: { signed: 0, secured: 0, lost: 0, late: 0, void: 0 },
    botSeconds: 0, floorSeconds: [0, 0, 0], storeSeconds: 0, browseSeconds: 0, floorChanges: 0, stuckEpisodes: 0, stuckSpots: new Map(), episodes: [],
    rounds: { rounds: 0, endedByElimination: 0, roundSeconds: 0, kills: 0, contactRounds: 0, firstContactSeconds: 0, midRoundSpawns: 0, duels: 0, duelSeconds: 0 },
  };
}

/** The round being watched. `alive` remembers each bot's last state, to spot a respawn inside a round. */
interface RoundWatch {
  open: boolean;
  startTick: number;
  kills: number;
  contactTick: number | null;
  duelTick: number | null;
  alive: Map<number, boolean>;
  sumKills: number;
}

/**
 * Tallies one elimination round at a time, every tick. A round is open while the public status says `playing`, and it
 * closes on the first status after that which is not playing (the pause). It ends by elimination when at most one
 * player (LMS) or one team (Gincana) still has a survivor, otherwise by the clock.
 */
function watchRounds(game: Game, tick: number, watch: RoundWatch, t: RoundTally): void {
  const el = game.publicStatus().elimination as EliminationSnapshot | undefined;
  const players = [...game.players.values()];
  const sumKills = players.reduce((n, p) => n + p.kills, 0);
  if (watch.open && sumKills > watch.sumKills) watch.kills += sumKills - watch.sumKills;
  watch.sumKills = sumKills;
  const playing = el?.kind === 'playing';
  if (playing && !watch.open) {
    watch.open = true;
    watch.startTick = tick;
    watch.kills = 0;
    watch.contactTick = null;
    watch.duelTick = null;
  }
  if (watch.open && watch.duelTick === null && players.filter((p) => p.alive).length <= 2) watch.duelTick = tick;
  for (const p of players) {
    const wasAlive = watch.alive.get(p.id);
    watch.alive.set(p.id, p.alive);
    if (!watch.open || !p.brain) continue;
    if (p.alive && p.brain.diagnosis.target >= 0 && watch.contactTick === null) watch.contactTick = tick;
    if (p.alive && wasAlive === false && tick - watch.startTick > (ELIMINATION_ENTRY_MS * TICK_RATE) / 1000) t.midRoundSpawns++;
  }
  if (watch.open && el && !playing) {
    watch.open = false;
    t.rounds++;
    t.roundSeconds += (tick - watch.startTick) / TICK_RATE;
    t.kills += watch.kills;
    if (el.teamsAlive ? el.teamsAlive.includes(0) : el.alive <= 1) t.endedByElimination++;
    if (watch.duelTick !== null) {
      t.duels++;
      t.duelSeconds += (tick - watch.duelTick) / TICK_RATE;
    }
    if (watch.contactTick !== null) {
      t.contactRounds++;
      t.firstContactSeconds += (watch.contactTick - watch.startTick) / TICK_RATE;
    }
  }
}

interface Trail {
  samples: { x: number; y: number; z: number }[];
  floor: number;
  stuckAt: { x: number; y: number; z: number } | null;
}

function run(map: string, mode: GameMode, bots: number, seconds: number, seed: number, stuckSeconds: number, dealVipVestPen?: number): Tally {
  const random = mulberry32(seed);
  // An elimination round needs every living player to be a fighter: the bench observer waits on "pronto" instead of joining.
  const elimination = isEliminationMode(mode);
  const game = new Game({
    maxPlayers: 24, matchMs: seconds * 1000 + 60_000, podiumMs: 15_000, warmupMinPlayers: 2, maps: [map], requireReady: elimination,
    modes: [mode], botFill: mode === 'negocio' ? bots + 1 : bots, botSkill: 0.5, random, airdropFirstMs: 25_000, dealVipVestPen,
  });
  const tally = newTally();
  game.join('Observer', 0, WEAPON.RIFLE, data => {
    if (mode !== 'negocio' || !data.includes('"deal"')) return;
    const message: ServerMsg = JSON.parse(data);
    if (message.t === 'ev') for (const e of message.e) {
      if (e.k === 'deal' && e.what !== 'start') tally.outcomes[e.what]++;
    }
  });
  const terrain = new CollisionWorld(game.map);
  const bombBases = mode === 'defuse' ? defuseBases(game.map, (x, z) => Math.max(0, terrain.groundBelow(x, game.map.dropHeight, z, PLAYER_RADIUS))) : undefined;
  const objectiveSpots = bombBases && [...bombBases, ...bombPlaces(game.map, bombBases, 0).sites, ...bombPlaces(game.map, bombBases, 1).sites];
  // Backpacks have walking heights, so guarding needs the base's floor as well as the radius (a bot idle on the ground under the Mirante is not guarding).
  const ctfSpots = mode === 'ctf' ? ctfBases(game.map, (x, z) => Math.max(0, terrain.groundBelow(x, game.map.dropHeight, z, PLAYER_RADIUS))) : undefined;
  const trails = new Map<number, Trail>();
  const watch: RoundWatch = { open: false, startTick: 0, kills: 0, contactTick: null, duelTick: null, alive: new Map(), sumKills: 0 };
  for (let tick = 0; tick < seconds * TICK_RATE; tick++) {
    game.update();
    if (elimination && game.phase === 'live') watchRounds(game, tick, watch, tally.rounds);
    if (tick % SAMPLE_TICKS !== 0 || game.phase === 'podium') continue;
    for (const p of game.players.values()) {
      if (!p.brain) continue;
      const s = p.state;
      const trail = trails.get(p.id) ?? { samples: [], floor: 0, stuckAt: null };
      trails.set(p.id, trail);
      if (!p.alive || s.dropping || (elimination && !watch.open)) {
        trail.samples.length = 0;
        trail.stuckAt = null;
        continue;
      }
      const floor = floorOf(s.y);
      if (trail.samples.length > 0 && floor !== trail.floor) tally.floorChanges++;
      trail.floor = floor;
      tally.botSeconds++;
      tally.floorSeconds[floor]++;
      if (p.brain.browsing) tally.browseSeconds++;
      if (floor === 0 && Math.abs(s.z) > STORE_DEPTH_UNITS) tally.storeSeconds++;
      trail.samples.push({ x: s.x, y: s.y, z: s.z });
      if (trail.samples.length > stuckSeconds) trail.samples.shift();
      if (trail.stuckAt) {
        if (Math.hypot(s.x - trail.stuckAt.x, s.z - trail.stuckAt.z) > STUCK_RELEASE_UNITS || Math.abs(s.y - trail.stuckAt.y) > 24) trail.stuckAt = null;
        continue;
      }
      if (trail.samples.length < stuckSeconds) continue;
      const first = trail.samples[0];
      const near = trail.samples.every((q) => Math.hypot(q.x - first.x, q.z - first.z) < STUCK_RADIUS_UNITS && Math.abs(q.y - first.y) < 24);
      const guarding = objectiveSpots
        ? objectiveSpots.some(spot => inBombReach(spot, s, GUARD_RADIUS_UNITS))
        : ctfSpots
          ? ctfSpots.some(spot => Math.abs(spot.y - s.y) <= GUARD_FLOOR_TOLERANCE_UNITS && Math.hypot(spot.x - s.x, spot.z - s.z) < GUARD_RADIUS_UNITS)
          : [...game.map.flagBases, ...game.map.restaurants].some(spot => Math.hypot(spot.x - s.x, spot.z - s.z) < GUARD_RADIUS_UNITS);
      const signingRoom = game.world.noLanding;
      const guardingRoom = signingRoom && Math.abs(signingRoom.y - s.y) <= GUARD_FLOOR_TOLERANCE_UNITS
        && Math.hypot(signingRoom.x - s.x, signingRoom.z - s.z) < GUARD_RADIUS_UNITS;
      const busy = guardingRoom || p.using || guarding || p.brain.browsing || s.tick - s.lastFire < stuckSeconds * TICK_RATE;
      if (!near || busy) continue;
      trail.stuckAt = { x: s.x, y: s.y, z: s.z };
      tally.stuckEpisodes++;
      const spot = [Math.round(s.x / SPOT_CELL_UNITS) * SPOT_CELL_UNITS, Math.round(s.y), Math.round(s.z / SPOT_CELL_UNITS) * SPOT_CELL_UNITS].join(',');
      tally.stuckSpots.set(spot, (tally.stuckSpots.get(spot) ?? 0) + 1);
      const diag = p.brain.diagnosis;
      const foeState = [...game.players.values()].find(q => q.id === diag.target)?.state;
      const foe = foeState ? Math.round(Math.hypot(foeState.x - s.x, foeState.z - s.z)) : null;
      const ammo = `${s.mag[s.primary]}+${s.reserve[s.primary]}/${s.mag[s.secondary]}+${s.reserve[s.secondary]}`;
      tally.episodes.push({ mode, seed, bot: p.id, x: s.x, y: s.y, z: s.z, weapon: s.weapon, ammo, foe, diag });
    }
  }
  return tally;
}

function add(a: Tally, b: Tally): void {
  for (const what of ['signed', 'secured', 'lost', 'late', 'void'] as const) a.outcomes[what] += b.outcomes[what];
  a.botSeconds += b.botSeconds;
  b.floorSeconds.forEach((v, i) => (a.floorSeconds[i] += v));
  a.storeSeconds += b.storeSeconds;
  a.browseSeconds += b.browseSeconds;
  const r = a.rounds;
  const o = b.rounds;
  r.rounds += o.rounds;
  r.endedByElimination += o.endedByElimination;
  r.roundSeconds += o.roundSeconds;
  r.kills += o.kills;
  r.contactRounds += o.contactRounds;
  r.firstContactSeconds += o.firstContactSeconds;
  r.midRoundSpawns += o.midRoundSpawns;
  r.duels += o.duels;
  r.duelSeconds += o.duelSeconds;
  a.floorChanges += b.floorChanges;
  a.stuckEpisodes += b.stuckEpisodes;
  for (const [k, v] of b.stuckSpots) a.stuckSpots.set(k, (a.stuckSpots.get(k) ?? 0) + v);
  a.episodes.push(...b.episodes);
}

const { values } = parseArgs({
  options: {
    map: { type: 'string', default: 'shopping' },
    bots: { type: 'string', default: '8' },
    seconds: { type: 'string', default: '300' },
    seeds: { type: 'string', default: '3' },
    'first-seed': { type: 'string', default: '1' },
    episodes: { type: 'boolean', default: false },
    modes: { type: 'string', default: 'tdm,ffa,ctf,defuse,almoco' },
    stuck: { type: 'string', default: '5' },
    'deal-vip-vest-pen': { type: 'string' },
  },
});

/** mulberry32 keeps its seed in 32 bits, so a larger seed would replay an earlier stream. */
const MAX_SEED = 0xffffffff;

/** A seed or a count the sweep runs with: plain decimal digits, at least one, else stop before any run. */
function positiveInteger(name: string, raw: string): number {
  const n = Number(raw);
  if (!/^\d+$/.test(raw) || n < 1) {
    console.error(`--${name} must be a whole number of at least 1, got "${raw}"`);
    process.exit(1);
  }
  return n;
}

const pct = (part: number, whole: number) => (whole ? ((100 * part) / whole).toFixed(1) : '0.0') + '%';

const perHour = (count: number, botSeconds: number) => (botSeconds ? ((count * 3600) / botSeconds).toFixed(1) : '0.0');

function report(label: string, t: Tally): string {
  const floors = t.floorSeconds.map((v, i) => 'floor ' + i + ' ' + pct(v, t.botSeconds)).join(', ');
  return `${label.padEnd(10)} bot-seconds ${t.botSeconds} | ${floors} | in stores ${pct(t.storeSeconds, t.botSeconds)} | floor changes ${perHour(t.floorChanges, t.botSeconds)}/bot-hour | stuck > ${values.stuck}s: ${t.stuckEpisodes} (${perHour(t.stuckEpisodes, t.botSeconds)}/bot-hour)`;
}

function roundReport(t: Tally, mode: GameMode): string {
  const r = t.rounds;
  const perRound = (v: number) => (r.rounds ? (v / r.rounds).toFixed(1) : '0.0');
  const avgRound = r.rounds ? (r.roundSeconds / r.rounds).toFixed(1) : '-';
  const contact = r.contactRounds ? (r.firstContactSeconds / r.contactRounds).toFixed(1) : '-';
  const outcomes = Object.entries(t.outcomes);
  const ends = mode === 'negocio' ? outcomes.map(([what, n]) => `${what} ${n}`).join(' ')
    : `ended by elimination ${pct(r.endedByElimination, r.rounds)}`;
  return `           rounds ${r.rounds} | ${ends} | round ${avgRound} s | first contact ${contact} s (${pct(r.contactRounds, r.rounds)} of rounds) | kills/round ${perRound(r.kills)} | mid-round respawns ${r.midRoundSpawns} | two left for ${r.duels ? (r.duelSeconds / r.duels).toFixed(1) : "-"} s | browsing ${pct(t.browseSeconds, t.botSeconds)}`;
}

const total = newTally();
const firstSeed = positiveInteger('first-seed', values['first-seed']);
const seeds = positiveInteger('seeds', values.seeds);
if (firstSeed + seeds - 1 > MAX_SEED) {
  console.error(`--first-seed plus --seeds must end at or below ${MAX_SEED}`);
  process.exit(1);
}
const mapDef = getMap(Math.max(0, getMaps().findIndex((m) => m.id === values.map)));
const dealVipVestPen = values['deal-vip-vest-pen'] === undefined ? undefined : Number(values['deal-vip-vest-pen']);
if (dealVipVestPen !== undefined && (!Number.isFinite(dealVipVestPen) || dealVipVestPen < 0 || dealVipVestPen > 1)) {
  throw new Error('--deal-vip-vest-pen must be between 0 and 1');
}
for (const name of values.modes.split(',')) {
  const mode = GAME_MODES.find(m => m === name);
  if (!mode) throw new Error('Unknown mode: ' + name);
  if (!modeFitsMap(mode, mapDef)) continue;
  const modeTally = newTally();
  for (let seed = firstSeed; seed < firstSeed + seeds; seed++) {
    add(modeTally, run(values.map, mode, Number(values.bots), Number(values.seconds), seed, Number(values.stuck), dealVipVestPen));
  }
  add(total, modeTally);
  console.log(report(mode, modeTally));
  if (isEliminationMode(mode)) console.log(roundReport(modeTally, mode));
  if (values.episodes) for (const e of modeTally.episodes) {
    const d = e.diag;
    const next = d.next ? `${Math.round(d.next.x)},${Math.round(d.next.y)},${Math.round(d.next.z)}` : '-';
    const goal = d.goal ? `${Math.round(d.goal.x)},${Math.round(d.goal.y)},${Math.round(d.goal.z)}` : '-';
    console.log(`episode ${e.mode} seed=${e.seed} bot=${e.bot} x=${Math.round(e.x)} y=${Math.round(e.y)} z=${Math.round(e.z)} weapon=${e.weapon} ammo=${e.ammo} foe=${e.foe} temper=${d.temper} rush=${d.rushing} target=${d.target} pathLeft=${d.pathLeft} next=${next} lift=${d.nextIsLift} jump=${d.nextIsJump} unstick=${d.unstick} interior=${d.interior} goal=${goal}`);
  }
}
console.log(report('all modes', total));
const spots = [...total.stuckSpots].toSorted((p, q) => q[1] - p[1]).slice(0, 8);
console.log('worst spots (x,y,z cell: episodes):', spots.map(([k, v]) => k + ': ' + v).join(' | ') || 'none');
