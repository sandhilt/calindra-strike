import { randomBytes } from 'node:crypto';
import { shelterFieldOf } from './shelter-field.ts';
import { WEATHER_VOLUME_MAX_DEFAULT, inTerminalReach, isGamePress, STAND_HEIGHT, type BaseEvent, type LiftOrder } from '@calindra-strike/shared';
import { EscapeDirector, type EscapePlayer } from './escape-director.ts';
import { HazardDirector, type HazardOrder } from './hazard-director.ts';
import { ZombieTalkDirector } from './zombie-talk-director.ts';
import { RadioDeskDirector, type DeskPerson } from './radio-desk-director.ts';
import { DESK_CODE_RED, DESK_HELP, DESK_START, interferencePercent, type DeskAlert, type EscapeState, type HazardRows } from '@calindra-strike/shared';
import { RewardsDirector, type RewardBody, type RewardOrder, type RewardPlayer, type RewardStep } from './rewards-director.ts';
import { CombatLog, ENVIRONMENT_CAUSES, type CombatWho, type HitFacts, type ShotTarget } from './combat-log.ts';
import {
  turretSightShare, createWeatherCycle, roundClimateAt, scheduledClimateOf, weatherMix, type BaseHarmCause, type EscapeStep, type TalkBody,
  LAVA_BATCH_TICKS, burnsInLava, lavaBatchDamage, overLava, overLift,
  ERUPTION_SCORE_SHARES, QUIET, eruptionAtTicks, eruptionFits, eruptionsOwed, floodEndTick, floodReaches, mapErupts, stepEruption, type EruptionState,
  ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_MIN_GAP_SECONDS, ERUPTION_SPREAD_SECONDS, PLANT_TICKS,
  LOOT_BAG_CAP, LOOT_COOLDOWN_TICKS, bagFromPlayer, inLootReach, lootDistance, lootExpired, lootRow, lootRule, takeFromBag, type LootBag, type LootRule,
  BATATA_PER_MATCH, TDM_SCORE_LIMIT_DEFAULT, CARRAPETA_ARMOR, CARRAPETA_HEALTH, CARRAPETA_AIRDROP_CHANCE, CARRAPETA_LOOSE_RESPAWN_EXTRA_TICKS, CARRAPETA_PICKUP_TIMEOUT_SECONDS, DEATH_BANNER_SECONDS, CARRAPETA_REDRAW_WAIT_SECONDS, TICK_RATE, ZONE_BODY, LOOT_BAG_LIFETIME_SECONDS,
  ELIMINATION_PAUSE_MS, ELIMINATION_WIN_ROUNDS, canStartEliminationRound, eliminationOutcome, eliminationRoundEnd, eliminationTimeoutOutcome, hasPlayerPoints, isEliminationMode, lateJoinOpen, leadAnnouncement, outrightLeader,
  type EliminationRound, type EliminationSnapshot, type LeadState,
  eyeHeight, blastDamage, carrapetaEnemies, carrapetaKillPoints, carrapetaPointsPerSecond,
  dropCarrapeta, frenzyAtTicks, halveVitals, holdExpired, setHalvedAmmo, stepCarrapeta, stepFrenzy,
  type CarrapetaState, type CarrapetaSnapshot, type FrenzyState,
  capturePoints, carriesBackpack, expressAtTicks, stepExpress, EXPRESS_PER_MATCH, type ExpressState,
  dropCarried, pickDelivery, stepFlags, ctfBases, type FlagState, type FlagBase, PLAYER_RADIUS, isTeamMode, MODE_RULES, respawnTicksOf,
  BLACK_FRIDAY_WINDOW_TICKS, BOMB_PLANT_TIMEOUT_SECONDS, BOMB_SITE_LABELS, BTN, DEBUG_SCENARIO_COUNT, allBombSites, bombPlaces, bombStandBox, defuseBases, standExit, hullHeight, blackFridayDue, blackFridayMarked, dropBomb, otherVariant, startBlackFriday, stepBomb, type BombState, type BombPlaces, type BombPoint, type BombRound,
  MAX_SPECTATORS, RADIO_COOLDOWN_MS, SPECTATOR_PICK_MS, type SpectatorEntry, type SpectatorInfo,
  SUPPLY_COOLDOWN_TICKS, inSupplyReach, needsSupply, resupply, supplyKindAt,
  AIRDROP_FALL_SPEED, newBotChatMemory, pickBotChat, type BotChatMemory, type BotChatTrigger,
  fillBotChat, isDeathStreakCallout, isKillStreakCallout,
  BOT_RADIO_LOW_HEALTH, pickBotRadio, type BotRadioTrigger, newTalkMemory, recordTalk, type TalkMemory,
  AIRDROP_HALF,
  AIRDROP_PICKUP_RADIUS,
  VOTE_OPTION_COUNT,
  type Cmd,
  CollisionWorld,
  type GameEvent,
  type GameMode,
  type KickReason,
  type Readiness,
  LAGCOMP_MAX_MS,
  MAX_ARMOR,
  MAX_HEALTH,
  type MapDef,
  type MatchInfo,
  type MatchPhase,
  PLAYER_COLORS,
  PRIMARY_CHOICES,
  type PlayerState,
  RF_ALIVE,
  RF_DROP,
  RF_DUCK,
  RF_GROUND,
  RF_PRONE,
  RF_PROTECT,
  RF_RELOAD,
  RF_SLIDE,
  RF_SPRINT,
  RF_AIM,
  RF_GOLD,
  RF_JAM,
  RF_SHIELD,
  RF_SHIELD_UP,
  RF_VEST,
  RF_ZOOM,
  LEAN_ROW_PRECISION,
  STANCE,
  type Stance,
  type ResultRow,
  type RosterEntry,
  NO_OUTFIT,
  botOutfit,
  type OutfitId,
  type SimRules,
  SNAPSHOT_EVERY_TICKS,
  SPRAY_RANGE,
  SPRAYS_PER_SPAWN,
  SPRAY_COOLDOWN_TICKS,
  isRainbowSpray,
  sprayPlacement,
  type ShotInfo,
  type VoteOption,
  TICK_DT,
  TICK_MS,
  snowCoverAt,
  WEAPON,
  type WeaponId,
  ZONE_HEAD,
  ZONE_LEGS,
  holdsShield,
  shieldBlocks,
  shieldCoverage,
  shieldRaised,
  absorbArmor,
  applyCmd,
  jamChange,
  inLiftCab,
  isUntouchable,
  isActiveCommand, waitsOutRound,
  refillReserve,
  clamp,
  createPlayerState,
  getMap,
  getMaps,
  giveWeapon,
  packState,
  pickLegendary,
  pickExtraWeapon,
  rayHitbox,
  round,
  LUNCH_RUSH_CHANCE,
  lunchRoundTicks,
  LUNCH_WIN_ROUNDS,
  colleagueRow,
  modeFitsMap,
  startLunch,
  stepLunch,
  type Colleague,
  type LunchRound,
  spawnState,
  INTERP_DELAY_MS,
  liftClockTick,
  bombSpawnScore,
  spawnScore,
  type Vec3,
  practiceRound,
  weaponDef,
  weaponDamage,
  BUY_ITEMS, botPurchase, canBuy, canBuyItem, type BuyItem, type BuyState, ECONOMY_SPAWN_PRIMARY, effectiveBalance, quoteFactor, storedAfterSpend,
  hasEconomy,
  isFirstBlood,
  killReward,
  roundReward,
  zpcBalanceAfter,
  ZPC_BALANCE_CAP,
  ZPC_BALANCE_STEP_DEFAULT_MS,
  ZPC_BUY_WINDOW_SECONDS,
  ZPC_OBJECTIVE_REWARD,
  ZPC_START_BALANCE,
  realmPairFor, weatherSightUnits,
  ANTIDOTE_COOLDOWN_TICKS, antidoteAt, spawnsOnFoot, takesAntidote, type AntidotePoint,
  becomeZombie, clawInfection, contaminate, hazardShot, type HazardEvent, type HazardTarget, drawFirstIll, drawZombieHorde, firstIllness, HEALTHY, hordeRules, infectionPercent, interruptReboot, riseZombieObjective, startZombieObjective, stepInfection, stepZombieObjective,
  SURVIVOR_TEAM, ZOMBIE_CLAW_DAMAGE, ZOMBIE_FACTIONS, ZOMBIE_HORDE_GAP_TICKS, ZOMBIE_TEAM, zombieCount, zombieOutcome, zombieRoundEnd, RF_COUGH, RF_FALLEN,
  type BarrierBox, type Infection, type ZombieObjective, type ZombieSnapshot,
  armTsunami, NO_TSUNAMI, stepTsunami, tsunamiRules, tsunamiSpan, type Tsunami,
  ZOMBIE_TSUNAMI_CORPSE_MS, ZOMBIE_TSUNAMI_HEALTH, ZOMBIE_TSUNAMI_RETURN_MS, ZOMBIE_TSUNAMI_ROOM_CAP,
} from '@calindra-strike/shared';
import { BOT_NAMES, type BotEnv, BotBrain, botSkill, hasLineOfSight, pickRebooter, preyOf, sightHeights } from './bot.ts';
import { type CardAccess, readOpeners } from './bot-access.ts';
import { dealEscapeJobs, NO_ESCAPE_DEAL, type EscapeDeal } from './bot-escape.ts';
import { liftSafeDropSpot, reachableDropSpot } from './drop-spot.ts';
import { BaseDirector, type BasePlayer } from './base-director.ts';
import { baseFooting, mouthFooting, scatterFootings, waveMouths, type Footing, type Mouth } from './foot-spawn.ts';
import { NavGrid } from './nav.ts';

const CONFIRMED: Readiness = { kind: 'confirmed' };
const isPending = (p: ServerPlayer): boolean => p.ready.kind === 'pending';

const HISTORY = 64; // ~1s of positions for lag compensation
const MAX_QUEUE = 48;
const CMD_BURST = 24;
const MAX_CMDS_PER_TICK = 8;
const AIRDROP_EVERY_MS = 35_000;
const AIRDROP_MAX_ACTIVE = 2;
/**
 * The extra airdrops (any other gun the buy menu sells) run beside the regular ones and never take their places: they have their
 * own clock and their own cap, so the legendaries keep falling as often as they always did (tuning values).
 */
const AIRDROP_EXTRA_EVERY_MS = 50_000;
const AIRDROP_EXTRA_MAX_ACTIVE = 2;
/** The first extra falls this long after the first regular airdrop (tuning value). */
const AIRDROP_EXTRA_FIRST_DELAY_MS = 20_000;
const TEAM_SWITCH_RESPAWN_TICKS = 90;
/** Drop points drawn for a spawn when some are over lava; a map where no draw is dry falls back to a corner of the drop area. */
const SPAWN_DRAW_LIMIT = 200;
/** Any roof of the base is lower than this over a head: how far up the look for one goes, in units. */
const SKY_REACH_UNITS = 1200;
/** The dog looks from this far above the floor (tuning value). */
const DOG_SIGHT_UNITS = 20;
/** A falling aircraft needs this much clear floor round its site, to each side (units, tuning value). */
const CRASH_CLEARANCE_UNITS = 70;
/** Harm that comes every tick is told to the hurt player this often (tuning value). */
const BASE_HARM_NOTICE_TICKS = 20;
const GHOST_TICKS = 90 * 60; // a dropped player can rejoin with their score for 90 s

function bombWirePosition({ x, y, z }: BombPoint): BombPoint {
  // Match the snapshot's tenth-unit precision, including JSON's unsigned zero.
  return { x: round(x, 10) + 0, y: round(y, 10) + 0, z: round(z, 10) + 0 };
}

/** Navigation grids are pure functions of the map, shared by every game in the process. */
const navCache = new Map<string, NavGrid>();
function navFor(map: MapDef): NavGrid {
  let n = navCache.get(map.id);
  if (!n) {
    n = new NavGrid(new CollisionWorld(map), map);
    navCache.set(map.id, n);
  }
  return n;
}

const openersCache = new Map<string, CardAccess['openers']>();
function openersFor(map: MapDef): CardAccess['openers'] {
  let openers = openersCache.get(map.id);
  if (!openers) {
    openers = readOpeners(map, navFor(map));
    openersCache.set(map.id, openers);
  }
  return openers;
}

/** Whether the map's nav grid is already built, so a test can tell a tick that builds one from one that does not. */
export function hasNavGrid(map: MapDef): boolean {
  return navCache.has(map.id);
}

/** Why a player died: a shot from another player, or lava (no killer). */
type DeathCause = 'shot' | 'lava';
/** What the combat log calls a death: a map-limit kill is no shot, but the game events treat it as one. */
type LoggedCause = DeathCause | 'bounds' | 'base';

export type SpectatorView = { kind: 'choosing'; deadline: number } | { kind: 'watching'; team: number };
export interface Spectator { id: number; name: string; view: SpectatorView; send: (data: string, essential?: boolean) => void }

interface Ghost {
  name: string;
  team: number;
  kills: number;
  points: number;
  deaths: number;
  headshots: number;
  bestStreak: number;
  wallet: number;
  matchId: number;
  expires: number;
}

export type ModeSetting = 'mixed' | GameMode;

/** 'mixed' keeps the original TDM + FFA pair; a list picks any modes. */
export function resolveModes(m: ModeSetting | GameMode[] | undefined): GameMode[] {
  if (!m || m === 'mixed') return ['tdm', 'ffa'];
  return typeof m === 'string' ? [m] : [...new Set(m)];
}

/**
 * Every allowed map/mode pair, ordered so consecutive matches change map and,
 * when possible, mode too (TDM Forja -> FFA Escritório -> ...).
 */
function rotationFor(maps: number[], modes: GameMode[]): { map: number; mode: GameMode }[] {
  const left: { map: number; mode: GameMode }[] = [];
  for (const mode of modes) for (const map of maps) if (modeFitsMap(mode, getMap(map))) left.push({ map, mode });
  if (left.length === 0) throw new Error('No playable map/mode combination');
  const out = [left.shift() as { map: number; mode: GameMode }];
  while (left.length) {
    const prev = out[out.length - 1];
    let i = left.findIndex((c) => c.map !== prev.map && c.mode !== prev.mode);
    if (i < 0) i = left.findIndex((c) => c.map !== prev.map);
    if (i < 0) i = 0;
    out.push(left.splice(i, 1)[0]);
  }
  return out;
}

/**
 * Vote options: `first` (the rotation default) then, while slots remain, a
 * random entry of a mode not offered yet so every enabled mode can be voted
 * for; once all modes are covered the rest is filled at random.
 */
export function pickVoteOptions<T extends { mode: GameMode }>(
  pool: readonly T[],
  first: T,
  count: number,
  random: () => number,
): T[] {
  const options = [first];
  const rest = pool.filter((o) => o !== first);
  while (options.length < count && rest.length) {
    const unseen = rest.filter((o) => !options.some((p) => p.mode === o.mode));
    const candidates = unseen.length ? unseen : rest;
    const pick = candidates[Math.floor(random() * candidates.length)];
    options.push(pick);
    rest.splice(rest.indexOf(pick), 1);
  }
  return options;
}

interface HistoryEntry {
  time: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  stance: Stance;
  lean: number;
  hittable: boolean;
  shieldRaised: boolean;
}

export interface ServerPlayer {
  id: number;
  name: string;
  color: number;
  /** What the player wears over the soldier (an index in `OUTFITS`). Bots wear a random real outfit (`botOutfit`), never NO_OUTFIT. */
  outfit: OutfitId;
  team: number; // 0 and 1 are the two sides (their realms are in MatchInfo.realms), -1 free-for-all
  primaryChoice: WeaponId;
  state: PlayerState;
  alive: boolean;
  sprayCharges: number;
  nextSprayTick: number;
  respawnAt: number;
  queue: Cmd[];
  lastSeq: number;
  tokens: number;
  using: boolean; // BTN.USE held in the last processed command
  lootReadyTick: number; // tick before which this player cannot take from a loot bag again
  kills: number;
  points: number;
  deaths: number;
  headshots: number;
  streak: number;
  deathStreak: number; // deaths since this player's last kill, for streak callouts
  bestStreak: number;
  joinedAt: number;
  ping: number;
  lastChat: number;
  lastRadio: number; // server ms
  radioSentAt: number[]; // server ms of the lines inside the current radio window
  history: HistoryEntry[];
  histHead: number;
  events: GameEvent[];
  /** essential: delivered even to a client whose socket is over the soft send buffer (state that must not go stale). */
  send: (data: string, essential?: boolean) => void;
  brain: BotBrain | null; // server bot when set
  botChat: BotChatMemory | null; // table-talk memory, bots only
  botRadio: TalkMemory<number> | null; // radio table-talk memory, bots only
  token: string; // secret used to rejoin after a drop
  lastActiveAt: number; // server ms of the last command that isActiveCommand counts
  lastCmd: Pick<Cmd, 'buttons' | 'yaw' | 'pitch'>; // what the activity rule compares the next command against
  ready: Readiness; // pending players stay out of the world until they confirm
  wallet: number; // ZupoCoin balance, kept between 0 and ZPC_CAP; server bots hold one too
  spawnTick: number; // tick of the last spawn, which starts the buy window
  shopped: boolean; // a server bot has bought its gun this life (botShop)
  /** A temporary zombie of a Tsunami de Zumbis: one life, and outside the roster (`members`). */
  wave?: true;
}

export interface ZpcOptions {
  enabled: boolean; // ZPC_ENABLED: the buy menu and its rewards, and airdrops in its modes when off
  start: number;
  cap: number;
  buyWindowMs: number;
  balanceStepMs: number; // ZPC_BALANCE_SECONDS: the window the spendable balance holds one quote factor for
}

const DEFAULT_ZPC: ZpcOptions = {
  enabled: true, start: ZPC_START_BALANCE, cap: ZPC_BALANCE_CAP, buyWindowMs: ZPC_BUY_WINDOW_SECONDS * 1000, balanceStepMs: ZPC_BALANCE_STEP_DEFAULT_MS,
};

interface Airdrop {
  id: number;
  x: number;
  z: number;
  y: number;
  landY: number;
  w: WeaponId;
  landed: boolean;
  /** One of the extra airdrops (see `AIRDROP_EXTRA_EVERY_MS`), counted against its own cap. */
  extra?: true;
}

export interface RadioLimits {
  cooldownMs: number; // minimum gap between two lines from one player
  maxPerWindow: number; // 0 = no cap
  windowMs: number;
}

export interface GameOptions {
  combatLog?: (line: string) => void; // COMBAT_LOG: one `combat {json}` line per spawn, landing, shot, protection end, hit and kill (off when unset)
  maxPlayers: number;
  matchMs: number;
  podiumMs: number;
  warmupMinPlayers: number;
  modes?: ModeSetting | GameMode[];
  maps?: string[]; // map ids allowed in the rotation and the vote (empty = all)
  carrapetaPickupTimeoutSeconds?: number;
  deathBannerMs?: number; // how long the client keeps the "eliminado" banner up (default DEATH_BANNER_SECONDS)
  ctfLimit?: number; // capture points to win CTF early (0 = timer only)
  defuseLimit?: number; // rounds to win debug defusion early (0 = timer only)
  weaponJam?: boolean; // guns can jam (WEAPON_JAM; off unless the operator turns it on)
  weatherVolumeMax?: number; // WEATHER_VOLUME_MAX: the loudest weather sounds, percent of the old full level, sent in the welcome
  shield?: boolean; // the tactical shield is sold and falls in airdrops (SHIELD_ENABLED; on unless the operator turns it off)
  lootBagSeconds?: number; // how long a dropped gun lies on the floor (LOOT_BAG_SECONDS; default LOOT_BAG_LIFETIME_SECONDS)
  friendlyFire?: boolean; // team modes only: bullets hurt teammates (off unless the operator turns it on)
  objectiveRespawnMs?: number; // what a death costs in the objective modes (default RESPAWN_OBJECTIVE_SECONDS)
  plantTimeoutMs?: number; // time the attackers have to plant before the laptop goes to the other team (0 = no limit)
  tdmLimit?: number; // team kills to win a TDM match early (0 = timer only)
  airdropFirstMs?: number;
  botFill?: number; // keep at least this many players (bots fill the gap while someone is online)
  botSkill?: number; // 0..1
  random?: () => number;
  /** Rotation entry the first match plays, taken modulo the rotation length (unset: the first entry). The server draws it at start so the first map and mode vary. */
  firstRotation?: number;
  /** The weather seed (`weatherAt`): the server draws it at start so each run has its own climate order. Unset: 0, the fixed table. */
  weatherSeed?: number;
  requireReady?: boolean; // new players wait on the "pronto" screen until they confirm (unset: they join in play)
  readyKickMs?: number; // pending players are kicked after this, and when the match ends (0 or unset: never)
  radio?: RadioLimits; // unset: the CS 1.6 gap only, no window cap
  idleKickMs?: number; // players in play with no input for this long are kicked (0 or unset: never)
  idleKickWarmupMs?: number; // the same during the warmup (unset: idleKickMs)
  onKick?: (id: number, reason: KickReason) => void; // the transport closes the kicked player's connection
  zpc?: ZpcOptions; // unset: the buy menu on, with the default balance and window
}

