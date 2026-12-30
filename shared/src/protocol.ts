import type { EliminationSnapshot } from './elimination.ts';
import type { CarrapetaEvent, CarrapetaPosition, FrenzyEvent } from './carrapeta.ts';
import type { ExpressEvent, FlagEvent } from './ctf.ts';
import type { BombEvent } from './defuse.ts';
import type { EruptionEvent } from './eruption.ts';
import type { AntidoteEvent } from './antidote.ts';
import type { InfectionEvent } from './infection.ts';
import type { AlarmEvent, ZombieSnapshot } from './zombie.ts';
import type { ZombieTalkRow } from './zombie-talk.ts';
import type { BaseEvent, BaseHarmEvent, BaseHarmCause, BaseHazardEvent, BaseRewardEvent, BaseSnapshot, LiftOrder } from './base/events.ts';
import type { EscapeEvent, EscapeRows } from './base/escape-wire.ts';
import type { HazardRows } from './base/hazard-wire.ts';
import type { RewardRows } from './base/rewards-wire.ts';
import type { LunchEvent } from './lunch.ts';
import { isBuyableWeapon, isBuyItem, type BuyItem, type BuyRefusal } from './economy.ts';
import { BTN_MASK, CHAT_MAX_LEN, CMDS_PER_PACKET_MAX, NAME_MAX_LEN, PLAYER_COLORS, RESPAWN_OBJECTIVE_TICKS, RESPAWN_TICKS } from './constants.ts';
import { radioLine } from './radio.ts';
import { isOutfitId, NO_OUTFIT, type OutfitId } from './outfit.ts';
import type { Cmd, PlayerState } from './sim.ts';
import { STANCE, type Stance } from './stance.ts';
import { PRIMARY_CHOICES, type WeaponId } from './weapons.ts';

export const MAX_MESSAGE_BYTES = 4096;

// ------------------------------------------------------------ client -> server

export type ClientMsg =
  | { t: 'spray' }
  | { t: 'ready' }
  // At the controls without moving, e.g. an agent's wait: counts as activity for the idle kick.
  | { t: 'active' }
  /** The outfit the player wears over the soldier, an index in `OUTFITS`. Absent is NO_OUTFIT. Additive: an older server ignores it. */
  | { t: 'hello'; v: number; name: string; color: number; primary: WeaponId; code: string; token: string; spectate?: boolean; outfit?: OutfitId }
  | { t: 'watch'; team: 0 | 1 }
  | { t: 'in'; c: Cmd[] }
  | { t: 'loadout'; primary: WeaponId }
  | { t: 'buy'; weapon: WeaponId; gold?: boolean }
  /** A non-weapon offer (armour). Additive: an older server drops the message, because it has no `weapon`. */
  | { t: 'buy'; item: BuyItem }
  | { t: 'ping'; c: number }
  | { t: 'chat'; text: string }
  | { t: 'radio'; line: number }
  | { t: 'team'; team: number }
  | { t: 'vote'; option: number }
  /** A cab order in zombie process's base: up or down one stop from inside the cab, or a call to the caller's stop. */
  | { t: 'lift'; order: LiftOrder };

const isInt = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isPrimary = (v: unknown): v is WeaponId => typeof v === 'number' && (PRIMARY_CHOICES as readonly number[]).includes(v);

/**
 * Strict parser for everything a browser can send. Anything unexpected returns
 * null and the server drops (and eventually disconnects) the sender.
 */
