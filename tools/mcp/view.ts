import { scene } from './scene.ts';
import { NO_ACTIONS, weaponSlots, type ActionEcho } from './actions.ts';
import type { LastSeen } from './perception.ts';
import {
  BUY_ITEMS,
  BUY_MENU_WEAPONS,
  type BuyItem,
  EXPRESS_CAPTURE_POINTS,
  carrapetaEnemies,
  holdDeadlineMs,
  holdsShield,
  canRaiseShieldWith,
  shieldRaised,
  lavaAt,
  magCapacity,
  ERUPTION_FLOOD_HEIGHT_UNITS,
  type EruptionState,
  QUIET,
  mapErupts,
  floodReaches,

  WEAPON,
  type CarrapetaSnapshot,
  type EliminationSnapshot,
  type CarrapetaState,
  createPlayerState,
  CollisionWorld,
  type MapDef,
  type Mat,
  type Surface,
  AUDIBLE_INTENSITY,
  dayCycleAt,
  zombieDayCycle,
  type ZombieSnapshot,
  weatherAt,
  weatherFogRange,
  weatherMix,
  WEATHERS,
  heardIntensity,
  BOMB_SITE_HEIGHT_UNITS, BOMB_SITE_LABELS,
  bombPlaces as resolveBombPlaces,
  defuseBases,
  type BombPoint,
  unpackState,
  RF_ALIVE,
  STAMINA_MAX,
  STANCE,
  type Stance,
  getMap,
  isLowered,
  leanOfRow,
  weaponDef,
  wrapAngle,
  type PlayerState,
  type ServerMsg,
  type MatchInfo,
  type GameEvent,
  type RosterEntry,
  type FlagState,
  isTeamMode, teamIdentity, teamPair,
  TICK_MS,
  PLANT_MS, DEFUSE_MS, PLAYER_RADIUS, bombStandBox, BOMB_STAND_SIZE, fuseMs, type BombState,
  LUNCH_COLLEAGUES, LUNCH_SEAT_RADIUS_UNITS, LUNCH_USE_RADIUS_UNITS, colleagueFromRow, type Colleague, type LunchEvent,
  floorAt, inSupplyReach, liftAt, liftRideSeconds, needsSupply, supplyKindAt, SUPPLY_COOLDOWN_SECONDS, SUPPLY_KINDS,
  effectiveBalance, priceOf, quoteFactor, zpcQuoteAt,
  LOOT_LIST_RANGE_UNITS, inLootReach, lootDistance, lootFromRow, type LootSpot, type HazardRows,
  ZOMBIE_TEAM,
  eyeHeight,
  DESK_SCRIPTS,
  garbleLine,
  talkHeard,
  talkTextOf,
  type ZombieTalkRow,
} from '../../shared/src/index.ts';
import type { BaseSnapshot, EscapeRows, RewardRows } from '../../shared/src/index.ts';
import { describeBaseState } from './base.ts';
import type { Intent } from './pilot.ts';
const STANCE_NAMES: Readonly<Record<Stance, 'stand' | 'crouch' | 'prone'>> = {
  [STANCE.STAND]: 'stand',
  [STANCE.CROUCH]: 'crouch',
  [STANCE.PRONE]: 'prone',
};

export interface Peer {
  id: number;
  name: string;
  team: number;
  enemy: boolean;
  alive: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  flags: number;
  pitch: number;
  weapon: number;
  lean: number;
  via?: 'sight' | 'sound' | 'sense' | 'team';
}
export interface Airdrop {
  id: number;
  x: number;
  y: number;
  z: number;
  weapon: number;
  landed: boolean;
}
export type ViewEvent =
  | (Extract<GameEvent, { k: 'kill' }> & { byName?: string; toName?: string; firstBlood?: true; noScope?: true })
  | (Extract<GameEvent, { k: 'join' | 'leave' }> & { name?: string })
  | (Extract<GameEvent, { k: 'flag' | 'bomb' }> & { byName?: string })
  | Extract<GameEvent, { k: 'lead' }>
  | (Extract<GameEvent, { k: 'carrapeta' | 'blast' }> & { byName?: string })
  | Extract<GameEvent, { k: 'frenzy' | 'express' | 'delivery' | 'eruption' }>
  | (LunchEvent & { byName?: string; colleague?: string })
  | (Extract<GameEvent, { k: 'supply' }> & { name?: string })
  | Extract<GameEvent, { k: 'take' }>
  | Extract<GameEvent, { k: 'door' | 'power' | 'denied' | 'refused' }>
  | { k: 'intent'; reason: string; id: number };
export interface ChatLine {
  t: 'chat';
  id: number;
  text: string;
  name?: string;
  /** True for a radio menu line, so agents can tell it from typed chat. */
  radio?: true;
}
/** A sound the server told us about, kept where it happened; its distance and loudness are worked out when the agent reads it. */
export type ViewSound =
  | { kind: 'shot'; pos: number[]; ref: number; gain: number; weapon: string; by?: string; own: boolean }
  | { kind: 'impact'; pos: number[]; ref: number; material: Mat; surface: Surface; by?: string }
  | { kind: 'hurt'; pos: number[]; ref: number };