export class Game {
  tick = 0;
  private lastBotChatAt = -Infinity;
  private lastBotRadioAt = -Infinity;
  readonly players = new Map<number, ServerPlayer>();
  private nextId = 1;
  mapIndex = 0;
  map: MapDef;
  world: CollisionWorld;
  phase: MatchPhase = 'warmup';
  phaseEnds = 0;
  mode: GameMode = 'ffa';
  private elimination: EliminationRound = { kind: 'waiting', number: 0 };
  private roundEntry: { startedAt: number; roster: ReadonlySet<string> } = { startedAt: 0, roster: new Set() };
  /** Zombie process: what the survivors must do now, stepped only while a round plays. */
  private zombieObjective: ZombieObjective = startZombieObjective(0);
  private zombieHorde: number[] = [];
  private nextHordeTick = 0;
  /** Zombie process: the Tsunami de Zumbis of the round (`stepTsunami`), the mouths its wave comes out of and how many have. */
  private tsunami: Tsunami = NO_TSUNAMI;
  private tsunamiSide: readonly Mouth[] = [];
  private tsunamiReleased = 0;
  private duskAt: number | null = null;
  /** Zombie process: the first illness and infections passed by claws this round. */
  private readonly infections = new Map<number, Infection>();
  /** Zombie process: survivors who rose as zombies this round. They go back to their side when the round or the match ends. */
  private readonly risen = new Set<number>();
  private lead: LeadState = { announced: null, at: -Infinity };
  readonly teamScores = [0, 0];
  private deliveryIndex?: number;
  private flags: FlagState[] = [{ kind: 'home' }, { kind: 'home' }];
  private readonly bombBasesByMap = new Map<string, ReturnType<typeof defuseBases>>();
  private readonly flagBasesByMap = new Map<string, FlagBase[]>();
  private readonly ctfBasesByMap = new Map<string, FlagBase[]>();
  private bomb: BombState = { kind: 'home' };
  /** Team that carries and plants; the other team defends. Swaps after every round. */
  private attackers: 0 | 1 = 0;
  private bombRound: BombRound = { variant: 0, blackFriday: false };
  private colleagues: Colleague[] = [];
  private carrapeta: CarrapetaState = { kind: 'none' };
  private frenzy: FrenzyState = { kind: 'calm' };
  /** Frenzy starts still to come this match, earliest first. */
  private frenzyQueue: number[] = [];
  private express: ExpressState = { kind: 'off' };
  private expressQueue: number[] = [];
  /** The volcano of a map that erupts: quiet, the warning, or the flood. The eruptions of the match are drawn at its start. */
  private eruption: EruptionState = QUIET;
  private eruptionQueue: number[] = [];
  /** Eruptions whose warning has begun this match: a score that owes more than this makes the next one due now (see `dueEruptionTick`). */
  private eruptionsStarted = 0;
  /** The earliest tick the next eruption may warn: the quiet gap after the last one ended (see `dueEruptionTick`). */
  private eruptionQuietUntil = 0;
  /** Shelter node id -> the bot that claimed it for the running eruption (see `pickShelter` in bot.ts). */
  private shelterClaims = new Map<number, number>();
  /** The tick the match's eruptions must be over by (a drawn one that cannot fit before it is dropped). */
  private eruptionEnd = 0;
  /** The player whose Carrapeta just ran out of time: left out of the redraw while anyone else is landed. */
  private carrapetaSkip = -1;
  private lunchRound: LunchRound = { attackers: 0, endsAtTick: 0, target: 0, rush: false };
  private matchRounds = 0;
  /** True until the round's first kill in a live match; every round start sets it again. */
  private firstBloodOpen = true;
  private matchHadBlackFriday = false;
  private winner = -1;
  private endPending = false;
  private rotationIndex = 0;
  private matchId = 0;
  /** The realm of each team (`REALMS` ids, team 0 first), drawn at each match start and held for the match. */
  private realms: readonly [number, number];
  private readonly ghosts = new Map<string, Ghost>();
  private voteOptions: VoteOption[] = [];
  private readonly votes = new Map<number, number>();
  private botName = 0;
  private readonly rotation: { map: number; mode: GameMode }[];
  /** Every map/mode pair this server plays (rotation order). */
  readonly combos: { map: number; mode: GameMode }[];
  private airdrops: Airdrop[] = [];
  /** Fallen players' guns and rounds in a live LMS or Gincana round (shared/src/loot.ts). */
  private lootBags: LootBag[] = [];
  private lootSeq = 1;
  /** Per supply stand of the map: the tick it is full again, 0 while it is full. */
  private supplyReadyAt: number[] = [];
  /** Per antidote cabinet of the map: the tick it holds a dose again, 0 while it holds one. */
  private antidoteReadyAt: number[] = [];
  private nextAirdropAt = 0;
  private nextExtraAirdropAt = 0;
  private airdropSeq = 1;
  private globalEvents: { ev: GameEvent; except: number }[] = [];
  private scoreDirty = true;
  private lastScoreSent = -Infinity;
  private results: ResultRow[] = [];
  private readonly random: () => number;
  private readonly worlds: CollisionWorld[];
  /** Per map, parallel to `worlds`: the base systems of a map with barriers, null on the rest. */
  private readonly bases: (BaseDirector | null)[];
  private readonly escapes: (EscapeDirector | null)[];
  private readonly hazards: (HazardDirector | null)[];
  /** Per map, parallel to `worlds`: the two-way radio and the interference, on the maps with a field radio. */
  private readonly desks: (RadioDeskDirector | null)[];
  private readonly rewardTables: (RewardsDirector | null)[];
  /** The zombie talk of the round (`stepZombieTalk`), and whether a round was live when it last ran. */
  private readonly talk: ZombieTalkDirector;
  private zombieTalkOn = false;
  /** The solids of the escape and the hazards now: the same boxes the world has as hulks. The bots walk round them. */
  private hulks: readonly BarrierBox[] = [];
  /** The escape's jobs for the survivor bots, dealt each tick and carried to the next (`dealEscapeJobs`). */
  private escapeDeal: EscapeDeal = NO_ESCAPE_DEAL;
  /** The helicopter left with somebody aboard in this round. */
  private flownOut = false;
  /** Per player, harm of the base under one health point, and what is still to be told to them. */
  private readonly baseHarm = new Map<number, { debt: number; told: number; cause: BaseHarmCause; since: number }>();
  /** The zombies holding FIRE this tick, by id: they claw the doors and grilles in reach. Read and cleared by the next tick's systems step. */
  private baseClaws = new Map<number, Vec3>();

  private readonly opts: GameOptions;
  private readonly rules: SimRules;
  private readonly combat: CombatLog | null;

  constructor(opts: GameOptions) {
    this.opts = opts;
    this.realms = realmPairFor(this.matchId, opts.weatherSeed ?? 0);
    this.rules = { weaponJam: opts.weaponJam ?? false };
    this.combat = opts.combatLog ? new CombatLog(opts.combatLog, () => ({ tick: this.tick, mode: this.mode, map: this.map.id })) : null;
    this.random = opts.random ?? Math.random;
    this.talk = new ZombieTalkDirector({ random: this.random });
    this.worlds = getMaps().map((m) => new CollisionWorld(m));
    const all = getMaps();
    const mapIdx = (opts.maps ?? []).length
      ? (opts.maps ?? []).map((id) => {
          const i = all.findIndex((m) => m.id === id);
          if (i < 0) throw new Error(`Unknown map: ${id} (use ${all.map((m) => m.id).join(', ')})`);
          return i;
        })
      : all.map((_, i) => i);
    this.bases = all.map((m, i) => (m.barriers ? new BaseDirector({ map: m, free: (x, y, z, clearance) => !this.worlds[i].overlaps(x - clearance, y, z - clearance, x + clearance, y + STAND_HEIGHT, z + clearance) }) : null));
    this.escapes = all.map((m) => (m.rescue ? new EscapeDirector(m.rescue) : null));
    this.hazards = all.map((m) => (m.hazards ? new HazardDirector({ places: m.hazards }) : null));
    this.desks = all.map((m) => (m.rescue ? new RadioDeskDirector(m.rescue.radios) : null));
    this.rewardTables = all.map((m) => (m.rewards ? new RewardsDirector({ places: m.rewards }) : null));
    const modes = resolveModes(opts.modes);
    this.rotation = rotationFor([...new Set(mapIdx)], modes);
    this.combos = this.rotation;
    this.rotationIndex = (opts.firstRotation ?? 0) % this.rotation.length;
    this.map = getMap(0);
    this.world = this.worlds[0];
    this.applyRotation();
    this.resetObjectives();
  }

  /** Builds the nav grids of this server's maps, and their volcano shelter fields, before the first tick. The composition root calls it at boot: a grid takes up to ~2.5 s, which would otherwise land on the first tick of a match. */
  warmNavGrids(): void {
    for (const map of new Set(this.rotation.map((r) => r.map))) {
      const m = getMap(map);
      const nav = navFor(m);
      if (mapErupts(m)) shelterFieldOf(nav);
    }
  }

  get tdmLimit(): number {
    return this.opts.tdmLimit ?? TDM_SCORE_LIMIT_DEFAULT;
  }

  private applyRotation(): void {
    const r = this.rotation[this.rotationIndex % this.rotation.length];
    this.mapIndex = r.map;
    this.map = getMap(r.map);
    this.world = this.worlds[r.map];
    this.mode = r.mode;
    this.supplyReadyAt = this.map.supplies.map(() => 0);
    this.antidoteReadyAt = this.antidotes().map(() => 0);
  }

  get ctfLimit(): number { return this.opts.ctfLimit ?? 3; }
  get defuseLimit(): number { return this.opts.defuseLimit ?? 5; }
  private get zpc(): ZpcOptions { return this.opts.zpc ?? DEFAULT_ZPC; }
  get friendlyFire(): boolean { return this.opts.friendlyFire ?? false; }
  get weaponJam(): boolean { return this.rules.weaponJam; }
  get shieldOn(): boolean { return this.opts.shield ?? true; }
  private get lootBagTicks(): number { return (this.opts.lootBagSeconds ?? LOOT_BAG_LIFETIME_SECONDS) * TICK_RATE; }
  private respawnTicks(): number { return this.mode === 'zumbi' ? hordeRules(this.map).respawnTicks : respawnTicksOf(this.mode, this.opts.objectiveRespawnMs === undefined ? undefined : Math.round(this.opts.objectiveRespawnMs / TICK_MS)); }
  get plantTimeoutMs(): number { return this.opts.plantTimeoutMs ?? BOMB_PLANT_TIMEOUT_SECONDS * 1000; }

  private scoreLimit(): number {
    if (this.mode === 'ctf') return this.ctfLimit;
    if (this.mode === 'defuse') return this.defuseLimit;
    if (this.mode === 'almoco') return LUNCH_WIN_ROUNDS;
    if (isEliminationMode(this.mode)) return ELIMINATION_WIN_ROUNDS;
    return MODE_RULES[this.mode].killScore ? this.tdmLimit : 0;
  }

  private flagBases(): FlagBase[] {
    let bases = this.flagBasesByMap.get(this.map.id);
    if (!bases) {
      bases = this.map.flagBases.map((base) => ({ ...base, y: this.groundY(base.x, this.map.dropHeight, base.z) }));
      this.flagBasesByMap.set(this.map.id, bases);
    }
    return bases;
  }

  /** Backpack bases at their walking heights; the lunch hold point keeps using `flagBases()`. */
  private ctfBases(): readonly FlagBase[] {
    let bases = this.ctfBasesByMap.get(this.map.id);
    if (!bases) {
      bases = [...ctfBases(this.map, (x, z) => this.groundY(x, this.map.dropHeight, z))];
      this.ctfBasesByMap.set(this.map.id, bases);
    }
    return bases;
  }

  /** Flags rest on the floor, never in the air where a carrier fell. */
  private groundY(x: number, fromY: number, z: number): number {
    return Math.max(0, this.world.groundBelow(x, fromY, z, PLAYER_RADIUS));
  }

  private resetObjectives(): void {
    this.deliveryIndex = undefined;
    this.flags = [{ kind: 'home' }, { kind: 'home' }];
    this.express = { kind: 'off' };
    this.expressQueue = [];
    this.bomb = { kind: 'home' };
    this.attackers = 0;
    this.matchRounds = 0;
    this.matchHadBlackFriday = false;
    this.startBombRound();
    this.syncBombStand();
    this.startLunchRound();
    this.carrapeta = { kind: 'none' };
    this.frenzy = { kind: 'calm' };
    this.frenzyQueue = [];
    this.carrapetaSkip = -1;
    if (this.eruption.kind !== 'quiet') this.emit({ k: 'eruption', phase: 'quiet' });
    this.eruption = QUIET;
    this.eruptionQueue = [];
    this.eruptionsStarted = 0;
    this.eruptionQuietUntil = 0;
    this.shelterClaims.clear();
    this.infections.clear();
    this.zombieHorde = [];
    this.clearTsunami();
    this.resetBase();
  }

  private updateCarrapeta(): void {
    if (this.mode !== 'carrapeta' || this.phase !== 'live') return;
    const holder = this.carrapeta.kind === 'held' ? this.players.get(this.carrapeta.holder) : undefined;
    this.scoreCarrapetaTime();
    this.updateFrenzy(holder);
    if (holder && holdExpired(this.carrapeta, this.tick)) {
      this.carrapetaSkip = holder.id;
      this.dropPlayerCarrapeta(holder, this.tick + CARRAPETA_REDRAW_WAIT_SECONDS * TICK_RATE);
    }
    if (this.carrapeta.kind === 'held') return;
    const everyone = [...this.players.values()].filter((p) => p.alive).map((p) => ({
      id: p.id, x: p.state.x, y: p.state.y, z: p.state.z, landed: !p.state.dropping,
    }));
    const others = everyone.filter((actor) => actor.id !== this.carrapetaSkip);
    const redrawDue = this.carrapeta.kind === 'dropped' && this.tick >= this.carrapeta.rerollAtTick;
    const actors = redrawDue && !others.some((actor) => actor.landed) ? everyone : others;
    const result = stepCarrapeta(this.carrapeta, actors, this.tick, this.random);
    this.carrapeta = result.state;
    if (!result.event) return;
    this.carrapetaSkip = -1;
    const player = this.players.get(result.event.by);
    if (!player) return;
    player.state.infiniteMgl = true;
    player.state.health = CARRAPETA_HEALTH;
    player.state.armor = CARRAPETA_ARMOR;
    setHalvedAmmo(player.state, this.frenzy.kind === 'frenzy');
    if (this.frenzy.kind === 'frenzy') halveVitals(player.state);
    giveWeapon(player.state, WEAPON.MGL);
    this.emit(result.event);
  }

  private holdsCarrapeta(p: ServerPlayer): boolean {
    return this.carrapeta.kind === 'held' && this.carrapeta.holder === p.id;
  }

  private updateFrenzy(holder: ServerPlayer | undefined): void {
    const next = stepFrenzy(this.frenzy, this.tick, this.frenzyQueue[0]);
    if (next === this.frenzy) return;
    if (next.kind === 'frenzy') this.frenzyQueue.shift();
    this.frenzy = next;
    if (holder) setHalvedAmmo(holder.state, next.kind === 'frenzy');
    if (holder && next.kind === 'frenzy') halveVitals(holder.state);
    this.emit(next.kind === 'frenzy'
      ? { k: 'frenzy', what: 'on', untilMs: this.msAt(next.untilTick) }
      : { k: 'frenzy', what: 'off' });
  }

  private scoreCarrapetaTime(): void {
    if (this.carrapeta.kind !== 'held') return;
    const streak = this.tick - this.carrapeta.sinceTick;
    if (streak <= 0 || streak % TICK_RATE !== 0) return;
    const holder = this.players.get(this.carrapeta.holder);
    if (holder && !this.inCab(holder.state)) this.addCarrapetaPoints(holder, carrapetaPointsPerSecond(this.tick, this.frenzy, this.carrapeta.sinceTick));
  }

  private addCarrapetaPoints(player: ServerPlayer, points: number): void {
    if (points === 0) return;
    player.points += points;
    this.scoreDirty = true;
  }

  /** The drop uses the pickup timeout by default. Hold expiry supplies its own redraw deadline. */
  private dropPlayerCarrapeta(p: ServerPlayer, rerollAtTick = this.tick + (this.opts.carrapetaPickupTimeoutSeconds ?? CARRAPETA_PICKUP_TIMEOUT_SECONDS) * TICK_RATE): void {
    const s = p.state;
    const nav = navFor(this.map);
    // In a lift shaft the shared cab carries it off or hides it, so it leaves the shaft on the floor the holder was on,
    // read from their own feet, which the ground under a shaft does not give. Anywhere else, a death on a perch, roof
    // or in lava must not leave it where only a glider could take it; neither answer is ever inside a shaft.
    const at = liftSafeDropSpot(nav, this.map, s)
      ?? reachableDropSpot(nav, this.map, { x: s.x, y: this.groundY(s.x, s.y, s.z), z: s.z });
    const result = dropCarrapeta(this.carrapeta, p.id, at, rerollAtTick);
    this.carrapeta = result.state;
    if (!result.event) return;
    setHalvedAmmo(s, false);
    s.health = Math.min(s.health, MAX_HEALTH);
    s.armor = Math.min(s.armor, MAX_ARMOR);
    s.infiniteMgl = false;
    s.mag[WEAPON.MGL] = 0;
    s.reserve[WEAPON.MGL] = 0;
    giveWeapon(s, p.primaryChoice);
    if (s.lastWeapon === WEAPON.MGL) s.lastWeapon = s.secondary;
    this.emit(result.event);
  }

  private carrapetaSnapshot(): CarrapetaSnapshot | undefined {
    if (this.mode !== 'carrapeta') return undefined;
    const frenzyUntilMs = this.frenzy.kind === 'frenzy' ? this.msAt(this.frenzy.untilTick) : 0;
    const state = this.carrapeta;
    if (state.kind === 'held') return { kind: state.kind, holder: state.holder, sinceMs: this.msAt(state.sinceTick), frenzyUntilMs };
    if (state.kind === 'dropped') {
      const { kind, x, y, z, rerollAtTick } = state;
      return { kind, x, y, z, rerollAtMs: this.msAt(rerollAtTick), frenzyUntilMs };
    }
    return { kind: state.kind, frenzyUntilMs };
  }

  /** Colleagues wait at the defenders' base; the attackers have one round to take them all to lunch. */
  private startLunchRound(): void {
    if (this.mode !== 'almoco') {
      this.colleagues = [];
      return;
    }
    const target = Math.floor(this.random() * this.map.restaurants.length);
    const rush = this.random() < LUNCH_RUSH_CHANCE;
    this.lunchRound = { attackers: this.attackers, endsAtTick: this.tick + lunchRoundTicks(rush), target, rush };
    this.colleagues = startLunch(this.flagBases()[1 - this.attackers]);
  }

  /** Warmup plays rounds too, unscored, so a lone player can practise leading colleagues to lunch. */
  private updateLunch(): void {
    if (this.mode !== 'almoco' || this.phase === 'podium') return;
    const actors = [...this.players.values()].map((p) => ({
      id: p.id, team: p.team, alive: p.alive, using: p.using, x: p.state.x, y: p.state.y, z: p.state.z,
    }));
    const places = { hold: this.flagBases()[1 - this.attackers], restaurants: this.map.restaurants };
    const result = stepLunch(this.colleagues, places, actors, this.lunchRound, this.tick);
    this.colleagues = result.colleagues;
    for (const event of result.events) this.emit(event);
    if (!result.outcome) return;
    if (this.phase === 'live') {
      const winner = result.outcome === 'served' ? this.attackers : 1 - this.attackers;
      this.teamScores[winner]++;
      this.scoreDirty = true;
      this.payRound(winner);
      if (this.teamScores[winner] >= LUNCH_WIN_ROUNDS) this.endPending = true;
    }
    this.attackers = this.attackers === 0 ? 1 : 0;
    this.startLunchRound();
  }

  private lunchSnapshot(): number[] {
    return this.mode === 'almoco' ? [this.lunchRound.attackers, this.msAt(this.lunchRound.endsAtTick), this.lunchRound.target, this.lunchRound.rush ? 1 : 0] : [];
  }

  /** Only debug defusion draws, so seeded sequences of the other modes stay untouched. */
  private startBombRound(ignoredVariant?: number): void {
    if (this.mode !== 'defuse') return;
    const roll = this.random();
    const marked = blackFridayMarked(this.random(), ++this.matchRounds, this.matchHadBlackFriday);
    this.matchHadBlackFriday ||= marked;
    const plantWindowTicks = Math.ceil(this.plantTimeoutMs / TICK_MS);
    // A marked round must turn Black Friday before its own plant window can close, or a short timeout would swallow it.
    const blackFridayWindowTicks = plantWindowTicks > 0 ? Math.min(BLACK_FRIDAY_WINDOW_TICKS, plantWindowTicks) : BLACK_FRIDAY_WINDOW_TICKS;
    this.bombRound = {
      variant: ignoredVariant === undefined ? Math.floor(roll * DEBUG_SCENARIO_COUNT) : otherVariant(ignoredVariant, roll, DEBUG_SCENARIO_COUNT),
      blackFriday: false,
      blackFridayAtTick: marked ? this.tick + Math.floor(this.random() * blackFridayWindowTicks) : undefined,
      plantByTick: plantWindowTicks > 0 ? this.tick + plantWindowTicks : undefined,
    };
  }

  private syncBombStand(): void {
    if (this.mode !== 'defuse') {
      this.world.setProp(null);
      return;
    }
    const bomb = this.bomb;
    const at = bomb.kind === 'planted' ? bomb : this.bombPlaces().home;
    this.world.setProp(bombStandBox(bomb.kind, bombWirePosition(at)));
  }

  private dropObjective(p: ServerPlayer): void {
    p.using = false;
    if (this.carrapeta.kind === 'held' && this.carrapeta.holder === p.id) this.dropPlayerCarrapeta(p);
    if (this.mode !== 'ctf' && this.mode !== 'defuse') return;
    const at = { x: p.state.x, y: this.groundY(p.state.x, p.state.y, p.state.z), z: p.state.z };
    if (this.mode === 'defuse') {
      const result = dropBomb(this.bomb, p.id, at, this.tick, this.attackers);
      this.bomb = result.bomb;
      for (const event of result.events) this.emit(event);
      return;
    }
    const result = dropCarried(this.flags, p.id, at, this.tick);
    this.flags = result.flags;
    for (const event of result.events) this.emit(event);
  }

  private bombBases(): ReturnType<typeof defuseBases> {
    let bases = this.bombBasesByMap.get(this.map.id);
    if (!bases) {
      bases = defuseBases(this.map, (x, z) => this.groundY(x, this.map.dropHeight, z));
      this.bombBasesByMap.set(this.map.id, bases);
    }
    return bases;
  }

  private bombPlaces(): BombPlaces {
    return bombPlaces(this.map, this.bombBases(), this.attackers);
  }

  private updateBomb(): void {
    // Warmup runs the objective too, as unscored practice, so a lone player waiting for the match can try planting and defusing.
    if (this.mode !== 'defuse' || this.phase === 'podium') return;
    // No bug is planted while the volcano runs: a planter would stand in the lava, so a plant cannot start.
    const erupting = this.eruption.kind !== 'quiet';
    // The disc's plant window does not run while no bug may be planted: the deadline moves on by each blocked tick. A plant
    // under way at the warning keeps its window open until one full plant after the flood, so its carrier is not cut off.
    if (erupting && this.bomb.kind !== 'planted' && this.bombRound.plantByTick !== undefined) {
      const moved = this.bombRound.plantByTick + 1;
      const floodEnd = floodEndTick(this.eruption) ?? this.tick;
      const reserved = this.bomb.kind === 'planting' ? floodEnd + PLANT_TICKS : 0;
      this.bombRound = { ...this.bombRound, plantByTick: Math.max(moved, reserved) };
    }
    const actors = [...this.players.values()].map((p) => ({
      id: p.id, team: p.team, alive: p.alive, using: p.using && !erupting,
      x: p.state.x, y: p.state.y, z: p.state.z, dropping: p.state.dropping,
    }));
    const practice = this.phase === 'warmup';
    const round = practice ? practiceRound(this.bombRound) : this.bombRound;
    const before = this.bomb;
    const result = stepBomb(this.bomb, this.bombPlaces(), actors, this.tick, round);
    this.bomb = result.bomb;
    if (this.bomb.kind === 'planted' && before.kind !== 'planted') {
      const { x, y, z } = this.bomb;
      const at = bombWirePosition({ x, y: this.groundY(x, y, z), z });
      this.bomb = { ...this.bomb, ...at };
      this.stepOffStand(at);
    }
    if (!result.outcome && blackFridayDue(round, this.bomb, this.tick)) {
      const lit = startBlackFriday(this.bomb, this.bombRound, this.tick);
      this.bomb = lit.bomb;
      this.bombRound = lit.round;
    }
    for (const event of result.events) {
      this.emit(event);
      if (event.what === 'plant' || event.what === 'defused') this.rewardObjective(event.by);
    }
    if (!result.outcome) return;
    if (result.outcome !== 'expired' && this.phase === 'live') {
      const winner = result.outcome === 'defused' ? 1 - this.attackers : this.attackers;
      this.scoreBomb(winner);
      this.payRound(winner);
    }
    this.attackers = (1 - this.attackers) as 0 | 1;
    this.startBombRound(result.outcome === 'expired' ? this.bombRound.variant : undefined);
    if (this.phase === 'live') this.botsGreetRound();
  }