export function parseClientMessage(raw: string): ClientMsg | null {
  if (raw.length > MAX_MESSAGE_BYTES) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null || Array.isArray(m)) return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'in': {
      const c = o.c;
      if (!Array.isArray(c) || c.length < 1 || c.length > CMDS_PER_PACKET_MAX) return null;
      const cmds: Cmd[] = [];
      for (const e of c) {
        if (!Array.isArray(e) || e.length !== 6) return null;
        const [seq, buttons, yaw, pitch, weapon, interp] = e;
        if (!isInt(seq, 0, 2 ** 31) || !isInt(buttons, 0, BTN_MASK) || !isNum(yaw, -10, 10) || !isNum(pitch, -2, 2)) return null;
        if (!isInt(weapon, 0, 4) || !isNum(interp, 0, 1e13)) return null;
        cmds.push({ seq, buttons, yaw, pitch, weapon, interp });
      }
      return { t: 'in', c: cmds };
    }
    case 'spray':
      return Object.keys(o).length === 1 ? { t: 'spray' } : null;
    case 'ready':
      return Object.keys(o).length === 1 ? { t: 'ready' } : null;
    case 'active':
      return Object.keys(o).length === 1 ? { t: 'active' } : null;
    case 'ping':
      return isNum(o.c, 0, 1e13) ? { t: 'ping', c: o.c } : null;
    case 'hello': {
      if (!isInt(o.v, 0, 1000) || !isStr(o.name, 64) || !isInt(o.color, 0, PLAYER_COLORS.length - 1)) return null;
      if (!isPrimary(o.primary)) return null;
      const code = o.code === undefined ? '' : o.code;
      if (!isStr(code, 64)) return null;
      const token = o.token === undefined ? '' : o.token;
      if (!isStr(token, 64) || !/^[0-9a-f]*$/.test(token)) return null;
      if (o.spectate !== undefined && typeof o.spectate !== 'boolean') return null;
      const outfit = o.outfit === undefined ? NO_OUTFIT : o.outfit;
      if (!isOutfitId(outfit)) return null;
      return { t: 'hello', v: o.v, name: o.name, color: o.color, primary: o.primary, code, token, spectate: o.spectate ?? false, outfit };
    }
    case 'loadout':
      return isPrimary(o.primary) ? { t: 'loadout', primary: o.primary } : null;
    case 'buy':
      if (o.item !== undefined) return isBuyItem(o.item) && o.weapon === undefined && o.gold === undefined ? { t: 'buy', item: o.item } : null;
      if (!isBuyableWeapon(o.weapon) || (o.gold !== undefined && typeof o.gold !== 'boolean')) return null;
      return { t: 'buy', weapon: o.weapon, ...(o.gold === undefined ? {} : { gold: o.gold }) };
    case 'chat':
      return isStr(o.text, 400) && o.text.length > 0 ? { t: 'chat', text: o.text } : null;
    case 'radio':
      return typeof o.line === 'number' && radioLine(o.line) ? { t: 'radio', line: o.line } : null;
    case 'watch':
      return o.team === 0 || o.team === 1 ? { t: 'watch', team: o.team } : null;
    case 'team':
      return isInt(o.team, 0, 1) ? { t: 'team', team: o.team } : null;
    case 'lift':
      return (o.order === 'up' || o.order === 'down' || o.order === 'call') && Object.keys(o).length === 2 ? { t: 'lift', order: o.order } : null;
    case 'vote':
      return isInt(o.option, 0, 7) ? { t: 'vote', option: o.option } : null;
    default:
      return null;
  }
}