export interface ViewSpray {
  id: number;
  by: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  rainbow?: true;
}
export interface WorldView {
  sprays: ViewSpray[];
  id: number;
  time: number;
  match: MatchInfo;
  roster: RosterEntry[];
  self: PlayerState | null;
  peers: Peer[];
  lastSeen: Map<number, LastSeen>;
  perception: 'line-of-sight' | 'omniscient';
  airdrops: Airdrop[];
  /** Loot bags on the floor (LMS, Gincana, the ZupoCoin modes), decoded from the snapshot `lb` rows. */
  loot: LootSpot[];
  /** One entry per supply stand of the map: 0 while full, or the server ms when it fills again. */
  supplies: number[];
  flags: number[][];
  expressUntil?: number;
  /** The volcano's snapshot field: [flood 0 or 1, server ms the phase ends]; undefined while it is quiet or the map does not erupt. */
  eruption?: number[];
  deliveryIndex?: number;
  bomb: number[];
  /** Hora de almoçar header `[attackers, endsAt]` and one row per colleague, empty in other modes. */
  lunch: number[];
  colleagues: number[][];
  /** The owner's ZupoCoin balance from the wallet events; null until the first one. */
  wallet: number | null;
  buyUntil: number | null;
  carrapeta?: CarrapetaSnapshot;
  elimination?: EliminationSnapshot;
  /** The zombie process round the server last sent (`zu`); undefined outside a round. */
  zombie?: ZombieSnapshot;
  /** The base's snapshot field `ba` and the cards the viewer holds (`bc`); absent on the maps without base systems. */
  base?: BaseSnapshot;
  /** The escape's snapshot field `es`, while a zombie round is live on a map with an escape. */
  escape?: EscapeRows;
  /** The base rewards snapshot field `rw`, while a zombie round is live on a map with rewards. */
  rewards?: RewardRows;
  /** The base's hazards, snapshot field `hz`, while a zombie round is live on the base. */
  hazards?: HazardRows;
  /** The support desk line (`dk`) and this player's radio interference (`rf`), as sent to the client. */
  desk?: readonly [seq: number, script: number, line: number, untilMs: number];
  radioInterference?: number;
  /** Last zombie line, shown only when this player's listener point meets the client's hearing rule. */
  zombieTalk?: ZombieTalkRow;
  held: number[];
  scores: number[][];
  events: ViewEvent[];
  sounds: ViewSound[];
  chat: ChatLine[];
}
export function welcome(m: Extract<ServerMsg, { t: 'welcome' }>): WorldView {
  return {
    id: m.id,
    time: m.time,
    match: m.match,
    roster: m.roster,
    self: null,
    held: [],
    peers: [],
    lastSeen: new Map(),
    perception: 'line-of-sight',
    airdrops: [],
    loot: [],
    supplies: [],
    flags: [],
    bomb: [],
    lunch: [],
    colleagues: [],
    wallet: null,
    buyUntil: null,
    sprays: [],
    scores: [],
    events: [],
    sounds: [],
    chat: [],
  };
}
export function decodeSnapshot(v: WorldView, m: Extract<ServerMsg, { t: 'snap' }>): Peer[] {
  v.time = m.time;
  v.self = m.me ? createPlayerState() : null;
  if (v.self && m.me) {
    unpackState(m.me, v.self);
    const row = m.ps.find((p) => p[0] === v.id);
    if (row) {
      v.self.yaw = row[4];
      v.self.pitch = row[5];
    }
  }
  v.carrapeta = m.ca;
  v.elimination = m.el;
  v.zombie = m.zu;
  v.base = m.ba;
  v.escape = m.es;
  v.rewards = m.rw;
  v.hazards = m.hz;
  v.desk = m.dk;
  v.radioInterference = m.rf;
  v.zombieTalk = m.zt;
  v.held = m.bc ?? [];
  const carrapeta = carrapetaState(v);
  const team = v.roster.find((r) => r[0] === v.id)?.[3];
  const peers = m.ps
    .filter((p) => p[0] !== v.id)
    .map((p) => {
      const r = v.roster.find((r) => r[0] === p[0]);
      return {
        id: p[0],
        name: r?.[1] ?? String(p[0]),
        team: r?.[3] ?? -1,
        enemy: v.match.mode === 'carrapeta'
          ? carrapetaEnemies(carrapeta, v.id, p[0])
          : !isTeamMode(v.match.mode) || r?.[3] !== team,
        alive: !!(p[6] & RF_ALIVE),
        x: p[1],
        y: p[2],
        z: p[3],
        yaw: p[4],
        pitch: p[5],
        flags: p[6],
        weapon: p[7],
        lean: leanOfRow(p),
      };
    });
  v.flags = m.fl ?? [];
  v.expressUntil = m.ex;
  v.eruption = m.er ? [...m.er] : undefined;
  v.deliveryIndex = m.dl;
  v.bomb = m.bm ?? [];
  v.lunch = m.lu ?? [];
  v.colleagues = m.lc ?? [];
  v.supplies = m.su ?? [];
  v.airdrops = m.ad.map((p) => ({ id: p[0], x: p[1], y: p[2], z: p[3], weapon: p[4], landed: !!p[5] }));
  v.loot = (m.lb ?? []).flatMap((row) => {
    const spot = lootFromRow(row);
    return spot ? [spot] : [];
  });
  return peers;
}
export const relative = (s: PlayerState | null) => (p: { x: number; z: number }) =>
    s
      ? {
          distance: Math.round(Math.hypot(p.x - s.x, p.z - s.z)),
          bearingDeg: Math.round(
            (-wrapAngle(Math.atan2(-(p.x - s.x), -(p.z - s.z)) - s.yaw) * 180) / Math.PI,
          ),
        }
      : { distance: null, bearingDeg: null };