  /** The desk appears under the planter's feet: push anyone it would trap out of its footprint. */
  private stepOffStand(at: BombPoint): void {
    const box = bombStandBox('planted', at);
    if (!box) return;
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const height = hullHeight(p.state);
      const exit = standExit(box, { ...p.state, height }, (x, z) => !this.world.hullOverlaps(x, p.state.y, z, height));
      if (!exit) continue;
      p.state.x = exit.x;
      p.state.z = exit.z;
    }
  }

  private scoreBomb(winner: number): void {
    this.teamScores[winner]++;
    this.scoreDirty = true;
    if (this.defuseLimit > 0 && this.teamScores[winner] >= this.defuseLimit) this.endPending = true;
  }

  private msAt(tick: number): number {
    return Math.round(tick * TICK_MS);
  }

  private bombSnapshot(): number[] {
    if (this.mode !== 'defuse') return [];
    const bomb = this.bomb;
    const places = this.bombPlaces();
    const carrying = bomb.kind === 'carried' || bomb.kind === 'planting';
    const holder = carrying ? this.players.get(bomb.carrier) : undefined;
    const at = bomb.kind === 'dropped' || bomb.kind === 'planted' ? bomb : holder?.state ?? places.home;
    const practice = this.phase === 'warmup';
    const state = { home: 0, carried: 1, planting: 2, dropped: 3, planted: 4 }[bomb.kind];
    const actorId = carrying ? bomb.carrier : bomb.kind === 'planted' ? bomb.defuse?.by ?? -1 : -1;
    const { x, y, z } = bombWirePosition(at);
    return [
      state, actorId, x, y, z,
      bomb.kind === 'planted' ? this.msAt(bomb.explodeAtTick) : bomb.kind === 'dropped' && !practice ? this.msAt(bomb.returnAtTick) : 0,
      bomb.kind === 'planted' && bomb.defuse ? this.msAt(bomb.defuse.doneAtTick) : 0,
      bomb.kind === 'planted' ? bomb.variant : this.bombRound.variant,
      this.attackers,
      bomb.kind === 'planting' ? this.msAt(bomb.doneAtTick) : 0,
      this.bombRound.blackFriday ? 1 : 0,
      this.bombRound.plantByTick === undefined || bomb.kind === 'planted' || practice ? 0 : this.msAt(this.bombRound.plantByTick),
      ...(bomb.kind === 'planted' ? [BOMB_SITE_LABELS.indexOf(bomb.siteLabel)] : []),
    ];
  }

  private drawDelivery(): void {
    this.deliveryIndex = pickDelivery(this.map.deliveries.length, this.deliveryIndex, this.random());
    this.emit({ k: 'delivery', index: this.deliveryIndex });
  }

  private currentDelivery() {
    return this.deliveryIndex === undefined ? undefined : this.map.deliveries[this.deliveryIndex];
  }

  // ------------------------------------------------------------ volcano

  /** Steps the warning and the flood of a map that erupts on their ticks, and tells everyone at each change. */
  private updateEruption(): void {
    if (this.phase !== 'live' || !mapErupts(this.map)) return;
    // Rounds: nothing starts in a pause or while a round waits, and a running eruption ends with its round.
    if (this.liveElimination() && this.elimination.kind !== 'playing') {
      this.endEruption();
      return;
    }
    // A drawn eruption that a planted bug has held past the match's last room for it is dropped, not started late.
    const due = this.dueEruptionTick();
    if (this.eruption.kind === 'quiet' && due !== undefined && !eruptionFits(Math.max(this.tick, due), this.eruptionEnd)) this.eruptionQueue.length = 0;
    // A planted bug holds a due eruption until it is defused or explodes, so nobody is driven out of a round on the bomb.
    const next = stepEruption(this.eruption, this.tick, this.dueEruptionTick(), this.bomb.kind === 'planted');
    if (next === this.eruption) return;
    if (next.kind === 'warning') {
      this.eruptionQueue.shift();
      this.eruptionsStarted++;
    }
    if (next.kind === 'quiet') return this.endEruption();
    this.eruption = next;
    this.emit({ k: 'eruption', phase: next.kind, until: this.msAt(next.untilTick) });
  }

  /** The tick the next drawn eruption may warn: its drawn tick, or now while the score owes more than have started; never before the quiet gap after the last one ended. */
  private dueEruptionTick(): number | undefined {
    const [drawn] = this.eruptionQueue;
    if (drawn === undefined) return undefined;
    const owedNow = eruptionsOwed(this.scoreShare()) > this.eruptionsStarted;
    return Math.max(owedNow ? this.tick : drawn, this.eruptionQuietUntil);
  }

  /** The leading score as a share of the score limit, 0 to 1; 0 in a mode without a limit. Modes without teams count the leading player's points. */
  private scoreShare(): number {
    const limit = this.scoreLimit();
    if (limit <= 0) return 0;
    const leader = isTeamMode(this.mode) ? Math.max(...this.teamScores) : Math.max(0, ...[...this.players.values()].map((p) => p.points));
    return Math.min(1, leader / limit);
  }

  /** Back to quiet: the shelters are free again, and the clients hear it once. */
  private endEruption(): void {
    if (this.eruption.kind === 'quiet') return;
    // A round that ends during the siren never saw lava: that eruption is still owed to the match.
    if (this.eruption.kind === 'warning') {
      this.eruptionsStarted--;
      this.eruptionQueue.unshift(this.tick);
    }
    this.eruption = QUIET;
    this.eruptionQuietUntil = this.tick + ERUPTION_MIN_GAP_SECONDS * TICK_RATE;
    this.shelterClaims.clear();
    this.emit({ k: 'eruption', phase: 'quiet' });
  }

  /** A bot that dies or respawns gives its shelter back, so the others may take it. */
  private releaseShelter(id: number): void {
    for (const [site, owner] of this.shelterClaims) if (owner === id) this.shelterClaims.delete(site);
  }

  /** The snapshot field `er`: [flood, until] while the volcano runs, nothing while it is quiet. */
  private eruptionSnapshot(): string {
    const e = this.eruption;
    return e.kind === 'quiet' ? '' : ',"er":[' + (e.kind === 'flood' ? 1 : 0) + ',' + this.msAt(e.untilTick) + ']';
  }

  /** Whether the floor is out of reach for a landing now: the flood has it, or the warning's last seconds will. */
  private floorLost(): boolean {
    const e = this.eruption;
    return e.kind === 'flood' || (e.kind === 'warning' && e.untilTick - this.tick <= ERUPTION_SPREAD_SECONDS * TICK_RATE);
  }

  /** A landing on floor this low (feet, units) is lost to the flood while `floorLost`: only a standing place above the line is dry. */
  private lowFloorLost(low: number): boolean {
    return this.floorLost() && low < ERUPTION_FLOOD_HEIGHT_UNITS;
  }

  /** A standing place above the flood for a spawn that the draws found no dry spot for, or null when the map has none. */
  private eruptionLanding(): { x: number; z: number } | null {
    const sites = shelterFieldOf(navFor(this.map)).sites;
    if (sites.length === 0) return null;
    const site = sites[Math.floor(this.random() * sites.length)];
    return { x: site.x, z: site.z };
  }

  /** The drop points a drop may land on: in the flood only a point whose landing stands above the lava. */
  private airdropPoints(startY: number) {
    return this.map.airdropPoints.filter((pt) => !overLava(this.map, pt.x, pt.z) && !overLift(this.map.lifts, pt.x, pt.z, 0)
      && !this.airdrops.some((d) => Math.hypot(d.x - pt.x, d.z - pt.z) < 200)
      && !this.lowFloorLost(Math.max(0, this.world.groundBelow(pt.x, startY, pt.z, AIRDROP_HALF))));
  }

  /** A drop that is due waits for the end of the flood when no dry point is left, rather than being lost. */
  private dropCanLand(): boolean {
    return !this.floorLost() || this.airdropPoints(this.map.dropHeight + 250).length > 0;
  }

  private updateFlags(): void {
    if (this.mode !== 'ctf' || this.phase !== 'live') return;
    const next = stepExpress(this.express, this.tick, this.expressQueue[0]);
    if (next !== this.express) {
      this.express = next;
      if (next.kind === 'on') {
        this.expressQueue.shift();
        this.emit({ k: 'express', on: 1, until: this.msAt(next.untilTick) });
      } else this.emit({ k: 'express', on: 0 });
    }
    const actors = [...this.players.values()].map((p) => ({
      id: p.id, team: p.team, alive: p.alive,
      x: p.state.x, y: p.state.y, z: p.state.z, dropping: p.state.dropping,
    }));
    const delivery = this.currentDelivery();
    if (!delivery) return;
    const result = stepFlags(this.flags, this.ctfBases(), delivery, actors, this.tick);
    this.flags = result.flags;
    for (const event of result.events) {
      this.emit(event);
      if (event.what === 'capture') this.rewardObjective(event.by);
    }
    for (const team of result.captured) {
      this.drawDelivery();
      this.teamScores[team] += capturePoints(this.express);
      this.scoreDirty = true;
      this.payRound(team);
      if (this.ctfLimit > 0 && this.teamScores[team] >= this.ctfLimit) this.endPending = true;
    }
  }

  /** Copies who carries a backpack into each player's state, where the sim reads it for the carrier's speed. */
  private syncCarriers(): void {
    const ctf = this.mode === 'ctf';
    for (const p of this.players.values()) p.state.carrying = ctf && carriesBackpack(this.flags, p.id);
  }

  private flagSnapshot(): number[][] {
    if (this.mode !== 'ctf') return [];
    const bases = this.ctfBases();
    return this.flags.map((flag, team) => {
      const carrier = flag.kind === 'carried' ? this.players.get(flag.carrier) : undefined;
      const at = flag.kind === 'dropped' ? flag : carrier?.state ?? bases[team];
      return [
        flag.kind === 'home' ? 0 : flag.kind === 'carried' ? 1 : 2,
        flag.kind === 'carried' ? flag.carrier : -1,
        round(at.x, 10), round(at.y, 10), round(at.z, 10),
        flag.kind === 'dropped' ? Math.round(flag.returnAtTick * TICK_MS) : 0,
      ];
    });
  }

  // ------------------------------------------------------------ teams

  private teamSize(team: number, except?: ServerPlayer): number {
    let n = 0;
    for (const p of this.members()) if (p !== except && p.team === team) n++;
    return n;
  }

  /** The roster: everybody but the zombies of a Tsunami de Zumbis, which no count, side, board or result takes in. */
  private members(): ServerPlayer[] {
    return [...this.players.values()].filter((p) => !p.wave);
  }

  /** Smaller team, ties go to the team that is behind on score. In zombie process a person fills the survivors (see `addBot`). */
  private pickTeam(except?: ServerPlayer): number {
    if (this.mode === 'zumbi') return this.zombieSideFor(this.botList().length > 0);
    const a = this.teamSize(0, except);
    const b = this.teamSize(1, except);
    if (a !== b) return a < b ? 0 : 1;
    if (this.teamScores[0] !== this.teamScores[1]) return this.teamScores[0] < this.teamScores[1] ? 0 : 1;
    return this.random() < 0.5 ? 0 : 1;
  }

  /** Fresh, even split for a new TDM match (shuffled so teams change between matches). */
  private balanceTeams(): void {
    this.risen.clear();
    const list = [...this.players.values()];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    // A zombie process round sets its own sides when it opens (`openZombieRound`), so everybody starts on the survivors' side.
    if (this.mode === 'zumbi') {
      for (const p of list) p.team = SURVIVOR_TEAM;
      return;
    }
    list.forEach((p, i) => {
      p.team = isTeamMode(this.mode) ? i % 2 : -1;
    });
  }

  switchTeam(p: ServerPlayer, team: number): void {
    if (!isTeamMode(this.mode) || this.phase === 'podium' || p.team === team || (team !== 0 && team !== 1)) return;
    if (this.liveElimination() || this.mode === 'zumbi') return; // the sides of zombie process follow its head count
    // only toward the smaller side, like CS's team balance
    if (this.teamSize(team) >= this.teamSize(p.team)) return;
    this.dropObjective(p);
    p.team = team;
    p.streak = 0;
    if (p.alive) {
      p.alive = false;
      p.queue.length = 0;
      p.respawnAt = this.tick + TEAM_SWITCH_RESPAWN_TICKS;
    }
    this.emit({ k: 'team', id: p.id, team, auto: 0 });
    this.broadcastRoster();
    this.scoreDirty = true;
  }

  now(): number {
    return Math.round(this.tick * TICK_MS);
  }

  // ------------------------------------------------------------ lifecycle

  readonly spectators = new Map<number, Spectator>();

  private *recipients(): IterableIterator<ServerPlayer | Spectator> {
    yield* this.players.values();
    yield* this.spectators.values();
  }

  private spectatorInfo(s: Spectator): SpectatorInfo {
    return s.view.kind === 'choosing' ? { kind: 'choosing', pickEndsAt: s.view.deadline } : s.view;
  }

  spectate(name: string, send: (data: string, essential?: boolean) => void): Spectator | string {
    if (this.spectators.size >= MAX_SPECTATORS) return 'Sem vaga para espectadores';
    const s: Spectator = { id: this.nextId++, name, send, view: !isTeamMode(this.mode)
      ? { kind: 'watching', team: -1 } : { kind: 'choosing', deadline: this.now() + SPECTATOR_PICK_MS } };
    this.spectators.set(s.id, s);
    send(JSON.stringify({ t: 'welcome', id: s.id, time: this.now(), roster: this.roster(), spectators: this.spectatorRoster(), match: this.matchInfo(), maxPlayers: this.opts.maxPlayers, token: '', spectator: this.spectatorInfo(s), ready: CONFIRMED, idleKickMs: null, idleKickWarmupMs: null, weatherVolumeMax: this.opts.weatherVolumeMax ?? WEATHER_VOLUME_MAX_DEFAULT }));
    this.broadcastSpectators();
    return s;
  }

  watch(s: Spectator, team: number): void {
    if (this.spectators.get(s.id) !== s || !isTeamMode(this.mode) || (team !== 0 && team !== 1)) return;
    s.view = { kind: 'watching', team };
    this.sendSpectator(s);
    this.broadcastSpectators();
  }

  leaveSpectator(id: number): void {
    if (this.spectators.delete(id)) this.broadcastSpectators();
  }

  /** The spectators the Tab board lists. A side other than 0 or 1 is still being picked, or the spectator watches free-for-all. */
  private spectatorRoster(): SpectatorEntry[] {
    return [...this.spectators.values()].map((s): SpectatorEntry => [s.id, s.name, s.view.kind === 'watching' ? s.view.team : -1]);
  }

  private broadcastSpectators(): void {
    const msg = JSON.stringify({ t: 'spectators', spectators: this.spectatorRoster() });
    for (const p of this.recipients()) p.send(msg, true);
  }

  private sendSpectator(s: Spectator): void {
    s.send(JSON.stringify({ t: 'spectate', state: this.spectatorInfo(s) }));
  }

  private syncSpectators(): void {
    for (const s of this.spectators.values()) {
      if (!isTeamMode(this.mode) && (s.view.kind !== 'watching' || s.view.team !== -1)) {
        s.view = { kind: 'watching', team: -1 };
        this.sendSpectator(s);
      } else if (isTeamMode(this.mode) && s.view.kind === 'watching' && s.view.team === -1) {
        s.view = { kind: 'choosing', deadline: this.now() + SPECTATOR_PICK_MS };
        this.sendSpectator(s);
      }
    }
    if (this.spectators.size > 0) this.broadcastSpectators();
  }

  humanCount(): number {
    let n = 0;
    for (const p of this.players.values()) if (!p.brain) n++;
    return n;
  }

  join(name: string, color: number, primary: WeaponId, send: (data: string, essential?: boolean) => void, token = '', outfit: OutfitId = NO_OUTFIT): ServerPlayer | string {
    if (this.humanCount() >= this.opts.maxPlayers) return 'Servidor cheio';
    const ghost = token ? this.ghosts.get(token) : undefined;
    if (ghost) this.ghosts.delete(token);
    if (ghost && ghost.expires >= this.tick) name = ghost.name;
    const id = this.nextId++;
    const p: ServerPlayer = {
      id,
      name: this.uniqueName(name || `Jogador ${id}`),
      color: clamp(color, 0, PLAYER_COLORS.length - 1),
      outfit,
      team: -1,
      primaryChoice: primary,
      state: createPlayerState(),
      alive: false,
      sprayCharges: SPRAYS_PER_SPAWN,
      nextSprayTick: 0,
      respawnAt: 0,
      queue: [],
      lastSeq: -1,
      tokens: CMD_BURST,
      using: false,
      lootReadyTick: 0,
      kills: 0,
      points: 0,
      deaths: 0,
      headshots: 0,
      streak: 0,
      bestStreak: 0,
      joinedAt: this.tick,
      ping: 0,
      lastChat: -Infinity,
      lastRadio: -Infinity,
      radioSentAt: [],
      history: [],
      histHead: 0,
      events: [],
      send,
      brain: null,
      deathStreak: 0,
      botChat: null,
      botRadio: null,
      token: randomBytes(16).toString('hex'),
      lastActiveAt: this.now(),
      lastCmd: { buttons: 0, yaw: 0, pitch: 0 },
      ready: this.initialReadiness(),
      wallet: this.zpc.start,
      spawnTick: this.tick,
      shopped: false,
    };
    if (isTeamMode(this.mode)) p.team = this.pickTeam();
    if (ghost && ghost.expires >= this.tick && ghost.matchId === this.matchId) {
      // same match: give the score back (and the side, if it is still free)
      p.kills = ghost.kills;
      p.points = ghost.points;
      p.deaths = ghost.deaths;
      p.headshots = ghost.headshots;
      p.bestStreak = ghost.bestStreak;
      p.wallet = ghost.wallet;
      if (isTeamMode(this.mode) && ghost.team >= 0 && this.mode !== 'zumbi' && this.teamSize(ghost.team) <= this.teamSize(1 - ghost.team)) p.team = ghost.team;
    }
    // Round entry follows token rotation even after the score-restoring ghost is consumed.
    if (token && this.liveElimination() && this.elimination.kind === 'playing' && this.roundEntry.roster.has(token)) {
      this.roundEntry.roster = new Set([...this.roundEntry.roster, p.token]);
    }
    this.players.set(id, p);
    this.setWallet(p, p.wallet);
    p.send(
      JSON.stringify({
        t: 'welcome',
        id,
        time: this.now(),
        roster: this.roster(),
        match: this.matchInfo(),
        maxPlayers: this.opts.maxPlayers,
        token: p.token,
        spectator: null,
        spectators: this.spectatorRoster(),
        ready: p.ready,
        idleKickMs: this.opts.idleKickMs || null,
        idleKickWarmupMs: this.idleTimeoutMs('warmup') || null,
        weatherVolumeMax: this.opts.weatherVolumeMax ?? WEATHER_VOLUME_MAX_DEFAULT,
      }),
    );
    this.broadcastRoster();
    this.emit({ k: 'join', id });
    this.scoreDirty = true;
    this.spawnOnEntry(p);
    this.fillBots();
    this.removeWave(this.waveZombies().slice(0, Math.max(0, this.players.size - ZOMBIE_TSUNAMI_ROOM_CAP)));
    if (this.phase === 'warmup' && this.readyToStart()) this.startMatch();
    return p;
  }

  /** A player joining during the podium gets the full window once the next match starts. */
  private initialReadiness(): Readiness {
    if (!this.opts.requireReady) return CONFIRMED;
    return this.pendingFrom(this.phase === 'podium' ? this.phaseEnds : this.now());
  }

  private pendingFrom(start: number): Readiness {
    const kickMs = this.opts.readyKickMs;
    return { kind: 'pending', kickAt: kickMs ? start + kickMs : null };
  }

  /** Every match starts like a first join. The podium frees the mouse, so the click on "pronto" is how people come back. */
  private askForReady(): void {
    if (!this.opts.requireReady) return;
    const ready = this.pendingFrom(this.now());
    for (const p of this.players.values()) {
      if (p.brain) continue;
      p.ready = ready;
      p.send(JSON.stringify({ t: 'readiness', ready }));
    }
  }

  ready(p: ServerPlayer): void {
    if (!isPending(p) || this.players.get(p.id) !== p) return;
    p.ready = CONFIRMED;
    p.lastActiveAt = this.now();
    this.spawnOnEntry(p);
    if (this.phase === 'warmup' && this.readyToStart()) this.startMatch();
  }

  markActive(p: ServerPlayer): void {
    p.lastActiveAt = this.now();
  }

  private kick(p: ServerPlayer, reason: KickReason): void {
    this.leave(p.id);
    this.opts.onKick?.(p.id, reason);
    // The bot that took the slot may complete the warmup the pending player was holding back.
    if (this.phase === 'warmup' && this.readyToStart()) this.startMatch();
  }

  private kickUnready(reason: KickReason, due: (kickAt: number) => boolean): void {
    for (const p of [...this.players.values()]) if (p.ready.kind === 'pending' && p.ready.kickAt !== null && due(p.ready.kickAt)) this.kick(p, reason);
  }

  /** The podium clock does not count: nobody can move there. */
  private kickIdle(now: number): void {
    const timeout = this.idleTimeoutMs(this.phase);
    if (!timeout) return;
    for (const p of [...this.players.values()]) {
      if (p.brain || isPending(p)) continue;
      if (this.phase === 'podium' || waitsOutRound(this.mode, this.phase, p.alive, p.team)) p.lastActiveAt = now;
      else if (now - p.lastActiveAt >= timeout) this.kick(p, 'idle');
    }
  }

  private idleTimeoutMs(phase: MatchPhase): number {
    if (!this.opts.idleKickMs) return 0;
    return phase === 'warmup' ? (this.opts.idleKickWarmupMs ?? this.opts.idleKickMs) : this.opts.idleKickMs;
  }

  leave(id: number): void {
    const p = this.players.get(id);
    if (!p) return;
    this.removePlayer(p);
    if (!p.brain && this.phase !== 'warmup') this.keepGhost(p);
    this.scoreDirty = true;
    if (this.humanCount() === 0) this.clearTsunami();
    this.fillBots();
    this.broadcastRoster();
    if (this.players.size === 0) this.resetToWarmup();
  }

  /** The one way a player leaves the table (a human leaving or a bot culled): objective dropped, per-player state cleared, everyone told. */
  private removePlayer(p: ServerPlayer): void {
    this.dropObjective(p);
    this.dropBaseCards(p);
    this.players.delete(p.id);
    this.infections.delete(p.id);
    this.zombieHorde = this.zombieHorde.filter((id) => id !== p.id);
    this.risen.delete(p.id);
    this.combat?.forget(p.id);
    this.votes.delete(p.id);
    if (!p.wave) this.emit({ k: 'leave', id: p.id });
  }

  /** A human who leaves mid-match can come back with their score through the token. */
  private keepGhost(p: ServerPlayer): void {
    this.ghosts.set(p.token, {
      name: p.name,
      team: p.team,
      kills: p.kills,
      points: p.points,
      deaths: p.deaths,
      headshots: p.headshots,
      bestStreak: p.bestStreak,
      wallet: p.wallet,
      matchId: this.matchId,
      expires: this.tick + GHOST_TICKS,
    });
    if (this.ghosts.size > 200) this.ghosts.delete(this.ghosts.keys().next().value as string);
  }

  // ------------------------------------------------------------ bots

  private botList(): ServerPlayer[] {
    return this.members().filter((p) => p.brain);
  }

  /** Bots top the server up to `botFill` players, but only while at least one human is online. */
  private fillBots(): void {
    const fill = Math.min(this.opts.botFill ?? 0, 64);
    const humans = this.humanCount();
    const want = humans === 0 ? 0 : Math.max(0, fill - humans);
    let bots = this.botList();
    let changed = false;
    while (bots.length > want) {
      const teams = isTeamMode(this.mode);
      const bigger = this.mode === 'zumbi' ? this.crowdedZombieSide() : this.teamSize(0) >= this.teamSize(1) ? 0 : 1;
      const pick =
        bots.find((b) => !b.alive && (!teams || b.team === bigger)) ?? bots.find((b) => !teams || b.team === bigger) ?? bots[0];
      this.removePlayer(pick);
      bots = this.botList();
      changed = true;
    }
    while (bots.length < want) {
      this.addBot();
      bots = this.botList();
      changed = true;
    }
    if (changed) {
      this.broadcastRoster();
      this.scoreDirty = true;
    }
  }

  private addBot(): void {
    const id = this.nextId++;
    const taken = new Set([...this.players.values()].map((p) => p.name));
    let name = '';
    for (let i = 0; i < BOT_NAMES.length && !name; i++) {
      const n = `BOT ${BOT_NAMES[(this.botName + i) % BOT_NAMES.length]}`;
      if (!taken.has(n)) name = n;
    }
    this.botName++;
    if (!name) name = `BOT ${id}`;
    const team = this.mode === 'zumbi' ? this.zombieSideFor(false) : isTeamMode(this.mode) ? this.pickTeam() : -1;
    const p = this.newBot(id, name, team);
    this.players.set(id, p);
    this.emit({ k: 'join', id });
    if (this.phase !== 'podium' && !this.liveElimination()) this.spawn(p);
  }

  private newBot(id: number, name: string, team: number): ServerPlayer {
    const skill = botSkill(this.opts.botSkill ?? 0.5, this.random);
    return {
      id,
      name,
      color: Math.floor(this.random() * PLAYER_COLORS.length),
      team,
      primaryChoice: PRIMARY_CHOICES[Math.floor(this.random() * PRIMARY_CHOICES.length)],
      outfit: botOutfit(this.random()),
      state: createPlayerState(),
      alive: false,
      sprayCharges: SPRAYS_PER_SPAWN,
      nextSprayTick: 0,
      respawnAt: 0,
      queue: [],
      lastSeq: -1,
      tokens: CMD_BURST,
      using: false,
      lootReadyTick: 0,
      kills: 0,
      points: 0,
      deaths: 0,
      headshots: 0,
      streak: 0,
      bestStreak: 0,
      joinedAt: this.tick,
      ping: 0,
      lastChat: -Infinity,
      lastRadio: -Infinity,
      radioSentAt: [],
      history: [],
      histHead: 0,
      events: [],
      send: () => {},
      brain: new BotBrain(skill),
      deathStreak: 0,
      botChat: newBotChatMemory(),
      botRadio: newTalkMemory<number>(),
      token: '',
      lastActiveAt: 0,
      lastCmd: { buttons: 0, yaw: 0, pitch: 0 },
      ready: CONFIRMED,
      wallet: this.zpc.start,
      spawnTick: 0,
      shopped: false,
    };
  }

  private runBots(): void {
    if (this.phase === 'podium') return;
    const list = [...this.players.values()];
    // Building the env asks for the nav grid, which a room with no bot must not pay for on its first tick.
    if (!list.some((p) => p.brain)) {
      this.escapeDeal = NO_ESCAPE_DEAL;
      return;
    }
    const process = this.zombieBotEnv(list);
    const escape = this.botEscape();
    this.escapeDeal = escape
      ? dealEscapeJobs({ state: escape.state, places: escape.places(), bots: list.filter(p => p.brain), tick: this.tick, operator: process?.operator ?? null, access: this.botCardAccess(), panels: this.map.access?.powerPanels ?? [] }, this.escapeDeal)
      : NO_ESCAPE_DEAL;
    const env: BotEnv = {
      world: this.world,
      nav: navFor(this.map),
      tick: this.tick,
      now: this.now(),
      sightUnits: weatherSightUnits(this.map, this.now(), this.opts.weatherSeed ?? 0),
      inCab: s => this.inCab(s),
      eruption: this.eruption,
      shelterField: mapErupts(this.map) ? shelterFieldOf(navFor(this.map)) : undefined,
      shelterClaims: this.shelterClaims,
      mode: this.mode,
      random: this.random,
      players: list,
      airdrops: this.airdrops,
      carrapeta: this.carrapeta,
      flags: this.flags,
      delivery: this.currentDelivery(),
      ctfBases: this.ctfBases(),
      bomb: this.bomb,
      bombPlaces: this.mode === 'defuse' ? this.bombPlaces() : undefined,
      lunchPlaces: this.mode === 'almoco' ? { attackers: this.attackers, hold: this.flagBases()[1 - this.attackers] } : undefined,
      colleagues: this.colleagues,
      restaurants: this.mode === 'almoco' ? this.map.restaurants.slice(this.lunchRound.target, this.lunchRound.target + 1) : this.map.restaurants,
      interiors: this.map.interiors,
      process,
      escape: escape ?? undefined,
      hazards: escape ? this.hazard?.botHazards : undefined,
      escapeJobs: this.escapeDeal.jobs,
      solids: this.hulks,
      base: this.base ?? undefined,
      calm: this.zombieRoundLive() && this.zombieObjective.phase === 'calm'
        ? { cougher: this.firstCougher()?.state } : undefined,
      roundLive: this.liveElimination() && this.elimination.kind === 'playing',
      supplies: this.map.supplies.map((stand, at) => ({ ...stand, ready: this.supplyReadyAt[at] <= this.tick })),
    };
    if (escape) env.prey = preyOf(env);
    // Survivors stand still through the pause: the round is over, and a roaming goal would walk them off into a shop.
    const pause = this.liveElimination() && this.elimination.kind === 'pause';
    for (const p of list) {
      this.botShop(p);
      if (!p.brain || !p.alive || pause || p.queue.length >= 2) continue;
      p.queue.push(p.brain.think(p, env));
      const cabOrder = p.brain.takeLiftOrder();
      if (cabOrder) this.lift(p, cabOrder);
      if (p.brain.takeSpotted()) this.botRadioSay(p, 'enemySpotted');
    }
  }

  // ------------------------------------------------------------ map vote

  private buildVote(): void {
    const all: VoteOption[] = this.combos.map((c) => ({ ...c }));
    let pool = all.filter((o) => !(o.map === this.mapIndex && o.mode === this.mode));
    if (pool.length === 0) pool = all;
    const def = this.rotation[(this.rotationIndex + 1) % this.rotation.length];
    const first = pool.find((o) => o.map === def.map && o.mode === def.mode) ?? pool[0];
    this.voteOptions = pickVoteOptions(pool, first, VOTE_OPTION_COUNT, this.random);
    this.votes.clear();
  }

  private voteCounts(): number[] {
    const counts = this.voteOptions.map(() => 0);
    for (const [id, o] of this.votes) if (this.players.has(id) && counts[o] !== undefined) counts[o]++;
    return counts;
  }

  /** Records the vote and returns the option voted for, or null when it was ignored (not the podium, a server bot, a bad option or a repeat). */
  vote(p: ServerPlayer, option: number): VoteOption | null {
    const chosen = this.voteOptions[option];
    if (this.phase !== 'podium' || p.brain || isPending(p) || !chosen) return null;
    if (this.votes.get(p.id) === option) return null;
    this.votes.set(p.id, option);
    const msg = JSON.stringify({ t: 'votes', counts: this.voteCounts() });
    for (const q of this.recipients()) q.send(msg);
    return chosen;
  }

  /** Most voted option wins; ties prefer the regular rotation, then chance. No votes: rotation. */
  private voteWinner(): VoteOption {
    const def = this.rotation[(this.rotationIndex + 1) % this.rotation.length];
    if (this.voteOptions.length === 0) return def;
    const counts = this.voteCounts();
    const max = Math.max(...counts);
    if (max <= 0) return this.voteOptions[0];
    const top = counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0);
    if (top.includes(0)) return this.voteOptions[0];
    return this.voteOptions[top[Math.floor(this.random() * top.length)]];
  }

  input(p: ServerPlayer, cmds: Cmd[]): void {
    for (const c of cmds) {
      if (c.seq <= p.lastSeq) continue;
      const tail = p.queue.length ? p.queue[p.queue.length - 1].seq : p.lastSeq;
      if (c.seq <= tail) continue;
      p.queue.push(c);
    }
    if (p.queue.length > MAX_QUEUE) p.queue.splice(0, p.queue.length - MAX_QUEUE);
  }

  spray(p: ServerPlayer): void {
    if (!p.alive || p.state.fallen || p.state.dropping || p.sprayCharges <= 0 || this.tick < p.nextSprayTick || this.phase === 'podium') return;
    const hit = sprayPlacement(this.world, p.state, SPRAY_RANGE);
    if (!hit) return;
    p.sprayCharges--;
    p.nextSprayTick = this.tick + SPRAY_COOLDOWN_TICKS;
    const rainbow = isRainbowSpray(this.random());
    this.emit({
      k: 'spray', id: p.id, left: p.sprayCharges,
      p: [round(hit.x, 10), round(hit.y, 10), round(hit.z, 10)],
      n: [hit.nx, hit.ny, hit.nz], r: round(p.state.yaw, 1e4),
      ...(rainbow ? { rb: 1 as const } : {}),
    });
  }

  /** In an economy match the loadout is locked: the buy menu sells the primary, so a loadout message changes nothing. */
  setLoadout(p: ServerPlayer, primary: WeaponId): void {
    if (this.economyOn()) return;
    p.primaryChoice = primary;
    // An elimination round spawns a revived player before their "pronto?" screen can ask which gun they want,
    // so a pick made during the drop is the gun that lands. Once landed it waits for the next spawn.
    if (p.alive && p.state.dropping && p.state.primary !== primary) giveWeapon(p.state, primary);
  }

  /** On the base people start with the sidearm alone and get equipped in the barracks. Bots do not know the lockers yet, so they come armed. */
  private startsUnarmed(p: ServerPlayer): boolean {
    return this.mode === 'zumbi' && this.map.rewards !== undefined && !p.brain && p.team === SURVIVOR_TEAM;
  }

  /** In an economy match everyone, bots included, spawns with the fixed economy primary; elsewhere the roll they were given. */
  private spawnPrimary(p: ServerPlayer): WeaponId {
    if (this.startsUnarmed(p)) return WEAPON.HAMMER;
    return this.economyOn() ? ECONOMY_SPAWN_PRIMARY : p.primaryChoice;
  }

  chat(p: ServerPlayer, text: string): void {
    if (!text || this.tick - p.lastChat < 60 * 1.2) return;
    p.lastChat = this.tick;
    const msg = JSON.stringify({ t: 'chat', id: p.id, text });
    for (const q of this.recipients()) q.send(msg);
  }

  /** Spam guard: a minimum gap between lines, then a cap per sliding window. Refused lines are dropped silently, as in CS 1.6. */
  private radioAllowed(p: ServerPlayer): boolean {
    const { cooldownMs, maxPerWindow, windowMs } = this.opts.radio ?? { cooldownMs: RADIO_COOLDOWN_MS, maxPerWindow: 0, windowMs: 0 };
    const now = this.now();
    if (now - p.lastRadio < cooldownMs) return false;
    if (maxPerWindow > 0) {
      p.radioSentAt = p.radioSentAt.filter((at) => now - at < windowMs);
      if (p.radioSentAt.length >= maxPerWindow) return false;
      p.radioSentAt.push(now);
    }
    p.lastRadio = now;
    return true;
  }

  /** A radio line goes to the sender's team (everyone in free-for-all) and to spectators watching that side. Returns false when the spam guard refused it. */
  radio(p: ServerPlayer, line: number): boolean {
    if (!this.radioAllowed(p)) return false;
    const msg = JSON.stringify({ t: 'radio', id: p.id, line });
    const teams = isTeamMode(this.mode);
    for (const q of this.players.values()) if (!teams || q.team === p.team) q.send(msg);
    for (const s of this.spectators.values()) {
      if (s.view.kind === 'watching' && (!teams || s.view.team === -1 || s.view.team === p.team)) s.send(msg);
    }
    return true;
  }

  private uniqueName(base: string): string {
    const taken = new Set([...this.players.values()].map((p) => p.name.toLowerCase()));
    if (!taken.has(base.toLowerCase())) return base;
    for (let i = 2; i < 100; i++) {
      const n = `${base.slice(0, 13)}#${i}`;
      if (!taken.has(n.toLowerCase())) return n;
    }
    return `${base.slice(0, 10)}#${Math.floor(this.random() * 9999)}`;
  }

  // ------------------------------------------------------------ match flow

  private matchInfo(): MatchInfo {
    const podium = this.phase === 'podium';
    return {
      phase: this.phase,
      mode: this.mode,
      map: this.mapIndex,
      endsAt: this.phaseEnds,
      teams: [...this.teamScores],
      limit: this.scoreLimit(),
      results: podium ? this.results : undefined,
      winner: podium ? this.winner : undefined,
      next: podium ? this.rotation[(this.rotationIndex + 1) % this.rotation.length] : undefined,
      vote: podium ? { options: this.voteOptions, counts: this.voteCounts() } : undefined,
      respawnMs: this.respawnTicks() * TICK_MS,
      deathBannerMs: this.opts.deathBannerMs ?? DEATH_BANNER_SECONDS * 1000,
      friendlyFire: this.friendlyFire && isTeamMode(this.mode),
      weaponJam: this.weaponJam,
      shield: this.shieldOn,
      weatherSeed: this.opts.weatherSeed ?? 0,
      realms: this.mode === 'zumbi' ? [...ZOMBIE_FACTIONS] : [...this.realms],
      economy: this.economyOn() ? { buyWindowMs: this.zpc.buyWindowMs, balanceStepMs: this.zpc.balanceStepMs } : undefined,
    };
  }

  private broadcastMatch(): void {
    const msg = JSON.stringify({ t: 'match', match: this.matchInfo() });
    for (const p of this.recipients()) p.send(msg);
  }

  private resetScores(): void {
    for (const p of this.players.values()) {
      p.kills = 0;
      p.points = 0;
      p.deaths = 0;
      p.headshots = 0;
      p.streak = 0;
      p.deathStreak = 0;
      p.bestStreak = 0;
    }
    this.teamScores[0] = 0;
    this.teamScores[1] = 0;
    this.scoreDirty = true;
  }

  private liveElimination(): boolean {
    return this.phase === 'live' && isEliminationMode(this.mode);
  }

  /**
   * Who may take a place in the round now. In zombie process the calm takes arrivals from start to end, as survivors, and
   * once the first zombie rose anyone new joins the horde (see `spawnOnEntry`) at any moment, since the round can last eight minutes.
   */
  private mayEnterRound(p: ServerPlayer): boolean {
    if (!this.liveElimination() || this.elimination.kind !== 'playing' || this.roundEntry.roster.has(p.token)) return false;
    if (this.mode === 'zumbi') return true;
    return lateJoinOpen(this.roundEntry.startedAt, this.now());
  }

  private spawnOnEntry(p: ServerPlayer): void {
    if (this.phase === 'podium' || isPending(p)) return;
    if (this.liveElimination()) {
      if (!this.mayEnterRound(p)) {
        this.waitOutRespawn(p);
        return;
      }
      this.roundEntry.roster = new Set([...this.roundEntry.roster, p.token]);
      p.lastActiveAt = this.now();
      if (this.mode === 'zumbi' && !this.zombieCalm()) this.joinHorde(p);
    }
    this.spawn(p);
  }

  /** Someone who was in this round and comes back is not spawned by the entry. A zombie respawn is the only way back, so they wait it out. */
  private waitOutRespawn(p: ServerPlayer): void {
    if (this.elimination.kind !== 'playing' || !this.roundEntry.roster.has(p.token)) return;
    p.respawnAt = this.tick + this.deathTicks(p);
  }

  /** A newcomer after the first rise joins the horde at once: the same side and spawn as a zombie released from it. */
  private joinHorde(p: ServerPlayer): void {
    p.team = ZOMBIE_TEAM;
    this.broadcastRoster();
  }

  private updateElimination(): void {
    if (!this.liveElimination()) return;
    const round = this.elimination;
    const now = this.now();
    const teams = isTeamMode(this.mode);
    if (round.kind !== 'playing') {
      if (round.kind === 'pause' && now < round.nextAt) return;
      const ready = [...this.players.values()].filter(p => !isPending(p));
      if (ready.length < 2) {
        if (round.kind === 'pause') this.elimination = { kind: 'waiting', number: round.number };
        for (const p of ready) p.alive = false;
        return;
      }
      // A round never opens in a warning or a flood: it waits for the volcano to be quiet.
      if (!canStartEliminationRound(round, ready.length, now) || this.eruption.kind !== 'quiet') return;
      if (this.mode === 'zumbi') {
        this.openZombieRound(round.number + 1, ready);
        return;
      }
      if (teams && ready.every(p => p.team === ready[0].team)) {
        const player = ready[ready.length - 1];
        player.team = 1 - player.team;
        this.emit({ k: 'team', id: player.id, team: player.team, auto: 1 });
        this.broadcastRoster();
      }
      this.elimination = { kind: 'playing', number: round.number + 1, endsAt: eliminationRoundEnd(now, this.phaseEnds) };
      this.roundEntry = { startedAt: now, roster: new Set(ready.map(p => p.token)) };
      this.lootBags = [];
      this.firstBloodOpen = true;
      for (const p of ready) {
        p.queue.length = 0;
        p.using = false;
        p.lastActiveAt = now; // the join window and the pause between rounds are not idle time
        this.spawn(p);
      }
      return;
    }
    if (this.mode === 'zumbi') {
      const winner = this.stepZombieRound();
      if (winner !== undefined) this.closeRound(round.number, winner);
      return;
    }
    const timedOut = now >= round.endsAt;
    const aliveGroups = [...this.players.values()].filter(p => p.alive).map(p => teams ? p.team : p.id);
    const outcome = eliminationOutcome(aliveGroups);
    if (outcome === undefined && !timedOut) return;
    const winner = outcome === undefined ? eliminationTimeoutOutcome(aliveGroups) : outcome;
    this.closeRound(round.number, winner);
  }

  /** The pause after a round, and the point of its winner: a team, a player in LMS, or nobody. */
  private closeRound(number: number, winner: number | null): void {
    this.elimination = { kind: 'pause', number, winner, nextAt: this.now() + ELIMINATION_PAUSE_MS };
    if (this.base) this.resetBase();
    this.lootBags = [];
    this.infections.clear();
    this.zombieHorde = [];
    this.clearTsunami();
    for (const p of this.players.values()) {
      p.state.coughing = false;
      p.state.rooted = false;
    }
    if (winner === null) return;
    const player = this.players.get(winner);
    const score = isTeamMode(this.mode) ? ++this.teamScores[winner] : player ? ++player.points : 0;
    this.scoreDirty = true;
    if (score >= ELIMINATION_WIN_ROUNDS) this.endPending = true;
  }

  // ------------------------------------------------------------ zombie process

  private isZombie(p: ServerPlayer): boolean {
    return this.mode === 'zumbi' && p.team === ZOMBIE_TEAM;
  }

  private zombieRoundLive(): boolean {
    return this.mode === 'zumbi' && this.phase === 'live' && this.elimination.kind === 'playing';
  }

  /** The side of one more player: a zombie while the head count asks for one, unless this player must fill the survivors. */
  private zombieSideFor(survivorFirst: boolean): number {
    if (this.zombieRoundLive() && this.zombieObjective.phase === 'calm') return SURVIVOR_TEAM;
    const zombies = this.teamSize(ZOMBIE_TEAM) + this.zombieHorde.length;
    return !survivorFirst && zombies < zombieCount(this.members().length + 1, hordeRules(this.map)) ? ZOMBIE_TEAM : SURVIVOR_TEAM;
  }

  /** The side a leaving bot is taken from, so the head count still holds without it. */
  private crowdedZombieSide(): number {
    return this.teamSize(ZOMBIE_TEAM) > zombieCount(this.members().length - 1, hordeRules(this.map)) ? ZOMBIE_TEAM : SURVIVOR_TEAM;
  }

  private openZombieRound(number: number, ready: readonly ServerPlayer[]): void {
    const now = this.now();
    this.elimination = { kind: 'playing', number, endsAt: 0 };
    this.zombieObjective = startZombieObjective(this.tick);
    this.duskAt = null;
    this.infections.clear();
    this.cureRisen();
    this.zombieHorde = drawZombieHorde(ready.map((p) => ({ id: p.id, bot: p.brain !== null })), hordeRules(this.map), this.random);
    this.resetBase();
    this.desk?.interrupt(DESK_START);
    this.roundEntry = { startedAt: now, roster: new Set(ready.map((p) => p.token)) };
    this.lootBags = [];
    this.firstBloodOpen = true;
    const opening = ready.filter((p) => !this.zombieHorde.includes(p.id));
    const { terminal } = this.map;
    const spots = terminal ? scatterFootings(navFor(this.map), terminal, opening.length, this.random) : [];
    for (const p of ready) {
      p.team = SURVIVOR_TEAM;
      p.alive = false;
      p.queue.length = 0;
      p.using = false;
      p.lastActiveAt = now;
    }
    this.broadcastRoster();
    opening.forEach((p, index) => this.spawn(p, spots[index]));
  }

  private cureRisen(): void {
    for (const id of this.risen) {
      const p = this.players.get(id);
      if (p) p.team = SURVIVOR_TEAM;
    }
    this.risen.clear();
  }

  private firstCougher(): ServerPlayer | undefined {
    const objective = this.zombieObjective;
    const p = objective.phase === 'calm' && objective.ill !== null ? this.players.get(objective.ill) : undefined;
    return p?.alive ? p : undefined;
  }

  private stepCalm(): void {
    const objective = this.zombieObjective;
    if (objective.phase !== 'calm' || this.tick < objective.illAtTick || this.firstCougher()) return;
    const p = drawFirstIll([...this.players.values()].filter((p) => p.alive), this.random);
    if (!p) return;
    this.zombieObjective = { ...objective, ill: p.id };
    this.infections.set(p.id, firstIllness(this.tick));
    p.state.coughing = true;
    p.state.rooted = true;
    this.emit({ k: 'infection', what: 'cough', id: p.id, by: null });
  }

  private startOutbreak(): void {
    if (this.elimination.kind !== 'playing') return;
    const now = this.now();
    this.zombieObjective = riseZombieObjective(this.tick);
    this.elimination = { ...this.elimination, endsAt: zombieRoundEnd(now, this.map.escape) };
    this.roundEntry.startedAt = now;
    this.duskAt = now;
    this.nextHordeTick = this.tick + ZOMBIE_HORDE_GAP_TICKS;
    this.tsunami = armTsunami(this.tick, tsunamiRules(this.map), this.random);
    for (const p of this.players.values()) p.brain?.reset();
    this.emit({ k: 'alarm', what: 'round' });
  }

  private releaseHorde(): void {
    if (this.tick < this.nextHordeTick) return;
    const id = this.zombieHorde.shift();
    const p = id === undefined ? undefined : this.players.get(id);
    if (!p) return;
    this.nextHordeTick = this.tick + ZOMBIE_HORDE_GAP_TICKS;
    p.team = ZOMBIE_TEAM;
    this.broadcastRoster();
    this.spawn(p);
  }

  /** One tick of a playing round. Answers its winner, null for a void round, or undefined while it goes on. */
  private stepZombieRound(): number | null | undefined {
    if (this.zombieObjective.phase === 'calm') {
      // Calm has no zombie yet, so the round can only be void: with fewer than two players, or nobody left alive who
      // could fall ill and rise. Nobody can win it as a zombie before a zombie exists.
      const connected = [...this.players.values()].filter((p) => !isPending(p));
      if (connected.length < 2 || !connected.some((p) => p.alive)) return null;
      this.stepCalm();
    }
    this.stepInfections();
    if (this.zombieObjective.phase === 'calm' || this.elimination.kind !== 'playing') return undefined;
    this.releaseHorde();
    const survivors = [...this.players.values()].filter((p) => p.team === SURVIVOR_TEAM && p.alive && !p.state.fallen);
    this.stepZombieTsunami(survivors, this.elimination.endsAt);
    const { terminal, escape } = this.map;
    if (!terminal) return null;
    const before = this.zombieObjective.phase;
    const step = stepZombieObjective(this.zombieObjective, { terminal, escape, byAir: this.map.rescue !== undefined }, survivors.map((p) => ({
      id: p.id, using: p.using, onGround: p.state.onGround, x: p.state.x, y: p.state.y, z: p.state.z,
    })), this.tick);
    this.zombieObjective = step.objective;
    if (before === 'survive' && step.objective.phase === 'reboot') this.emit({ k: 'alarm', what: 'reboot' });
    return zombieOutcome({
      phase: step.objective.phase, survivors: survivors.length,
      zombiesConnected: this.teamSize(ZOMBIE_TEAM) + this.zombieHorde.length, won: step.won || this.flownOut,
      timedOut: this.now() >= this.elimination.endsAt,
    });
  }

  /** The Tsunami de Zumbis of the round: the alarm, the wave stepping out of one side, the bodies it leaves and its end. */
  private stepZombieTsunami(survivors: readonly ServerPlayer[], roundEndsAtMs: number): void {
    this.removeWave(this.waveZombies().filter((p) => !p.alive && this.tick >= p.respawnAt));
    const roundEndsAt = this.tick + Math.round((roundEndsAtMs - this.now()) / TICK_MS);
    const { tsunami, event } = stepTsunami(this.tsunami, { tick: this.tick, roundEndsAt, survivors: survivors.length }, tsunamiRules(this.map), this.random);
    this.tsunami = tsunami;
    switch (event) {
      case 'warn':
        this.emit({ k: 'alarm', what: 'tsunami' });
        return;
      case 'hit':
        this.tsunamiSide = waveMouths(this.world, this.map.ductMouths ?? [], survivors.map((p) => p.state));
        this.tsunamiReleased = 0;
        this.hurryHorde();
        return;
      case 'release':
        this.releaseWaveZombie(survivors);
        return;
      case 'end':
        this.removeWave(this.waveZombies());
        return;
      case null:
        return;
    }
  }

  /** The wave is on: the fallen of the round's own horde are back soon, to ride it. */
  private hurryHorde(): void {
    for (const p of this.members()) {
      if (this.isZombie(p) && !p.alive) p.respawnAt = Math.min(p.respawnAt, this.tick + this.deathTicks(p));
    }
  }

  private releaseWaveZombie(survivors: readonly ServerPlayer[]): void {
    if (this.players.size >= ZOMBIE_TSUNAMI_ROOM_CAP) return;
    const id = this.nextId++;
    const turn = this.tsunamiReleased++;
    const p: ServerPlayer = { ...this.newBot(id, `fork() #${turn + 1}`, ZOMBIE_TEAM), wave: true, botChat: null, botRadio: null };
    this.players.set(id, p);
    this.broadcastRoster();
    this.spawn(p, this.waveFooting(survivors, turn));
  }

  /** The mouths of the wave's side take turns, so it pours out of one place without stacking up in one grille. */
  private waveFooting(survivors: readonly ServerPlayer[], turn: number): Footing | undefined {
    const side = this.tsunamiSide;
    if (side.length === 0) return undefined;
    const watchers = survivors.map((p) => p.state);
    const others = [...this.players.values()].filter((p) => p.alive).map((p) => p.state);
    const next = mouthFooting(this.world, [side[turn % side.length]], watchers, others);
    return next ?? mouthFooting(this.world, side, watchers, others) ?? undefined;
  }

  private waveZombies(): ServerPlayer[] {
    return [...this.players.values()].filter((p) => p.wave);
  }

  private removeWave(zombies: readonly ServerPlayer[]): void {
    if (zombies.length === 0) return;
    for (const p of zombies) this.removePlayer(p);
    this.broadcastRoster();
    this.scoreDirty = true;
  }

  private clearTsunami(): void {
    this.tsunami = NO_TSUNAMI;
    this.removeWave(this.waveZombies());
  }

  /** How long a death keeps a player out: a wave zombie only lies there a moment, and the horde rides a wave back sooner. */
  private deathTicks(p: ServerPlayer): number {
    if (p.wave) return Math.round(ZOMBIE_TSUNAMI_CORPSE_MS / TICK_MS);
    const usual = this.respawnTicks();
    return this.isZombie(p) && this.tsunami.phase === 'wave' ? Math.min(usual, Math.round(ZOMBIE_TSUNAMI_RETURN_MS / TICK_MS)) : usual;
  }

  private stepInfections(): void {
    for (const [id, before] of this.infections) {
      const p = this.players.get(id);
      if (!p) continue;
      const { infection, event } = stepInfection(before, this.tick);
      if (!event || before.kind === 'meter') continue;
      this.infections.set(id, infection);
      if (event === 'fall') this.fallInfected(p, before.by);
      else this.riseAsZombie(p, before.by);
    }
  }

  /** The first ill (`by` null) was drawn, not beaten: their fall is nobody's kill and no death of theirs. */
  private fallInfected(p: ServerPlayer, by: number | null): void {
    p.state.coughing = false;
    p.state.fallen = true;
    this.emit({ k: 'infection', what: 'fall', id: p.id, by });
    if (by === null) return;
    p.deaths++;
    p.streak = 0;
    const biter = this.players.get(by);
    if (biter) {
      biter.kills++;
      biter.streak++;
      biter.bestStreak = Math.max(biter.bestStreak, biter.streak);
    }
    this.scoreDirty = true;
  }

  private riseAsZombie(p: ServerPlayer, by: number | null): void {
    this.infections.delete(p.id);
    this.risen.add(p.id);
    p.team = ZOMBIE_TEAM;
    becomeZombie(p.state, hordeRules(this.map));
    this.dropBaseCards(p);
    p.brain?.reset();
    this.broadcastRoster();
    this.emit({ k: 'infection', what: 'rise', id: p.id, by });
    if (this.zombieObjective.phase === 'calm') this.startOutbreak();
  }

  /** A claw that left its victim standing passes the infection on. */
  private infect(victim: ServerPlayer, by: ServerPlayer): void {
    if (!this.zombieRoundLive() || !victim.alive || victim.team !== SURVIVOR_TEAM || this.rewards?.immune(victim.id)) return;
    const before = this.infections.get(victim.id) ?? HEALTHY;
    const after = clawInfection(before, by.id, this.tick);
    this.infections.set(victim.id, after);
    if (before.kind !== 'meter' || after.kind !== 'cough') return;
    victim.state.coughing = true;
    this.emit({ k: 'infection', what: 'cough', id: victim.id, by: by.id });
  }

  /** What the bots read of the round. While nobody holds the terminal, one survivor bot is told to. */
  private zombieBotEnv(players: readonly ServerPlayer[]): BotEnv['process'] {
    const { terminal } = this.map;
    if (!terminal || !this.zombieRoundLive() || this.zombieObjective.phase === 'calm') return undefined;
    const objective = this.zombieObjective;
    const operator = objective.phase === 'reboot'
      ? objective.hold?.by ?? pickRebooter(players.filter((p) => p.brain && p.team === SURVIVOR_TEAM && p.alive), terminal)
      : null;
    const doses = this.antidotes().filter((_, at) => this.antidoteReadyAt[at] <= this.tick);
    const infected = new Map([...this.infections].map(([id, infection]) => [id, infectionPercent(infection)]));
    const escape = objective.phase === 'escape' ? this.map.escape : undefined;
    const radiationCough = (id: number) => {
      const illness = this.infections.get(id);
      return illness?.kind === 'cough' && illness.radiation === true;
    };
    return { terminal, operator, doses, infected, escape, radiationCough };
  }

  private zombieSnapshot(): ZombieSnapshot | undefined {
    if (!this.zombieRoundLive() || this.elimination.kind !== 'playing') return undefined;
    const objective = this.zombieObjective;
    const hold = objective.phase === 'reboot' ? objective.hold : null;
    const wave = tsunamiSpan(this.tsunami);
    return {
      phase: objective.phase,
      until: objective.phase === 'survive' ? this.msAt(objective.unlocksAtTick) : this.elimination.endsAt,
      ...(this.duskAt === null ? {} : { dusk: this.duskAt }),
      ...(this.firstCougher() ? { coughing: true } : {}),
      ...(hold ? { reboot: { by: hold.by, doneAt: this.msAt(hold.doneAtTick) } } : {}),
      ...(wave ? { tsunami: { hitsAt: this.msAt(wave.hitsAt), until: this.msAt(wave.endsAt) } } : {}),
    };
  }

  /** The map's antidote cabinets, which only zombie process serves. */
  private antidotes(): readonly AntidotePoint[] {
    return this.mode === 'zumbi' ? this.map.antidotes ?? [] : [];
  }

  /**
   * USE held at a cabinet. A survivor whose meter has started and not filled washes it out, and the cabinet mixes the
   * next dose. A cabinet serves one standing survivor with a partial meter or a radiation cough per tick.
   */
  private updateAntidotes(): void {
    if (!this.zombieRoundLive()) return;
    const points = this.antidotes();
    for (const p of this.players.values()) {
      if (!p.using || p.state.pace === 0) continue;
      const at = antidoteAt(points, p.state);
      if (at < 0 || this.antidoteReadyAt[at] > this.tick) continue;
      const infection = this.infections.get(p.id) ?? HEALTHY;
      if (!takesAntidote({ ...p.state, alive: p.alive, zombie: this.isZombie(p) }, infection, true)) continue;
      this.infections.delete(p.id);
      p.state.coughing = false;
      if (infection.kind === 'cough') this.hazard?.clearDose(p.id);
      this.antidoteReadyAt[at] = this.tick + ANTIDOTE_COOLDOWN_TICKS;
      this.emit({ k: 'antidote', id: p.id, at });
    }
  }

  /** Per cabinet: 0 while it holds a dose, otherwise the server ms when it holds the next. */
  private antidoteSnapshot(): number[] {
    return this.antidoteReadyAt.map((readyAt) => (readyAt > this.tick ? this.msAt(readyAt) : 0));
  }

  /** The snapshot field `inf` of one player: their own meter and the end of the stage they are in. */
  private infectionSnapshot(id: number): string {
    const infection = this.infections.get(id);
    if (!infection) return '';
    const until = infection.kind === 'cough' ? infection.endsAtTick : infection.kind === 'fallen' ? infection.risesAtTick : 0;
    return `,"inf":[${infectionPercent(infection)},${this.msAt(until)}]`;
  }

  /** Zombies entering the world step out of a duct mouth. */
  private zombieFooting(p: ServerPlayer): Footing | null {
    const others = [...this.players.values()].filter((q) => q !== p && q.alive);
    const states = others.map((q) => q.state);
    const mouth = this.isZombie(p)
      ? mouthFooting(this.world, this.map.ductMouths ?? [], others.filter((q) => q.team === SURVIVOR_TEAM && !q.state.fallen).map((q) => q.state), states)
      : null;
    return mouth ?? baseFooting(navFor(this.map), this.flagBases()[p.team], this.map.terminal ?? { x: 0, y: 0, z: 0 }, states);
  }

  private eliminationSnapshot(): EliminationSnapshot | undefined {
    if (!this.liveElimination()) return;
    const alive = this.members().filter(p => p.alive && !p.state.fallen);
    return {
      ...this.elimination,
      alive: alive.length,
      teamsAlive: isTeamMode(this.mode) ? [alive.filter(p => p.team === 0).length, alive.filter(p => p.team === 1).length] : null,
    };
  }

  private updateLead(): void {
    if (this.phase !== 'live') return;
    const scores: (readonly [number, number])[] = isTeamMode(this.mode) ? [...this.teamScores.entries()]
      : [...this.players.values()].filter(p => !isPending(p))
        .map(p => [p.id, hasPlayerPoints(this.mode) ? p.points : p.kills] as const);
    const leader = outrightLeader(scores);
    const announcement = leadAnnouncement(this.lead, leader, this.now());
    if (!announcement) return;
    this.lead = announcement;
    // The score is read now, not from the throttled score broadcast, so the banner never shows a stale total.
    const score = scores.find(([id]) => id === announcement.announced)?.[1] ?? 0;
    this.emit({ k: 'lead', what: announcement.what, leader: announcement.announced, score });
  }

  startMatch(): void {
    this.resetObjectives();
    this.syncSpectators();
    this.matchId++;
    this.realms = realmPairFor(this.matchId, this.opts.weatherSeed ?? 0);
    this.phase = 'live';
    this.firstBloodOpen = true;
    this.phaseEnds = this.now() + this.opts.matchMs;
    this.airdrops = [];
    this.lootBags = [];
    this.supplyReadyAt = this.map.supplies.map(() => 0);
    this.resetBase();
    this.nextAirdropAt = this.now() + (this.opts.airdropFirstMs ?? 25_000);
    this.nextExtraAirdropAt = this.nextAirdropAt + AIRDROP_EXTRA_FIRST_DELAY_MS;
    for (const p of this.players.values()) this.setWallet(p, this.zpc.start);
    this.endPending = false;
    this.resetScores();
    this.elimination = { kind: 'waiting', number: 0 };
    this.lead = { announced: null, at: -Infinity };
    // Time idle in the warmup does not eat into the match's shorter idle timeout.
    for (const p of this.players.values()) p.lastActiveAt = this.now();
    this.balanceTeams();
    this.broadcastRoster();
    if (this.liveElimination()) {
      for (const p of this.players.values()) p.alive = false;
      this.updateElimination();
    } else {
      for (const p of this.players.values()) this.spawn(p);
    }
    if (this.mode === 'ctf') {
      this.expressQueue = expressAtTicks(this.tick, Math.floor(this.opts.matchMs / TICK_MS), Array.from({ length: EXPRESS_PER_MATCH }, () => this.random()));
      this.drawDelivery();
    }
    if (this.mode === 'carrapeta') {
      this.frenzyQueue = frenzyAtTicks(this.tick, Math.floor(this.opts.matchMs / TICK_MS), Array.from({ length: BATATA_PER_MATCH }, () => this.random()));
      this.updateCarrapeta();
    }
    if (mapErupts(this.map)) {
      const duration = Math.floor(this.opts.matchMs / TICK_MS);
      this.eruptionEnd = this.tick + duration;
      this.eruptionQueue = eruptionAtTicks(this.tick, duration, ERUPTION_SCORE_SHARES.map(() => this.random()));
    }
    this.broadcastMatch();
    this.botsGreetRound();
  }

  private endMatch(): void {
    if (this.risen.size > 0) {
      this.cureRisen();
      this.broadcastRoster();
    }
    if (this.mode === 'defuse' && this.bomb.kind === 'planted') this.scoreBomb(this.attackers);
    this.scoreCarrapetaTime();
    if (this.frenzy.kind === 'frenzy') this.emit({ k: 'frenzy', what: 'off' });
    if (this.express.kind === 'on') this.emit({ k: 'express', on: 0 });
    this.resetObjectives();
    this.phase = 'podium';
    this.phaseEnds = this.now() + this.opts.podiumMs;
    this.endPending = false;
    const [a, b] = this.teamScores;
    this.winner = !isTeamMode(this.mode) || a === b ? -1 : a > b ? 0 : 1;
    if (this.winner >= 0) this.botSay(this.randomBot(this.winner), 'teamWin');
    this.results = [...this.players.values()]
      .filter((p) => !isPending(p))
      .sort((a, b) => b.points - a.points || b.kills - a.kills || a.deaths - b.deaths || b.headshots - a.headshots || a.joinedAt - b.joinedAt)
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        outfit: p.outfit,
        kills: p.kills,
        points: hasPlayerPoints(this.mode) ? p.points : undefined,
        deaths: p.deaths,
        hs: p.headshots,
        best: p.bestStreak,
        team: p.team,
        bot: p.brain ? 1 : 0,
      }));
    for (const p of this.players.values()) {
      p.alive = false;
      p.queue.length = 0;
    }
    if (hasPlayerPoints(this.mode)) {
      const [first, second] = this.results;
      if (first && first.points !== second?.points && (this.mode !== 'lms' || first.points)) this.winner = first.id;
    }
    this.airdrops = [];
    this.lootBags = [];
    this.buildVote();
    this.broadcastMatch();
    // After the results: a kick refills bots, and those must not show up on a podium they never played.
    this.kickUnready('podium', () => true); // only players with a kick deadline: the ready kick is on
  }

  private nextMap(): void {
    const choice = this.voteWinner();
    this.rotationIndex++;
    this.mapIndex = choice.map;
    this.map = getMap(choice.map);
    this.world = this.worlds[choice.map];
    this.mode = choice.mode;
    this.resetObjectives();
    this.syncSpectators();
    this.voteOptions = [];
    this.votes.clear();
    for (const p of this.players.values()) this.clearHistory(p);
    this.askForReady();
    if (this.readyToStart()) this.startMatch();
    else {
      this.phase = 'warmup';
      this.phaseEnds = 0;
      this.resetScores();
      this.balanceTeams();
      this.broadcastRoster();
      for (const p of this.players.values()) this.spawn(p);
      this.broadcastMatch();
    }
  }

  private resetToWarmup(): void {
    this.resetObjectives();
    this.syncSpectators();
    this.phase = 'warmup';
    this.phaseEnds = 0;
    this.airdrops = [];
    this.lootBags = [];
    this.results = [];
    this.teamScores[0] = 0;
    this.teamScores[1] = 0;
    this.endPending = false;
  }

  // ------------------------------------------------------------ spawning

  private spawn(p: ServerPlayer, opening?: Footing): void {
    if (isPending(p)) return;
    this.releaseShelter(p.id);
    this.dropObjective(p);
    const footing = opening ?? (spawnsOnFoot(this.mode) ? this.zombieFooting(p) : null);
    if (footing) {
      spawnState(p.state, footing.x, footing.y, footing.z, footing.yaw, this.spawnPrimary(p));
      p.state.dropping = false;
      p.state.onGround = true;
      p.state.pitch = 0;
      if (this.isZombie(p)) becomeZombie(p.state, p.wave ? { ...hordeRules(this.map), health: ZOMBIE_TSUNAMI_HEALTH } : hordeRules(this.map));
      else if (this.startsUnarmed(p)) {
        p.state.weapon = p.state.secondary;
        p.state.lastWeapon = WEAPON.HAMMER;
      }
      this.enterWorld(p);
      return;
    }
    const a = this.map.dropArea;
    const teams = isTeamMode(this.mode);
    if (teams && !this.liveElimination()) {
      // CS-style autobalance: on respawn, move from a side that is 2+ players bigger
      if (p.team < 0 || this.teamSize(p.team) - this.teamSize(1 - p.team) >= 2) {
        const before = p.team;
        p.team = this.pickTeam(p);
        if (before >= 0 && before !== p.team) {
          this.emit({ k: 'team', id: p.id, team: p.team, auto: 1 });
          this.broadcastRoster();
        }
      }
    }
    // TDM: each side skydives in over its own half of the map (team 0 north, team 1 south)
    const minZ = teams && p.team === 1 ? 150 : a.minZ;
    const maxZ = teams && p.team === 0 ? -150 : a.maxZ;
    // Both teams' sites, not just the active pair: nobody drops next to a site, whichever side attacks.
    const sites = this.mode === 'defuse' ? allBombSites(this.map, this.bombBases()) : null;
    const enemies = [...this.players.values()]
      .filter((q) => q !== p && q.alive && (!teams || q.team !== p.team))
      .map((q) => q.state);
    const hasClearLine = (eye: Vec3, enemy: PlayerState) =>
      hasLineOfSight(this.world, eye.x, eye.y, eye.z, enemy, sightHeights(enemy.stance));
    const standingEye = eyeHeight({ stance: STANCE.STAND });
    let best: { x: number; z: number; score: number } | null = null;
    for (let i = 0; i < SPAWN_DRAW_LIMIT; i++) {
      // The sites leave less room outside the keep-out area. Keep drawing if all candidates are inside it.
      if (i >= 12 && best && (best.score >= 0 || !sites)) break;
      const x = a.minX + this.random() * (a.maxX - a.minX);
      const z = minZ + this.random() * (maxZ - minZ);
      // A landing over lava burns, so such a spot is drawn again rather than scored.
      if (overLava(this.map, x, z)) continue;
      // In the flood a landing on the floor burns too, so only a dry spot above the lava is drawn.
      if (this.lowFloorLost(this.groundY(x, this.map.dropHeight, z))) continue;
      // ...and so does one over a lift shaft: the glass hides its inside from every rival's line, which the score likes
      if (overLift(this.map.lifts, x, z)) continue;
      const score = sites
        ? bombSpawnScore(
          enemies.reduce((nearest, enemy) => Math.min(nearest, Math.hypot(enemy.x - x, enemy.z - z)), 1e9),
          Math.min(...sites.map(site => Math.hypot(site.x - x, site.z - z))),
        )
        : enemies.length === 0
          ? Infinity
          : spawnScore({ x, y: this.groundY(x, this.map.dropHeight, z) + standingEye, z }, enemies, hasClearLine);
      if (best === null || score > best.score) best = { x, z, score };
    }
    // In the flood a spawn that the draws found no dry spot for lands on a standing place above the lava, or waits for the end.
    const shelter = best === null && this.floorLost() ? this.eruptionLanding() : null;
    if (best === null && this.floorLost() && shelter === null) {
      // Waits under the flood, and comes back when it is over (a warning waits through its flood too).
      p.alive = false;
      p.respawnAt = this.eruption.kind === 'warning' ? this.eruption.untilTick + ERUPTION_FLOOD_SECONDS * TICK_RATE : this.eruption.kind === 'flood' ? this.eruption.untilTick : this.tick;
      return;
    }
    const landing = best ?? shelter ?? { x: a.minX, z: minZ };
    const yaw = Math.atan2(landing.x, landing.z);
    spawnState(p.state, landing.x, this.map.dropHeight, landing.z, yaw, this.spawnPrimary(p));
    this.enterWorld(p);
  }

  /** A body is in place: the life of its player starts. */
  private enterWorld(p: ServerPlayer): void {
    p.alive = true;
    p.spawnTick = this.tick;
    p.shopped = false;
    if (this.economyOn()) {
      p.events.push({ k: 'buyopen', until: this.now() + this.zpc.buyWindowMs });
    }
    p.sprayCharges = SPRAYS_PER_SPAWN;
    p.nextSprayTick = 0;
    p.brain?.reset();
    this.clearHistory(p);
    this.combat?.spawn(this.combatWho(p), [p.state.x, p.state.y, p.state.z]);
  }

  private combatWho(p: ServerPlayer): CombatWho {
    return { id: p.id, name: p.name, bot: p.brain !== null };
  }

  private clearHistory(p: ServerPlayer): void {
    p.history.length = 0;
    p.histHead = 0;
  }

  // ------------------------------------------------------------ combat

  private historyAt(p: ServerPlayer, time: number): HistoryEntry | null {
    const h = p.history;
    if (h.length === 0) return null;
    // entries are stored in a ring; build ordered view lazily (small)
    const n = h.length;
    const start = n < HISTORY ? 0 : p.histHead;
    let prev: HistoryEntry | null = null;
    for (let i = 0; i < n; i++) {
      const e = h[(start + i) % n];
      if (e.time >= time) {
        if (!prev) return e;
        const t = (time - prev.time) / Math.max(1, e.time - prev.time);
        return {
          time,
          x: prev.x + (e.x - prev.x) * t,
          y: prev.y + (e.y - prev.y) * t,
          z: prev.z + (e.z - prev.z) * t,
          yaw: t < 0.5 ? prev.yaw : e.yaw,
          stance: t < 0.5 ? prev.stance : e.stance,
          lean: prev.lean + (e.lean - prev.lean) * t,
          hittable: prev.hittable && e.hittable,
          shieldRaised: t < 0.5 ? prev.shieldRaised : e.shieldRaised,
        };
      }
      prev = e;
    }
    return prev;
  }

  private recordHistory(): void {
    const time = this.now();
    for (const p of this.players.values()) {
      const s = p.state;
      const e: HistoryEntry = {
        time,
        x: s.x,
        y: s.y,
        z: s.z,
        yaw: s.yaw,
        stance: s.stance,
        lean: s.lean,
        shieldRaised: shieldRaised(s),
        hittable: p.alive && !isUntouchable(s, this.inCab(s)),
      };
      if (p.history.length < HISTORY) p.history.push(e);
      else {
        p.history[p.histHead] = e;
        p.histHead = (p.histHead + 1) % HISTORY;
      }
    }
  }

  /** The cab is a safe room, for whoever rides it on their own commands' clock: nobody in it can be shot, and a shot fired from it hurts nobody, glass or not. A called cab waits with its doors open for as long as nobody sends it, so it shelters nobody. */
  private inCab(s: { x: number; y: number; z: number; lift: number }): boolean {
    if (this.map.lifts.some((lift) => lift.called)) return false;
    return s.lift >= 0 || inLiftCab(this.map.lifts, s.x, s.y, s.z, this.tick);
  }

  /** What a bot's trigger pull was aimed at, for the combat log: null for humans and for bots with no target. */
  private combatTarget(p: ServerPlayer): ShotTarget | null {
    if (!p.brain) return null;
    const q = this.players.get(p.brain.diagnosis.target);
    return q ? { id: q.id, protect: q.state.protect, inCab: this.inCab(q.state) } : null;
  }

  private handleShot(p: ServerPlayer, shot: ShotInfo, interp: number): void {
    const def = weaponDef(shot.weapon);
    const now = this.now();
    const t = clamp(interp, now - LAGCOMP_MAX_MS, now);
    const targets: { q: ServerPlayer; x: number; y: number; z: number; yaw: number; stance: Stance; lean: number; shieldRaised: boolean }[] = [];
    const shooterSafe = this.inCab(p.state);
    for (const q of this.players.values()) {
      if (shooterSafe || q === p || !q.alive || isUntouchable(q.state, this.inCab(q.state))) continue;
      if (!carrapetaEnemies(this.carrapeta, p.id, q.id)) continue;
      if (!this.friendlyFire && this.sameTeam(p, q)) continue; // bullets pass through teammates unless friendly fire is on
      const h = this.historyAt(q, t);
      if (h && !h.hittable) continue;
      const { x, y, z, yaw, stance, lean } = h ?? q.state;
      targets.push({ q, x, y, z, yaw, stance, lean, shieldRaised: h?.shieldRaised ?? shieldRaised(q.state) });
    }

    const damageBy = new Map<ServerPlayer, { dmg: number; head: boolean; zone: number; armorLoss?: number }>();
    const shieldedBy = new Set<ServerPlayer>();
    const ends: number[] = [];
    const piercing = this.rewards?.damageShare(p.id) ?? 1;
    const setOff = new Map<string, HazardTarget>();
    const places = this.isZombie(p) || !this.zombieRoundLive() ? undefined : this.map.hazards;
    const { ox, oy, oz } = shot;
    for (let i = 0; i < shot.dirs.length; i += 3) {
      const dx = shot.dirs[i];
      const dy = shot.dirs[i + 1];
      const dz = shot.dirs[i + 2];
      const wall = this.world.trace(ox, oy, oz, dx, dy, dz, def.range);
      const limit = wall ? wall.t : def.range;
      let best: ({ t: number; zone: number } & (typeof targets)[number]) | null = null;
      for (const tg of targets) {
        const hit = rayHitbox(ox, oy, oz, dx, dy, dz, tg.x, tg.y, tg.z, tg.stance, tg.lean, tg.yaw, limit);
        if (hit && (!best || hit.t < best.t)) best = { ...hit, ...tg };
      }
      const dist = best ? best.t : limit;
      const target = places && hazardShot(places, { x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, dist);
      if (target) setOff.set(`${target.kind}${target.index}`, target);
      ends.push(round(ox + dx * dist, 10), round(oy + dy * dist, 10), round(oz + dz * dist, 10));
      if (def.special && (best || wall)) {
        const at = { x: ox + dx * dist, y: oy + dy * dist, z: oz + dz * dist };
        // Start the visibility ray just before the hit so a wall still shields its far side.
        const clearDist = Math.max(0, dist - 0.01);
        const origin = { x: ox + dx * clearDist, y: oy + dy * clearDist, z: oz + dz * clearDist };
        this.emit({ k: 'blast', by: p.id, w: shot.weapon, at });
        for (const target of targets) {
          const center = { x: target.x, y: target.y + eyeHeight(target) / 2, z: target.z };
          const dmg = blastDamage(this.world, origin, center, def.damage, false);
          if (dmg > 0) damageBy.set(target.q, { dmg, head: false, zone: ZONE_BODY });
        }
        if (!shooterSafe && p.state.protect === 0) {
          const center = { x: p.state.x, y: p.state.y + eyeHeight(p.state) / 2, z: p.state.z };
          const dmg = blastDamage(this.world, origin, center, def.damage, true);
          if (dmg > 0) damageBy.set(p, { dmg, head: false, zone: ZONE_BODY });
        }
      } else if (best && this.shieldStops(best, ox, oz)) {
        // the ray ends on the shield, as the tracer already does; the holder's place and yaw are the lag compensated ones
        shieldedBy.add(best.q);
      } else if (best) {
        const zoneMult = best.zone === ZONE_HEAD ? def.headMult : best.zone === ZONE_LEGS ? 0.75 : 1;
        const base = weaponDamage(def, shot.weapon === p.state.primary && p.state.gold, shot.heavy);
        const dmg = base * zoneMult * def.rangeMod ** (dist / 500) * piercing;
        const acc = damageBy.get(best.q) ?? { dmg: 0, head: false, zone: best.zone };
        if (def.burst) {
          // Spend armor in ray order, then report one hit and at most one kill per victim.
          const spent = acc.armorLoss ?? 0;
          const absorbed = absorbArmor(dmg, best.q.state.armor - spent, def.armorPen);
          acc.dmg += absorbed.hp;
          acc.armorLoss = spent + absorbed.armorLoss;
        } else {
          acc.dmg += dmg;
        }
        if (best.zone === ZONE_HEAD) acc.head = true;
        acc.zone = Math.min(acc.zone, best.zone);
        damageBy.set(best.q, acc);
      }
    }
    this.emit({ k: 'shot', id: p.id, w: shot.weapon, o: [round(ox, 10), round(oy, 10), round(oz, 10)], e: ends, h: shot.heavy ? 1 : 0 }, p.id);
    for (const target of setOff.values()) for (const ev of this.hazard?.shoot(target) ?? []) this.tellHazard(p, ev);
    for (const holder of shieldedBy) this.emit({ k: 'block', id: holder.id, by: p.id, w: shot.weapon });
    const claw = this.isZombie(p);
    for (const [victim, acc] of damageBy) {
      if (claw) acc.dmg = ZOMBIE_CLAW_DAMAGE * (this.rewards?.takenShare(victim.id) ?? 1);
      const damage = acc.armorLoss === undefined
        ? absorbArmor(acc.dmg, victim.state.armor, def.armorPen)
        : { hp: acc.dmg, armorLoss: acc.armorLoss };
      this.damage(victim, p, damage, acc.head, acc.zone, shot.weapon, shot.noScope);
      if (claw) this.infect(victim, p);
    }
  }

  /** A frontal hitscan ray that reaches a holder of the shield is stopped there (shield.ts). Explosions are not stopped. */
  private shieldStops(hit: { q: ServerPlayer; x: number; z: number; yaw: number; zone: number; shieldRaised: boolean }, ox: number, oz: number): boolean {
    return holdsShield(hit.q.state) && shieldBlocks(hit.yaw, ox - hit.x, oz - hit.z, hit.zone, shieldCoverage(hit.shieldRaised));
  }

  private sameTeam(a: ServerPlayer, b: ServerPlayer): boolean {
    return isTeamMode(this.mode) && a.team === b.team;
  }

  private damage(victim: ServerPlayer, attacker: ServerPlayer, { hp, armorLoss }: ReturnType<typeof absorbArmor>, head: boolean, zone: number, weapon: WeaponId, noScope = false): void {
    if (!victim.alive || (this.liveElimination() && this.elimination.kind !== 'playing')) return;
    const s = victim.state;
    s.armor = Math.max(0, s.armor - armorLoss);
    s.health -= hp;
    this.zombieObjective = interruptReboot(this.zombieObjective, victim.id);
    if (victim.brain && victim !== attacker && !this.sameTeam(victim, attacker) && hp > 0) {
      victim.brain.noteEnemyHit(Math.hypot(s.x - attacker.state.x, s.y - attacker.state.y, s.z - attacker.state.z));
    }
    const from = [round(attacker.state.x, 1), round(attacker.state.y, 1), round(attacker.state.z, 1)];
    const ev: GameEvent = { k: 'hit', by: attacker.id, to: victim.id, dmg: Math.round(hp), zone, hp: Math.max(0, Math.ceil(s.health)), from };
    attacker.events.push(ev);
    if (victim !== attacker) victim.events.push(ev);
    if (this.combat) this.combat.hit(this.hitFacts(attacker, victim, hp, weapon));
    if (s.health > 0 && s.health <= BOT_RADIO_LOW_HEALTH) this.botRadioSay(victim, 'hurt');
    if (s.health <= 0) this.kill(victim, attacker, weapon, head, 'shot', Math.round(hp), undefined, noScope);
  }

  private hitFacts(attacker: ServerPlayer, victim: ServerPlayer, hp: number, weapon: WeaponId): HitFacts {
    const s = victim.state;
    return { by: this.combatWho(attacker), to: this.combatWho(victim), dmg: Math.round(hp), hp: Math.max(0, Math.ceil(s.health)), weapon: weaponDef(weapon).tag, victim: { protect: s.protect, inCab: this.inCab(s) } };
  }

  private kill(victim: ServerPlayer, killer: ServerPlayer, weapon: WeaponId, head: boolean, cause: LoggedCause = 'shot', dmg = 0, env?: BaseHarmCause, noScope = false): void {
    this.releaseShelter(victim.id);
    if (this.combat) {
      const by = (ENVIRONMENT_CAUSES as readonly string[]).includes(cause) ? null : this.combatWho(killer);
      this.combat.kill({ ...this.hitFacts(killer, victim, dmg, weapon), by, hp: 0, headshot: head, cause });
    }
    if (this.carrapeta.kind === 'held') {
      this.addCarrapetaPoints(killer, carrapetaKillPoints(this.frenzy, this.carrapeta.holder, killer.id, victim.id));
    }
    const looseDeath = this.mode === 'carrapeta' && this.phase === 'live' && this.carrapeta.kind !== 'held';
    const respawnTicks = this.deathTicks(victim) + (looseDeath ? CARRAPETA_LOOSE_RESPAWN_EXTRA_TICKS : 0);
    this.dropObjective(victim);
    this.dropLootBag(victim);
    this.dropBaseCards(victim);
    this.infections.delete(victim.id);
    victim.alive = false;
    victim.deaths++;
    victim.deathStreak++;
    victim.streak = 0;
    victim.respawnAt = this.tick + respawnTicks;
    victim.state.health = 0;
    victim.queue.length = 0;
    const teamkill = killer !== victim && this.sameTeam(killer, victim);
    if (killer !== victim && !teamkill) {
      killer.kills++;
      killer.streak++;
      killer.deathStreak = 0;
    }
    killer.bestStreak = Math.max(killer.bestStreak, killer.streak);
    if (head && !teamkill) killer.headshots++;
    if (MODE_RULES[this.mode].killScore && killer !== victim && killer.team >= 0 && killer.team !== victim.team) {
      this.teamScores[killer.team]++;
      if (this.tdmLimit > 0 && this.teamScores[killer.team] >= this.tdmLimit) this.endPending = true;
    }
    this.rewardKill(killer, victim, weapon, teamkill);
    const firstBlood = isFirstBlood(this.firstBloodOpen, this.phase === 'live', killer.id, victim.id, teamkill);
    if (firstBlood) this.firstBloodOpen = false;
    this.emit({
      k: 'kill', by: killer.id, to: victim.id, w: weapon, hs: head ? 1 : 0, streak: killer.streak,
      // The victim's countdown reads the match's respawn time unless this death's differs.
      ...(respawnTicks !== this.respawnTicks() ? { wait: respawnTicks * TICK_MS } : {}),
      ...(firstBlood ? { fb: 1 as const } : {}),
      ...(noScope && killer !== victim && !teamkill ? { ns: 1 as const } : {}),
      ...(cause === 'lava' ? { lava: 1 as const } : {}),
      ...(cause === 'base' && env ? { env } : {}),
    });
    this.scoreDirty = true;
  }

  /**
   * Lava burns a landed, unshielded player standing in it, in batches of LAVA_BATCH_TICKS. Armour does not absorb it.
   * A burn is a self-inflicted death: the same as a fall or a suicide, with no killer, kill credit or first blood.
   */
  private burnInLava(): void {
    if (this.liveElimination() && this.elimination.kind !== 'playing') return;
    for (const p of this.players.values()) {
      const s = p.state;
      const shielded = s.protect > 0 || this.inCab(s);
      // The flood burns a player on the floor under it, as the rock does: the air above it and a dry standing place are safe.
      const flooded = floodReaches(this.map, this.eruption, this.tick, s) && !shielded && !s.dropping;
      if (!p.alive || !(burnsInLava(this.map, s, shielded) || flooded)) continue;
      s.health -= lavaBatchDamage();
      if (s.health <= 0) this.kill(p, p, s.weapon, false, 'lava');
    }
  }

  // ------------------------------------------------------------ ZupoCoin

  /** The buy menu runs when the server switch is on and the mode uses it. */
  private economyOn(): boolean {
    return this.zpc.enabled && hasEconomy(this.mode);
  }

  /** The one place a balance is stored, and its owner told. */
  private setWallet(p: ServerPlayer, zpc: number): void {
    p.wallet = zpc;
    p.events.push({ k: 'wallet', zpc });
  }

  /** Every change to a balance (rewards, penalties, purchases) goes through the pure rule, kept between zero and the cap. */
  private credit(p: ServerPlayer, delta: number): void {
    this.setWallet(p, zpcBalanceAfter(p.wallet, delta, this.zpc.cap));
  }

  /** A scored round or a capture: every player of the winning side earns the win, the other side the loss. */
  private payRound(winner: number): void {
    if (!this.economyOn() || this.phase !== 'live') return;
    for (const p of this.players.values()) if (p.team >= 0) this.credit(p, roundReward(p.team === winner));
  }

  /** A flag capture, a plant or a defuse pays the player who did it. */
  private rewardObjective(by: number): void {
    const p = this.players.get(by);
    if (p && this.economyOn() && this.phase === 'live') this.credit(p, ZPC_OBJECTIVE_REWARD);
  }

  /** A kill pays its weapon's reward; a teamkill takes money. Warmup is unscored, so it pays nothing either. */
  private rewardKill(killer: ServerPlayer, victim: ServerPlayer, weapon: WeaponId, teamkill: boolean): void {
    if (killer === victim || !this.economyOn() || this.phase !== 'live') return;
    this.credit(killer, killReward(weapon, teamkill));
  }

  /** The menu asks the server; the server decides and answers the buyer with a `buy` event. */
  buy(p: ServerPlayer, weapon: WeaponId, gold = false): void {
    const { state, factor } = this.buyContext(p, p.wallet);
    const result = canBuy(state, weapon, gold);
    if (!result.ok) {
      p.events.push({ k: 'buy', w: weapon, ok: 0, why: result.why });
      return;
    }
    this.spend(p, p.wallet, factor, result.price);
    giveWeapon(p.state, weapon);
    if (gold) p.state.gold = true;
    p.events.push({ k: 'buy', w: weapon, ok: 1, ...(gold ? { g: 1 } : {}) });
  }

  /** Buys a non-weapon offer (armour) under the same wallet, window and quote-factor rules as a weapon. */
  buyItem(p: ServerPlayer, item: BuyItem): void {
    const { state, factor } = this.buyContext(p, p.wallet);
    const result = canBuyItem(state, p.state, item);
    if (!result.ok) {
      p.events.push({ k: 'buy', item, ok: 0, why: result.why });
      return;
    }
    this.spend(p, p.wallet, factor, result.price);
    BUY_ITEMS[item].give(p.state);
    p.events.push({ k: 'buy', item, ok: 1 });
  }

  /**
   * A server bot buys one gun per life, once it has landed in an economy match: the buy path with the gun
   * `botPurchase` picks from its balance. A bot that lands after the window is refused there, as a player would be.
   */
  private botShop(p: ServerPlayer): void {
    if (!p.brain || p.shopped || !p.alive || p.state.dropping || !this.economyOn() || this.phase !== 'live') return;
    p.shopped = true;
    const { state } = this.buyContext(p, p.wallet);
    const weapon = botPurchase(state.balance, p.state.primary, state.shieldOn, this.random());
    if (weapon !== null) this.buy(p, weapon);
  }

  /** What the pure purchase rules read: the match, the player's window and the spendable balance at this instant's factor. */
  private buyContext(p: ServerPlayer, wallet: number): { state: BuyState; factor: number } {
    const now = this.now();
    const factor = quoteFactor(now, this.zpc.balanceStepMs);
    return {
      factor,
      state: {
        serverOn: this.zpc.enabled,
        modeOn: hasEconomy(this.mode),
        phase: this.phase,
        alive: p.alive,
        landed: !p.state.dropping,
        balance: effectiveBalance(wallet, factor),
        msSinceSpawn: now - Math.round(p.spawnTick * TICK_MS),
        buyWindowMs: this.zpc.buyWindowMs,
        shieldOn: this.shieldOn,
      },
    };
  }

  private spend(p: ServerPlayer, wallet: number, factor: number, price: number): void {
    this.credit(p, storedAfterSpend(wallet, factor, price) - wallet);
  }

  // ------------------------------------------------------------ loot bags

  /**
   * Whether a fallen player's gun lies on the floor (`MODE_RULES.loot`): for `LOOT_BAG_SECONDS` in LMS and
   * Gincana (or until the round ends, if sooner) and in the ZupoCoin modes, never elsewhere.
   */
  private lootRule(): LootRule {
    return lootRule({
      mode: this.mode,
      live: this.phase === 'live',
      roundPlaying: this.liveElimination() && this.elimination.kind === 'playing',
      economyOn: this.economyOn(),
    });
  }

  /** The floor picks up every bag after its lifetime. */
  private expireLoot(): void {
    if (this.lootBags.length === 0) return;
    const rule = this.lootRule();
    if (this.lootBags.some((bag) => lootExpired(bag, this.tick, rule, this.lootBagTicks))) {
      this.lootBags = this.lootBags.filter((bag) => !lootExpired(bag, this.tick, rule, this.lootBagTicks));
    }
  }

  /** A player who falls off the map leaves nothing: there is no floor under them to take it from. */
  private dropLootBag(victim: ServerPlayer): void {
    if (this.lootRule() === 'off' || this.outOfPlayableVolume(victim.state)) return;
    // A bag in a lift shaft rides the shared cab away, so it lies outside the shaft on the floor the victim fell on.
    // `warmNavGrids` builds the rotation's nav grids at boot, so a bag drop never pays for one.
    const at = liftSafeDropSpot(navFor(this.map), this.map, victim.state) ?? victim.state;
    const bag = bagFromPlayer(this.lootSeq, victim.state, at, this.tick);
    if (!bag) return;
    this.lootSeq++;
    this.lootBags.push(bag);
    if (this.lootBags.length > LOOT_BAG_CAP) this.lootBags.splice(0, this.lootBags.length - LOOT_BAG_CAP);
  }

  /**
   * A fresh USE press (not held from the last command) takes from the nearest bag in reach that has something for
   * this player. Bots and the dead cannot, and a cooldown stops a swap from ping-ponging.
   */
  private takeLoot(p: ServerPlayer): void {
    if (this.lootRule() === 'off' || p.brain || !p.alive || p.state.dropping || this.inCab(p.state) || this.tick < p.lootReadyTick) return;
    const reach = this.lootBags
      .filter((bag) => inLootReach(p.state, bag))
      .sort((a, b) => lootDistance(p.state, a) - lootDistance(p.state, b));
    for (const bag of reach) {
      const took = takeFromBag(p.state, bag);
      if (!took) continue;
      this.lootBags = this.lootBags.flatMap((b) => (b.id !== bag.id ? [b] : took.bag ? [took.bag] : []));
      p.lootReadyTick = this.tick + LOOT_COOLDOWN_TICKS;
      p.events.push({ k: 'take', id: p.id, bag: bag.id, w: took.w, swap: took.took === 'weapon' ? 1 : 0 });
      return;
    }
  }

  // ------------------------------------------------------------ base

  /** The base systems of the map being played: null on a map without barriers. */
  private get base(): BaseDirector | null {
    return this.bases[this.worlds.indexOf(this.world)] ?? null;
  }

  private basePlayer(p: ServerPlayer): BasePlayer {
    return { id: p.id, x: p.state.x, y: p.state.y, z: p.state.z, zombie: this.isZombie(p) };
  }

  /** First in a tick: the systems see where everybody stood, and the world gets its doors before any command runs. */
  private stepBase(): void {
    const base = this.base;
    if (!base) return;
    const standing = [...this.players.values()].filter((p) => p.alive);
    const placeOf = ({ state }: ServerPlayer): Vec3 => ({ x: state.x, y: state.y, z: state.z });
    const events = base.step({ tick: this.tick, bodies: standing.map(placeOf), people: standing.filter((p) => !this.isZombie(p)).map(placeOf), clawing: [...this.baseClaws.values()] });
    this.baseClaws.clear();
    this.routeBase(events);
    this.syncBase();
    this.stepEscape();
    this.stepRewards();
    this.stepHazards();
    this.stepDesk();
  }

  private get rewards(): RewardsDirector | null {
    return this.rewardTables[this.worlds.indexOf(this.world)] ?? null;
  }

  private get hazard(): HazardDirector | null {
    return this.hazards[this.worlds.indexOf(this.world)] ?? null;
  }

  private get desk(): RadioDeskDirector | null {
    return this.desks[this.worlds.indexOf(this.world)] ?? null;
  }

  private get escape(): EscapeDirector | null {
    return this.escapes[this.worlds.indexOf(this.world)] ?? null;
  }

  /** What the bots know of the cards: which one each place asks for, who holds one, and where the others lie. */
  private botCardAccess(): CardAccess {
    const base = this.base;
    return { openers: openersFor(this.map), held: (id) => base?.held(id) ?? [], lying: base?.cardsOnFloor() ?? [] };
  }

  /** The escape the survivor bots read: only while a zombie process round plays past its calm, with the first zombie up. */
  private botEscape(): EscapeDirector | null {
    if (!this.zombieRoundLive() || this.elimination.kind !== 'playing' || this.zombieObjective.phase === 'calm') return null;
    return this.escape;
  }

  private resetBase(): void {
    this.hulks = [];
    if (this.escape || this.hazard) this.world.setHulks(this.hulks);
    this.base?.reset(this.random);
    this.escape?.reset(this.random);
    this.hazard?.reset(this.random);
    this.desk?.reset(this.random);
    this.rewards?.reset(this.random);
    this.escapeDeal = NO_ESCAPE_DEAL;
    this.flownOut = false;
    this.baseHarm.clear();
    this.baseClaws.clear();
    this.antidoteReadyAt = this.antidotes().map(() => 0);
    for (const p of this.players.values()) p.state.pace = 1;
    this.syncBase();
    this.syncEscape();
  }

  private escapePlayer(p: ServerPlayer): EscapePlayer {
    const { x, y, z, fallen, dropping, pace } = p.state;
    return { id: p.id, x, y, z, zombie: this.isZombie(p), alive: p.alive, able: !fallen && !dropping && pace !== 0, falling: fallen, frozen: pace === 0 };
  }

  /** The dust devils at a command's clock. The clock comes from the client, so it is held to the same window as a shot's. */
  private dustDevilAt(interp: number, now: number): { level: number; clockMs: number } {
    const clockMs = clamp(interp, now - LAGCOMP_MAX_MS, now);
    return { level: this.baseAir(clockMs)?.dustDevil ?? 0, clockMs };
  }

  /** The climate of the base now: a clear day while a zombie process round is still calm (`roundClimateAt`). */
  private baseAir(at = this.now()) {
    const { weather } = this.map;
    if (!weather) return null;
    const climate = roundClimateAt(scheduledClimateOf(weather, this.opts.weatherSeed ?? 0), this.zombieCalm());
    return weatherMix(climate(at, createWeatherCycle()));
  }

  private zombieCalm(): boolean {
    return this.zombieRoundLive() && this.zombieObjective.phase === 'calm';
  }

  /**
   * The conversation of zombie process: the living zombies talk where a person can hear them, one pair and one line at a
   * time for the whole map (`ZombieTalkDirector`). It is reset when a round ends, so the next one starts its own cooldown.
   */
  private stepZombieTalk(): void {
    if (!this.zombieRoundLive()) {
      if (this.zombieTalkOn) this.talk.reset();
      this.zombieTalkOn = false;
      return;
    }
    this.zombieTalkOn = true;
    const zombies: TalkBody[] = [];
    const listeners: TalkBody[] = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const body = { id: p.id, x: p.state.x, y: p.state.y, z: p.state.z };
      if (this.isZombie(p)) zombies.push(body);
      if (!p.brain) listeners.push(body);
    }
    this.talk.step(TICK_MS, zombies, listeners);
  }

  /** The turrets, the helicopter and all that comes with it run only while a round plays, and wait for the first zombie to fail. */
  private stepEscape(): void {
    const { escape, world } = this;
    if (!escape || !this.zombieRoundLive() || this.elimination.kind !== 'playing') return;
    const air = this.baseAir();
    const { phase } = this.zombieObjective;
    this.routeEscape(escape.step({
      tick: this.tick,
      active: phase !== 'calm',
      powered: this.base?.powered ?? true,
      rebooted: phase === 'escape',
      storm: (air?.lightning ?? 0) > 0,
      turretsCool: this.rewards?.turretsCool(),
      rangeMult: air ? turretSightShare(air) : 1,
      people: [...this.players.values()].filter((p) => p.alive).map((p) => this.escapePlayer(p)),
      hasLineOfSight: (from, to) => this.clearBetween(from, to),
      isSpotClear: (x, z) => !world.overlaps(x - CRASH_CLEARANCE_UNITS, 1, z - CRASH_CLEARANCE_UNITS, x + CRASH_CLEARANCE_UNITS, STAND_HEIGHT, z + CRASH_CLEARANCE_UNITS),
      cabs: this.map.lifts.map((lift) => {
        const { y, moving } = world.cab(lift);
        return { minX: lift.minX, maxX: lift.maxX, minZ: lift.minZ, maxZ: lift.maxZ, y, moving: moving !== 0 };
      }),
    }));
    this.syncEscape();
  }

  private clearBetween(from: Vec3, to: Vec3): boolean {
    const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z - from.z];
    const distance = Math.hypot(dx, dy, dz);
    return distance < 1 || this.world.trace(from.x, from.y, from.z, dx / distance, dy / distance, dz / distance, distance) === null;
  }

  private syncEscape(): void {
    if (!this.escape) return;
    this.hulks = [...this.escape.solids(), ...(this.hazard?.solids() ?? [])];
    this.world.setHulks(this.hulks);
  }

  private rewardBody(p: ServerPlayer): RewardBody {
    const zombie = this.isZombie(p);
    const { x, y, z, dropping, fallen } = p.state;
    return {
      id: p.id, x, y, z, zombie, alive: p.alive, onFoot: !dropping && !fallen, awake: true,
      ill: !zombie && (this.infections.get(p.id) ?? HEALTHY).kind !== 'meter',
    };
  }

  private rewardPlayer(p: ServerPlayer): RewardPlayer {
    return { ...this.rewardBody(p), pistolOnly: p.state.primary === WEAPON.HAMMER };
  }

  /** Lockers and kits serve the calm too. The finds, the dog and the reactor wait for the first zombie. */
  private stepRewards(): void {
    const { rewards } = this;
    if (!rewards || !this.zombieRoundLive() || this.elimination.kind !== 'playing') return;
    this.routeRewards(rewards.step({
      active: this.zombieObjective.phase !== 'calm',
      bodies: [...this.players.values()].filter((p) => p.alive).map((p) => this.rewardBody(p)),
      clear: (from, to) => this.clearBetween({ ...from, y: from.y + DOG_SIGHT_UNITS }, { ...to, y: to.y + DOG_SIGHT_UNITS }),
    }));
  }

  private routeRewards({ events, harm, orders }: RewardStep): void {
    for (const ev of events) {
      if (ev.kind === 'armed' || ev.kind === 'cache') this.players.get(ev.target)?.events.push({ k: 'reward', ev });
      else this.emit({ k: 'reward', ev });
    }
    for (const order of orders) this.obeyReward(order);
    for (const { target, damage, cause } of harm) this.hurtByBase(target, damage, cause);
  }

  private obeyReward(order: RewardOrder): void {
    if (order.kind === 'blackout') {
      if (this.base) this.routeBase(this.base.startBlackout());
      return;
    }
    if (order.kind === 'leak-room') {
      for (const ev of this.hazard?.leakRoom(order.room) ?? []) this.emit({ k: 'hazard', ev });
      return;
    }
    const p = this.players.get(order.target);
    if (!p?.alive) return;
    switch (order.kind) {
      case 'arm':
        giveWeapon(p.state, order.weapon);
        return;
      case 'cure':
        this.infections.delete(p.id);
        p.state.coughing = false;
        return;
      case 'heal':
        p.state.health = MAX_HEALTH;
        this.hazard?.cleanse(p.id);
        return;
      // The vest is a share of the damage taken, read from the director at each hit.
      case 'vest':
        return;
    }
  }

  /** Fire, water, lava and the rest wait for the first zombie, and stop when the round is decided. */
  private stepHazards(): void {
    const { hazard, world } = this;
    if (!hazard || !this.zombieRoundLive() || this.elimination.kind !== 'playing') return;
    const people = [...this.players.values()].filter((p) => p.alive && !p.state.dropping && !p.state.fallen);
    const air = this.baseAir();
    const { events, harm, orders } = hazard.step({
      active: this.zombieObjective.phase !== 'calm',
      powered: this.base?.powered ?? true,
      storm: (air?.lightning ?? 0) > 0,
      weatherRadiation: air?.radiation ?? 0,
      weatherHail: air?.hail ?? 0,
      pace: this.rewards?.reactorPace() ?? 1,
      bodies: people.map((p) => {
        const zombie = this.isZombie(p);
        return {
          id: p.id, x: p.state.x, y: p.state.y, z: p.state.z, zombie, awake: true, onFoot: true,
          crouched: p.state.stance !== STANCE.STAND, sheltered: this.inCalledCab(p.state),
          healthy: !zombie && (this.infections.get(p.id) ?? HEALTHY).kind === 'meter',
        };
      }),
      roofed: (at) => world.trace(at.x, at.y + STAND_HEIGHT + 1, at.z, 0, 1, 0, SKY_REACH_UNITS) !== null,
      solidAbove: (at, units) => world.trace(at.x, at.y, at.z, 0, 1, 0, units) !== null,
      clear: (from, to) => this.clearBetween(from, to),
    });
    for (const ev of events) this.emit({ k: 'hazard', ev });
    for (const order of orders) this.obeyHazard(order);
    for (const { target, damage, cause } of harm) this.hurtByBase(target, damage, cause);
    for (const p of people) p.state.pace = hazard.paceOf(p.id, p.state) * (this.rewards?.paceShare(p.id) ?? 1);
    this.syncBase();
    this.syncEscape();
  }

  private obeyHazard(order: HazardOrder): void {
    switch (order.kind) {
      case 'blackout':
        if (this.base) this.routeBase(this.base.startBlackout());
        return;
      case 'seal-room': {
        const room = this.map.hazards?.rooms[order.room];
        if (room) this.base?.containRoom(room);
        return;
      }
      case 'open-room':
        this.base?.releaseRoom();
        return;
      case 'contaminate':
        this.contaminate(order.target);
        return;
      case 'throw': {
        const p = this.players.get(order.target);
        if (p) p.state.x = order.x;
        return;
      }
      // The hold on a frozen or stunned zombie is their pace, read from the director each tick.
      case 'freeze':
      case 'stun':
        return;
    }
  }

  /**
   * The support desk and the radio's interference, while the round plays past its calm. Everybody hears one conversation;
   * each survivor has their own interference. The alerts are the hazards', the base's power and the escape's state.
   */
  private stepDesk(): void {
    const { desk, escape, hazard } = this;
    if (!desk) return;
    if (!this.zombieRoundLive() || this.elimination.kind !== 'playing') {
      desk.stop();
      return;
    }
    const rows = hazard?.snapshot();
    const state = escape?.state;
    const doses = new Map((rows?.b ?? []).map((row) => [row[0], row[1]]));
    const people: DeskPerson[] = [...this.players.values()].filter((p) => p.alive && !this.isZombie(p)).map((p) => ({
      id: p.id,
      onFoot: !p.state.dropping && !p.state.fallen,
      canHear: !p.state.coughing,
      depthUnits: Math.max(0, -p.state.y),
      dose: (doses.get(p.id) ?? 0) / 100,
    }));
    const air = this.baseAir();
    desk.step({
      seconds: 1 / TICK_RATE,
      alerts: this.deskAlerts(rows, state),
      storm: (air?.lightning ?? 0) > 0,
      blackout: !(this.base?.powered ?? true),
      satelliteDown: state?.satellite.status === 'down',
      airEvent: this.deskAirEvent(state),
      people,
    });
  }

  /** The alert conditions the desk calls about, read from the hazards, the power and the escape. */
  private deskAlerts(rows: HazardRows | undefined, state: EscapeState | undefined): Record<DeskAlert, boolean> {
    return {
      black: !(this.base?.powered ?? true),
      flood: rows?.f?.[1] === 1,
      quake: (rows?.q?.[0] ?? -1) >= 0,
      lava: rows?.v !== undefined,
      gas: rows?.n !== undefined,
      fire: rows?.s !== undefined,
      spill: rows?.p !== undefined,
      sat: state?.satellite.status === 'down',
      heli: state?.helicopter.phase === 'broken',
      boom: state?.helicopter.phase === 'burning',
      shock: rows?.h !== undefined && rows.h[2] === 0,
    };
  }

  /** A plane or helicopter passes, burns or crashes: the desk's air event. */
  private deskAirEvent(state: EscapeState | undefined): boolean {
    if (!state) return false;
    const passing = Object.values(state.aircraft.flyovers).some((flyover) => flyover.active);
    const crashing = Object.values(state.aircraft.crashes).some((crash) => crash !== null);
    const burning = state.helicopter.phase === 'burning' || state.helicopter.phase === 'critical';
    return passing || crashing || burning;
  }

  /**
   * A press on a field radio that does not ask for the helicopter: a call to the desk when its line is free. A helicopter
   * request goes to the escape instead, through the satellite rule, and is refused in silence while the dish is down.
   */
  private pressFieldRadio(): void {
    if (this.escape?.radioAsks()) {
      this.escape.radioCall();
      return;
    }
    this.desk?.press();
  }

  /** Too much radiation starts the cough, with nobody to thank for it. The antidote still cures. */
  private contaminate(id: number): void {
    const p = this.players.get(id);
    const before = this.infections.get(id) ?? HEALTHY;
    if (!p?.alive || this.isZombie(p) || before.kind !== 'meter' || this.rewards?.immune(id)) return;
    this.infections.set(id, contaminate(before, this.tick));
    p.state.coughing = true;
    this.emit({ k: 'infection', what: 'cough', id, by: null });
  }

  /** A called cab hides nobody from bullets, but its steel floor keeps lava and water off whoever stands in it. */
  private inCalledCab(s: { x: number; y: number; z: number }): boolean {
    return this.map.lifts.some((lift) => {
      const { y } = this.world.cab(lift);
      return s.x >= lift.minX && s.x <= lift.maxX && s.z >= lift.minZ && s.z <= lift.maxZ && Math.abs(s.y - y) < STAND_HEIGHT;
    });
  }

  private routeEscape({ events, harm, orders }: EscapeStep): void {
    for (const ev of events) {
      this.emit(ev);
      if (ev.k === 'escape') this.flownOut = true;
      // A helicopter called on the radio or by Code Red cuts into the support desk's line, as the preview's heliCall did.
      if (ev.k === 'heli-called') this.desk?.interrupt(ev.firstCall ? DESK_CODE_RED : DESK_HELP);
    }
    for (const order of orders) {
      const bodies = [...this.players.values()].filter((p) => p.alive).map((p) => p.state);
      this.base?.shutGrilles(bodies, order.clearanceUnits, order.heightUnits);
      this.syncBase();
    }
    for (const { target, damage, cause } of harm) this.hurtByBase(target, damage, cause);
  }

  /** The base hurts without a killer or a kill credit. Harm comes in fractions of a point each tick, so it is saved up into whole ones. */
  private hurtByBase(id: number, damage: number, cause: BaseHarmCause): void {
    const p = this.players.get(id);
    if (!p?.alive || p.state.fallen || p.state.protect > 0) return;
    const before = this.baseHarm.get(id) ?? { debt: 0, told: 0, cause, since: -Infinity };
    const taken = damage * (this.rewards?.takenShare(id) ?? 1);
    const owed = before.debt + Math.min(taken, Math.ceil(p.state.health));
    const hp = Math.floor(owed);
    const told = before.told + hp;
    const tell = told > 0 && (cause !== before.cause || this.tick - before.since >= BASE_HARM_NOTICE_TICKS);
    this.baseHarm.set(id, { debt: owed - hp, told: tell ? 0 : told, cause, since: tell ? this.tick : before.since });
    if (tell) p.events.push({ k: 'harm', cause, hp: told });
    if (hp === 0) return;
    p.state.health -= hp;
    this.zombieObjective = interruptReboot(this.zombieObjective, id);
    if (p.state.health <= 0) this.kill(p, p, p.state.weapon, false, 'base', hp, cause);
  }

  /** Hands the world the doors and the cab trips the systems hold, so collision and riding agree with them. */
  private syncBase(): void {
    const base = this.base;
    if (!base) return;
    this.world.barriers = base.barrierStates;
    this.world.liftTrips = base.liftTrips;
  }

  /** A fresh USE press: the nearest place that applies, unless the reboot terminal is nearer and being worked. */
  private useBase(p: ServerPlayer): void {
    const base = this.base;
    if (!base || !p.alive || p.state.dropping || p.state.fallen || p.state.pace === 0) return;
    const user = this.basePlayer(p);
    const rival = this.terminalRival(p);
    const escape = this.zombieRoundLive() ? this.escape : null;
    const hazard = this.zombieRoundLive() ? this.hazard : null;
    const { rewards } = this;
    const body = this.rewardPlayer(p);
    // Whoever is in a game of the rewards plays it: nothing nearer takes the press.
    const playing = rewards?.interactionFor(body);
    if (rewards && playing && isGamePress(playing.answer)) {
      this.routeRewards(rewards.use(body));
      return;
    }
    // The nearest place wins across the four tables: a door or a card, a console, a part or the helicopter, a fuse box, the valve or rubble, a locker or a find.
    const byBase = Math.min(rival, base.interactionFor(user, rival)?.distance ?? Infinity);
    const byEscape = Math.min(byBase, escape?.interactionFor(this.escapePlayer(p), byBase)?.distance ?? Infinity);
    const byHazard = Math.min(byEscape, hazard?.interactionFor(user, byEscape)?.distance ?? Infinity);
    const byDesk = this.isZombie(p) ? byHazard : Math.min(byHazard, this.desk?.radioDistance(user, byHazard) ?? Infinity);
    if (rewards?.interactionFor(body, byDesk)) {
      this.routeRewards(rewards.use(body, byDesk));
      return;
    }
    if (byDesk < byHazard) {
      this.pressFieldRadio();
      return;
    }
    if (hazard && byHazard < byEscape) {
      for (const ev of hazard.use(user, byEscape)) this.tellHazard(p, ev);
      this.syncEscape();
      return;
    }
    if (escape && byEscape < byBase) {
      this.routeEscape(escape.use(this.escapePlayer(p), byBase));
      return;
    }
    this.routeBase(base.use(user, rival));
    this.syncBase();
  }

  /** Everybody hears what a hazard did, but only the one who asked hears a refusal. */
  private tellHazard(p: ServerPlayer, ev: HazardEvent): void {
    if (ev.kind === 'refused') p.events.push({ k: 'hazard', ev });
    else this.emit({ k: 'hazard', ev });
  }

  /** The distance to the reboot terminal while a survivor stands at it in the reboot phase, else Infinity. */
  private terminalRival(p: ServerPlayer): number {
    const { terminal } = this.map;
    if (!terminal || this.isZombie(p) || this.zombieObjective.phase !== 'reboot' || !inTerminalReach(terminal, p.state)) return Infinity;
    return Math.hypot(p.state.x - terminal.x, p.state.z - terminal.z);
  }

  /** A cab order from a player. Its refusals and denied cards go back to that player only. */
  lift(p: ServerPlayer, order: LiftOrder): void {
    const base = this.base;
    if (!base || !p.alive || p.state.pace === 0) return;
    this.routeBase(base.order(this.basePlayer(p), order));
  }

  /** Doors and power go to everybody; refusals and denied cards go to the player they name. */
  private routeBase(events: readonly BaseEvent[]): void {
    for (const ev of events) {
      if (ev.k === 'door' || ev.k === 'power') this.emit(ev);
      else this.players.get(ev.id)?.events.push(ev);
    }
  }

  /** A player's cards, part and fuel can fall where they stood, so a round can always be finished. A lift shaft's cab would carry them off, so they lie outside it. */
  private dropBaseCards(p: ServerPlayer): void {
    const base = this.base;
    if (!base) return;
    const at = liftSafeDropSpot(navFor(this.map), this.map, p.state) ?? p.state;
    base.dropCards(p.id, at);
    const departure = this.zombieRoundLive() ? this.escape?.leave(p.id, at) : undefined;
    if (departure) this.routeEscape(departure);
    this.baseClaws.delete(p.id);
    this.hazard?.forget(p.id);
    const rewardDeparture = this.rewards?.forget(p.id, at);
    if (rewardDeparture) this.routeRewards(rewardDeparture);
    p.state.pace = 1;
    this.baseHarm.delete(p.id);
  }

  /**
   * The console radar's blips, for living humans only: the zombies the turrets could engage, while a turret is on and
   * the human is at a console. Zombies and spectators never get it, and it is absent while the turrets are off.
   */
  private radarSnapshot(p: ServerPlayer | Spectator): string {
    if (!this.escape || !this.zombieRoundLive() || !('alive' in p) || !p.alive || this.isZombie(p)) return '';
    const rows = this.escape.radarFor(p.state);
    return rows ? `,"tr":${JSON.stringify(rows)}` : '';
  }

  /** The cards a player holds, in their own part of the snapshot only. */
  private baseOwnSnapshot(p: ServerPlayer | Spectator): string {
    if (!('alive' in p)) return '';
    const held = this.base ? this.base.heldIndices(p.id) : [];
    const cards = held.length > 0 ? `,"bc":${JSON.stringify(held)}` : '';
    const interference = interferencePercent(this.desk?.levelOf(p.id) ?? 0);
    return interference > 0 ? `${cards},"rf":${interference}` : cards;
  }

  // ------------------------------------------------------------ airdrops

  private spawnAirdrop(extra = false): void {
    const startY = this.map.dropHeight + 250;
    const pts = this.airdropPoints(startY);
    if (pts.length === 0) return;
    const pt = pts[Math.floor(this.random() * pts.length)];
    const landY = Math.max(0, this.world.groundBelow(pt.x, startY, pt.z, AIRDROP_HALF));
    const roll = this.random();
    const withheld = this.shieldOn ? [] : [WEAPON.SHIELD];
    // The Azeitadora is the holder's gun, so it never falls in Carrapeta Dourada; the extras never carry it at all.
    const w = extra ? pickExtraWeapon(roll)
      : this.mode === 'carrapeta' ? pickLegendary(roll, withheld)
      : roll < CARRAPETA_AIRDROP_CHANCE ? WEAPON.MGL
      : pickLegendary((roll - CARRAPETA_AIRDROP_CHANCE) / (1 - CARRAPETA_AIRDROP_CHANCE), withheld);
    const d: Airdrop = { id: this.airdropSeq++, x: pt.x, z: pt.z, y: startY, landY, w, landed: false, ...(extra ? { extra: true as const } : {}) };
    this.airdrops.push(d);
    this.emit({ k: 'drop', id: d.id, x: d.x, z: d.z, w });
  }

  private updateAirdrops(): void {
    if (!MODE_RULES[this.mode].airdrops) return;
    const now = this.now();
    if (this.phase === 'live' && now >= this.nextAirdropAt && this.dropCanLand()) {
      this.nextAirdropAt = now + AIRDROP_EVERY_MS;
      if (!this.economyOn() && this.airdrops.filter((d) => !d.extra).length < AIRDROP_MAX_ACTIVE) this.spawnAirdrop();
    }
    if (this.phase === 'live' && now >= this.nextExtraAirdropAt && this.dropCanLand()) {
      this.nextExtraAirdropAt = now + AIRDROP_EXTRA_EVERY_MS;
      if (!this.economyOn() && this.airdrops.filter((d) => d.extra).length < AIRDROP_EXTRA_MAX_ACTIVE) this.spawnAirdrop(true);
    }
    for (const d of this.airdrops) {
      if (!d.landed) {
        d.y -= AIRDROP_FALL_SPEED * TICK_DT;
        if (d.y <= d.landY) {
          d.y = d.landY;
          d.landed = true;
        }
      }
    }
    for (let i = this.airdrops.length - 1; i >= 0; i--) {
      const d = this.airdrops[i];
      for (const p of this.players.values()) {
        if (!p.alive || p.state.dropping || this.holdsCarrapeta(p)) continue;
        const s = p.state;
        // claim from the ground next to it, or by standing on top
        const near = Math.hypot(s.x - d.x, s.z - d.z) < AIRDROP_PICKUP_RADIUS;
        const vertical = s.y > d.y - 60 && s.y < d.y + AIRDROP_HALF * 2 + 8;
        if (near && vertical && (d.landed || s.y >= d.y)) {
          if (!s.infiniteMgl) giveWeapon(s, d.w);
          s.armor = MAX_ARMOR;
          s.health = MAX_HEALTH;
          this.emit({ k: 'loot', id: p.id, drop: d.id, w: d.w });
          this.airdrops.splice(i, 1);
          break;
        }
      }
    }
  }

  /** A stand gives a player who needs its box health, armour and ammunition, then stays empty for a while. */
  private updateSupplies(): void {
    this.map.supplies.forEach((stand, at) => {
      if (this.supplyReadyAt[at] > this.tick) return;
      const kind = supplyKindAt(this.now(), at);
      for (const p of this.players.values()) {
        if (!p.alive || p.state.dropping || p.state.fallen || this.isZombie(p) || this.holdsCarrapeta(p) || !inSupplyReach(p.state, stand) || !needsSupply(p.state, kind)) continue;
        resupply(p.state, kind);
        this.supplyReadyAt[at] = this.tick + SUPPLY_COOLDOWN_TICKS;
        this.emit(kind === 'blackFriday' ? { k: 'supply', id: p.id, at, bf: 1 } : { k: 'supply', id: p.id, at });
        return;
      }
    });
  }

  /** Per stand: 0 while full, otherwise the server ms when it fills again. */
  private supplySnapshot(): number[] {
    return this.supplyReadyAt.map((readyAt) => (readyAt > this.tick ? this.msAt(readyAt) : 0));
  }

  private readyToStart(): boolean {
    let ready = 0;
    for (const p of this.players.values()) if (!isPending(p)) ready++;
    return ready >= this.opts.warmupMinPlayers;
  }

  // ------------------------------------------------------------ main tick

  update(): void {
    this.tick++;
    const now = this.now();

    for (const s of this.spectators.values()) {
      if (s.view.kind === 'choosing' && now >= s.view.deadline) this.watch(s, this.pickTeam());
    }

    this.kickUnready('afk', (kickAt) => now >= kickAt);
    this.kickIdle(now);

    // phase transitions
    // The scheduled match deadline closes entry to another round. The one under way keeps its own clock.
    const finishingOutbreak = this.zombieRoundLive()
      && (this.zombieObjective.phase !== 'calm' || [...this.players.values()].some((p) => p.alive));
    if (this.phase === 'live' && (this.endPending || (now >= this.phaseEnds && !finishingOutbreak))) this.endMatch();
    else if (this.phase === 'podium' && now >= this.phaseEnds) this.nextMap();

    this.updateCarrapeta();
    this.syncBombStand();
    this.runBots();
    if (this.tick % 600 === 0) for (const [k, g] of this.ghosts) if (g.expires < this.tick) this.ghosts.delete(k);

    this.stepBase();
    this.stepZombieTalk();

    // commands
    for (const p of this.players.values()) {
      p.tokens = Math.min(CMD_BURST, p.tokens + 1);
      let n = 0;
      while (p.queue.length > 0 && p.tokens >= 1 && n < MAX_CMDS_PER_TICK) {
        const cmd = p.queue.shift() as Cmd;
        p.tokens -= 1;
        n++;
        p.lastSeq = cmd.seq;
        if (isActiveCommand(cmd, p.lastCmd)) p.lastActiveAt = now;
        p.lastCmd = cmd;
        const freshUse = (cmd.buttons & BTN.USE) !== 0 && !p.using;
        p.using = (cmd.buttons & BTN.USE) !== 0;
        if (p.alive && this.phase !== 'podium') {
          this.world.liftTick = liftClockTick(cmd.interp, INTERP_DELAY_MS, this.tick);
          this.world.snowCover = snowCoverAt(this.map, this.world.liftTick * TICK_MS, this.opts.weatherSeed ?? 0);
          const jamBefore = p.state.jam.slice();
          const cmdBefore = this.combat ? { dropping: p.state.dropping, protect: p.state.protect } : null;
          const shot = applyCmd(this.world, p.state, cmd, p.id, this.map.weather === 'desert' ? { ...this.rules, dustDevil: this.dustDevilAt(cmd.interp, now) } : this.rules);
          const jam = jamChange(jamBefore, p.state.jam);
          if (jam !== null) this.emit({ k: 'jam', id: p.id, on: jam });
          if (this.phase === 'warmup') refillReserve(p.state);
          if (this.combat && cmdBefore) {
            this.combat.command(this.combatWho(p), cmdBefore, p.state, [p.state.x, p.state.y, p.state.z], shot ? weaponDef(shot.weapon).tag : null, shot ? this.combatTarget(p) : null);
          }
          if (shot) this.handleShot(p, shot, cmd.interp);
          if ((cmd.buttons & BTN.ATTACK) !== 0 && p.state.pace !== 0 && this.isZombie(p)) this.baseClaws.set(p.id, { x: p.state.x, y: p.state.y, z: p.state.z });
          this.keepInBounds(p);
          if (freshUse) this.takeLoot(p);
          if (freshUse) this.useBase(p);
        } else {
          p.state.yaw = cmd.yaw;
          p.state.pitch = cmd.pitch;
        }
      }
      // In the flood a landed player who sends nothing still loses spawn protection, by server ticks.
      if (n === 0 && this.eruption.kind === 'flood' && p.state.protect > 0 && !p.state.dropping) p.state.protect--;
    }

    // Respawns and supply drops.
    this.updateFlags();
    this.syncCarriers();
    this.updateBomb();
    this.updateLunch();
    this.updateElimination();
    // After the round logic, so a round that ends this tick ends the eruption this tick too. The spawns and the lava below
    // read the phase this step leaves, so one tick's burns, spawns and snapshot agree.
    this.updateEruption();
    if (this.phase !== 'podium') {
      for (const p of this.players.values()) {
        const mayRespawn = !this.liveElimination() || (this.zombieRoundLive() && this.isZombie(p) && !p.wave);
        if (mayRespawn && !p.alive && this.tick >= p.respawnAt) this.spawn(p);
      }
      this.updateAirdrops();
      this.updateSupplies();
      this.updateAntidotes();
      this.expireLoot();
      if (this.tick % LAVA_BATCH_TICKS === 0) this.burnInLava();
    }
    this.updateLead();
    this.syncBombStand();
    this.recordHistory();
    this.flushEvents();
    if (this.tick % SNAPSHOT_EVERY_TICKS === 0) this.sendSnapshots();
    if (this.scoreDirty ? now - this.lastScoreSent > 250 : now - this.lastScoreSent > 2000) this.sendScores();
  }

  /** Safety net for players who escape the playable volume. */
  private keepInBounds(p: ServerPlayer): void {
    if (!this.outOfPlayableVolume(p.state)) return;
    if (!this.liveElimination()) this.spawn(p);
    else if (this.elimination.kind === 'playing') this.kill(p, p, p.state.weapon, false, 'bounds');
  }

  private outOfPlayableVolume(s: { x: number; y: number; z: number }): boolean {
    const b = this.map.bounds;
    const lowestFloor = Math.min(0, this.map.floors[0]?.y ?? 0);
    return s.y < lowestFloor - 200 || s.x < b.minX - 64 || s.x > b.maxX + 64 || s.z < b.minZ - 64 || s.z > b.maxZ + 64;
  }

  // ------------------------------------------------------------ networking

  private emit(ev: GameEvent, except = -1): void {
    this.globalEvents.push({ ev, except });
    this.botsReactTo(ev);
  }

  private botsReactTo(ev: GameEvent): void {
    switch (ev.k) {
      case 'kill': {
        const killer = this.players.get(ev.by);
        const victim = this.players.get(ev.to);
        if (!killer || !victim) return;
        this.botsCallOutDeathStreak(victim);
        if (killer === victim || this.sameTeam(killer, victim)) return;
        this.botsCallOutKillStreak(killer, ev.streak);
        this.botRadioSay(killer, 'enemyDown');
        this.botSay(killer, ev.hs ? 'headshot' : ev.w === WEAPON.HAMMER ? 'hammer' : 'kill');
        this.botSay(victim, 'death');
        return;
      }
      case 'bomb':
        if (ev.what === 'plant') {
          this.botSay(this.players.get(ev.by), 'plant');
          this.botRadioSay(this.randomBot(ev.team), 'plantAttack');
          this.botRadioSay(this.randomBot(1 - ev.team), 'plantDefense');
        } else if (ev.what === 'defused') this.botSay(this.players.get(ev.by), 'defused');
        else if (ev.what === 'exploded') this.botSay(this.randomBot(ev.team), 'exploded');
        return;
      case 'flag':
        if (ev.what === 'take') this.botSay(this.players.get(ev.by), 'flagTake');
        else if (ev.what === 'capture') this.botSay(this.players.get(ev.by), 'capture');
        return;
      default:
        return;
    }
  }

  /** A round opens: a Calindra line is rare, the radio calls the start and the table talks once. */
  private botsGreetRound(): void {
    this.botRadioSay(this.randomBot(), 'calindra');
    this.botRadioSay(this.randomBot(), 'roundStart');
    this.botSay(this.randomBot(), 'roundStart');
  }

  /** Kills in a row draw complaints from the enemies and cheers from the killer's team. */
  private botsCallOutKillStreak(killer: ServerPlayer, streak: number): void {
    if (!isKillStreakCallout(streak)) return;
    this.botSay(this.randomBotWhere((q) => q !== killer && this.sameTeam(q, killer)), 'killStreakAlly', killer);
    this.botSay(this.randomBotWhere((q) => q !== killer && !this.sameTeam(q, killer)), 'killStreakFoe', killer);
  }

  /** Deaths in a row draw teasing from the enemies and encouragement from the victim's team. */
  private botsCallOutDeathStreak(victim: ServerPlayer): void {
    if (!isDeathStreakCallout(victim.deathStreak)) return;
    this.botSay(this.randomBotWhere((q) => q !== victim && this.sameTeam(q, victim)), 'deathStreakAlly', victim);
    this.botSay(this.randomBotWhere((q) => q !== victim && !this.sameTeam(q, victim)), 'deathStreakFoe', victim);
  }

  private randomBot(team = -1): ServerPlayer | undefined {
    return this.randomBotWhere((p) => team < 0 || p.team === team);
  }

  private randomBotWhere(keep: (p: ServerPlayer) => boolean): ServerPlayer | undefined {
    const bots = [...this.players.values()].filter((p) => p.botChat && keep(p));
    return bots.length === 0 ? undefined : bots[Math.floor(this.random() * bots.length)];
  }

  /** A bot's table talk. `about` fills the {name} placeholder of streak lines. */
  private botSay(bot: ServerPlayer | undefined, trigger: BotChatTrigger, about?: ServerPlayer): void {
    if (!bot?.botChat) return;
    const now = this.now();
    const line = pickBotChat(trigger, bot.botChat, this.lastBotChatAt, now, this.random(), this.random());
    if (line === null) return;
    recordTalk(bot.botChat, line, now);
    this.lastBotChatAt = now;
    this.chat(bot, fillBotChat(line, about?.name ?? ''));
  }

  /** A bot's radio call. It goes through `radio`, so team-only delivery and the spam guard apply. */
  private botRadioSay(bot: ServerPlayer | undefined, trigger: BotRadioTrigger): void {
    if (!bot?.botRadio) return;
    const now = this.now();
    const line = pickBotRadio(trigger, bot.botRadio, this.lastBotRadioAt, now, this.random(), this.random());
    if (line === null || !this.radio(bot, line)) return;
    recordTalk(bot.botRadio, line, now);
    this.lastBotRadioAt = now;
  }

  private flushEvents(): void {
    const global = this.globalEvents;
    this.globalEvents = [];
    for (const p of this.recipients()) {
      const list: GameEvent[] = [];
      for (const g of global) if (g.except !== p.id) list.push(g.ev);
      if ('events' in p && p.events.length) {
        list.push(...p.events);
        p.events.length = 0;
      }
      if (list.length) p.send(JSON.stringify({ t: 'ev', e: list }));
    }
  }

  private sendSnapshots(): void {
    const ps: number[][] = [];
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const s = p.state;
      const flags =
        (s.stance === STANCE.CROUCH ? RF_DUCK : 0) |
        (s.stance === STANCE.PRONE ? RF_PRONE : 0) |
        (s.sprinting ? RF_SPRINT : 0) |
        (s.slide > 0 ? RF_SLIDE : 0) |
        (s.dropping ? RF_DROP : 0) |
        RF_ALIVE |
        (s.protect > 0 || this.inCab(s) ? RF_PROTECT : 0) |
        (s.onGround ? RF_GROUND : 0) |
        (s.reload > 0 ? RF_RELOAD : 0) |
        (s.zoom > 0 ? RF_ZOOM : 0) |
        (s.aiming ? RF_AIM : 0) |
        (s.gold && s.weapon === s.primary ? RF_GOLD : 0) |
        (s.jam[s.weapon] > 0 ? RF_JAM : 0) |
        (holdsShield(s) ? RF_SHIELD : 0) |
        (shieldRaised(s) ? RF_SHIELD_UP : 0) |
        (s.armor > 0 ? RF_VEST : 0) |
        (s.coughing ? RF_COUGH : 0) |
        (s.fallen ? RF_FALLEN : 0);
      this.combat?.snapshotSent(p.id, (flags & RF_PROTECT) !== 0, this.inCab(s));
      ps.push([p.id, round(s.x, 10), round(s.y, 10), round(s.z, 10), round(s.yaw, 1000), round(s.pitch, 1000), flags, s.weapon, round(s.lean, LEAN_ROW_PRECISION)]);
    }
    const ad = this.airdrops.map((d) => [d.id, d.x, round(d.y, 10), d.z, d.w, d.landed ? 1 : 0]);
    const lb = this.lootBags.map(lootRow);
    const fl = this.flagSnapshot();
    const bm = this.bombSnapshot();
    const lu = this.lunchSnapshot();
    const lc = this.colleagues.map(colleagueRow);
    const su = this.supplySnapshot();
    const ca = this.carrapetaSnapshot();
    const el = this.eliminationSnapshot();
    const elimination = el ? `,"el":${JSON.stringify(el)}` : '';
    const objective = ca ? `,"ca":${JSON.stringify(ca)}` : '';
    const express = this.mode === 'ctf' ? `,"ex":${this.express.kind === 'on' ? this.msAt(this.express.untilTick) : 0}` : '';
    const delivery = this.mode === 'ctf' && this.deliveryIndex !== undefined ? `,"dl":${this.deliveryIndex}` : '';
    const eruption = this.eruptionSnapshot();
    const zu = this.zombieSnapshot();
    const antidotes = this.antidoteReadyAt.length > 0 ? `,"an":${JSON.stringify(this.antidoteSnapshot())}` : '';
    const zombie = zu ? `,"zu":${JSON.stringify(zu)}` : '';
    const talk = this.zombieTalkOn ? this.talk.snapshot() : null;
    const zombieTalk = talk ? `,"zt":${JSON.stringify(talk)}` : '';
    const base = this.base ? `,"ba":${JSON.stringify(this.base.snapshot((tick) => this.msAt(tick)))}` : '';
    const escape = this.escape && this.zombieRoundLive() ? `,"es":${JSON.stringify(this.escape.snapshot())}` : '';
    const hazards = this.hazard && this.zombieRoundLive() ? `,"hz":${JSON.stringify(this.hazard.snapshot())}` : '';
    const rewards = this.rewards && this.zombieRoundLive() ? `,"rw":${JSON.stringify(this.rewards.snapshot())}` : '';
    const deskTalk = this.desk?.talk();
    const desk = deskTalk ? `,"dk":[${deskTalk.seq},${deskTalk.script},${deskTalk.line},${this.now() + Math.round(deskTalk.leftSeconds * 1000)}]` : '';
    const shared = `,"ps":${JSON.stringify(ps)},"ad":${JSON.stringify(ad)},"fl":${JSON.stringify(fl)},"bm":${JSON.stringify(bm)},"lu":${JSON.stringify(lu)},"lc":${JSON.stringify(lc)},"su":${JSON.stringify(su)},"lb":${JSON.stringify(lb)}${objective}${elimination}${express}${eruption}${delivery}${zombie}${zombieTalk}${antidotes}${base}${escape}${hazards}${rewards}${desk}`;
    const time = this.now();
    for (const p of this.recipients()) {
      const me = 'alive' in p && p.alive && this.phase !== 'podium' ? JSON.stringify(packState(p.state)) : 'null';
      p.send(`{"t":"snap","time":${time},"ack":${'lastSeq' in p ? p.lastSeq : -1},"me":${me}${shared}${this.infectionSnapshot(p.id)}${this.baseOwnSnapshot(p)}${this.radarSnapshot(p)}}`);
    }
  }

  private sendScores(): void {
    this.scoreDirty = false;
    this.lastScoreSent = this.now();
    const s = [...this.players.values()].map((p) => [p.id, p.kills, p.deaths, p.ping, p.streak, p.headshots, ...(hasPlayerPoints(this.mode) ? [p.points] : [])]);
    const msg = JSON.stringify({ t: 'score', s, ts: this.teamScores });
    for (const p of this.recipients()) p.send(msg);
  }

  private roster(): RosterEntry[] {
    return [...this.players.values()].map((p): RosterEntry => (p.wave
      ? [p.id, p.name, p.color, p.team, 1, p.outfit, 1]
      : [p.id, p.name, p.color, p.team, p.brain ? 1 : 0, p.outfit]));
  }

  private broadcastRoster(): void {
    const msg = JSON.stringify({ t: 'roster', roster: this.roster() });
    for (const p of this.recipients()) p.send(msg);
  }

  publicStatus(): Record<string, unknown> {
    const leaders = this.members()
      .sort((a, b) => b.kills - a.kills)
      .slice(0, 3)
      .map((p) => ({ name: p.name, kills: p.kills }));
    return {
      players: this.humanCount(),
      bots: this.members().length - this.humanCount(),
      maxPlayers: this.opts.maxPlayers,
      map: this.map.name,
      mode: this.mode,
      teams: isTeamMode(this.mode) ? this.teamScores : null,
      modes: [...new Set(this.combos.map((c) => c.mode))],
      maps: [...new Set(this.combos.map((c) => getMap(c.map).name))],
      phase: this.phase,
      endsInMs: this.phase === 'warmup' ? null : Math.max(0, this.phaseEnds - this.now()),
      elimination: this.eliminationSnapshot(),
      leaders,
    };
  }
}

export { WEAPON };