function cleanText(raw: string, max: number, allow: RegExp): string {
  return raw
    .normalize('NFKC')
    .replace(/[\p{C}\p{M}\p{Zl}\p{Zp}]/gu, '')
    .replace(allow, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/** Allow-list: letters, numbers, spaces and a little punctuation. No control, bidi or combining chars. */
export function sanitizeName(raw: string): string {
  return cleanText(raw, NAME_MAX_LEN, /[^\p{L}\p{N} _\-.!?#*+]/gu);
}

export function sanitizeChat(raw: string): string {
  return cleanText(raw, CHAT_MAX_LEN, /[^\p{L}\p{N}\p{P}\p{S} ]/gu);
}

export function encodeCmd(c: Cmd): number[] {
  return [c.seq, c.buttons, round(c.yaw, 1e4), round(c.pitch, 1e4), c.weapon, Math.round(c.interp)];
}

// ------------------------------------------------------------ server -> client

export type MatchPhase = 'warmup' | 'live' | 'podium';
export type GameMode = 'ffa' | 'tdm' | 'ctf' | 'defuse' | 'almoco' | 'carrapeta' | 'lms' | 'gincana' | 'zumbi';
export const GAME_MODES: readonly GameMode[] = ['tdm', 'ffa', 'ctf', 'defuse', 'almoco', 'carrapeta', 'lms', 'gincana', 'zumbi'];

export const MODE_LABEL: Record<GameMode, string> = {
  ffa: 'todos contra todos',
  tdm: 'team deathmatch',
  ctf: 'Eu Entrego',
  defuse: 'debug defusion',
  almoco: 'hora de almoçar',
  carrapeta: 'Carrapeta Dourada',
  lms: 'Último homem a sair do escritório',
  gincana: 'Gincana da Calindra',
  zumbi: 'zombie process',
};

/**
 * Whether a fallen player's gun lies on the floor (shared/src/loot.ts `lootRule`): `round` in the elimination modes, while a
 * round plays; `timed` in the ZupoCoin modes, while the buy menu runs. Each bag goes after a lifetime, or when its round ends;
 * `off` where a death leaves nothing. Every economy mode is `timed` (pinned by a test).
 * `airdrops`: supply crates fall in this mode (an economy mode has them only while its buy menu is switched off).
 */
export const MODE_RULES = {
  lms: { label: MODE_LABEL.lms, teams: false, killScore: false, objective: false, economy: false, airdrops: true, loot: 'round' },
  gincana: { label: MODE_LABEL.gincana, teams: true, killScore: false, objective: false, economy: false, airdrops: true, loot: 'round' },
  zumbi: { label: MODE_LABEL.zumbi, teams: true, killScore: false, objective: false, economy: false, airdrops: false, loot: 'off' },
  ffa: { label: MODE_LABEL.ffa, teams: false, killScore: false, objective: false, economy: false, airdrops: true, loot: 'off' },
  tdm: { label: MODE_LABEL.tdm, teams: true, killScore: true, objective: false, economy: false, airdrops: true, loot: 'off' },
  ctf: { label: MODE_LABEL.ctf, teams: true, killScore: false, objective: true, economy: true, airdrops: true, loot: 'timed' },
  defuse: { label: MODE_LABEL.defuse, teams: true, killScore: false, objective: true, economy: true, airdrops: true, loot: 'timed' },
  carrapeta: { label: MODE_LABEL.carrapeta, teams: false, killScore: false, objective: true, economy: false, airdrops: true, loot: 'off' },
  almoco: { label: MODE_LABEL.almoco, teams: true, killScore: false, objective: true, economy: true, airdrops: true, loot: 'timed' },
} as const;
/**
 * The modes played in rounds where a death is for good: LMS, Gincana and zombie process, whose zombies are the exception
 * and come back inside the round. They share the round state (`el`), the pause, the entry window and the round limit.
 */
export function isEliminationMode(mode: GameMode): boolean { return mode === 'lms' || mode === 'gincana' || mode === 'zumbi'; }
export function hasPlayerPoints(mode: GameMode): boolean { return mode === 'carrapeta' || mode === 'lms'; }
export function isTeamMode(mode: GameMode): boolean { return MODE_RULES[mode].teams; }
/** The ZupoCoin buy menu runs in the modes flagged here. The server can still switch it off (ZPC_ENABLED). */
export function hasEconomy(mode: GameMode): boolean { return MODE_RULES[mode].economy; }
/** Ticks a death costs: the objective modes wait longer, and an operator can tune that wait (`RESPAWN_OBJECTIVE_SECONDS`). */
export function respawnTicksOf(mode: GameMode, objectiveTicks: number = RESPAWN_OBJECTIVE_TICKS): number { return MODE_RULES[mode].objective ? objectiveTicks : RESPAWN_TICKS; }

export interface ResultRow {
  id: number;
  name: string;
  color: number;
  kills: number;
  /** Carrapeta points or LMS round wins. */
  points?: number;
  deaths: number;
  hs: number;
  best: number; // best streak
  team: number; // -1 in free-for-all
  bot: number; // 1 for server bots
  /** What the player wore, so a podium still shows it after the player left. Absent on older servers: NO_OUTFIT. */
  outfit?: OutfitId;
}

export interface MatchInfo {
  phase: MatchPhase;
  mode: GameMode;
  map: number;
  endsAt: number; // server time ms
  teams: number[]; // team scores, team 0 first (TDM kills, CTF captures or debug defusion rounds)
  limit: number; // TDM kill, CTF capture or defusion round limit, 0 = timer only
  results?: ResultRow[];
  winner?: number; // winning team, or winning player ID in an individual points mode; -1 for a draw
  next?: { map: number; mode: GameMode }; // podium: upcoming match if nobody votes
  vote?: VoteInfo; // podium: map vote for the next match
  respawnMs?: number; // what a death costs in this mode on this server (older servers omit it)
  deathBannerMs?: number; // how long the "eliminado" banner stays up after a death, from DEATH_BANNER_SECONDS (older servers omit it)
  friendlyFire?: boolean; // true when bullets hurt teammates in this match: a team mode on a server with FRIENDLY_FIRE on (older servers omit it)
  /** WEAPON_JAM: guns can jam in this match. The client's prediction runs the same rule (`SimRules`). */
  weaponJam: boolean;
  /** SHIELD_ENABLED: false when the operator took the tactical shield out of the buy menu and the airdrops (absent on older servers: on). */
  shield?: boolean;
  /** The server's weather seed (`weatherAt`): every client and bot reads the same climate from it. Absent on older servers: 0, the fixed table. */
  weatherSeed?: number;
  /** The id (`REALMS`, or `FACTIONS` in zombie process) each team plays as in this match, team 0 first. Fixed for the match. Absent on older servers: the legacy names (`LEGACY_TEAMS`). */
  realms?: [number, number];
  economy?: { buyWindowMs: number; balanceStepMs: number }; // present when the buy menu runs in this match: buyWindowMs is the time after a spawn to buy, balanceStepMs the window the spendable balance holds one quote factor for
}

export interface VoteOption {
  map: number;
  mode: GameMode;
}

export interface VoteInfo {
  options: VoteOption[];
  counts: number[];
}

export type GameEvent =
  | { k: 'spray'; id: number; p: number[]; n: number[]; r: number; left: number; rb?: 1 }
  | { k: 'lead'; what: 'takes' | 'continues'; leader: number; score: number }
  | FlagEvent
  | { k: 'delivery'; index: number }
  | ExpressEvent
  | EruptionEvent
  | BombEvent
  | LunchEvent
  | CarrapetaEvent
  | FrenzyEvent
  | AlarmEvent
  | InfectionEvent
  | AntidoteEvent
  | { k: 'blast'; by: number; w: WeaponId; at: CarrapetaPosition }
  | { k: 'shot'; id: number; w: number; o: number[]; e: number[]; h: number }
  | { k: 'hit'; by: number; to: number; dmg: number; zone: number; hp: number; from: number[] }
  | { k: 'kill'; by: number; to: number; w: number; hs: number; streak: number; wait?: number; fb?: 1; ns?: 1; lava?: 1; env?: BaseHarmCause } // wait: the victim's respawn delay in ms, only when it is longer than the mode's usual one. fb: 1 on the round's first blood (first-blood.ts). ns: 1 when a sniper rifle killed an enemy without its scope up. lava: 1 when lava burned the victim (no killer; by is the victim). env: what else of the map killed the victim, in the same way
  | { k: 'drop'; id: number; x: number; z: number; w: number }
  | { k: 'loot'; id: number; drop: number; w: number }
  /** A player restocked at the supply stand with this index in `MapDef.supplies`. bf: 1 when it was the Black Friday box (black and gold, 200 health and 200 armour). */
  | { k: 'supply'; id: number; at: number; bf?: 1 }
  /** Sent to the taker only: a loot bag was taken in LMS or Gincana. swap 1 when the taker swapped primaries (w is the new gun), else 0 (w is the gun or the pistol the rounds came from). */
  | { k: 'take'; id: number; bag: number; w: WeaponId; swap: 0 | 1 }
  /** Sent to its owner only: the wallet balance in ZPC after a change. */
  | { k: 'wallet'; zpc: number }
  /** Sent to its owner on spawn: the buy deadline in server milliseconds. */
  | { k: 'buyopen'; until: number }
  /** Sent to the buyer only: ok 1 when the weapon was bought, else 0 and the reason the server refused. */
  | { k: 'buy'; w: WeaponId; ok: 1; g?: 1 }
  | { k: 'buy'; w: WeaponId; ok: 0; why?: BuyRefusal }
  /** The answer to an item purchase (armour), in the same shape: `item` stands where `w` does. */
  | { k: 'buy'; item: BuyItem; ok: 1 }
  | { k: 'buy'; item: BuyItem; ok: 0; why?: BuyRefusal }
  /** The gun of player `id` jammed (on 1) or its last rap cleared the jam (on 0). Broadcast to everyone, so the client can play it and show a notice. */
  | { k: 'jam'; id: number; on: 0 | 1 }
  /** Shot `by` was stopped by the shield of `id` (one event per shot and holder, not per ray). Broadcast to everyone, so the client can play the clang. */
  | { k: 'block'; id: number; by: number; w: WeaponId }
  | { k: 'join'; id: number }
  | { k: 'leave'; id: number }
  | { k: 'team'; id: number; team: number; auto: number }
  | BaseEvent
  | EscapeEvent
  | BaseHarmEvent
  | BaseHazardEvent
  | BaseRewardEvent;

export type SpectatorInfo =
  | { kind: 'choosing'; pickEndsAt: number }
  | { kind: 'watching'; team: number };

/** Carrapeta objective on the wire, with deadlines on the snapshot's server clock. */
export type CarrapetaSnapshot = (
  | { kind: 'none' }
  | { kind: 'held'; holder: number; sinceMs: number }
  | ({ kind: 'dropped'; rerollAtMs: number } & CarrapetaPosition)
) & { frenzyUntilMs: number };

export type ServerMsg =
  | { t: 'spectate'; state: SpectatorInfo }
  // idleKickMs: how long a player in play may send no input before being kicked, null when the server never kicks idle players.
  // idleKickWarmupMs: the same during the warmup, which allows longer.
  // weatherVolumeMax: the operator's WEATHER_VOLUME_MAX (percent of the old full weather level). Optional and additive: a server
  // that predates it sends none, and the client then uses the default.
  | { t: 'welcome'; id: number; time: number; roster: RosterEntry[]; spectators: SpectatorEntry[]; match: MatchInfo; maxPlayers: number; token: string; spectator: SpectatorInfo | null; ready: Readiness; idleKickMs: number | null; idleKickWarmupMs: number | null; weatherVolumeMax?: number }
  | { t: 'reject'; reason: string; code?: string }
  | { t: 'votes'; counts: number[] }
  // fl rows: [state, carrierId, x, y, z, returnAtMs]; x,y,z = current world position, carrier position when carried.
  // bm (debug defusion only, [] otherwise): [state, actorId, x, y, z, explodeAtMs (handOverAtMs while dropped), defuseDoneAtMs, variant, attackers, plantDoneAtMs, blackFriday (0|1), plantByMs, siteIndex (planted only, 0=A, 1=B)].
  // plantByMs: server ms when the attackers lose the laptop to the other team, 0 once planted or when the limit is off.
  // state: 0 home, 1 carried, 2 planting, 3 dropped, 4 planted. actorId is the carrier (carried, planting) or the defuser (planted), -1 if none.
  // x,y,z follow the carrier while carried or planting. Deadlines are server ms, 0 when not running.
  // lu (hora de almoçar only, [] otherwise): [attackers, roundEndsAtMs]; lc: one colleagueRow per colleague.
  // dl indexes the current Eu Entrego destination in MapDef.deliveries.
  // ps rows: [id, x, y, z, yaw, pitch, flags (RF_*), weapon, lean]. lean (-1 left .. 1 right, 0.01 steps) is absent on older rows, read it with leanOfRow.
  // The stance is in the flags: RF_PRONE, else RF_DUCK (crouch), else standing; read it with stanceFromFlags. RF_SPRINT and RF_SLIDE mark the run and the slide, RF_AIM the held aim (RF_ZOOM is the AWP scope).
  // su: one entry per supply stand of the map, 0 while it is full or the server ms when it fills again.
  // lb: the loot bags on the floor (LMS and Gincana, [] otherwise), one lootRow per bag: [id, x, y, z, w]; decode with lootFromRow. Additive: older clients ignore it.
  // zu (zombie process, only while a round plays): the phase, its deadline and the reboot under way. Additive.
  // inf (zombie process, own player only, absent at zero): [percent, untilMs], untilMs being the end of the cough, or the
  // rise once fallen, and 0 while the meter fills. The stage itself is in `me` (coughing, fallen). Additive.
  // an (zombie process): one entry per antidote cabinet of the map, 0 while it holds a dose or the server ms it holds the next. Additive.
  // ex is the Entrega Expressa deadline in server ms, or 0 while off.
  // dk (base, the support desk on the two-way radio, absent while the line is free): [seq, script, line, untilMs]. The script is
  // an index in `DESK_SCRIPTS`, the line the one on the air, untilMs its server end. The same for everybody. Additive.
  // rf (base, own player only, absent at zero): the radio interference, a whole percent. Additive.
  // tr (living humans within reach of a console, while a turret is on): the zombies the console radar may show, [x, z] each. Absent otherwise. Additive.
  | { t: 'snap'; time: number; ack: number; me: number[] | null; ps: number[][]; ad: number[][]; fl: number[][]; bm: number[]; lu: number[]; lc: number[][]; su: number[]; lb: number[][]; ca?: CarrapetaSnapshot; ex?: number; er?: [flood: 0 | 1, until: number]; dl?: number; el?: EliminationSnapshot; zu?: ZombieSnapshot; zt?: ZombieTalkRow; inf?: [percent: number, until: number]; an?: number[]; ba?: BaseSnapshot; bc?: number[]; es?: EscapeRows; hz?: HazardRows; rw?: RewardRows; dk?: [seq: number, script: number, line: number, untilMs: number]; rf?: number; tr?: [x: number, z: number][] }
  | { t: 'ev'; e: GameEvent[] }
  | { t: 'roster'; roster: RosterEntry[] }
  // The spectators the Tab board lists. Sent with the welcome and after every change: a join, a leave, a side picked or moved by the match.
  | { t: 'spectators'; spectators: SpectatorEntry[] }
  // Score rows end in points for Carrapeta and LMS.
  | { t: 'score'; s: number[][]; ts: number[] }
  | { t: 'match'; match: MatchInfo }
  | { t: 'pong'; c: number; s: number }
  | { t: 'chat'; id: number; text: string }
  | { t: 'radio'; id: number; line: number }
  // The next match asks everybody to confirm "pronto" again, with a fresh kick deadline.
  | { t: 'readiness'; ready: Readiness };

/** A pending player waits on the "pronto" screen, out of the world. kickAt: server ms of the kick, null when the server does not kick. */
export type Readiness = { kind: 'confirmed' } | { kind: 'pending'; kickAt: number | null };

/** Why the server removed a player (never confirmed "pronto", or stood idle). Sent as the close reason with KICK_CLOSE_CODE. */
export type KickReason = 'afk' | 'podium' | 'idle';
export const KICK_CLOSE_CODE = 4004;

/** The optional last item is the player's outfit (absent on older servers: NO_OUTFIT). */
/** `wave`: a temporary zombie of a Tsunami de Zumbis, which no board, count or result lists. */
export type RosterEntry = [id: number, name: string, color: number, team: number, bot: number, outfit?: OutfitId, wave?: 1];

/** A spectator on the Tab board: id, name and the side it watches (0 or 1). -1 while it still picks one, or watches free-for-all. Spectators have no token, so none is listed. */
export type SpectatorEntry = [id: number, name: string, watching: number];

export const round = (v: number, k: number): number => Math.round(v * k) / k;

// flags for the local player's packed state
const F_GROUND = 1;
const F_DUCK = 2;
const F_JUMP = 4;
const F_DROP = 8;
const F_ATK = 16;
const F_ATK2 = 32;
const F_PRONE = 64;
const F_SPRINT = 128;
const F_WINDED = 256;
const F_DUCKHELD = 512;
const F_AIM = 1024;
const F_HALVED_AMMO = 2048;
const F_INFINITE_MGL = 4096;
const F_CARRYING = 8192;
const F_COUGHING = 16384;
const F_FALLEN = 32768;
const F_ROOTED = 65536;

export function packState(s: PlayerState): number[] {
  const flags =
    (s.onGround ? F_GROUND : 0) |
    (s.stance === STANCE.CROUCH ? F_DUCK : 0) |
    (s.stance === STANCE.PRONE ? F_PRONE : 0) |
    (s.sprinting ? F_SPRINT : 0) |
    (s.winded ? F_WINDED : 0) |
    (s.duckHeld ? F_DUCKHELD : 0) |
    (s.jumpHeld ? F_JUMP : 0) |
    (s.dropping ? F_DROP : 0) |
    (s.attackHeld ? F_ATK : 0) |
    (s.attack2Held ? F_ATK2 : 0) |
    (s.aiming ? F_AIM : 0) |
    (s.halvedAmmo ? F_HALVED_AMMO : 0) |
    (s.infiniteMgl ? F_INFINITE_MGL : 0) |
    (s.carrying ? F_CARRYING : 0) |
    (s.coughing ? F_COUGHING : 0) |
    (s.fallen ? F_FALLEN : 0) |
    (s.rooted ? F_ROOTED : 0);
  return [
    round(s.x, 1e3),
    round(s.y, 1e3),
    round(s.z, 1e3),
    round(s.vx, 1e3),
    round(s.vy, 1e3),
    round(s.vz, 1e3),
    flags,
    Math.ceil(s.health),
    Math.ceil(s.armor),
    s.weapon,
    s.lastWeapon,
    s.primary,
    s.tick,
    s.nextFire,
    s.reload,
    s.deploy,
    round(s.recoil, 1e4),
    s.lastFire,
    s.zoom,
    s.protect,
    s.resumeZoom,
    s.stamina, // exact: the winded threshold reads it, so a rounded copy would resume on another tick
    s.slide,
    s.lean,
    s.stanceLock,
    s.lift,
    s.jamRapAt,
    s.secondary,
    s.pace, // exact: the client walks at the same speed the server does
    s.mag[s.primary],
    s.reserve[s.primary],
    s.jam[s.primary],
    s.mag[s.secondary],
    s.reserve[s.secondary],
    s.jam[s.secondary],
    s.gold ? 1 : 0,
    s.shieldUp ? 1 : 0,
  ];
}

const PACKED_HEAD_LEN = 29;
/** Head, then mag/reserve/jam for each carried gun in slot order, then the gold and shield pose bits. */
export const PACKED_STATE_LEN = PACKED_HEAD_LEN + 2 * 3 + 2;

export function unpackState(a: number[], s: PlayerState): void {
  s.x = a[0];
  s.y = a[1];
  s.z = a[2];
  s.vx = a[3];
  s.vy = a[4];
  s.vz = a[5];
  const f = a[6];
  s.onGround = (f & F_GROUND) !== 0;
  s.stance = (f & F_PRONE) !== 0 ? STANCE.PRONE : (f & F_DUCK) !== 0 ? STANCE.CROUCH : STANCE.STAND;
  s.sprinting = (f & F_SPRINT) !== 0;
  s.winded = (f & F_WINDED) !== 0;
  s.duckHeld = (f & F_DUCKHELD) !== 0;
  s.jumpHeld = (f & F_JUMP) !== 0;
  s.dropping = (f & F_DROP) !== 0;
  s.attackHeld = (f & F_ATK) !== 0;
  s.attack2Held = (f & F_ATK2) !== 0;
  s.aiming = (f & F_AIM) !== 0;
  s.halvedAmmo = (f & F_HALVED_AMMO) !== 0;
  s.infiniteMgl = (f & F_INFINITE_MGL) !== 0;
  s.carrying = (f & F_CARRYING) !== 0;
  s.coughing = (f & F_COUGHING) !== 0;
  s.rooted = (f & F_ROOTED) !== 0;
  s.fallen = (f & F_FALLEN) !== 0;
  s.health = a[7];
  s.armor = a[8];
  s.weapon = a[9] as WeaponId;
  s.lastWeapon = a[10] as WeaponId;
  s.primary = a[11] as WeaponId;
  s.gold = a[PACKED_STATE_LEN - 2] === 1;
  s.shieldUp = a[PACKED_STATE_LEN - 1] === 1;
  s.tick = a[12];
  s.nextFire = a[13];
  s.reload = a[14];
  s.deploy = a[15];
  s.recoil = a[16];
  s.lastFire = a[17];
  s.zoom = a[18];
  s.protect = a[19];
  s.resumeZoom = a[20];
  s.stamina = a[21];
  s.slide = a[22];
  s.lean = a[23];
  s.stanceLock = a[24];
  s.lift = a[25];
  s.jamRapAt = a[26];
  s.secondary = a[27] as WeaponId;
  s.pace = a[28];
  s.mag.fill(0);
  s.reserve.fill(0);
  s.jam.fill(0);
  s.mag[s.primary] = a[PACKED_HEAD_LEN];
  s.reserve[s.primary] = a[PACKED_HEAD_LEN + 1];
  s.jam[s.primary] = a[PACKED_HEAD_LEN + 2];
  s.mag[s.secondary] = a[PACKED_HEAD_LEN + 3];
  s.reserve[s.secondary] = a[PACKED_HEAD_LEN + 4];
  s.jam[s.secondary] = a[PACKED_HEAD_LEN + 5];
}

// remote player flags
export const RF_DUCK = 1;
export const RF_DROP = 2;
export const RF_ALIVE = 4;
export const RF_PROTECT = 8;
export const RF_GROUND = 16;
export const RF_RELOAD = 32;
export const RF_ZOOM = 64;
export const RF_PRONE = 128;
export const RF_SPRINT = 256;
export const RF_SLIDE = 512;
/** Aim down sights on a weapon with `ads`. RF_ZOOM stays for the AWP scope only. */
export const RF_AIM = 1024;
/** The weapon in hand is the purchased golden primary. */
export const RF_GOLD = 2048;
/** The gun in hand is jammed (WEAPON_JAM): it fires nothing until the owner raps it clear. */
export const RF_JAM = 4096;
/** The player carries the tactical shield in the primary slot, whatever gun is in hand (holdsShield). Additive: an older client ignores it. */
export const RF_SHIELD = 8192;
/** The carrier has raised the shield across their face. */
export const RF_SHIELD_UP = 16384;
/** The player has armour left, so it wears the vest. Only this bit goes out: how much armour is left stays private. */
export const RF_VEST = 32768;
/** Zombie process: the infection is full and the player coughs, about to fall. */
export const RF_COUGH = 65536;
/** Zombie process: the player lies on the floor, eyes closed, about to rise as a zombie. Nobody can hurt them. */
export const RF_FALLEN = 131072;

export function stanceFromFlags(flags: number): Stance {
  if (flags & RF_PRONE) return STANCE.PRONE;
  return flags & RF_DUCK ? STANCE.CROUCH : STANCE.STAND;
}

const ROW_LEAN = 8;
export const LEAN_ROW_PRECISION = 100;

/** The lean of a remote player row; rows without the field lean nowhere. */
export const leanOfRow = (row: readonly number[]): number => row[ROW_LEAN] ?? 0;