const LOUD = 0.5;
const MEDIUM = 0.2;
const MAX_HEARD = 12;
type Relative = (p: { x: number; z: number }) => { distance: number | null; bearingDeg: number | null };

/**
 * The light of the map now: only its look changes with it, what an agent perceives does not. A zombie process round has
 * its own light (the day wears down from the first rise), so while one plays it is that light, as the client draws it.
 */
export function timeOfDay(serverMs: number, zombie?: ZombieSnapshot): { phase: string; next: string; blend: number } {
  const { phase, next, blend } = zombie ? zombieDayCycle(zombie.dusk ?? null, serverMs) : dayCycleAt(serverMs);
  return { phase, next, blend: Math.round(blend * 100) / 100 };
}

/**
 * The weather of a map that has it, now: its climate, what it is blending into and how far, and about how far the fog
 * lets you see. Only the look and the sound follow it, so null on maps without weather.
 */
export function weatherState(map: MapDef, serverMs: number, seed = 0): object | null {
  if (!map.weather) return null;
  const cycle = weatherAt(serverMs, map.weather, undefined, seed);
  const { fog } = weatherMix(cycle);
  return {
    id: cycle.id,
    label: WEATHERS[cycle.id].label,
    next: cycle.next,
    blend: Math.round(cycle.blend * 100) / 100,
    visibilityUnits: Math.round(weatherFogRange(map.theme.fogNear, map.theme.fogFar, fog).far),
  };
}

/** The sounds above the audible floor, loudest first, with where they came from and how loud they were. */
function heardSounds(sounds: readonly ViewSound[], relative: Relative, listening: boolean): object[] {
  if (!listening) return [];
  return sounds
    .flatMap((sound) => {
      const { pos, ref, ...detail } = sound;
      const gain = detail.kind === 'shot' ? detail.gain : 1;
      const { distance, bearingDeg } = relative({ x: pos[0], z: pos[2] });
      if (distance === null) return [];
      const intensity = heardIntensity(distance, ref, gain);
      if (intensity < AUDIBLE_INTENSITY) return [];
      const loudness = intensity >= LOUD ? 'loud' : intensity >= MEDIUM ? 'medium' : 'faint';
      const event = detail.kind === 'shot'
        ? { kind: detail.kind, weapon: detail.weapon, by: detail.by, own: detail.own }
        : detail;
      return [{ ...event, pos, distance, bearingDeg, intensity: Math.round(intensity * 100) / 100, loudness }];
    })
    .sort((a, b) => b.intensity - a.intensity)
    .slice(0, MAX_HEARD);
}

/** The support desk as the viewer reads it: the words break up with their own interference, as in the client caption. */
function describeRadio(v: WorldView) {
  if (!v.desk && !v.radioInterference) return null;
  let supportDesk: { speaker: string; text: string; secondsLeft: number } | null = null;
  if (v.desk) {
    const [, script, line, untilMs] = v.desk;
    const spoken = DESK_SCRIPTS[script]?.[line];
    if (spoken) supportDesk = { speaker: spoken[0], text: garbleLine(spoken[1], (v.radioInterference ?? 0) / 100), secondsLeft: Math.max(0, Math.round((untilMs - v.time) / 100) / 10) };
  }
  return { supportDesk, interferencePercent: v.radioInterference ?? 0 };
}

/** A Tsunami de Zumbis on its way (`warning`) or running (`wave`), with the seconds until it hits or ends; null with none. */
export function tsunamiState(serverMs: number, zombie?: ZombieSnapshot): { state: 'warning' | 'wave'; secondsLeft: number } | null {
  const wave = zombie?.tsunami;
  if (!wave || serverMs >= wave.until) return null;
  const warning = serverMs < wave.hitsAt;
  return { state: warning ? 'warning' : 'wave', secondsLeft: Math.ceil(((warning ? wave.hitsAt : wave.until) - serverMs) / 1000) };
}

function describeZombieTalk(v: WorldView) {
  const row = v.zombieTalk;
  const listener = v.self;
  if (!row || !listener || !(v.match.mode === 'zumbi' && v.match.phase === 'live')) return null;
  const [speakerId, line] = row;
  const peer = v.peers.find((candidate) => candidate.id === speakerId);
  const speaker = speakerId === v.id ? { id: v.id, x: listener.x, y: listener.y, z: listener.z } : peer;
  if (!speaker || !talkHeard(speaker, { id: v.id, x: listener.x, y: listener.y + eyeHeight(listener), z: listener.z })) return null;
  return { speaker: v.roster.find((entry) => entry[0] === speakerId)?.[1] ?? String(speakerId), text: talkTextOf(line) };
}

export function renderView(
  v: WorldView,
  intent: Intent,
  actions: ActionEcho = NO_ACTIONS,
  world?: CollisionWorld,
) {
  const s = v.self;
  const equipped = s && weaponDef(s.weapon);
  const slots = s ? weaponSlots(s) : null;
  const describeRelative = relative(s);
  const me = v.roster.find((r) => r[0] === v.id);
  const score = v.scores.find((r) => r[0] === v.id);
  const yawDeg = s ? (s.yaw * 180) / Math.PI : null;
  return {
    scene: world && s && s.health > 0 && !s.dropping ? scene(world, world.map, s, v.sprays, describeRelative) : null,
    perception: v.perception,
    lastSeen: [...v.lastSeen]
      .filter(([id]) => !v.peers.some((p) => p.id === id))
      .sort(([, a], [, b]) => s
        ? Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z)
        : 0)
      .slice(0, 10)
      .map(([id, seen]) => ({
        id,
        name: v.roster.find((r) => r[0] === id)?.[1] ?? String(id),
        pos: [seen.x, seen.y, seen.z],
        secondsAgo: Math.max(0, (v.time - seen.time) / 1000),
      })),
    phase: v.match.phase,
    mode: v.match.mode,
    elimination: v.elimination ?? null,
    map: getMap(v.match.map).name,
    timeOfDay: timeOfDay(v.time, v.zombie),
    weather: weatherState(getMap(v.match.map), v.time, v.match.weatherSeed ?? 0),
    endsInMs: v.match.phase === 'warmup' ? null : Math.max(0, v.match.endsAt - v.time),
    ...(v.match.phase === 'podium'
      ? {
          vote: v.match.vote
            ? {
                options: v.match.vote.options.map((o, index) => ({
                  index,
                  map: getMap(o.map).name,
                  mode: o.mode,
                })),
                counts: v.match.vote.counts,
              }
            : undefined,
          results: v.match.results,
          winner: v.match.winner,
          next: v.match.next,
        }
      : {}),
    you: {
      id: v.id,
      name: me?.[1],
      team: me?.[3],
      alive: !!s,
      hp: s?.health ?? 0,
      armor: s?.armor ?? 0,
      pos: s ? [s.x, s.y, s.z] : null,
      yawDeg,
      weapon: equipped?.name ?? null,
      gold: s?.gold ?? false,
      slots: slots ? {
        primary: weaponDef(slots.primary).name,
        secondary: weaponDef(slots.secondary).name,
        pistol: weaponDef(slots.secondary).name,
        hammer: weaponDef(slots.hammer).name,
        last: slots.last === null ? null : weaponDef(slots.last).name,
      } : null,
      mag: s?.mag[s.weapon],
      reserve: s?.reserve[s.weapon],
      infiniteReserve: s?.weapon === WEAPON.MGL && s.infiniteMgl,
      halvedAmmo: s?.halvedAmmo ?? false,
      magCapacity: equipped && s ? magCapacity(equipped, s.halvedAmmo) : null,
      reloading: s ? s.reload > 0 : false,
      jammed: s ? s.jam[s.weapon] > 0 : false,
      jamRaps: s ? s.jam[s.weapon] : 0,
      shield: { carried: !!s && holdsShield(s), raised: !!s && shieldRaised(s) },
      carryingBackpack: s?.carrying ?? false,
      ducked: s ? isLowered(s.stance) : false,
      stance: STANCE_NAMES[s?.stance ?? STANCE.STAND],
      sprinting: s?.sprinting ?? false,
      winded: s?.winded ?? false,
      sliding: (s?.slide ?? 0) > 0,
      stamina: s ? Math.round((s.stamina / STAMINA_MAX) * 100) / 100 : 0,
      lean: s ? Math.round(s.lean * 100) / 100 : 0,
      onGround: s?.onGround ?? false,
      inLava: s ? lavaAt(getMap(v.match.map), s.x, s.y, s.z) || floodOn(v, s) : false,
      floor: s ? floorOf(v, s) : null,
      aiming: s?.aiming ?? false,
      zoom: equipped?.ads ? Number(s?.aiming ?? false) : s?.zoom ?? 0,
      maxZoom: s && holdsShield(s) && canRaiseShieldWith(s.weapon) ? 1 : equipped?.ads ? 1 : equipped?.zoomFov.length ?? 0,
      actions,
      intent,
    },
    others: v.peers
      .map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        enemy: p.enemy,
        via: p.via,
        alive: p.alive,
        ...describeRelative(p),
        pos: [p.x, p.y, p.z],
      }))
      .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity)),
    airdrops: v.airdrops.map((p) => ({ x: p.x, z: p.z, weapon: weaponDef(p.weapon).name, landed: p.landed, ...describeRelative(p) })),
    loot: describeLoot(v, describeRelative),
    lifts: describeLifts(v, describeRelative),
    base: describeBaseState(getMap(v.match.map), v.base, v.held, s, v.time, describeRelative, v.escape, v.hazards, v.id, v.rewards, v.match.mode === 'zumbi' && me?.[3] === ZOMBIE_TEAM, v.zombie?.phase === 'reboot'),
    radio: describeRadio(v),
    zombieTalk: describeZombieTalk(v),
    tsunami: tsunamiState(v.time, v.zombie),
    supplies: describeSupplies(v, describeRelative),
    bomb: describeBomb(v, world),
    lunch: describeLunch(v, describeRelative),
    economy: describeEconomy(v),
    carrapeta: describeCarrapeta(v, describeRelative),
    ctf: v.match.mode === 'ctf' ? { express: describeExpress(v), delivery: describeDelivery(v) } : null,
    eruption: mapErupts(getMap(v.match.map)) ? describeEruption(v) : null,
    flags: v.flags.map((row, team) => ({
      team,
      state: row[0] === 0 ? 'at_base' : row[0] === 1 ? 'carried' : 'dropped',
      carrierId: row[0] === 1 ? row[1] : null,
      carrierName: row[0] === 1 ? v.roster.find(r => r[0] === row[1])?.[1] ?? String(row[1]) : null,
      pos: row.slice(2, 5),
      floor: floorAt(getMap(v.match.map).floors, row[3])?.name ?? null,
      ...describeRelative({ x: row[2], z: row[4] }),
    })),
    score: {
      me: { kills: score?.[1] ?? 0, deaths: score?.[2] ?? 0, ...(v.match.mode === 'lms' ? { roundsWon: score?.[6] ?? 0 } : {}) },
      ...(isTeamMode(v.match.mode) ? { teams: v.match.teams, realms: realmNames(v.match, me?.[3]) } : {}),
    },
    events: v.events.splice(0),
    sounds: heardSounds(v.sounds.splice(0), describeRelative, !!s && s.health > 0),
    chat: v.chat.splice(0),
  };
}

/** The realm names of both sides (team 0 first) and of the viewer's own side, which is null while the viewer picks none. */
export function realmNames(match: MatchInfo, myTeam: number | undefined): { sides: string[]; mine: string | null } {
  const mine = myTeam === 0 || myTeam === 1 ? teamIdentity(match.realms, myTeam).name : null;
  return { sides: teamPair(match.realms).map((side) => side.name), mine };
}

/** The buy menu offers, keyed by the stable names accepted by the buy tool. */
export const BUY_AGENT_WEAPONS = new Map(BUY_MENU_WEAPONS.map((id) => [weaponDef(id).key, id]));

/** The volcano now, in the bot's ticks: `now` is the bot's tick at the view's time, so a phase end in ms lies that many ticks ahead. */
export function eruptionOf(v: WorldView, now: number): EruptionState {
  if (v.eruption === undefined) return QUIET;
  const untilTick = now + (v.eruption[1] - v.time) / TICK_MS;
  return v.eruption[0] === 1 ? { kind: 'flood', untilTick } : { kind: 'warning', untilTick };
}

/**
 * Whether the flood has reached these feet now. The view's times are in ms, and the rule counts ticks, so both are scaled by
 * the same tick length: the flood's end and the time now as ticks of TICK_MS.
 */
function floodOn(v: WorldView, s: { x: number; y: number; z: number }): boolean {
  const e = v.eruption;
  if (!e || e[0] !== 1) return false;
  return floodReaches(getMap(v.match.map), { kind: 'flood', untilTick: e[1] / TICK_MS }, v.time / TICK_MS, s);
}

/** get_state eruption: the phase, seconds left in it, and whether you stand out of the flood's reach (above its line). */
function describeEruption(v: WorldView) {
  const phase = eruptionOf(v, 0).kind;
  const secondsLeft = v.eruption === undefined ? 0 : Math.max(0, ((v.eruption[1] ?? 0) - v.time) / 1000);
  const s = v.self;
  return { phase, secondsLeft, safe: s ? phase === 'quiet' || s.y >= ERUPTION_FLOOD_HEIGHT_UNITS : null };
}

function describeExpress(v: WorldView) {
  const secondsLeft = ((v.expressUntil ?? 0) - v.time) / 1000;
  return v.match.phase === 'live' && secondsLeft > 0
    ? { secondsLeft, capturePoints: EXPRESS_CAPTURE_POINTS }
    : null;
}

/** The ZupoCoin wallet, the quote now and the prices, or null in a match without the economy. */
export function describeEconomy(v: WorldView) {
  const economy = v.match.economy;
  if (!economy) return null;
  const factor = quoteFactor(v.time, economy.balanceStepMs);
  const balance = v.wallet === null ? null : effectiveBalance(v.wallet, factor);
  const windowEnd = (Math.floor(v.time / economy.balanceStepMs) + 1) * economy.balanceStepMs;
  return {
    enabled: true,
    balance,
    quote: zpcQuoteAt(v.time),
    quoteFactor: factor,
    balanceStepMs: economy.balanceStepMs,
    secondsToNextBalanceUpdate: Math.ceil((windowEnd - v.time) / 1000),
    buyWindowMs: economy.buyWindowMs,
    buyWindowSecondsLeft: v.match.phase === 'live' && v.buyUntil !== null
      ? Math.max(0, Math.ceil((v.buyUntil - v.time) / 1000))
      : 0,
    weapons: Array.from(BUY_AGENT_WEAPONS).flatMap(([weapon, id]) => {
      const shieldOn = v.match.shield !== false;
      const price = priceOf(id, false, shieldOn);
      const goldPrice = priceOf(id, true, shieldOn);
      return price === null ? [] : [{
        weapon, price, goldPrice,
        affordable: balance !== null && balance >= price,
        goldAffordable: goldPrice !== null && balance !== null && balance >= goldPrice,
      }];
    }),
    items: (Object.keys(BUY_ITEMS) as BuyItem[]).map((item) => {
      const { price, full } = BUY_ITEMS[item];
      return {
        item, price,
        needed: !full({ armor: v.self?.armor ?? 0 }),
        affordable: balance !== null && balance >= price,
      };
    }),
  };
}

export function carrapetaState(v: WorldView): CarrapetaState {
  const state = v.carrapeta;
  if (state?.kind === 'held') return { kind: 'held', holder: state.holder, sinceTick: state.sinceMs / TICK_MS };
  if (state?.kind === 'dropped') {
    const { kind, x, y, z, rerollAtMs } = state;
    return { kind, x, y, z, rerollAtTick: rerollAtMs / TICK_MS };
  }
  return { kind: 'none' };
}

function describeCarrapeta(v: WorldView, describeRelative: Relative) {
  if (v.match.mode !== 'carrapeta' || v.match.phase === 'podium') return null;
  const state = v.carrapeta;
  const holderId = state?.kind === 'held' ? state.holder : null;
  const dropped = state?.kind === 'dropped' ? state : null;
  const frenzyMsLeft = Math.max(0, (state?.frenzyUntilMs ?? 0) - v.time);
  return {
    state: state?.kind ?? 'none',
    holderId,
    holderName: holderId === null ? null : v.roster.find(r => r[0] === holderId)?.[1] ?? String(holderId),
    youHoldIt: holderId === v.id,
    holdSecondsLeft: state?.kind === 'held' ? Math.max(0, holdDeadlineMs(state.sinceMs) - v.time) / 1000 : null,
    dropped: dropped ? {
      pos: [dropped.x, dropped.y, dropped.z],
      ...describeRelative(dropped),
      rerollSeconds: Math.max(0, (dropped.rerollAtMs - v.time) / 1000),
    } : null,
    frenzy: frenzyMsLeft > 0,
    frenzySecondsLeft: frenzyMsLeft / 1000,
    points: v.scores.find(row => row[0] === v.id)?.[6] ?? 0,
  };
}

export function deliveryOf(v: WorldView) {
  if (v.match.mode !== 'ctf' || v.deliveryIndex === undefined) return undefined;
  return getMap(v.match.map).deliveries[v.deliveryIndex];
}

function describeDelivery(v: WorldView) {
  const spot = deliveryOf(v);
  return spot ? { ...spot, floor: floorAt(getMap(v.match.map).floors, spot.y)?.name ?? null } : null;
}

export function flagStates(v: WorldView): FlagState[] {
  return v.flags.map(row => row[0] === 0 ? { kind: 'home' }
    : row[0] === 1 ? { kind: 'carried', carrier: row[1] }
    : { kind: 'dropped', x: row[2], y: row[3], z: row[4], returnAtTick: row[5] / TICK_MS });
}

export function bombState(v: WorldView): BombState | undefined {
  const [state, actor, x, y, z, explodeAt, defuseDoneAt, variant, , plantDoneAt, , , siteIndex = 0] = v.bomb;
  if (!v.bomb.length || v.match.mode !== 'defuse') return undefined;
  if (state === 1) return { kind: 'carried', carrier: actor };
  if (state === 2) return { kind: 'planting', carrier: actor, doneAtTick: plantDoneAt / TICK_MS };
  if (state === 3) return { kind: 'dropped', x, y, z, returnAtTick: explodeAt / TICK_MS };
  if (state === 4) return { kind: 'planted', siteLabel: BOMB_SITE_LABELS[siteIndex] ?? 'A', x, y, z, explodeAtTick: explodeAt / TICK_MS,
    variant, defuse: actor < 0 ? null : { by: actor, doneAtTick: defuseDoneAt / TICK_MS } };
  return { kind: 'home' };
}
export function bombProp(v: WorldView, bomb = bombState(v)) {
  if (!bomb) return null;
  const [, , x, y, z] = v.bomb;
  return bombStandBox(bomb.kind, { x, y, z });
}

const bombBases = new WeakMap<MapDef, ReturnType<typeof defuseBases>>();

export function bombPlaces(v: WorldView, world: CollisionWorld) {
  const map = world.map;
  let bases = bombBases.get(map);
  if (!bases) {
    // The desk or crate can sit over a base, whose height must stay fixed.
    const terrain = new CollisionWorld(map);
    bases = defuseBases(map, (x, z) => Math.max(0, terrain.groundBelow(x, map.dropHeight, z, PLAYER_RADIUS)));
    bombBases.set(map, bases);
  }
  return resolveBombPlaces(map, bases, v.bomb[8]);
}
/** The colleagues of a running hora de almoçar round; undefined in other modes and on the podium, where no round runs. */
export function lunchColleagues(v: WorldView): Colleague[] | undefined {
  if (v.match.mode !== 'almoco' || v.match.phase === 'podium' || v.lunch.length < 2) return undefined;
  return v.colleagues.map(colleagueFromRow);
}

const LUNCH_RULES = {
  attacker: `Take every colleague to lunch before secondsLeft runs out. Stand within ${LUNCH_USE_RADIUS_UNITS} units of a waiting colleague and call use: it follows your path, escalators included. Walk to the restaurant marked target: true (named in restaurants); a following colleague sits only when within ${LUNCH_SEAT_RADIUS_UNITS} units of that one on its floor, any other restaurant does not count. The target changes every round. A round with rush: true is a rush hour and lasts half as long (the food court fills up twice as fast). All seated wins the round. If you die, the colleagues you led stop and wait where they are.`,
  defender: 'Keep the colleagues from lunch until secondsLeft reaches 0: the food court fills up and your team wins the round (a round with rush: true is a rush hour and lasts half as long). Kill whoever leads colleagues; they stop where their leader dies and must be called again.',
} as const;

/** The named floor the player stands on, null on a map with a single level and while skydiving. */
function floorOf(v: WorldView, s: PlayerState): { index: number; name: string; y: number } | null {
  if (s.dropping) return null;
  const map = getMap(v.match.map);
  const floor = floorAt(map.floors, s.y);
  return floor && { ...floor, y: map.floors[floor.index].y };
}

const LIFT_RULES =
  'One cab per shaft that everybody shares, with no buttons: it keeps going up and down and stops about 1.5 seconds at every floor. Wait at your floor\'s doorway: it is shut except while the cab waits there, so nobody steps into an empty shaft. When the cab arrives walk in, and step out through a doorway while it waits at that floor (jumping is off inside). secondsToTop is an average that counts the wait for the cab. The ground floor doorway faces the atrium; the others open onto their floor across the edge. move_to (give y for the floor) and hunt ride it for you; a move_to target inside the shaft comes back moved to the doorway, with a note.';

/** Loot bags on the floor you stand on, within LOOT_LIST_RANGE_UNITS, nearest first. Empty without a player. */
function describeLoot(v: WorldView, describeRelative: Relative): object[] {
  const s = v.self;
  if (!s) return [];
  const floors = getMap(v.match.map).floors;
  const here = floorAt(floors, s.y)?.index;
  return v.loot
    .filter((bag) => floorAt(floors, bag.y)?.index === here && lootDistance(s, bag) <= LOOT_LIST_RANGE_UNITS)
    .map((bag) => ({
      id: bag.id,
      weapon: weaponDef(bag.w).name,
      reachable: inLootReach(s, bag),
      floor: floorAt(floors, bag.y)?.name ?? null,
      ...describeRelative(bag),
    }))
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
}

function describeLifts(v: WorldView, describeRelative: Relative): object[] {
  const map = getMap(v.match.map);
  const s = v.self;
  return map.lifts
    .map((lift) => {
      const centre = { x: (lift.minX + lift.maxX) / 2, z: (lift.minZ + lift.maxZ) / 2 };
      const floors = lift.stops.map((y) => ({ y, name: map.floors.find((f) => f.y === y)?.name ?? null }));
      const riding = !!s && !!liftAt([lift], s.x, s.y, s.z);
      return {
        pos: [centre.x, centre.z],
        ...describeRelative(centre),
        floors,
        riding,
        secondsToTop: riding && s ? Math.round(liftRideSeconds(lift, s.y, lift.stops[lift.stops.length - 1]) * 10) / 10 : null,
        rules: LIFT_RULES,
      };
    })
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
}

function describeSupplies(v: WorldView, describeRelative: Relative): object[] {
  const map = getMap(v.match.map);
  const s = v.self;
  return map.supplies
    .map((stand, i) => {
      const readyAt = v.supplies[i] ?? 0;
      const kind = supplyKindAt(v.time, i);
      return {
        pos: [stand.x, stand.y, stand.z],
        floor: floorAt(map.floors, stand.y)?.name ?? null,
        ...describeRelative(stand),
        ready: readyAt === 0,
        secondsLeft: readyAt === 0 ? 0 : Math.max(0, Math.round((readyAt - v.time) / 100) / 10),
        inReach: !!s && inSupplyReach(s, stand),
        blackFriday: kind === 'blackFriday',
        youNeedIt: !!s && needsSupply(s, kind),
        about: `Walk onto it to restock health, armour and ammunition (only when you need it). A black and gold Black Friday box (blackFriday true) raises health and armour to ${SUPPLY_KINDS.blackFriday.health} and ${SUPPLY_KINDS.blackFriday.armor}, the usual one to ${SUPPLY_KINDS.standard.health} and ${SUPPLY_KINDS.standard.armor} (this one is the ${kind === 'blackFriday' ? 'Black Friday' : 'usual'} box); it refills ${SUPPLY_COOLDOWN_SECONDS} s after someone takes it.`,
      };
    })
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
}

function describeLunch(v: WorldView, describeRelative: Relative): object | null {
  const colleagues = lunchColleagues(v);
  if (!colleagues) return null;
  const [attackers, endsAt, targetIndex = 0, rushBit = 0] = v.lunch;
  const s = v.self;
  const role = v.roster.find((r) => r[0] === v.id)?.[3] === attackers ? 'attacker' : 'defender';
  const name = (id: number) => v.roster.find((r) => r[0] === id)?.[1] ?? String(id);
  return {
    role,
    attackersTeam: attackers,
    rules: LUNCH_RULES[role],
    secondsLeft: Math.max(0, (endsAt - v.time) / 1000),
    rush: rushBit === 1,
    seated: colleagues.filter((c) => c.kind === 'seated').length,
    total: colleagues.length,
    colleagues: colleagues.map((c, i) => ({
      name: LUNCH_COLLEAGUES[i] ?? 'Colega',
      state: c.kind,
      leaderId: c.kind === 'following' ? c.leader : null,
      leaderName: c.kind === 'following' ? name(c.leader) : null,
      pos: [c.x, c.y, c.z],
      ...describeRelative(c),
      inUseReach: c.kind === 'waiting' && !!s && Math.hypot(c.x - s.x, c.y - s.y, c.z - s.z) <= LUNCH_USE_RADIUS_UNITS,
    })),
    restaurants: getMap(v.match.map).restaurants
      .map((r, i) => ({ name: r.name, target: i === targetIndex, pos: [r.x, r.y, r.z], ...describeRelative(r) }))
      .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0)),
  };
}

function describeBomb(v: WorldView, world?: CollisionWorld): object | null {
  const bomb = bombState(v);
  if (!bomb) return null;
  const [, actor, x, y, z, explodeAt, defuseDoneAt, , attackers, plantDoneAt, blackFridayBit, plantBy = 0] = v.bomb;
  const blackFriday = blackFridayBit === 1;
  const prop = bombProp(v, bomb);
  const dimensions = prop && BOMB_STAND_SIZE[prop.stand];
  const name = (id: number) => v.roster.find(r => r[0] === id)?.[1] ?? String(id);
  const carrier = bomb.kind === 'carried' || bomb.kind === 'planting';
  const defuser = bomb.kind === 'planted' && actor >= 0;
  const team = v.roster.find(r => r[0] === v.id)?.[3];
  const places = world ? bombPlaces(v, world) : null;
  const floors = getMap(v.match.map).floors;
  const describeBase = (point: BombPoint) => ({
    pos: [point.x, point.y, point.z], floor: floorAt(floors, point.y)?.name ?? null, ...relative(v.self)(point),
  });
  const progress = (end: number, duration: number) => Math.max(0, Math.min(1, 1 - (end - v.time) / duration));
  return { state: bomb.kind, carrierId: carrier ? actor : null, carrierName: carrier ? name(actor) : null,
    defuserId: defuser ? actor : null, defuserName: defuser ? name(actor) : null,
    pos: [x, y, z], ...relative(v.self)({ x, z }),
    home: places ? describeBase(places.home) : null,
    sites: places?.sites.map(site => ({ ...site, ...describeBase(site) })) ?? [],
    siteLabel: bomb.kind === 'planted' ? bomb.siteLabel : null,
    heightToleranceUnits: BOMB_SITE_HEIGHT_UNITS,
    attackersTeam: attackers, role: team === attackers ? 'attacker' : team === 1 - attackers ? 'defender' : 'spectator',
    blackFriday, fuseSeconds: Math.round(fuseMs(blackFriday) / 1000),
    stand: prop && dimensions ? {
      kind: prop.stand, solid: true, size: [dimensions.size, dimensions.height, dimensions.size],
      about: prop.stand === 'desk'
        ? 'Solid cover that blocks movement, bullets and sight. Walk around it and hold USE to defuse from any side or corner.'
        : 'Solid cover that blocks movement, bullets and sight. Walk around it and touch any side or corner to take the laptop.',
    } : null,
    secondsToPlant: bomb.kind !== 'planted' && plantBy > 0 ? Math.max(0, (plantBy - v.time) / 1000) : null,
    secondsToExplosion: bomb.kind === 'planted' ? Math.max(0, (explodeAt - v.time) / 1000) : null,
    plantProgress: bomb.kind === 'planting' ? progress(plantDoneAt, PLANT_MS) : 0,
    defuseProgress: defuser ? progress(defuseDoneAt, DEFUSE_MS) : 0 };
}
