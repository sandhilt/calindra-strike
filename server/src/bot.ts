import {
  carrapetaEnemies, isEliminationMode, isTeamMode, type CarrapetaState,
  PLANT_HOLD_MARGIN_UNITS, assignedBombSite, inSiteReach,
  BTN, inYard, PLAYER_RADIUS,
  DEFUSE_RADIUS_UNITS,
  type BombPlaces,
  type BombState,
  CTF_ENGAGE_DISTANCE_UNITS,
  type Cmd,
  type CollisionWorld,
  DEG,
  type GameMode,
  type FlagState,
  type FlagBase,
  type PlayerState,
  STANCE,
  STANCES,
  isUntouchable,
  type Stance,
  WEAPON,
  type WeaponId,
  clamp,
  eyeHeight,
  inBombReach,
  JAM_RAP_MIN_TICKS,
  lavaAt,
  lavaWithin,
  liftAt,
  overLava,
  LUNCH_USE_RADIUS_UNITS,
  MAX_ARMOR,
  SPAWN_PROTECT_TICKS,
  TICK_RATE,
  MAX_HEALTH,
  needsSupply,
  magCapacity,
  type Colleague,
  type LunchPoint,
  weaponDef,
  weaponSlot,
  wrapAngle,
  ERUPTION_FLOOD_HEIGHT_UNITS,
  type EruptionState, distanceFromVolcano, floodStartTick,
  ANTIDOTE_RADIUS_UNITS, isHealthyPrey, STEP_SIZE, SURVIVOR_TEAM, ZOMBIE_COUGH_AVOID_UNITS, ZOMBIE_ESCAPE_REACH_UNITS, ZOMBIE_TEAM, ZOMBIE_TERMINAL_REACH_UNITS, type Vec3,
  BARRIER_CLAW_REACH_UNITS, BARRIER_HEALTH_SECONDS, BARRIER_RULES, barrierBox, type BarrierBox, type BarrierDef, type BarrierState,
  type CardId, carriedBy, inFootprint, type Lift, type LiftOrder, type LiftTrip, liftCab, MAX_SPEED, type UseChoice,
  type EscapeChoice, type EscapeState, satelliteSignal, inHelicopterReach, CONTAMINATION_DOSE, insideBox, insideRoom, roomsOf, inBarrierReach,
} from '@calindra-strike/shared';
import type { EscapePlayer } from './escape-director.ts';
import { BOT_TEMPER, calmTemper, meleeChoice, stepTemper, type Temper } from './bot-temper.ts';
import {
  type EscapeJob, ESCORT_FLOOR_UNITS, ESCORT_WAIT_UNITS, jobKeyOf, PAD_GUARD_RING_UNITS, PAD_STAND_RING_UNITS, refKey, SATELLITE_AIM_ERROR,
} from './bot-escape.ts';
import { type BasePlayer, LIFT_CALL_REACH_UNITS } from './base-director.ts';
import { SHELTER_SPACING_UNITS, siteFacts, walkTo, type ShelterField } from './shelter-field.ts';
import { FRONT_MARGIN_TICKS, shelterCost } from './shelter-cost.ts';
import type { BotHazards } from './hazard-director.ts';
import { tollOf, CELL, type NavGrid, type NavNode, type Route } from './nav.ts';

/** A bot this close to lava (horizontally, on its level) holds its ground in a fight: a strafe covers this much. */
const LAVA_COMBAT_CLEARANCE_UNITS = 160;
/** A failed look for a shelter waits this long before the next look (ticks, 0.5 s). */
const SHELTER_LOOK_TICKS = TICK_RATE / 2;
/** A walk to one shelter that takes longer than this is stuck (a ledge no jump reaches): the bot picks another (tuning value, ticks). */
const SHELTER_GIVE_UP_TICKS = 3 * TICK_RATE;
/** Within this many units of its shelter, a walking bot on the ground jumps (tuning value). */
const SHELTER_JUMP_UNITS = 90;
const SHELTER_BRAKE_SPEED = 40; // units/s, below this friction stops the bot within two units
const SHELTER_LOOKAHEAD_SECONDS = 0.15; // last part of a jump plus braking on landing
/** The movement keys: a bot standing on its shelter holds still and only shoots. */
const MOVE_KEYS = BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT;

/** What a route pays to cross a barrier, in units of walking (one second is `MAX_SPEED`). Tuning values. */
const DOOR_OPEN_TOLL_UNITS = 2 * MAX_SPEED; // a press and the swing of the door
const DOOR_FETCH_TOLL_UNITS = 60 * MAX_SPEED; // a card door with no card in hand: a detour of up to a minute comes first
const DOOR_CLAW_TOLL_UNITS = BARRIER_HEALTH_SECONDS * MAX_SPEED; // a zombie claws it for its whole health
/** Ticks: between two presses at one door, waiting at a door before the bot gives it up, and how long a given-up door is avoided. */
const DOOR_PRESS_COOLDOWN_TICKS = 12;
const DOOR_GIVE_UP_TICKS = 4 * TICK_RATE;
const DOOR_BAN_TICKS = 20 * TICK_RATE;
/** A card errand (walking to a card lying on the floor) is dropped after this long. */
const ERRAND_GIVE_UP_TICKS = 60 * TICK_RATE;
/** Units: a card is picked up from this close, and a door is worked from this close in height (its floor). */
const CARD_PICK_UNITS = 40;
const DOOR_FLOOR_UNITS = 40;
/** A cab order is not repeated sooner than this, since the cab acts on the first one. */
const CAB_ORDER_RETRY_TICKS = 45;
/** A bot waits this long for a called cab, then takes the stairs for a while. */
const CAB_GIVE_UP_TICKS = 15 * TICK_RATE;
/** A guide in the cab holds it this long for a follower who is still on the way to it (ticks, tuning value). */
const CAB_FOLLOWER_WAIT_TICKS = 6 * TICK_RATE;
const STAIRS_ONLY_TICKS = 60 * TICK_RATE;
/** A bot walks to the boarding floor from this close to start calling the cab (units, tuning value). */
const CAB_BOARD_UNITS = 2 * CELL;
/** A survivor stops this far inside the reach of the escape point, so the round counts it (units). */
const ESCAPE_SETTLE_UNITS = ZOMBIE_ESCAPE_REACH_UNITS - 24;

/** Who crosses a barrier, as `doorToll` sees it. */
export interface Crosser {
  readonly zombie: boolean;
  readonly held: readonly CardId[];
  readonly powered: boolean;
  /** A survivor inside the outer walls: a bot never leaves them for the minefield. */
  readonly indoors?: boolean;
}

/**
 * What crossing a barrier costs this walker now: nothing when it stands open (or opening), a toll when the walker must
 * open or claw it, and Infinity when it stays shut for them. Table-driven on the barrier kind.
 */
export function doorToll(def: BarrierDef, state: BarrierState, who: Crosser): number {
  if (def.kind === 'gate' && who.indoors) return Infinity;
  if (state.open) return 0;
  if (state.sealed) return Infinity;
  if (def.kind === 'auto') return 0; // it opens for any body that comes near
  if (who.zombie) return BARRIER_RULES[def.kind].breakable ? DOOR_CLAW_TOLL_UNITS : Infinity;
  if (BARRIER_RULES[def.kind].powered && !who.powered) return Infinity;
  if (def.card && !who.held.includes(def.card) && !who.held.includes('master')) return DOOR_FETCH_TOLL_UNITS;
  return DOOR_OPEN_TOLL_UNITS;
}

/** Whether a walker stands on a door's floor and on the side of the room it closes. */
const standsInRoom = (def: BarrierDef, at: Vec3): boolean =>
  def.room !== undefined && Math.abs(at.y - def.y) < DOOR_FLOOR_UNITS && insideRoom(def, def.room, at);

/** The distance from a point to a box on the plan (0 inside it). */
function distanceToBox(box: BarrierBox, at: Vec3): number {
  const dx = Math.max(box.minX - at.x, 0, at.x - box.maxX);
  const dz = Math.max(box.minZ - at.z, 0, at.z - box.maxZ);
  return Math.hypot(dx, dz);
}

/** Whether a walker is near enough to a shaft's centre to call its cab: the reach the server answers a call with. */
const withinCallReach = (lift: { minX: number; maxX: number; minZ: number; maxZ: number }, at: Vec3): boolean =>
  Math.hypot(at.x - (lift.minX + lift.maxX) / 2, at.z - (lift.minZ + lift.maxZ) / 2) < LIFT_CALL_REACH_UNITS;

/** The floor a called cab is carrying this walker to, or null when it rides none. */
function ridingTo(s: Vec3, env: BotEnv): number | null {
  const index = env.world.map.lifts.findIndex((lift) => lift.called && inFootprint(lift, s.x, s.z));
  const trip = env.base?.liftTrips[index];
  return trip && carriedBy(liftCab(env.world.map.lifts[index], env.tick, trip), s.y) ? trip.to : null;
}

/** Whether somebody stands in the shaft's footprint or at its door. */
const atShaft = (lift: Lift, at: Vec3): boolean =>
  at.x > lift.minX - CELL && at.x < lift.maxX + CELL && at.z > lift.minZ - CELL && at.z < lift.maxZ + CELL;

/** Whether a walker is at the escape point, close enough that the round counts it. */
const atEscapePoint = (s: Vec3, escape: Vec3): boolean => Math.hypot(s.x - escape.x, s.y - escape.y, s.z - escape.z) <= ESCAPE_SETTLE_UNITS;


export interface BotAgent {
 readonly id: number;
 readonly team: number;
 readonly alive: boolean;
 readonly state: PlayerState;
}
/**
 * A `goto` point must be somewhere a walker can stand outside every lift shaft (see `NavGrid.standTarget`): `think` never
 * counts standing in a shaft as arriving, since the cab carries the bot off, so a goto inside one would run forever.
 */
export type BotDirective = { kind: 'goto'; x: number; y: number; z: number } | { kind: 'engage'; targetId: number };

/**
 * The base's systems, on a map with barriers. A bot reads them the way a player sees them: the states of the doors, the
 * cards lying on the floor, the cabs, the power, and what a press of USE would do for this bot now (the same table the
 * server resolves a press with). It never sets them.
 */
export interface BaseSystems {
  readonly barrierStates: readonly BarrierState[];
  readonly liftTrips: readonly LiftTrip[];
  readonly powered: boolean;
  cardsOnFloor(): readonly { readonly card: CardId; readonly at: Vec3 }[];
  /** The stops that ask a card to be carried down into them. */
  readonly liftCards: readonly { readonly floor: number; readonly card: CardId }[];
  held(id: number): readonly CardId[];
  interactionFor(player: BasePlayer): UseChoice | null;
}

/**
 * The escape of the Base Militar as a bot reads it: the rule state, and what a press of USE would do for a person now (the
 * same table the server resolves a press with). The bots never change it. `EscapeDirector` fits this.
 */
export interface EscapeView {
  readonly state: EscapeState;
  interactionFor(player: EscapePlayer, rival?: number): EscapeChoice | null;
}

export interface BotEnv {
  world: CollisionWorld;
  nav: NavGrid;
  /** Set on a map with barriers (the base); the doors, cards and called cabs are read from it. */
  base?: BaseSystems;
  hazards?: BotHazards;
  tick: number;
  manualWeaponControl?: boolean;
  now: number;
  mode: GameMode;
  random: () => number;
  players: Iterable<BotAgent>;
  carrapeta?: CarrapetaState;
  flags?: readonly FlagState[];
  delivery?: FlagBase;
  ctfBases?: readonly FlagBase[];
  bomb?: BombState;
  bombPlaces?: BombPlaces;
  lunchPlaces?: { attackers: number; hold: FlagBase };
  colleagues?: readonly Colleague[];
  restaurants?: readonly LunchPoint[];
  /** Supply stands of the map and whether each one is full. */
  supplies?: readonly { x: number; y: number; z: number; ready: boolean }[];
  /** Places in shops and rooms that roaming bots now and then walk to. */
  interiors?: readonly { x: number; y: number; z: number }[];
  /**
   * Zombie process, while a round plays: the terminal, the survivor who holds it or should go and hold it (null until it
   * unlocks), the antidote cabinets that hold a dose now, and the meter of everyone a claw has touched.
   */
  process?: {
    terminal: Vec3;
    operator: number | null;
    doses: readonly Vec3[];
    infected: ReadonlyMap<number, number>;
    radiationCough?: (id: number) => boolean;
    /** Set in the escape phase: the survivors board here, so they go to it and stay. */
    escape?: Vec3;
  };
  /**
   * Zombie process, before the first zombie rises: nobody is shot at or hunted, and a bot steps away from `cougher`, the
   * first ill, who is rooted. Unset once the outbreak has begun.
   */
  calm?: { cougher?: PlayerState };
  /** An elimination round is being fought now (LMS or Gincana). Bots hunt the nearest rival instead of roaming. */
  roundLive?: boolean;
  airdrops: { x: number; y: number; z: number; landed: boolean }[];
  /** How far the air lets a bot see now (`weatherSightUnits`): a fog hides enemies from bots as from players. Unset is clear. */
  sightUnits?: number;
  /** Whether a player stands in a lift cab now (the game knows the clock). Unset means no cab: the MCP pilot's peers carry RF_PROTECT, which already covers it. */
  inCab?: (s: PlayerState) => boolean;
  /** The volcano now (quiet on a map that does not erupt). While it runs, bots shelter above the flood (`pickShelter`). */
  eruption?: EruptionState;
  /** The shelters of this map and the walk to each (`shelterFieldOf`), set on maps that erupt. */
  shelterField?: ShelterField;
  /** Shelter index -> the bot that claimed it for this eruption; the game clears it when the eruption ends. */
  shelterClaims?: Map<number, number>;
  prey?: readonly BotAgent[];
  /** The escape of the Base Militar, while a zombie process round has its first zombie up. */
  escape?: EscapeView;
  /** Boxes the grid does not know: the parked helicopter and the wrecks. */
  solids?: readonly BarrierBox[];
  /** Each survivor bot's job in the escape this tick (`dealEscapeJobs`). */
  escapeJobs?: ReadonlyMap<number, EscapeJob>;
}

function pickCarrapetaGoal(self: BotAgent, env: BotEnv): FlagBase | null {
  const state = env.carrapeta;
  if (state?.kind === 'dropped') return state;
  if (state?.kind === 'held' && state.holder !== self.id) {
    for (const player of env.players) {
      if (player.id === state.holder && player.alive && !player.state.dropping) return player.state;
    }
  }
  return null;
}

/** Team-local id order keeps both roles on each team even with alternating team ids. */
export function pickCtfGoal(self: BotAgent, env: BotEnv): FlagBase | null {
  if (env.mode !== 'ctf' || (self.team !== 0 && self.team !== 1)) return null;
  const ownBase = env.ctfBases?.[self.team];
  const enemyBase = env.ctfBases?.[1 - self.team];
  const own = env.flags?.[self.team];
  const enemy = env.flags?.[1 - self.team];
  if (!ownBase || !enemyBase || !own || !enemy) return null;
  const carrier = own.kind === 'carried' ? [...env.players].find(p => p.id === own.carrier) : null;
  if (enemy.kind === 'carried' && enemy.carrier === self.id) {
    if (own.kind === 'home') return env.delivery ?? null;
    if (own.kind === 'dropped') return own;
    return carrier?.state ?? ownBase;
  }
  if (own.kind === 'dropped') return own;
  const defender = ctfRole(self, env) === 'defender';
  if (defender) {
    return carrier?.state ?? ownBase;
  }
  return enemy.kind === 'dropped' ? enemy : enemyBase;
}

/** Where a bot stands to hold USE, as a margin inside the radius that actually counts on the server. */
const DEFUSE_HOLD_RADIUS_UNITS = DEFUSE_RADIUS_UNITS - 4;
const APPROACH_RADIUS_UNITS = 140; // nav nodes can end short of an off-grid goal, walk the rest straight

export interface BombGoal extends FlagBase {
  /** Stand still holding USE once this close, null when the goal is only a place to wait. */
  holdRadiusUnits: number | null;
  /** Stop walking once this close. Set when the goal is a moving player: walking onto them only makes the bot circle them. */
  settleRadiusUnits?: number;
}

/**
 * Attackers fetch the bomb, the carrier plants at the site and the rest escort. Defenders guard the site and defuse once
 * it is planted. Players who only wait (defenders before the plant, escorts during it, attackers guarding a planted bomb)
 * patrol a ring around the spot instead of parking on it, which made them easy targets that looked idle.
 */
export function pickBombGoal(self: BotAgent, env: BotEnv): BombGoal | null {
  if (env.mode !== 'defuse' || !env.bomb || !env.bombPlaces || (self.team !== 0 && self.team !== 1)) return null;
  const { bomb, bombPlaces: places } = env;
  const site = assignedBombSite(places, self.id);
  if (self.team !== places.attackers) {
    if (bomb.kind === 'planted') return { x: bomb.x, y: bomb.y, z: bomb.z, holdRadiusUnits: DEFUSE_HOLD_RADIUS_UNITS };
    return { ...guardPatrolPoint(site, self, env.tick), holdRadiusUnits: null };
  }
  if (bomb.kind === 'home') return { ...places.home, holdRadiusUnits: null };
  if (bomb.kind === 'dropped') return { x: bomb.x, y: bomb.y, z: bomb.z, holdRadiusUnits: null };
  if (bomb.kind === 'planted') return { ...guardPatrolPoint(bomb, self, env.tick), holdRadiusUnits: null };
  if (bomb.carrier === self.id) return { ...site, holdRadiusUnits: site.radius - PLANT_HOLD_MARGIN_UNITS };
  const carrier = [...env.players].find(p => p.id === bomb.carrier);
  const anchor = carrier?.state ?? site;
  if (bomb.kind === 'planting') return { ...guardPatrolPoint(anchor, self, env.tick), holdRadiusUnits: null };
  return { x: anchor.x, y: anchor.y, z: anchor.z, holdRadiusUnits: null, settleRadiusUnits: ESCORT_TRAIL_UNITS };
}

/** Stand this far inside the reach that counts on the server before holding USE on a colleague. */
const LUNCH_HOLD_RADIUS_UNITS = LUNCH_USE_RADIUS_UNITS - 24;

function nearest<T extends LunchPoint>(from: LunchPoint, points: readonly T[]): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const p of points) {
    const d = Math.hypot(p.x - from.x, (p.y - from.y) * 2, p.z - from.z);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

/**
 * Hora de almoçar: an attacker leading colleagues walks to the nearest restaurant, otherwise fetches the nearest waiting
 * colleague and holds USE beside it. Defenders hunt whoever leads a colleague, or patrol around the ones still waiting.
 */
export function pickLunchGoal(self: BotAgent, env: BotEnv): BombGoal | null {
  if (env.mode !== 'almoco' || !env.colleagues?.length || !env.restaurants?.length || !env.lunchPlaces || (self.team !== 0 && self.team !== 1)) return null;
  const s = self.state;
  const waiting = env.colleagues.filter((c) => c.kind === 'waiting');
  if (self.team === env.lunchPlaces.attackers) {
    const leading = env.colleagues.some((c) => c.kind === 'following' && c.leader === self.id);
    const target = leading ? null : nearest(s, waiting);
    if (target) return { x: target.x, y: target.y, z: target.z, holdRadiusUnits: LUNCH_HOLD_RADIUS_UNITS };
    const table = nearest(s, env.restaurants);
    return table && { ...table, holdRadiusUnits: null };
  }
  const led = env.colleagues.find((c) => c.kind === 'following');
  const leader = led?.kind === 'following' ? [...env.players].find((p) => p.id === led.leader && p.alive) : undefined;
  if (leader) return { x: leader.state.x, y: leader.state.y, z: leader.state.z, holdRadiusUnits: null, settleRadiusUnits: ESCORT_TRAIL_UNITS };
  const anchor = nearest(s, waiting) ?? env.lunchPlaces.hold;
  return { ...guardPatrolPoint(anchor, self, env.tick), holdRadiusUnits: null };
}

/**
 * Nearest candidate to `from` on the ground plane. One a bullet can hurt wins over any nearer one that cannot (landing
 * protection, a lift cab), so a bot is not drawn to a rival it can only stand beside; when every candidate is untouchable
 * the nearest of them stands in, as before.
 */
function nearestHittable(from: { x: number; z: number }, candidates: readonly BotAgent[], env: Pick<BotEnv, 'inCab'>): BotAgent | null {
  let nearest: BotAgent | null = null;
  let nearestD = Infinity;
  let hittable: BotAgent | null = null;
  let hittableD = Infinity;
  for (const q of candidates) {
    const d = Math.hypot(q.state.x - from.x, q.state.z - from.z);
    if (d < nearestD) {
      nearest = q;
      nearestD = d;
    }
    if (d < hittableD && !isUntouchable(q.state, env.inCab?.(q.state) ?? false)) {
      hittable = q;
      hittableD = d;
    }
  }
  return hittable ?? nearest;
}

/**
 * Elimination rounds (LMS, Gincana): the nearest living rival, the other team's nearest survivor in Gincana. A round
 * is decided by fights, so a bot hunts instead of roaming shops, airdrops or random nodes. Null outside a live round.
 */
export function pickEliminationGoal(self: BotAgent, env: BotEnv): { x: number; y: number; z: number } | null {
  if (env.mode === 'zumbi') return pickProcessGoal(self, env);
  if (!env.roundLive || !isEliminationMode(env.mode)) return null;
  const rivals = [...env.players].filter((q) => q !== self && q.alive && !q.state.dropping && !(isTeamMode(env.mode) && q.team === self.team));
  const best = nearestHittable(self.state, rivals, env);
  if (!best) return null;
  return { x: best.state.x, y: best.state.y, z: best.state.z };
}

/** A guard's ring around the terminal: inside the glass room, clear of the desk and the walls (units, tuning value). */
const TERMINAL_RING_UNITS = 124;
/** An operator stops this far inside the reach that counts on the server (units). */
const TERMINAL_HOLD_MARGIN_UNITS = 12;

/** The survivor bot to send to the unlocked terminal: the nearest one, and one who still has time to finish before the coughing. */
export function pickRebooter(bots: readonly BotAgent[], terminal: Vec3): number | null {
  let best: { id: number; cost: number } | null = null;
  for (const { id, state: s } of bots) {
    if (s.fallen) continue;
    const cost = Math.hypot(s.x - terminal.x, s.y - terminal.y, s.z - terminal.z) + (s.coughing ? COUGHER_COST_UNITS : 0);
    if (!best || cost < best.cost) best = { id, cost };
  }
  return best?.id ?? null;
}
/** A coughing survivor counts as this much farther from the terminal (units, tuning value). */
const COUGHER_COST_UNITS = 1200;

/** Every other zombie bot takes this share of the real cost of a walk inside a duct, so it comes out behind the survivors (tuning value). */
const ZOMBIE_DUCT_COST = 0.4;
const crawlsDucts = (self: BotAgent, env: BotEnv): boolean => env.mode === 'zumbi' && self.team === ZOMBIE_TEAM && self.id % 2 === 0;

/** Who the zombies are after: the survivors still healthy, and the coughing ones, who fall by themselves, only when nobody else is left. */
export function preyOf(env: BotEnv): readonly BotAgent[] {
  if (env.prey) return env.prey;
  const standing = [...env.players].filter((q) => q.team === SURVIVOR_TEAM && q.alive && !q.state.fallen);
  const healthy = standing.filter((q) => isHealthyPrey({ team: q.team, alive: q.alive, coughing: q.state.coughing, fallen: q.state.fallen }));
  return healthy.length > 0 ? healthy : standing;
}

/**
 * Zombie process. A zombie hunts the nearest of `preyOf`. Survivors stand
 * guard around the terminal, and once it unlocks the operator goes and holds USE there.
 */
export function pickProcessGoal(self: BotAgent, env: BotEnv): BombGoal | null {
  if (env.mode !== 'zumbi' || !env.process) return null;
  if (self.team === ZOMBIE_TEAM) {
    // A civilian nearer than any survivor is clawed first: the escape loses them as well as the survivors.
    const civilians = (env.escape?.state.civilians.civilians ?? []).flatMap((c) => (c.status === 'wait' || c.status === 'follow' ? [c.at] : []));
    const prey = nearest(self.state, [...preyOf(env).map((q) => q.state), ...civilians]);
    return prey && { x: prey.x, y: prey.y, z: prey.z, holdRadiusUnits: null };
  }
  // Once the terminal is rebooted the escape's jobs take the survivors; an infected one still goes for a dose first.
  const job = env.escapeJobs?.get(self.id);
  if (job?.kind === 'stand') return escapeGoal(self, env, job);
  if (job) return pickAntidoteGoal(self, env) ?? escapeGoal(self, env, job);
  // Only a simple escape without a helicopter uses the centre as its destination.
  if (env.process.escape) {
    return env.escape?.state.rebooted
      ? escapeGoal(self, env, { kind: 'guard', pad: env.process.escape })
      : { ...env.process.escape, holdRadiusUnits: null };
  }
  const { terminal, operator } = env.process;
  if (operator === self.id) return { ...terminal, holdRadiusUnits: ZOMBIE_TERMINAL_REACH_UNITS - TERMINAL_HOLD_MARGIN_UNITS };
  const dose = pickAntidoteGoal(self, env);
  if (dose) return dose;
  return { ...guardPatrolPoint(terminal, self, env.tick, TERMINAL_RING_UNITS), holdRadiusUnits: null };
}

/** A survivor bot leaves its post for a dose from this much infection on (percent, tuning value): two claws of the three it takes. */
const BOT_ANTIDOTE_PERCENT = 36;
// Leave room for the dose taken on the way out. Separate thresholds prevent shuttling across the edge (tuning).
const RETREAT_DOSE = CONTAMINATION_DOSE * 0.6;
const RESUME_DOSE = CONTAMINATION_DOSE * 0.2;
const REFUGE_SEARCH_NODES = 600;
const REFUGE_RETRY_TICKS = TICK_RATE;

/**
 * The cabinet a survivor bot goes to, or null. It leaves its post once the meter is well under way and a dose is in,
 * even for a radiation cough (the only curable cough) and never while it is the one rebooting.
 */
export function pickAntidoteGoal(self: BotAgent, env: BotEnv): BombGoal | null {
  const percent = env.process?.infected.get(self.id) ?? 0;
  if (self.state.fallen) return null;
  if (!env.process?.radiationCough?.(self.id) && (self.state.coughing || percent < BOT_ANTIDOTE_PERCENT || percent >= 100)) return null;
  const cabinet = nearest(self.state, env.process?.doses ?? []);
  return cabinet && { ...cabinet, holdRadiusUnits: ANTIDOTE_RADIUS_UNITS - ANTIDOTE_HOLD_MARGIN_UNITS };
}
/** A bot stops this far inside the reach that counts on the server, so a step of drift still doses (units). */
const ANTIDOTE_HOLD_MARGIN_UNITS = 16;

/** A bot's own spot on the ring round the pad: each id has a different angle, so the bots do not stack on one point. */
function padStandPoint(pad: Vec3, id: number, ringUnits: number): Vec3 {
  const angle = id * GOLDEN_ANGLE_RAD;
  return { x: pad.x + Math.cos(angle) * ringUnits, y: pad.y, z: pad.z + Math.sin(angle) * ringUnits };
}

/** The shaft this civilian stands at while its cab is away from their floor, or undefined. */
function strandedAtShaft(at: Vec3, env: BotEnv): Lift | undefined {
  return env.world.map.lifts.find((lift, i) => {
    const trip = env.base?.liftTrips[i];
    if (!lift.called || !trip || !atShaft(lift, at)) return false;
    const cab = liftCab(lift, env.tick, trip);
    return cab.moving !== 0 ? !carriedBy(cab, at.y) : Math.abs(cab.y - at.y) >= DOOR_FLOOR_UNITS;
  });
}

/** A survivor on an escape job runs: the round is a race against the horde. Escorting is slower than gathering another civilian. */
function hurries(self: BotAgent, env: BotEnv): boolean {
  const job = env.escapeJobs?.get(self.id);
  return job !== undefined && job.kind !== 'guard' && job.kind !== 'stand' && job.kind !== 'escort';
}

/** The follower of this guide that is farthest behind, or null when all of them keep up (or none is left). */
function laggingFollower(self: BotAgent, env: BotEnv): Vec3 | null {
  const s = self.state;
  let worst: Vec3 | null = null;
  let worstD = ESCORT_WAIT_UNITS;
  for (const c of env.escape?.state.civilians.civilians ?? []) {
    if (c.status !== 'follow' || c.guide !== String(self.id)) continue;
    // Another floor is no distance at all: the follower waits at a shaft for a cab, and the guide must go back for it. So
    // must it for one at a shaft whose cab has left, however near.
    const d = Math.abs(c.at.y - s.y) > ESCORT_FLOOR_UNITS || strandedAtShaft(c.at, env) ? Infinity : Math.hypot(c.at.x - s.x, c.at.z - s.z);
    if (d > worstD) {
      worst = c.at;
      worstD = d;
    }
  }
  return worst;
}

/** Whether a civilian who follows this guide is on the guide's floor and not in the cab yet. */
function followerBoarding(guide: BasePlayer, lift: Lift, env: BotEnv): boolean {
  return (env.escape?.state.civilians.civilians ?? []).some((c) => c.status === 'follow' && c.guide === String(guide.id)
    && Math.abs(c.at.y - guide.y) < ESCORT_FLOOR_UNITS && !inFootprint(lift, c.at.x, c.at.z));
}

/** Where a survivor bot walks for its escape job. A guide walks back to a lagging civilian before it goes on to the pad. */
function escapePoint(self: BotAgent, env: BotEnv, job: EscapeJob): Vec3 {
  switch (job.kind) {
    case 'use':
      if (job.fetch) return job.fetch.at;
      return job.place.ref.kind === 'pad' ? padStandPoint(job.place.at, self.id, PAD_STAND_RING_UNITS) : job.place.at;
    case 'power':
      return job.panel;
    case 'escort':
      return laggingFollower(self, env) ?? padStandPoint(job.pad, self.id, PAD_STAND_RING_UNITS);
    case 'stand':
      return padStandPoint(job.pad, self.id, PAD_STAND_RING_UNITS);
    case 'guard':
      return guardPatrolPoint(job.pad, self, env.tick, PAD_GUARD_RING_UNITS);
  }
}

function escapeGoal(self: BotAgent, env: BotEnv, job: EscapeJob): BombGoal {
  const at = escapePoint(self, env, job);
  return { x: at.x, y: at.y, z: at.z, holdRadiusUnits: null };
}

const personOf = (self: BotAgent): BasePlayer => {
  const { x, y, z } = self.state;
  return { id: self.id, x, y, z, zombie: self.team === ZOMBIE_TEAM };
};

/** What a press of USE would do for this bot now, as the escape's table reads it (a person, not a bot, in the rules). */
function escapePersonOf(self: BotAgent): EscapePlayer {
  const s = self.state;
  return { id: self.id, x: s.x, y: s.y, z: s.z, zombie: false, alive: self.alive, able: !s.fallen && !s.dropping, falling: s.fallen };
}

/** A bot worth a trip to a supply stand: hurt, without armour, or low on ammunition. Never when the stand would give nothing. */
const BOT_RESUPPLY_HEALTH = 0.65 * MAX_HEALTH;
const BOT_RESUPPLY_ARMOR = 0.3 * MAX_ARMOR;
const BOT_RESUPPLY_AMMO_SHARE = 0.4;
/** A bot this hurt breaks off an objective to restock, unless it carries the flag or the bug. */
const BOT_RETREAT_HEALTH = 0.35 * MAX_HEALTH;

/** The slot a bot switches to from the hammer: the rifle if it has rounds for it, else the pistol, else 0 (none). */
function bestGunSlot(s: PlayerState): number {
  if (s.mag[s.primary] > 0 || s.reserve[s.primary] > 0) return 1;
  if (s.mag[s.secondary] > 0 || s.reserve[s.secondary] > 0) return 2;
  return 0;
}

function lowOnAmmo(s: PlayerState): boolean {
  const def = weaponDef(s.primary);
  return def.mag > 0 && s.mag[s.primary] + s.reserve[s.primary] < BOT_RESUPPLY_AMMO_SHARE * (def.mag + def.reserve);
}

/** The nearest full supply stand for a bot that needs one: roaming bots go when worth it, objective bots only when badly hurt. */
export function pickSupplyGoal(self: BotAgent, env: BotEnv, onObjective: boolean): { x: number; y: number; z: number } | null {
  const s = self.state;
  if (!env.supplies?.length || !needsSupply(s)) return null;
  const worth = onObjective ? s.health < BOT_RETREAT_HEALTH || (env.mode === 'zumbi' && lowOnAmmo(s)) : s.health < BOT_RESUPPLY_HEALTH || s.armor < BOT_RESUPPLY_ARMOR || lowOnAmmo(s);
  if (!worth) return null;
  let best: { x: number; y: number; z: number } | null = null;
  let bestD = Infinity;
  for (const stand of env.supplies) {
    if (!stand.ready) continue;
    const d = Math.hypot(stand.x - s.x, (stand.y - s.y) * 2, stand.z - s.z);
    if (d < bestD) {
      best = stand;
      bestD = d;
    }
  }
  return best;
}

const ESCORT_TRAIL_UNITS = 150; // an escort trails its carrier at about this distance
const GUARD_RING_UNITS = 240; // outside the plant radius, close enough to shoot a planter
const GUARD_PATROL_TICKS = 180; // 3 s at 60 Hz on each patrol point
const GOLDEN_ANGLE_RAD = Math.PI * (3 - Math.sqrt(5)); // spreads teammates' points around the ring
const GUARD_STEP_RAD = Math.PI / 3; // next patrol point is the neighbour on the ring, not across the site

/**
 * A point on a ring around `anchor` that differs per player and moves on every patrol step. Steps walk round the ring:
 * jumping by the golden angle sent guards back and forth across the site every few seconds.
 */
export function guardPatrolPoint(anchor: { x: number; y: number; z: number }, self: BotAgent, tick: number, ringUnits = GUARD_RING_UNITS): FlagBase {
  const step = Math.floor(tick / GUARD_PATROL_TICKS);
  const angle = self.id * GOLDEN_ANGLE_RAD + step * GUARD_STEP_RAD;
  return { x: anchor.x + Math.cos(angle) * ringUnits, y: anchor.y, z: anchor.z + Math.sin(angle) * ringUnits };
}

function bombRole(self: BotAgent, env: BotEnv): CtfRole {
  const bomb = env.bomb;
  if ((bomb?.kind === 'carried' || bomb?.kind === 'planting') && bomb.carrier === self.id) return 'carrier';
  return self.team === (env.bombPlaces?.attackers ?? env.lunchPlaces?.attackers) ? 'attacker' : 'defender';
}

function holdsPosition(self: BotAgent, goal: BombGoal | null, bombKind: BombState['kind'] | undefined): boolean {
  if (!goal || goal.holdRadiusUnits === null) return false;
  const s = self.state;
  if (bombKind === 'planted') return inBombReach(s, goal, DEFUSE_HOLD_RADIUS_UNITS);
  return inSiteReach(goal, goal.holdRadiusUnits, s);
}

export type CtfRole = 'carrier' | 'attacker' | 'defender';
export function ctfCombatStance(role: CtfRole, distanceUnits: number): 'advance' | 'duel' {
  return role === 'carrier' || (role === 'attacker' && distanceUnits > CTF_ENGAGE_DISTANCE_UNITS) ? 'advance' : 'duel';
}

function ctfRole(self: BotAgent, env: BotEnv): CtfRole {
  const enemy = env.flags?.[1 - self.team];
  if (enemy?.kind === 'carried' && enemy.carrier === self.id) return 'carrier';
  const teammates = [...env.players].filter(p => p.team === self.team).sort((a, b) => a.id - b.id);
  return teammates.findIndex(p => p.id === self.id) % CTF_DEFENDER_CYCLE === CTF_DEFENDER_CYCLE - 1 ? 'defender' : 'attacker';
}

// One defender per four teammates: guarding with more starved the attack and 4v4 bot matches never captured.
const CTF_DEFENDER_CYCLE = 4;
const JUMP_LAUNCH_DISTANCE_UNITS = 72; // how close to the next node a bot starts its jump
const JUMP_MIN_ALIGN_SPEED_UNITS = 60; // slower than this the bot is not carrying momentum in a wrong direction
const JUMP_MIN_ALIGNMENT = Math.cos(35 * DEG); // moving within this angle of the node when jumping
/** Roaming picks above this roll go to a shop or room interior when the map has any: the last fifth of the dice. Below it a bot chases an enemy up to 0.65 and wanders to a random node up to here. */
const INTERIOR_ROAM_FROM = 0.8;
const ENEMY_ROAM_UNTIL = 0.85;
const ENEMY_ROAM_UNTIL_WITH_INTERIORS = 0.65;
const INTERIOR_GOAL_TICKS = 30 * TICK_RATE; // far enough to walk across the mall before the bot gives up
const BROWSE_MIN_TICKS = 3 * TICK_RATE;
const BROWSE_EXTRA_TICKS = 4 * TICK_RATE;
const BROWSE_TURN_RAD_PER_S = 0.7;
const RESTOCK_GOAL_TICKS = 20 * TICK_RATE; // a walk to a supply stand is allowed this long before the bot replans
const NO_ROUTE_TICKS = 3 * TICK_RATE; // a goal with no walk to it from the bot is not picked again for this long (tuning value)
const CAB_CENTRE_UNITS = 12; // a rider this close to the cell the path rides from stands still
const WAYPOINT_RADIUS_UNITS = 26; // arrived at a nav node
const WAYPOINT_PASSED_RADIUS_UNITS = 64; // a node this close that the bot is moving away from also counts as reached
const WAYPOINT_PASSED_MARGIN_UNITS = 4; // ignore jitter when judging that the bot is moving away
const ARRIVE_RADIUS_UNITS = 60;
export const REACH_MAX_HEIGHT_UNITS = 20; // a step is 18, so a bot standing a crate's height below is not there yet
const REPATH_GOAL_DISTANCE_UNITS = 48; // one nav cell: a goal that moved less still ends at the same node
/** An `engage` on a target nobody can hurt ends after this long: the landing protection plus a second (a cab never gets that short). */
const ENGAGE_UNTOUCHABLE_GRACE_TICKS = SPAWN_PROTECT_TICKS + TICK_RATE;
const SCAN_EVERY = 6; // ticks between target scans (100 ms)
/** Where a bot points at a player of this stance, units above the feet. */
export const aimHeight = (stance: Stance, head: boolean): number => (head ? STANCES[stance].aimHead : STANCES[stance].aimBody);

/** Body and head heights a sight line is tried at. */
export const sightHeights = (stance: Stance): readonly number[] => [STANCES[stance].aimBody, STANCES[stance].aimHead];

/** A hit this close to the target is its own cover or the floor under it, not a wall in the way (tuning value). */
export const SHOT_BLOCKED_MARGIN_UNITS = 24;

export const VIEW_RANGE = 2600;
export const HEAR_RANGE = 420; // notices you behind it up close

export function hasLineOfSight(
  world: CollisionWorld,
  ex: number,
  ey: number,
  ez: number,
  target: { x: number; y: number; z: number },
  targetHeights: readonly number[] = [44, 64],
): boolean {
  for (const height of targetHeights) {
    const dx = target.x - ex;
    const dy = target.y + height - ey;
    const dz = target.z - ez;
    const distance = Math.hypot(dx, dy, dz);
    if (distance < 1) return true;
    if (!world.trace(ex, ey, ez, dx / distance, dy / distance, dz / distance, distance)) return true;
  }
  return false;
}

/**
 * Whether a shot along the bot's own view (yaw and pitch, the game's convention) hits the map more than
 * `SHOT_BLOCKED_MARGIN_UNITS` before `distance`, so a bot holds fire instead of emptying a magazine into a wall or the
 * top of a partition when its aim is low or the target has stepped behind cover.
 */
export function shotBlocked(world: CollisionWorld, ex: number, ey: number, ez: number, yaw: number, pitch: number, distance: number): boolean {
  const flat = Math.cos(pitch);
  const hit = world.trace(ex, ey, ez, -Math.sin(yaw) * flat, Math.sin(pitch), -Math.cos(yaw) * flat, distance);
  return !!hit && hit.t < distance - SHOT_BLOCKED_MARGIN_UNITS;
}

/** Longest straight charge of a zombie at a survivor it sees; past it the nav path is as good (units, tuning value). */
const CHARGE_UNITS = 360;
/** Knee height: a crate or a rail this tall stops a charge, a step does not. */
const CHARGE_CLEAR_HEIGHT_UNITS = STEP_SIZE + 6;

/** Whether a player can run straight from one point to the other on the same floor: both edges of the hull are clear at the knee. */
export function clearCharge(world: CollisionWorld, from: Vec3, to: Vec3): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const distance = Math.hypot(dx, dz);
  if (distance > CHARGE_UNITS || Math.abs(to.y - from.y) > REACH_MAX_HEIGHT_UNITS) return false;
  if (distance < 1) return true;
  const [ux, uz] = [dx / distance, dz / distance];
  return [-PLAYER_RADIUS, PLAYER_RADIUS].every((side) =>
    !world.trace(from.x - uz * side, from.y + CHARGE_CLEAR_HEIGHT_UNITS, from.z + ux * side, ux, 0, uz, distance));
}

/** A survivor backs off from a zombie this near, still shooting (units, tuning value). */
const KITE_UNITS = 420;
/** A bot on an escape job backs off only from a zombie nearer than this (units, tuning value). */
const JOB_FIGHT_UNITS = 150;
/** How far ahead a retreating bot looks for a way out, and in what steps (units). */
const KITE_LOOK_UNITS = 240;
const KITE_STEP_UNITS = 40;
const KITE_HEADINGS = 8;

/**
 * The heading (yaw of travel) whose straight run, up to the first wall, ends farthest from the nearest zombie, or null when
 * the survivor is boxed in. A zombie walks a little slower than a survivor, so this is how a survivor bot stays alive.
 */
export function kiteHeading(world: CollisionWorld, s: Vec3, zombies: readonly Vec3[]): number | null {
  let best: number | null = null;
  let bestGap = -Infinity;
  for (let i = 0; i < KITE_HEADINGS; i++) {
    const heading = (i * 2 * Math.PI) / KITE_HEADINGS;
    const at = (d: number) => ({ x: s.x - Math.sin(heading) * d, z: s.z - Math.cos(heading) * d });
    let free = 0;
    while (free < KITE_LOOK_UNITS && !world.hullOverlaps(at(free + KITE_STEP_UNITS).x, s.y + STEP_SIZE, at(free + KITE_STEP_UNITS).z, STANCES[STANCE.STAND].height - STEP_SIZE)) free += KITE_STEP_UNITS;
    if (free === 0) continue;
    const far = at(free);
    const gap = Math.min(...zombies.map((z) => Math.hypot(z.x - far.x, z.z - far.z)));
    if (gap > bestGap) {
      bestGap = gap;
      best = heading;
    }
  }
  return best;
}

/** Quantizes a heading, relative to where the player faces, to the eight WASD directions. */
export function moveButtons(angle: number): number {
  const forward = Math.round(Math.cos(angle));
  const right = Math.round(-Math.sin(angle));
  return (forward > 0 ? BTN.FWD : forward < 0 ? BTN.BACK : 0) | (right > 0 ? BTN.RIGHT : right < 0 ? BTN.LEFT : 0);
}

/**
 * A jump keeps the ground velocity, so it only lands on the step when the bot is already moving toward it. Jumping while
 * still sliding sideways after a turn flew the bot off the side of stairs and crates, and it walked up again forever.
 */
export function readyToJump(s: PlayerState, node: NavNode): boolean {
  if (!s.onGround || s.jumpHeld) return false;
  const dx = node.x - s.x;
  const dz = node.z - s.z;
  const distance = Math.hypot(dx, dz);
  if (distance >= JUMP_LAUNCH_DISTANCE_UNITS) return false;
  const speed = Math.hypot(s.vx, s.vz);
  if (speed < JUMP_MIN_ALIGN_SPEED_UNITS) return true;
  return (s.vx * dx + s.vz * dz) / (speed * Math.max(distance, 1)) >= JUMP_MIN_ALIGNMENT;
}

/**
 * A bot cannot always turn inside the arrival radius, and the position it steers by can be a few ticks old, so it also
 * counts as arrived once it has gone past the node nearby. Otherwise it keeps circling a waypoint it passes at 30 units.
 * `closest` is the smallest distance seen to this node so far.
 */
export function waypointReached(distance: number, closest: number): boolean {
  return distance < WAYPOINT_RADIUS_UNITS || (distance < WAYPOINT_PASSED_RADIUS_UNITS && distance > closest + WAYPOINT_PASSED_MARGIN_UNITS);
}

/** Close enough to stop walking. Height counts: standing under a crate or a stair landing is not standing on it, and neither is passing over it mid-jump. */
export function atPoint(s: PlayerState, p: { x: number; y: number; z: number }): boolean {
  return s.onGround && Math.hypot(p.x - s.x, p.z - s.z) < ARRIVE_RADIUS_UNITS && Math.abs(p.y - s.y) <= REACH_MAX_HEIGHT_UNITS;
}

function distance3(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function settledNear(s: PlayerState, goal: BombGoal | null): boolean {
  return goal?.settleRadiusUnits !== undefined && Math.hypot(goal.x - s.x, goal.z - s.z) <= goal.settleRadiusUnits;
}

export function gauss(r: () => number): number {
  return (r() + r() + r() - 1.5) / 0.75;
}

/** What a bot's skill (0..1) means for its aim. Server bots and dev bots read the same table, so BOT_SKILL means the same for both. */
export interface AimSkill {
  /** Ticks from spotting a target to the first shot, before a random 0..8 more. */
  reactTicks: number;
  /** Aim error when a target is first spotted; it shrinks at `settlePerSecond`. */
  errorDeg: number;
  headChance: number;
  settlePerSecond: number;
  jitterDeg: number;
  combatTurnDegPerSecond: number;
  walkTurnDegPerSecond: number;
  /** An automatic weapon fires bursts of 3 shots plus up to this many. */
  burstExtraShots: number;
  /** Chance, rolled once per target, that the bot crouches to shoot it from range. */
  crouchChance: number;
  /**
   * Size of a slow wander in the aim that never settles and that the bot does not notice, in degrees. Up close it stays
   * on the body; far away it is wider than the target, so long shots miss like a person's would.
   */
  swayDeg: number;
  /** Farthest a bot spots an enemy, in world units. */
  sightUnits: number;
}

export function aimSkill(skill: number): AimSkill {
  const at = (lo: number, hi: number) => lo + (hi - lo) * skill;
  return {
    reactTicks: at(24, 9),
    errorDeg: at(6, 2),
    headChance: at(0.15, 0.5),
    settlePerSecond: at(2.2, 5.5),
    jitterDeg: at(0.9, 0.3),
    combatTurnDegPerSecond: at(260, 620),
    walkTurnDegPerSecond: at(300, 520),
    burstExtraShots: at(3, 6),
    crouchChance: at(0.25, 0.7),
    swayDeg: at(2.4, 0.8),
    sightUnits: at(1100, 2000),
  };
}

/** How fast the aim sway drifts toward its current offset, per second, and how long it keeps one offset on average. */
const SWAY_DRIFT_PER_S = 4;
const SWAY_HOLD_SECONDS = 0.5;

export interface AimSway {
  yaw: number;
  pitch: number;
  toYaw: number;
  toPitch: number;
}

export const restingSway = (): AimSway => ({ yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 });

/** One step of the aim sway: now and then it picks a new offset of the skill's size and drifts to it, so it wanders instead of shaking. */
export function stepSway(sway: AimSway, aim: AimSkill, dt: number, random: () => number): void {
  if (random() < dt / SWAY_HOLD_SECONDS) {
    const size = aim.swayDeg * DEG;
    sway.toYaw = gauss(random) * size;
    sway.toPitch = gauss(random) * size * 0.6;
  }
  const drift = Math.min(1, SWAY_DRIFT_PER_S * dt);
  sway.yaw += (sway.toYaw - sway.yaw) * drift;
  sway.pitch += (sway.toPitch - sway.pitch) * drift;
}

/** Each bot gets the configured skill give or take 0.15, so a room of bots does not all play alike. */
export function botSkill(base: number, random: () => number): number {
  return clamp(base + (random() - 0.5) * 0.3, 0, 1);
}

/** Past this range a bot may crouch for the shot, like a CS player taking a long one, in world units. */
export const CROUCH_SHOT_MIN_UNITS = 450;

/**
 * Whether a bot crouches to shoot a target this far away. `roll` is drawn once per target so the bot does not bob;
 * close fights, the hammer and the shotgun stay on their feet.
 */
export function crouchesToShoot(aim: AimSkill, distance: number, weapon: WeaponId, roll: number): boolean {
  const { category } = weaponDef(weapon);
  if (category === 'melee' || category === 'shotgun') return false;
  return distance >= CROUCH_SHOT_MIN_UNITS && roll < aim.crouchChance;
}

/** How far off the aim may be and still shoot: about the target's head or chest, at that distance. */
export function aimTolerance(distance: number, head: boolean): number {
  return Math.atan2(head ? 7 : 12, Math.max(1, distance)) + 0.6 * DEG;
}

/** Angle from eye to a point, in the game's yaw/pitch convention. */
function anglesTo(ex: number, ey: number, ez: number, x: number, y: number, z: number): [number, number] {
  const dx = x - ex;
  const dz = z - ez;
  return [Math.atan2(-dx, -dz), Math.atan2(y - ey, Math.hypot(dx, dz))];
}

/**
 * Shared bot brain. Produces exactly one command per tick through the same
 * simulation as real players, so it moves and shoots under the same rules.
 */
export interface BotDiagnosis {
  temper: Temper['kind'];
  rushing: boolean;
  target: number;
  goal: { x: number; y: number; z: number } | null;
  pathLeft: number;
  next: NavNode | null;
  nextIsLift: boolean;
  nextIsJump: boolean;
  unstick: number;
  interior: boolean;
}

export class BotBrain {
  private directive: BotDirective | null = null;
  private reached = false;
  private ended = false;
  /** Tick since which the engage target has been untouchable without a break; null while it can be hurt. */
  private engageUntouchableSince: number | null = null;
  get arrived(): boolean { return this.reached; }
  /** Standing in a shop or room on purpose, looking around. */
  get browsing(): boolean { return this.browseUntil > 0; }
  /** What the brain is working on, for the dev tools that report stuck bots (tools/bot-floors.ts). */
  get diagnosis(): BotDiagnosis {
    return {
      temper: this.temper.kind, rushing: this.hammerRush !== null, target: this.targetId, goal: this.goal,
      pathLeft: Math.max(0, this.path.length - this.pathIdx), next: this.path[this.pathIdx] ?? null,
      nextIsLift: this.lifts[this.pathIdx] ?? false, nextIsJump: this.jumps[this.pathIdx] ?? false,
      unstick: this.stuck, interior: this.goalIsInterior,
    };
  }

  /** True once after the bot picks up a new enemy, so the game can call it out on the radio. */
  takeSpotted(): boolean {
    const spotted = this.spotted;
    this.spotted = false;
    return spotted;
  }
  get directiveEnded(): boolean { return this.ended; }
  private endDirective(): void {
    this.setDirective(null);
    this.ended = true;
  }
  setDirective(directive: BotDirective | null): void {
    this.directive = directive;
    this.engageUntouchableSince = null;
    this.reached = false;
    this.ended = false;
    this.targetId = -1;
    this.goal = null;
    this.path = [];
    this.pathGoal = null;
    this.repathAt = 0;
  }
  private seq = 0;
  private yaw = 0;
  private pitch = 0;
  private aimInit = false;
  private errYaw = 0;
  private readonly sway = restingSway();
  private errPitch = 0;
  private targetId = -1;
  private reactAt = 0;
  private spotted = false; // a new enemy came into view since the last takeSpotted()
  private aimHead = false;
  /** Rolled once per target: whether this engagement is taken crouched (see crouchesToShoot). */
  private crouchRoll = 1;
  private burstLeft = 0;
  private pauseUntil = 0;
  private strafeDir = 1;
  private strafeUntil = 0;
  private path: NavNode[] = [];
  private jumps: boolean[] = [];
  /** Per path node: the ledge before it takes a ducked jump. */
  private ducks: boolean[] = [];
  /** Per path node: the way there from the node before it is a lift ride. */
  private lifts: boolean[] = [];
  /** The roaming goal is a shop or room interior, where the bot browses on arrival. */
  private goalIsInterior = false;
  private browseUntil = 0;
  private pathIdx = 0;
  /** Closest the bot has been to the current waypoint, to tell that it has gone past it. */
  private waypointClosest = Infinity;
  private goal: { x: number; y: number; z: number } | null = null;
  /** The goal the current path was planned for. */
  private pathGoal: { x: number; y: number; z: number } | null = null;
  private repathAt = 0;
  private goalUntil = 0;
  private lastCheck = { x: 0, y: 0, z: 0, tick: 0 };
  private stuck = 0;
  private prevButtons = 0;
  private temper = calmTemper();
  private previousHealth: number | null = null;
  private temperTick = 0;
  private closeHitTick = -Infinity;
  private hammerRush: { tick: number; distanceUnits: number } | null = null;
  /** The dry node a glide dives to when its usual target lies over lava; kept for the drop. */
  private glideSpot: NavNode | null = null;
  /** The nav node of a goal the last repath found no walk to, and the tick until which it is avoided. */
  private noRoute: { node: NavNode; until: number } | null = null;
  /** The standing place above the flood this bot walks to or holds for the running eruption (see `pickShelter`). */
  private shelter: NavNode | null = null;
  /** Index of that shelter in the map's field, -1 while none. */
  private shelterSite = -1;
  /** Shelters this bot gave up on, by index, until the tick given. */
  private readonly shelterBanned = new Map<number, number>();
  /** No new look for a shelter before this tick (a failed look waits, it does not search again each tick). */
  private shelterLookAt = 0;
  /** The tick the walk to the current shelter began, for the give-up rule in `pickShelter`. */
  private shelterSince = 0;
  /** True while the bot walks to, or stands on, its shelter: a shelter bot does not pick objectives or roam. */
  private sheltering = false;
  /** Set by `think` for the tick: a bot standing on its shelter holds still, and `cmd` drops its movement keys. */
  private holdingShelter = false;
  /** The fraction of the satellite's peak this bot presses at, rolled after each press (see `escapeHold`). */
  private dishAim = 1;
  private refuge: { at: NavNode; from: Vec3 } | null = null;
  private refugeRetry = 0;
  /** The escape job this bot followed last tick, by its key (`jobKeyOf`), or null. */
  private escapeKey: string | null = null;
  /** Per path node: the barrier the walk into it crosses, or undefined. */
  private doors: (number | undefined)[] = [];
  /** Set by `think` for the tick: the bot sprints whenever it walks straight on with its gun down. */
  private hurrying = false;
  /** Height of the floor the bot last stood on. */
  private landedY = Infinity;
  /** Where the current path starts: the node the bot stood on when it planned it. */
  private origin: NavNode | null = null;
  /** Barriers this bot gave up on, by index, until the tick given. */
  private readonly doorBans = new Map<number, number>();
  private pressedAt = -Infinity;
  private doorWait: { index: number; since: number } | null = null;
  /** A card errand: the card the bot walks to, the door it is needed at, and when it began. */
  private errand: { card: CardId; at: Vec3; door: number; since: number } | null = null;
  /** Tick until which the bot takes the stairs rather than a called cab. */
  private stairsOnlyUntil = -Infinity;
  /** A cab order this bot gives this tick, taken by the game after `think`. */
  private cabOrder: LiftOrder | null = null;
  private cabOrderAt = -Infinity;
  private cabWait: number | null = null;

  /** A cab order from this bot this tick, if any. The game sends it as a player's order would be sent. */
  takeLiftOrder(): LiftOrder | null {
    const order = this.cabOrder;
    this.cabOrder = null;
    return order;
  }

  noteEnemyHit(distanceUnits: number): void {
    if (distanceUnits <= BOT_TEMPER.closeHitUnits) this.closeHitTick = this.temperTick;
  }

  private readonly aim: AimSkill;

  constructor(skill: number) {
    this.aim = aimSkill(skill);
  }

  /** Called when the bot (re)spawns so it forgets the previous life. */
  reset(): void {
    this.glideSpot = null;
    this.shelter = null;
    this.shelterSite = -1;
    this.shelterBanned.clear();
    this.shelterLookAt = 0;
    this.sheltering = false;
    this.temper = calmTemper();
    this.previousHealth = null;
    this.closeHitTick = -Infinity;
    this.hammerRush = null;
    this.engageUntouchableSince = null;
    this.aimInit = false;
    this.targetId = -1;
    this.path = [];
    this.doors = [];
    this.ducks = [];
    this.pathIdx = 0;
    this.landedY = Infinity;
    this.origin = null;
    this.goal = null;
    this.stuck = 0;
    this.doorBans.clear();
    this.doorWait = null;
    this.errand = null;
    this.cabWait = null;
    this.cabOrder = null;
    this.stairsOnlyUntil = -Infinity;
    this.dishAim = 1;
    this.refuge = null;
    this.refugeRetry = 0;
    this.escapeKey = null;
  }

  /** Keep the job while cooling off. A seal warning takes priority even over a cure. */
  private avoidHazards(self: BotAgent, env: BotEnv, hazards: BotHazards, job: EscapeJob | null): void {
    const s = self.state;
    const warning = hazards.warning;
    const evacuate = warning && (insideBox(warning, s) || (this.refuge && insideBox(warning, this.refuge.from)));
    const dose = hazards.dose(self.id);
    const waiting = (!job && env.process?.operator !== self.id) || job?.kind === 'guard'
      || (job?.kind === 'escort' && inHelicopterReach(job.pad, s))
      || (job?.kind === 'use' && job.answer === 'pour' && env.escape?.state.helicopter.phase !== 'ok');
    const cure = env.process?.operator !== self.id && pickAntidoteGoal(self, env);
    const danger = dose >= (this.refuge ? RESUME_DOSE : RETREAT_DOSE);
    const retreat = job?.kind !== 'stand' && (evacuate || (!cure && (waiting || danger)));
    if (retreat && this.refuge && !hazards.unsafe(this.refuge.at)
      && (evacuate || danger || hazards.unsafe(this.refuge.from))) return;
    const exposed = retreat && hazards.unsafe(s);
    if (!this.refuge && (!exposed || env.tick < this.refugeRetry)) return;
    const at = exposed ? this.findRefuge(self, env, hazards) : null;
    this.refuge = at ? { at, from: { x: s.x, y: s.y, z: s.z } } : null;
    this.refugeRetry = exposed && !at ? env.tick + REFUGE_RETRY_TICKS : 0;
    this.errand = null;
    this.goal = null;
    this.path = [];
    this.repathAt = 0;
  }

  /** A bounded flood only when escaping danger. Do not wait for a cab or fetch a card for cover. */
  private findRefuge(self: BotAgent, env: BotEnv, hazards: BotHazards): NavNode | null {
    const s = self.state;
    const start = env.nav.nearestInReach(s.x, s.y, s.z, s.y - REACH_MAX_HEIGHT_UNITS);
    if (!start) return null;
    const route = this.routeFor(self, env);
    const barriers = env.world.map.barriers ?? [];
    const rooms = roomsOf(barriers, env.world.map.interiors);
    const queue = [start];
    const seen = new Set([start.id]);
    for (let i = 0; i < queue.length && i < REFUGE_SEARCH_NODES; i++) {
      const node = queue[i];
      if (!env.nav.inShaft(node.x, node.z) && !hazards.unsafe(node) && !this.noRouteTo(node, env)) return node;
      for (const edge of node.edges) {
        if (edge.lift || seen.has(edge.to)) continue;
        const next = env.nav.nodes[edge.to];
        const toll = tollOf(edge, route, node, next);
        if (toll === null) continue;
        if (toll === DOOR_FETCH_TOLL_UNITS && edge.barrier !== undefined) {
          const room = rooms[edge.barrier];
          if (!room || !insideRoom(barriers[edge.barrier], room, node)) continue;
        }
        seen.add(edge.to);
        queue.push(next);
      }
    }
    return null;
  }

  /** A new escape job takes over the walk at once, rather than when the goal of the old one times out. */
  private followJob(job: EscapeJob | null): void {
    const key = job === null ? null : jobKeyOf(job);
    if (key === this.escapeKey) return;
    this.escapeKey = key;
    this.errand = null;
    this.doorWait = null;
    this.goal = null;
    this.path = [];
    this.repathAt = 0;
  }

  /**
   * A survivor on an escape job presses USE once the table answers that job at the place it stands at, then waits for the
   * next press (`press`). The satellite is pressed near its peaks, a little short of them. Returns the buttons for this
   * tick, or null when the bot is not yet at the place and walks on.
   */
  private escapeHold(self: BotAgent, env: BotEnv, job: EscapeJob): number | null {
    if (job.kind === 'power') return env.base?.interactionFor(personOf(self))?.answer.kind === 'restore' ? this.press(env) : null;
    if (job.kind !== 'use' || !env.escape) return null;
    if (job.fetch) {
      const take = env.base?.interactionFor(personOf(self))?.answer;
      return take?.kind === 'take' ? this.press(env) : null;
    }
    const choice = env.escape.interactionFor(escapePersonOf(self));
    if (choice?.answer !== job.answer || refKey(choice.ref) !== refKey(job.place.ref)) return null;
    const satellite = env.escape.state.satellite;
    if (job.answer === 'align-satellite' && satellite.aligningBy === String(self.id) && satelliteSignal(satellite) < this.dishAim) return 0;
    const buttons = this.press(env);
    if (job.answer === 'align-satellite' && buttons !== 0) this.dishAim = 1 - SATELLITE_AIM_ERROR * env.random();
    return buttons;
  }

  private turnTo(yaw: number, pitch: number, dt: number, rateDeg: number): void {
    const max = rateDeg * DEG * dt;
    const dy = wrapAngle(yaw - this.yaw);
    this.yaw = wrapAngle(this.yaw + clamp(dy, -max, max));
    this.pitch += clamp(pitch - this.pitch, -max, max);
  }

  private isEnemy(self: BotAgent, q: BotAgent, env: BotEnv): boolean {
    if (q === self || !q.alive) return false;
    if (env.mode === 'carrapeta') return carrapetaEnemies(env.carrapeta ?? { kind: 'none' }, self.id, q.id);
    return !isTeamMode(env.mode) || q.team !== self.team;
  }

  /** A player the bot may aim at: an enemy that a bullet can hurt now. Protected and gliding enemies are not targets. */
  private targetable(self: BotAgent, q: BotAgent, env: BotEnv): boolean {
    return this.isEnemy(self, q, env) && !isUntouchable(q.state, env.inCab?.(q.state) ?? false);
  }

  private scan(self: BotAgent, env: BotEnv): BotAgent | null {
    if (env.calm) return null;
    const s = self.state;
    const ex = s.x;
    const ey = s.y + eyeHeight(s);
    const ez = s.z;
    let best: BotAgent | null = null;
    let bestD = Infinity;
    const zombie = env.mode === 'zumbi' && self.team === ZOMBIE_TEAM;
    for (const q of zombie ? preyOf(env) : env.players) {
      if (this.directive?.kind === 'engage' && q.id !== this.directive.targetId) continue;
      if (!this.targetable(self, q, env)) continue;
      const d = Math.hypot(q.state.x - ex, q.state.z - ez);
      if (d > Math.min(this.aim.sightUnits, env.sightUnits ?? Infinity)) continue;
      // field of view ~140 degrees, but close enemies are heard anyway
      const [yaw] = anglesTo(ex, ey, ez, q.state.x, q.state.y + aimHeight(q.state.stance, false), q.state.z);
      if (d > HEAR_RANGE && Math.abs(wrapAngle(yaw - this.yaw)) > 70 * DEG) continue;
      if (!hasLineOfSight(env.world, ex, ey, ez, q.state, sightHeights(q.state.stance))) continue;
      // prefer the current target slightly so bots don't flick between people
      if (env.carrapeta?.kind === 'held' && q.id === env.carrapeta.holder) return q;
      const score = d * (q.id === this.targetId ? 0.7 : 1);
      if (score < bestD) {
        bestD = score;
        best = q;
      }
    }
    return best;
  }

  private nearestEnemy(self: BotAgent, env: BotEnv): BotAgent | null {
    const enemies = [...env.players].filter((q) => this.isEnemy(self, q, env) && !q.state.dropping);
    const held = env.carrapeta?.kind === 'held' ? env.carrapeta : null;
    const holder = held ? enemies.find((q) => q.id === held.holder) : undefined;
    if (holder && this.targetable(self, holder, env)) return holder;
    return nearestHittable(self.state, enemies, env);
  }

  private pickGoal(self: BotAgent, env: BotEnv): void {
    const s = self.state;
    if (this.sheltering || this.errand) return; // an errand keeps its card as the goal until it is done
    if (this.refuge) {
      this.goal = this.refuge.at;
      this.goalUntil = Infinity;
      return;
    }
    this.goalIsInterior = false;
    this.browseUntil = 0;
    if (this.directive?.kind === 'goto' && !lavaAt(env.world.map, this.directive.x, this.directive.y, this.directive.z)) {
      this.goal = this.directive;
      this.goalUntil = Infinity;
      this.repathAt = 0;
      return;
    }
    if (this.directive?.kind === 'engage' && !env.calm) {
      const id = this.directive.targetId;
      const target = [...env.players].find(p => p.id === id);
      const engageGoal = target ? { x: target.state.x, y: target.state.y, z: target.state.z } : null;
      // An enemy with no walk to it falls through to the normal goals, like any other spot with no route.
      if (engageGoal && !this.noRouteTo(engageGoal, env)) {
        this.goal = engageGoal;
        this.goalUntil = env.tick + 90;
        this.repathAt = 0;
        return;
      }
    }
    const objective = pickCarrapetaGoal(self, env) ?? pickCtfGoal(self, env) ?? pickBombGoal(self, env) ?? pickLunchGoal(self, env) ?? pickEliminationGoal(self, env);
    const holdsCarrapeta = env.carrapeta?.kind === 'held' && env.carrapeta.holder === self.id;
    const carrying = holdsCarrapeta || (env.mode === 'ctf' ? ctfRole(self, env) === 'carrier' : bombRole(self, env) === 'carrier');
    const escaping = env.process?.escape !== undefined;
    const treating = env.escape && env.process?.radiationCough?.(self.id);
    const restock = carrying || escaping || treating || (env.mode === 'zumbi' && self.team === ZOMBIE_TEAM) ? null : pickSupplyGoal(self, env, objective !== null);
    if (restock && !this.noRouteTo(restock, env)) {
      this.goal = { x: restock.x, y: restock.y, z: restock.z };
      this.goalUntil = env.tick + RESTOCK_GOAL_TICKS;
      this.repathAt = 0;
      return;
    }
    if (objective && !this.noRouteTo(objective, env)) {
      this.goal = { x: objective.x, y: objective.y, z: objective.z };
      // An escort's goal is the carrier, which moves every tick: replanning each time restarted the path from the nearest
      // node and made the escort weave around its own route. Follow the old path until the goal has really moved.
      if (!this.pathGoal || distance3(this.pathGoal, this.goal) > REPATH_GOAL_DISTANCE_UNITS) this.repathAt = 0;
      this.goalUntil = env.tick + SCAN_EVERY;
      return;
    }
    const r = env.random();
    const drop = env.airdrops.find((d) => d.landed && Math.hypot(d.x - s.x, d.z - s.z) < 1600);
    const enemy = env.calm ? null : this.nearestEnemy(self, env);
    const interior = env.interiors?.length && r > INTERIOR_ROAM_FROM ? env.interiors[Math.floor(env.random() * env.interiors.length)] : null;
    if (drop && !holdsCarrapeta && r < 0.6) this.goal = { x: drop.x, y: drop.y, z: drop.z };
    else if (interior) {
      this.goal = { x: interior.x, y: interior.y, z: interior.z };
      this.goalIsInterior = true;
    } else if (enemy && r < (env.interiors?.length ? ENEMY_ROAM_UNTIL_WITH_INTERIORS : ENEMY_ROAM_UNTIL)) this.goal = { x: enemy.state.x, y: enemy.state.y, z: enemy.state.z };
    else {
      const n = env.nav.randomNode(env.random);
      this.goal = { x: n.x, y: n.y, z: n.z };
    }
    if (this.noRouteTo(this.goal, env)) {
      const n = env.nav.randomNode(env.random);
      this.goal = { x: n.x, y: n.y, z: n.z };
      this.goalIsInterior = false;
    }
    this.goalUntil = env.tick + (this.goalIsInterior ? INTERIOR_GOAL_TICKS : 180 + Math.floor(env.random() * 180));
    this.repathAt = 0;
  }

  /**
   * Before the rise, a bot closer than `ZOMBIE_COUGH_AVOID_UNITS` to the first ill backs away from them, along the
   * heading that gains the most room. Boxed in, it stands still rather than walk toward them.
   */
  private stepAwayFromCougher(self: BotAgent, cougher: PlayerState, env: BotEnv): Cmd {
    const s = self.state;
    this.path = [];
    this.repathAt = 0;
    const heading = kiteHeading(env.world, s, [cougher]);
    return this.cmd(s, heading === null ? 0 : moveButtons(wrapAngle(heading - this.yaw)), 0, env);
  }

  /** Standing on the floor above the flood line, out of the rock: where a bot waits out the eruption. */
  private onShelter(s: PlayerState, env: BotEnv): boolean {
    return s.onGround && s.y >= ERUPTION_FLOOD_HEIGHT_UNITS && !lavaAt(env.world.map, s.x, s.y, s.z);
  }

  /**
   * The standing place above the flood this bot walks to: the one it holds while that is still free, else the cheapest
   * free one it has a walk to. Another live bot's claim, or a bot standing on the place, takes it, so the bots spread
   * over the crates instead of fighting for one. Null when no shelter is in reach.
   */
  private pickShelter(self: BotAgent, env: BotEnv): NavNode | null {
    const claims = env.shelterClaims;
    const field = env.shelterField;
    if (!claims || !field) return null;
    if (this.shelterSite >= 0 && env.tick - this.shelterSince > SHELTER_GIVE_UP_TICKS) this.giveUpShelter(self, env, claims);
    const others = [...env.players].filter((q) => q !== self && q.alive);
    const alive = new Set(others.map((q) => q.id));
    // A shelter is free when no other live bot claims it, it is not one this bot gave up, and nobody stands on it.
    const free = (k: number): boolean => {
      const owner = claims.get(k);
      if (owner !== undefined && owner !== self.id && alive.has(owner)) return false;
      if ((this.shelterBanned.get(k) ?? 0) > env.tick) return false;
      const node = field.sites[k];
      return !others.some((q) => q.state.onGround && Math.abs(q.state.y - node.y) < REACH_MAX_HEIGHT_UNITS
        && Math.hypot(q.state.x - node.x, q.state.z - node.z) < SHELTER_SPACING_UNITS);
    };
    if (this.shelterSite >= 0 && free(this.shelterSite)) {
      claims.set(this.shelterSite, self.id);
      return this.shelter;
    }
    if (env.tick < this.shelterLookAt) return null;
    const s = self.state;
    const from = (s.onGround && env.nav.nearest(s.x, s.y, s.z, s.y - REACH_MAX_HEIGHT_UNITS)) || env.nav.nearest(s.x, s.y, s.z);
    const best = from ? this.bestShelter(from, env, free) : -1;
    const ids = best >= 0 && from ? walkTo(field, best, from.id) : null;
    if (!from || best < 0 || !ids) {
      this.shelterLookAt = env.tick + SHELTER_LOOK_TICKS;
      return null;
    }
    if (this.shelterSite >= 0 && claims.get(this.shelterSite) === self.id) claims.delete(this.shelterSite);
    claims.set(best, self.id);
    this.shelterSite = best;
    this.shelterSince = env.tick;
    this.shelter = field.sites[best];
    this.path = ids.map((id) => env.nav.nodes[id]);
    this.jumps = this.path.map((n, i) => env.nav.edgeBetween(i === 0 ? from : this.path[i - 1], n)?.jump ?? false);
    this.ducks = this.path.map((n, i) => env.nav.edgeBetween(i === 0 ? from : this.path[i - 1], n)?.duck ?? false);
    this.lifts = this.path.map((n, i) => env.nav.edgeBetween(i === 0 ? from : this.path[i - 1], n)?.lift ?? false);
    this.pathIdx = 0;
    this.waypointClosest = Infinity;
    return this.shelter;
  }

  /**
   * The cheapest free shelter from `from`, read off the field (`shelterCost`): a shelter on the volcano's rock costs extra,
   * and one the lava reaches before the bot could walk there costs most, so an object in reach wins and the platform comes last.
   */
  private bestShelter(from: NavNode, env: BotEnv, free: (k: number) => boolean): number {
    const field = env.shelterField as ShelterField;
    const flood = env.eruption ? floodStartTick(env.eruption) : undefined;
    const here = distanceFromVolcano(env.world.map.bounds, from.x, from.z);
    let best = -1;
    let bestCost = Infinity;
    for (let k = 0; k < field.sites.length; k++) {
      const walk = field.dist[k][from.id];
      if (!Number.isFinite(walk)) continue;
      const facts = field.facts[k];
      const cost = shelterCost({
        walkUnits: walk,
        volcanoRock: facts.volcanoRock,
        floodTick: flood,
        frontTick: flood === undefined ? undefined : flood + facts.arrivalSeconds * TICK_RATE,
        nowTick: env.tick,
        nearerThanBot: facts.distance < here,
      });
      if (cost < bestCost && free(k)) {
        best = k;
        bestCost = cost;
      }
    }
    return best;
  }

  /** A walk that ran too long is stuck (a ledge no jump reaches): the bot drops that shelter for a while and looks again. */
  private giveUpShelter(self: BotAgent, env: BotEnv, claims: Map<number, number>): void {
    if (claims.get(this.shelterSite) === self.id) claims.delete(this.shelterSite);
    this.shelterBanned.set(this.shelterSite, env.tick + NO_ROUTE_TICKS);
    this.shelterSite = -1;
    this.shelter = null;
    this.goal = null;
    this.path = [];
    this.repathAt = 0;
    this.shelterLookAt = 0;
  }


  /** True for a spot in lava, and while a recent repath found no walk to this spot: the bot should pick somewhere else. */
  private noRouteTo(goal: { x: number; y: number; z: number }, env: BotEnv): boolean {
    if (lavaAt(env.world.map, goal.x, goal.y, goal.z)) return true;
    if (!this.noRoute || env.tick >= this.noRoute.until) return false;
    return env.nav.goalNode(goal.x, goal.y + 4, goal.z) === this.noRoute.node;
  }

  private repath(self: BotAgent, env: BotEnv): void {
    const s = self.state;
    this.repathAt = env.tick + 90;
    if (!this.goal) return;
    // In the air the nearest node can be the top of a crate the walker only jumped at, and the walk would start up there.
    if (!s.onGround && s.y > this.landedY && !liftAt(env.world.map.lifts, s.x, s.y, s.z)) {
      this.repathAt = env.tick + 1;
      return;
    }
    this.pathGoal = this.goal;
    // A walker on the ground keeps to the floor under it: the nearest node 192 units below (the food court under the
    // Mirante) must not stand in for the Mirante node a column away, or the path starts on the wrong level.
    // Nothing within reach of a floor the walker stands on (a cab between stops) falls back to the nearest node of any floor.
    // A rider plans from the stop the cab is going to: that is the first floor it can leave at.
    const stop = ridingTo(s, env);
    const a = stop !== null ? env.nav.nearest(s.x, stop, s.z, stop - REACH_MAX_HEIGHT_UNITS)
      : (s.onGround && env.nav.nearestInReach(s.x, s.y, s.z, s.y - REACH_MAX_HEIGHT_UNITS)) || env.nav.nearest(s.x, s.y, s.z);
    // The goal names its floor: the nearest node of any floor would answer the ground under a Mirante deck.
    const b = env.nav.goalNode(this.goal.x, this.goal.y + 4, this.goal.z);
    const p = a && b ? env.nav.findPath(a, b, undefined, crawlsDucts(self, env) ? ZOMBIE_DUCT_COST : 1, this.routeFor(self, env)) : null;
    // On the base a goal on another floor can share the walker's node (the nearest one under it): the walk is empty and
    // nothing would move the walker, so that is no route.
    const stranded = env.base !== undefined && p !== null && p.length === 0 && !atPoint(s, this.goal);
    if (!a || !b || p === null || stranded) {
      // No walk leads there (a roof with no stair, a spot off the walkable grid): drop the goal and pick another next tick.
      if (this.errand) {
        // A card no walk reaches is not worth the errand: its door is avoided instead.
        this.banDoor(this.errand.door, env);
        this.endErrand(env);
      }
      this.noRoute = b ? { node: b, until: env.tick + NO_ROUTE_TICKS } : null;
      this.goal = null;
      this.path = [];
      this.repathAt = 0;
      return;
    }
    this.path = p;
    this.jumps = p.map((n, i) => {
      const prev = i === 0 ? a : p[i - 1];
      return env.nav.edgeBetween(prev, n)?.jump ?? false;
    });
    this.ducks = p.map((n, i) => env.nav.edgeBetween(i === 0 ? a : p[i - 1], n)?.duck ?? false);
    this.lifts = p.map((n, i) => {
      const prev = i === 0 ? a : p[i - 1];
      return env.nav.edgeBetween(prev, n)?.lift ?? false;
    });
    this.doors = p.map((n, i) => {
      const prev = i === 0 ? a : p[i - 1];
      return env.nav.edgeBetween(prev, n)?.barrier;
    });
    this.origin = a;
    this.pathIdx = 0;
    this.waypointClosest = Infinity;
  }

  /**
   * How this walker may cross the base: barriers at the tolls `doorTolls` gives, and called cabs only for a survivor who
   * is not waiting them out. A map without barriers takes every edge at its plain cost.
   */
  private routeFor(self: BotAgent, env: BotEnv): Route {
    if (!env.base) return {};
    const calledCabs = env.world.map.lifts.some((lift) => lift.called === true);
    const zombie = self.team === ZOMBIE_TEAM;
    return {
      doors: this.doorTolls(self, env),
      lifts: !(calledCabs && (zombie || env.tick < this.stairsOnlyUntil)),
      lockedFloors: zombie ? [] : this.cardLockedFloors(self, env),
      solids: env.solids,
    };
  }

  /** The floors this walker has no card for: the cab would refuse to carry it down into them, so no walk plans that ride. */
  private cardLockedFloors(self: BotAgent, env: BotEnv): number[] {
    const base = env.base;
    if (!base) return [];
    const held = base.held(self.id);
    if (held.includes('master')) return [];
    return base.liftCards.filter((rule) => !held.includes(rule.card)).map((rule) => rule.floor);
  }

  /** The toll of every barrier of the map for this walker now; a barrier this bot gave up on is shut for it. */
  private doorTolls(self: BotAgent, env: BotEnv): number[] {
    const base = env.base;
    if (!base) return [];
    const zombie = self.team === ZOMBIE_TEAM;
    const who: Crosser = { zombie, indoors: !zombie && inYard(env.world.map, self.state), held: base.held(self.id), powered: base.powered };
    return (env.world.map.barriers ?? []).map((def, index) => {
      if ((this.doorBans.get(index) ?? -Infinity) > env.tick) return Infinity;
      const state = base.barrierStates[index];
      // Bots leave the Sandbox alone: to a survivor bot its shut door is a wall, unless it has to get out.
      if (def.card === 'sandbox' && !who.zombie && !state.open && !standsInRoom(def, self.state)) return Infinity;
      return doorToll(def, state, who);
    });
  }

  private updateTemper(health: number, tick: number): void {
    const damage = Math.max(0, (this.previousHealth ?? health) - health);
    if (damage > 0 || this.temper.healthPoints > 0) {
      // An MCP hit event can arrive before the health snapshot that reflects it.
      const closeHit = tick - this.closeHitTick <= BOT_TEMPER.closeHitSampleSeconds * TICK_RATE;
      this.temper = stepTemper(this.temper, damage, closeHit, (tick - this.temperTick) / TICK_RATE);
    }
    this.previousHealth = health;
    this.temperTick = tick;
    if (damage > 0) this.closeHitTick = -Infinity;
  }

  think(self: BotAgent, env: BotEnv): Cmd {
    const s = self.state;
    this.holdingShelter = false;
    if (s.onGround) this.landedY = s.y;
    this.hurrying = hurries(self, env);
    const erupting = env.eruption !== undefined && env.eruption.kind !== 'quiet';
    if (this.directive?.kind === 'engage') {
      const id = this.directive.targetId;
      const target = [...env.players].find(p => p.id === id);
      if (!target || !this.isEnemy(self, target, env) || target.state.dropping) this.endDirective();
      else if (this.targetable(self, target, env)) this.engageUntouchableSince = null;
      else {
        // Landing protection is short, a lift cab is not: wait it out, then give the agent its answer.
        this.engageUntouchableSince ??= env.tick;
        if (env.tick - this.engageUntouchableSince >= ENGAGE_UNTOUCHABLE_GRACE_TICKS) this.endDirective();
      }
    }
    // Whoever stands in a lift shaft is carried off by the cab, so being there is never arriving.
    this.reached = this.directive?.kind === 'goto' && atPoint(s, this.directive) && !liftAt(env.world.map.lifts, s.x, s.y, s.z);
    const dt = 1 / TICK_RATE;
    this.updateTemper(s.health, env.tick);
    if (!this.aimInit) {
      this.yaw = s.yaw;
      this.pitch = 0;
      this.aimInit = true;
    }
    let buttons = 0;
    let weapon = 0;
    // A fallen player lies still, and a rooted one (the first ill, before the rise) stands still: neither decides anything.
    if (s.fallen || s.rooted) return this.cmd(s, 0, 0, env);

    // out of ammo on the primary: fall back like a player would
    const def = weaponDef(s.weapon);
    if (def.mag > 0 && s.mag[s.weapon] === 0 && !this.hasReloadAmmo(s)) weapon = s.weapon === s.secondary ? 3 : 2;
    // The shield is not a gun: a bot that carries it in hand fights with its pistol.
    if (def.shield) weapon = 2;

    if (s.dropping) {
      // The server already picked a dry landing. Diving straight down avoids drifting off it.
      if (erupting && env.world.groundBelow(s.x, s.y, s.z, PLAYER_RADIUS) >= ERUPTION_FLOOD_HEIGHT_UNITS
        && !overLava(env.world.map, s.x, s.z)) return this.cmd(s, BTN.DUCK, weapon, env);
      // glide toward the action and dive once roughly above it
      const enemy = this.nearestEnemy(self, env);
      const objective = pickCarrapetaGoal(self, env) ?? pickCtfGoal(self, env) ?? pickBombGoal(self, env) ?? pickLunchGoal(self, env) ?? pickEliminationGoal(self, env);
      let tx = objective?.x ?? (enemy ? enemy.state.x : 0);
      let tz = objective?.z ?? (enemy ? enemy.state.z : 0);
      // A dive onto lava burns, and the default aim is the map centre (the crater on Vulcão): glide to a dry node instead,
      // also when the glide already drifts over lava.
      // In the flood a dive lands on a standing place above the lava, as a spawn drop does.
      if (env.eruption?.kind === 'flood') {
        const shelter = this.pickShelter(self, env);
        if (shelter) {
          tx = shelter.x;
          tz = shelter.z;
        }
      }
      if (overLava(env.world.map, tx, tz) || overLava(env.world.map, s.x, s.z)) {
        const spot = this.glideSpot ?? env.nav.randomNode(env.random);
        this.glideSpot = spot;
        tx = spot.x;
        tz = spot.z;
      }
      const d = Math.hypot(tx - s.x, tz - s.z);
      const [yaw] = anglesTo(s.x, 0, s.z, tx, 0, tz);
      this.turnTo(yaw, -0.6, dt, 240);
      buttons = d > 200 ? BTN.FWD : BTN.DUCK;
      return this.cmd(s, buttons, weapon, env);
    }

    // Lava comes before everything else, combat included: a burning bot walks out first.
    const escape = this.leaveLava(self, env);
    if (escape) return escape;
    const cougher = env.calm?.cougher;
    if (cougher && Math.hypot(cougher.x - s.x, cougher.z - s.z) < ZOMBIE_COUGH_AVOID_UNITS) return this.stepAwayFromCougher(self, cougher, env);

    // While the volcano runs, a bot on foot walks to a shelter above the flood, and fights from there.
    const dry = erupting && this.onShelter(s, env);
    // During the warning the stairs are a route to an object. Keep dry footing once time runs short.
    const canClimb = dry && env.eruption?.kind === 'warning' && env.eruption.untilTick - env.tick > FRONT_MARGIN_TICKS
      && siteFacts(env.world.map, s).volcanoRock;
    const goal = erupting && (!dry || canClimb) ? this.pickShelter(self, env) : null;
    const onShelf = dry && (!goal || env.shelterField?.facts[this.shelterSite].volcanoRock === true);
    this.holdingShelter = onShelf;
    const shelter = onShelf ? null : goal;
    // A bot may land on another crate en route. Occupancy now protects it and the unused claim is free.
    if ((!erupting || (dry && !canClimb)) && this.shelterSite >= 0) {
      if (env.shelterClaims?.get(this.shelterSite) === self.id) env.shelterClaims.delete(this.shelterSite);
      this.shelterSite = -1;
      this.shelter = null;
    }
    const wasSheltering = this.sheltering;
    this.sheltering = erupting && (onShelf || shelter !== null);
    if (wasSheltering && !this.sheltering) {
      this.goalUntil = 0;
      this.path = [];
      this.repathAt = 0;
    }

    const job = env.escapeJobs?.get(self.id) ?? null;
    this.followJob(job);
    if (env.hazards && self.team === SURVIVOR_TEAM) this.avoidHazards(self, env, env.hazards, job);
    const bombGoal = this.refuge ? null : pickBombGoal(self, env) ?? pickLunchGoal(self, env) ?? pickProcessGoal(self, env);
    const phase = env.escape?.state.helicopter.phase;
    const waitingForLanding = job?.kind === 'guard' && (phase === 'gone' || phase === 'called' || phase === 'landing');
    // A bug carrier who must climb does not hold USE in the disc.
    const holding = !erupting && holdsPosition(self, bombGoal, env.bomb?.kind);

    // --- perception
    if (env.tick % SCAN_EVERY === self.id % SCAN_EVERY) {
      const t = this.scan(self, env);
      const id = t ? t.id : -1;
      if (id !== this.targetId) {
        this.targetId = id;
        if (t) {
          this.spotted = true;
          this.reactAt = env.tick + Math.round(this.aim.reactTicks + env.random() * 8);
          const e = this.aim.errorDeg * DEG;
          this.errYaw = gauss(env.random) * e;
          this.errPitch = gauss(env.random) * e * 0.6;
          this.aimHead = env.random() < this.aim.headChance || (env.mode === 'zumbi' && self.team === SURVIVOR_TEAM); // a zombie takes a magazine in the chest
          this.crouchRoll = env.random();
          this.burstLeft = 0;
        }
      }
    }
    let target: BotAgent | null = null;
    if (this.targetId >= 0) {
      for (const q of env.players) if (q.id === this.targetId) target = q;
      if (!target || !this.targetable(self, target, env)) {
        this.targetId = -1;
        target = null;
      }
    }

    if (env.manualWeaponControl && weaponSlot(def) !== 3) this.hammerRush = null;
    // Strafing and rushing in a fight ignore the nav grid, so beside lava the bot stands and shoots instead.
    const nearLava = lavaWithin(env.world.map, s.x, s.y, s.z, LAVA_COMBAT_CLEARANCE_UNITS);
    const rushing = this.hammerRush !== null;
    let rushForward = false;
    let returning = false;
    if (holding) weapon = 0;
    else if (env.mode !== 'zumbi' && !this.sheltering && !env.manualWeaponControl && (rushing || this.temper.kind === 'angry')) {
      const distanceUnits = target ? distance3(s, target.state) : null;
      if (this.hammerRush && distanceUnits !== null) {
        this.hammerRush.tick = env.tick;
        this.hammerRush.distanceUnits = distanceUnits;
      }
      const recentlySeen = this.hammerRush && env.tick - this.hammerRush.tick < BOT_TEMPER.lostTargetSeconds * TICK_RATE;
      const choice = meleeChoice(this.temper, {
        distanceUnits: distanceUnits ?? (recentlySeen ? this.hammerRush?.distanceUnits ?? null : null),
        currentSlot: weaponSlot(def),
        hasHammer: true,
        rushing,
        carryingObjective: (env.flags?.some(flag => flag.kind === 'carried' && flag.carrier === self.id) ?? false)
          || (env.carrapeta?.kind === 'held' && env.carrapeta.holder === self.id)
          || bombRole(self, env) === 'carrier',
        canSwitch: s.reload === 0,
      });
      if (choice === 'hammer' && distanceUnits !== null) {
        this.hammerRush = { tick: env.tick, distanceUnits };
        weapon = 3;
        rushForward = true;
      } else if (choice === 'primary') {
        const bestGun = bestGunSlot(s);
        returning = bestGun !== 0;
        if (returning && s.tick >= s.nextFire) {
          weapon = bestGun;
          this.hammerRush = null;
        }
      } else if (weaponSlot(def) !== 3) {
        this.hammerRush = null;
      } else {
        rushForward = rushing;
      }
    } else if (!env.manualWeaponControl && weaponSlot(def) === 3 && s.reload === 0 && s.tick >= s.nextFire) {
      // Calm with the hammer still in hand (the rush ended, or the pistol ran dry and the hammer was the fallback):
      // go back to a gun as soon as one has rounds, rather than keep charging with the hammer.
      const gun = bestGunSlot(s);
      if (gun !== 0) weapon = gun;
    }

    // A hammer in hand that is not rushing has no business walking at a target it cannot reach: the walk stays on the
    // nav path (and the unstick check) unless the target is inside swing reach.
    const charging = env.mode === 'zumbi' && self.team === ZOMBIE_TEAM && target !== null && clearCharge(env.world, s, target.state);
    const hammerIdle = weaponSlot(def) === 3 && !rushForward && !charging && (!target || distance3(s, target.state) >= BOT_TEMPER.swingReachUnits);
    const aiming = target !== null && !hammerIdle && shelter === null;
    combat: if (target && aiming) {
      // --- combat
      const t = target.state;
      const ex = s.x;
      const ey = s.y + eyeHeight(s);
      const ez = s.z;
      const aimY = t.y + aimHeight(t.stance, this.aimHead);
      const dist = Math.hypot(t.x - ex, t.z - ez);
      const [wantYaw, wantPitch] = anglesTo(ex, ey, ez, t.x, aimY, t.z);
      const settle = Math.max(0, 1 - this.aim.settlePerSecond * dt);
      this.errYaw *= settle;
      this.errPitch *= settle;
      const jitter = this.aim.jitterDeg * DEG;
      stepSway(this.sway, this.aim, dt, env.random);
      this.turnTo(wantYaw + this.sway.yaw + this.errYaw + gauss(env.random) * jitter * 0.3, wantPitch + this.sway.pitch + this.errPitch, dt, this.aim.combatTurnDegPerSecond);
      // The bot cannot feel its sway, so it judges its aim against where it thinks the target is.
      const off = Math.hypot(wrapAngle(wantYaw + this.sway.yaw - this.yaw), wantPitch + this.sway.pitch - this.pitch);
      const tolerance = aimTolerance(dist, this.aimHead);
      const ready = env.tick >= this.reactAt;
      const cur = weaponDef(s.weapon);

      if (rushForward) {
        this.path = [];
        this.repathAt = 0;
        if (weaponSlot(cur) === 3 && distance3(s, t) < BOT_TEMPER.swingReachUnits && ready) buttons |= BTN.ATTACK;
        return this.cmd(s, nearLava ? buttons : buttons | BTN.FWD, weapon, env);
      }
      if (weaponSlot(cur) === 3) {
        if (!returning) {
          buttons |= BTN.FWD;
          if (dist < BOT_TEMPER.swingReachUnits && ready) buttons |= BTN.ATTACK;
        }
      } else if (cur.zoomFov.length && s.zoom === 0 && s.resumeZoom === 0 && dist > 350 && !(this.prevButtons & BTN.ATTACK2)) {
        buttons |= BTN.ATTACK2; // scope in before taking an AWP shot
      } else if (ready && off < tolerance && env.tick >= this.pauseUntil && !shotBlocked(env.world, ex, ey, ez, this.yaw, this.pitch, Math.hypot(t.x - ex, aimY - ey, t.z - ez))) {
        if (cur.auto) {
          if (this.burstLeft <= 0) this.burstLeft = 3 + Math.floor(env.random() * this.aim.burstExtraShots);
          buttons |= BTN.ATTACK;
          if (s.tick + 1 >= s.nextFire && s.mag[s.weapon] > 0) {
            this.burstLeft--;
            if (this.burstLeft <= 0) this.pauseUntil = env.tick + 14 + Math.floor(env.random() * 16);
          }
        } else if (!(this.prevButtons & BTN.ATTACK)) {
          buttons |= BTN.ATTACK; // semi-auto: tap
        }
      }

      if (holding) {
        buttons &= ~(BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT);
        return this.cmd(s, buttons | BTN.USE, weapon, env);
      }
      // Keep combat aim, but use the full walk below for doors, cab orders and stuck recovery.
      if (this.refuge || job?.kind === 'stand' || waitingForLanding
        || (dist > JOB_FIGHT_UNITS && ((job && job.kind !== 'guard') || (env.escape && bombGoal?.holdRadiusUnits != null)))
        || (env.escape && env.process?.operator === self.id)) {
        buttons &= ~MOVE_KEYS;
        break combat;
      }
      if (env.process?.operator === self.id) return this.cmd(s, (buttons & ~MOVE_KEYS) | this.advanceWhileAiming(self, env), weapon, env);
      if (env.mode === 'zumbi' && self.team === SURVIVOR_TEAM && dist < KITE_UNITS) {
        const zombies = [...env.players].filter((q) => this.isEnemy(self, q, env)).map((q) => q.state);
        const heading = kiteHeading(env.world, s, zombies);
        if (heading !== null) buttons = (buttons & ~MOVE_KEYS) | moveButtons(wrapAngle(heading - this.yaw));
        this.path = [];
        this.repathAt = 0;
        return this.cmd(s, buttons, weapon, env);
      }
      if (ready && weaponSlot(cur) !== 3 && crouchesToShoot(this.aim, dist, s.weapon, this.crouchRoll)) {
        buttons &= ~(BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT);
        return this.cmd(s, buttons | BTN.DUCK, weapon, env);
      }
      if (onShelf) return this.cmd(s, buttons, weapon, env);
      if (bombGoal && ctfCombatStance(bombRole(self, env), dist) === 'advance') {
        buttons &= ~(BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT);
        buttons |= this.advanceWhileAiming(self, env);
        return this.cmd(s, buttons, weapon, env);
      }
      if (env.mode === 'ctf' && pickCtfGoal(self, env) && ctfCombatStance(ctfRole(self, env), dist) === 'advance') {
        buttons &= ~(BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT);
        buttons |= this.advanceWhileAiming(self, env);
        return this.cmd(s, buttons, weapon, env);
      }

      // counter-strafe: stand still while shooting, strafe between bursts
      if (!(buttons & BTN.ATTACK) && weaponSlot(cur) !== 3 && !nearLava) {
        if (env.tick >= this.strafeUntil) {
          this.strafeDir = env.random() < 0.5 ? -1 : 1;
          this.strafeUntil = env.tick + 20 + Math.floor(env.random() * 30);
        }
        buttons |= this.strafeDir > 0 ? BTN.RIGHT : BTN.LEFT;
        if (dist > 1100) buttons |= BTN.FWD;
      }
      this.path = []; // replan after the fight
      this.repathAt = 0;
      return this.cmd(s, buttons, weapon, env);
    }

    // A bot on its shelter does not walk: it only shoots (the movement keys are dropped in `cmd`).
    if (onShelf) {
      if (this.wantsReload(s, def)) buttons |= BTN.RELOAD;
      return this.cmd(s, buttons, weapon, env);
    }

    // --- navigation
    if (holding) return this.cmd(s, BTN.USE, weapon, env);
    if (returning && weapon) return this.cmd(s, 0, weapon, env);
    if (this.refuge && env.hazards && !env.hazards.unsafe(s)) return this.cmd(s, buttons, weapon, env);
    const jobHold = job && !this.refuge && bombGoal?.holdRadiusUnits === null ? this.escapeHold(self, env, job) : null;
    if (jobHold !== null) return this.cmd(s, buttons | jobHold, weapon, env);
    // Wait on the near side of the guard ring instead of patrolling across the landing zone.
    const escapeAt = env.process?.escape;
    const atEscape = !env.escape && escapeAt !== undefined && self.team === SURVIVOR_TEAM && atEscapePoint(s, escapeAt);
    const aboard = job?.kind === 'stand' && inHelicopterReach(job.pad, s);
    const radius = waitingForLanding ? Math.hypot(s.x - job.pad.x, s.z - job.pad.z) : 0;
    const clear = waitingForLanding && Math.abs(s.y - job.pad.y) < DOOR_FLOOR_UNITS
      && radius >= PAD_STAND_RING_UNITS && radius <= PAD_GUARD_RING_UNITS + ARRIVE_RADIUS_UNITS && bombGoal?.holdRadiusUnits === null;
    if (!this.sheltering && (this.reached || settledNear(s, bombGoal) || atEscape || aboard || clear)) {
      if (!aiming && this.wantsReload(s, def)) buttons |= BTN.RELOAD;
      return this.cmd(s, buttons, weapon, env);
    }
    const node = this.navigationNode(self, env);
    const baseHold = this.atBase(self, env);
    if (baseHold !== null) {
      this.lastCheck = { x: s.x, y: s.y, z: s.z, tick: env.tick };
      return this.cmd(s, buttons | baseHold, weapon, env);
    }
    if (!node) {
      if (!this.refuge && this.goal && atPoint(s, this.goal)) {
        if (this.goalIsInterior && this.browse(env, dt)) return this.cmd(s, 0, weapon, env);
        this.pickGoal(self, env);
      }
      this.repathAt = Math.min(this.repathAt, env.tick + 10);
      const drop = env.carrapeta?.kind === 'dropped' ? env.carrapeta : null;
      const dropGoal = drop && this.goal && distance3(this.goal, drop) === 0
        && Math.abs(drop.y - s.y) <= REACH_MAX_HEIGHT_UNITS ? drop : null;
      const approach = this.refuge?.at ?? (bombGoal?.holdRadiusUnits != null ? bombGoal : dropGoal);
      if (approach && Math.hypot(approach.x - s.x, approach.z - s.z) < APPROACH_RADIUS_UNITS) {
        const [yaw] = anglesTo(s.x, 0, s.z, approach.x, 0, approach.z);
        if (aiming) buttons |= moveButtons(wrapAngle(yaw - this.yaw));
        else this.turnTo(yaw, 0, dt, this.aim.walkTurnDegPerSecond);
        if (!aiming && Math.abs(wrapAngle(yaw - this.yaw)) < 70 * DEG) buttons |= BTN.FWD;
      }
    } else {
      const ride = this.cabControls(s, env, aiming);
      if (ride !== null) buttons |= ride;
      else {
        // riding may have just advanced the path: steer to the node it now points at
        const next = this.path[this.pathIdx] ?? node;
        // Aim the last jump from the projected landing so sideways momentum cannot carry us past a small crate.
        const lead = next === shelter && !s.onGround && s.y >= next.y ? SHELTER_LOOKAHEAD_SECONDS : 0;
        const [yaw] = anglesTo(s.x + lead * s.vx, 0, s.z + lead * s.vz, next.x, 0, next.z);
        if (!aiming) this.turnTo(yaw, 0, dt, this.aim.walkTurnDegPerSecond);
        // Steer with the keys, not just the view: a bot that only walks forward carries its momentum past a sharp turn
        // (a ramp foot, a doorway) while it is still turning, and slides off the side.
        buttons |= moveButtons(wrapAngle(yaw - this.yaw));
        if (this.jumps[this.pathIdx] && readyToJump(s, next)) buttons |= BTN.JUMP;
      }
    }

    // A shelter a crate's height up is reached by jumping at it, the way a player does: a bot near it keeps jumping.
    if (this.sheltering && this.shelter && s.onGround && Math.hypot(this.shelter.x - s.x, this.shelter.z - s.z) < SHELTER_JUMP_UNITS) buttons |= BTN.JUMP;

    // unstick: jump, then pick somewhere else
    if (env.tick - this.lastCheck.tick >= 45) {
      const moved = Math.hypot(s.x - this.lastCheck.x, s.z - this.lastCheck.z, s.y - this.lastCheck.y);
      if (moved < 10 && node) {
        this.stuck++;
        if (this.stuck >= 3 && !this.directive) {
          const n = env.nav.randomNode(env.random);
          this.goal = { x: n.x, y: n.y, z: n.z };
          this.repathAt = 0;
          this.stuck = 0;
        }
      } else this.stuck = 0;
      this.lastCheck = { x: s.x, y: s.y, z: s.z, tick: env.tick };
    }
    if (this.stuck > 0 && s.onGround && !s.jumpHeld) buttons |= BTN.JUMP;
    if (!s.onGround && this.ducks[this.pathIdx]) buttons |= BTN.DUCK;
    if (!aiming && this.wantsReload(s, def)) buttons |= BTN.RELOAD;

    return this.cmd(s, buttons, weapon, env);
  }

  /**
   * A bot whose feet are in lava heads for the nearest dry node and jumps on the way (a jump over the rock stops the
   * burn for as long as the bot is in the air). The path is dropped, so the bot plans again once it is out.
   */
  private leaveLava(self: BotAgent, env: BotEnv): Cmd | null {
    const s = self.state;
    if (!lavaAt(env.world.map, s.x, s.y, s.z)) return null;
    const dry = env.nav.nearest(s.x, s.y, s.z);
    if (!dry) return null;
    this.path = [];
    this.repathAt = 0;
    const [yaw] = anglesTo(s.x, 0, s.z, dry.x, 0, dry.z);
    this.turnTo(yaw, 0, 1 / TICK_RATE, this.aim.walkTurnDegPerSecond);
    let buttons = moveButtons(wrapAngle(yaw - this.yaw));
    if (readyToJump(s, dry)) buttons |= BTN.JUMP;
    return this.cmd(s, buttons, 0, env);
  }

  /**
   * The base's doors, cards and cabs on the walk the path plans. Returns the buttons to hold this tick when the bot must
   * stand still (a press, a wait, a claw, a call), or null when it walks on.
   */
  private atBase(self: BotAgent, env: BotEnv): number | null {
    const base = env.base;
    if (!base) return null;
    const s = self.state;
    const me = personOf(self);
    const door = this.doors[this.pathIdx];
    if (door !== undefined) {
      const hold = this.doorStep(me, base, env, door);
      if (hold !== null) return hold;
    }
    if (this.errand) {
      // A null means the walk to the card goes on, and it may still need the cab: the lift step must not be skipped.
      const hold = this.errandStep(me, base, env);
      if (hold !== null) return hold;
    }
    if (me.zombie) return null;
    return this.recallForFollower(me, env) ?? this.liftStep(me, base, env);
  }

  /** The next barrier of the walk: a zombie claws it, a survivor presses USE when the table says a press opens it, or fetches a card. */
  private doorStep(me: BasePlayer, base: BaseSystems, env: BotEnv, index: number): number | null {
    const def = env.world.map.barriers?.[index];
    if (!def || base.barrierStates[index].open) {
      this.doorWait = null;
      return null;
    }
    if (me.zombie) {
      const clawing = BARRIER_RULES[def.kind].breakable && Math.abs(me.y - def.y) < DOOR_FLOOR_UNITS
        && distanceToBox(barrierBox(def), me) <= BARRIER_CLAW_REACH_UNITS;
      return clawing ? BTN.ATTACK : null;
    }
    // Only the door itself can tell us we need a card. From inside it always opens without one.
    if (!inBarrierReach(def, me)) return null;
    const choice = base.interactionFor(me);
    if (choice?.ref.kind !== 'barrier' || choice.ref.index !== index || choice.answer.kind !== 'latch') return null;
    const use = choice.answer.use;
    if (use.kind === 'moved') return this.press(env);
    if (use.why === 'card') return this.startErrand(index, base, env);
    return this.waitAtDoor(index, env);
  }

  /** A press of USE, held for one tick: a second press comes only after the cooldown, so the door is not shut again. */
  private press(env: BotEnv): number {
    if (env.tick - this.pressedAt < DOOR_PRESS_COOLDOWN_TICKS) return 0;
    this.pressedAt = env.tick;
    return BTN.USE;
  }

  /** Stands at a shut door that the table does not open yet; gives it up after a few seconds and takes another way. */
  private waitAtDoor(index: number, env: BotEnv): number {
    const wait = this.doorWait?.index === index ? this.doorWait : { index, since: env.tick };
    this.doorWait = wait;
    if (env.tick - wait.since > DOOR_GIVE_UP_TICKS) this.banDoor(index, env);
    return 0;
  }

  /** The door is shut for this bot for a while: the path is planned again without it. */
  private banDoor(index: number, env: BotEnv): void {
    this.doorBans.set(index, env.tick + DOOR_BAN_TICKS);
    this.doorWait = null;
    this.repathAt = 0;
    this.path = [];
  }

  /** A survivor with no card for a card door walks to a card lying on the floor, instead of standing at the door. */
  private startErrand(index: number, base: BaseSystems, env: BotEnv): number | null {
    const def = env.world.map.barriers?.[index];
    const cards = base.cardsOnFloor();
    const item = cards.find((c) => c.card === def?.card) ?? cards.find((c) => c.card === 'master');
    if (!item || this.errand) {
      this.banDoor(index, env);
      return 0;
    }
    this.errand = { card: item.card, at: item.at, door: index, since: env.tick };
    this.goal = { x: item.at.x, y: item.at.y, z: item.at.z };
    this.goalUntil = Infinity;
    this.doorWait = null;
    this.repathAt = 0;
    this.path = [];
    return null;
  }

  /** On an errand: walks to the card and takes it, then goes back to choosing goals. A card that is gone ends it, and so does a long walk. */
  private errandStep(me: BasePlayer, base: BaseSystems, env: BotEnv): number | null {
    const errand = this.errand;
    if (!errand) return null;
    if (base.held(me.id).includes(errand.card)) return this.endErrand(env);
    const lying = base.cardsOnFloor().some((c) => c.card === errand.card);
    if (!lying || env.tick - errand.since > ERRAND_GIVE_UP_TICKS) {
      this.banDoor(errand.door, env);
      this.endErrand(env);
      return 0;
    }
    const near = Math.hypot(me.x - errand.at.x, me.z - errand.at.z) < CARD_PICK_UNITS && Math.abs(me.y - errand.at.y) < DOOR_FLOOR_UNITS;
    if (!near) return null;
    const choice = base.interactionFor(me);
    if (choice?.answer.kind === 'take' && choice.answer.card === errand.card) return this.press(env);
    return 0;
  }

  /** Drops the errand and the goal it set: the next tick picks a goal again, from where the bot stands with what it holds. */
  private endErrand(env: BotEnv): null {
    this.errand = null;
    this.goal = null;
    this.path = [];
    this.repathAt = env.tick;
    return null;
  }

  /**
   * A called cab on the walk: a survivor at the boarding floor calls it and waits, boards once it stands there, then
   * orders one stop at a time until the cab is at the floor the path leaves at. Null when the bot walks on.
   */
  private liftStep(me: BasePlayer, base: BaseSystems, env: BotEnv): number | null {
    const k = this.lifts.indexOf(true, this.pathIdx);
    const arrival = k >= 0 ? this.path[k] : undefined;
    const departure = k === 0 ? this.origin : k > 0 ? this.path[k - 1] : undefined;
    if (!arrival || !departure) {
      this.cabWait = null;
      return null;
    }
    const lifts = env.world.map.lifts;
    const index = lifts.findIndex((lift) => inFootprint(lift, arrival.x, arrival.z));
    const lift = lifts[index];
    if (!lift?.called) return null;
    const trip = base.liftTrips[index];
    const cab = liftCab(lift, env.tick, trip);
    const arrived = cab.moving === 0 && cab.y === trip.to;
    if (inFootprint(lift, me.x, me.z) && carriedBy(cab, me.y)) {
      // Stopped short of the stop it needs: each order is asked again, and refused orders (a stop behind a card) end in the stairs.
      if (!arrived || trip.to === arrival.y) {
        this.cabWait = null;
        return null;
      }
      if (followerBoarding(me, lift, env) && env.tick - (this.cabWait ?? env.tick) < CAB_FOLLOWER_WAIT_TICKS) {
        this.cabWait ??= env.tick;
        return null;
      }
      this.orderCab(env, trip.to < arrival.y ? 'up' : 'down');
      this.cabWait ??= env.tick;
      if (env.tick - this.cabWait > CAB_GIVE_UP_TICKS) this.giveUpCab(env);
      return null;
    }
    if (Math.hypot(departure.x - me.x, departure.z - me.z) > CAB_BOARD_UNITS) {
      this.cabWait = null; // not at the shaft yet: a wait left over from another walk must not count
      return null;
    }
    if (arrived && trip.to === departure.y) {
      this.cabWait = null;
      return null;
    }
    if (arrived && withinCallReach(lift, me)) this.orderCab(env, 'call');
    this.cabWait ??= env.tick;
    if (env.tick - this.cabWait > CAB_GIVE_UP_TICKS) {
      this.giveUpCab(env);
      return null;
    }
    return 0;
  }

  /**
   * A follower at a shaft whose cab somebody else sent away stands at the shut door for good. The guide who came back for it
   * calls the cab to that floor and waits there. Null when nobody is stranded.
   */
  private recallForFollower(me: BasePlayer, env: BotEnv): number | null {
    if (env.escapeJobs?.get(me.id)?.kind !== 'escort') return null;
    for (const c of env.escape?.state.civilians.civilians ?? []) {
      if (c.status !== 'follow' || c.guide !== String(me.id) || Math.abs(c.at.y - me.y) > ESCORT_FLOOR_UNITS) continue;
      const lift = strandedAtShaft(c.at, env);
      if (!lift || !withinCallReach(lift, me) || ridingTo(me, env) !== null) continue;
      this.orderCab(env, 'call');
      return 0;
    }
    return null;
  }

  /** The cab does not come, or will not go where the bot needs: the stairs are taken for a while, and the walk is planned again. */
  private giveUpCab(env: BotEnv): void {
    this.cabWait = null;
    this.stairsOnlyUntil = env.tick + STAIRS_ONLY_TICKS;
    this.repathAt = 0;
    this.path = [];
  }

  /** A cab order for the game to send, at most once per retry window: the cab acts on the first one it hears. */
  private orderCab(env: BotEnv, order: LiftOrder): void {
    if (env.tick - this.cabOrderAt < CAB_ORDER_RETRY_TICKS) return;
    this.cabOrderAt = env.tick;
    this.cabOrder = order;
  }

  private navigationNode(self: BotAgent, env: BotEnv): NavNode | undefined {
    const s = self.state;
    // A shelter walk follows the path the field gave it: no goal is picked and no search runs.
    if (!this.sheltering) {
      // A browse window that ran out re-picks the goal: `browsing` otherwise stays set and blocks the re-pick below.
      if (this.browseUntil > 0 && env.tick >= this.browseUntil) this.pickGoal(self, env);
      if (!this.goal || (env.tick >= this.goalUntil && !this.browsing)) this.pickGoal(self, env);
      if (env.tick >= this.repathAt) this.repath(self, env);
    }
    let node = this.path[this.pathIdx];
    while (node && Math.abs(node.y - s.y) <= REACH_MAX_HEIGHT_UNITS) {
      // Finish the shelter jump before steering toward the next ledge.
      if (this.sheltering && this.jumps[this.pathIdx] && !s.onGround) break;
      const distance = Math.hypot(node.x - s.x, node.z - s.z);
      if (!waypointReached(distance, this.waypointClosest)) {
        this.waypointClosest = Math.min(this.waypointClosest, distance);
        break;
      }
      this.pathIdx++;
      this.waypointClosest = Infinity;
      node = this.path[this.pathIdx];
    }
    return node;
  }

  /**
   * Inside a lift shaft the cab does the walking: stand in the middle and wait, crouching to go down, until the floor
   * the path leaves at is level with the bot. Null when the bot is not riding.
   */
  /** A bot that reaches a shop or room interior looks around for a few seconds before it moves on. True while it does. */
  private browse(env: BotEnv, dt: number): boolean {
    if (this.browseUntil === 0) this.browseUntil = env.tick + BROWSE_MIN_TICKS + Math.floor(env.random() * BROWSE_EXTRA_TICKS);
    if (env.tick >= this.browseUntil) return false;
    this.yaw = wrapAngle(this.yaw + BROWSE_TURN_RAD_PER_S * dt);
    return true;
  }

  private cabControls(s: PlayerState, env: BotEnv, aiming: boolean): number | null {
    const shaft = liftAt(env.world.map.lifts, s.x, s.y, s.z);
    if (!shaft) return null;
    // only a ride that leaves from this shaft counts: a later ride in another one is not ours yet
    const next = this.lifts.indexOf(true, this.pathIdx);
    const inShaft = (n: NavNode | undefined) => n !== undefined && n.x > shaft.minX && n.x < shaft.maxX && n.z > shaft.minZ && n.z < shaft.maxZ;
    // The lift flags can outlive a path that was just dropped (a give-up in the same tick), so the node is checked too.
    const ahead = next >= 0 && inShaft(this.path[next]) ? next : -1;
    const target = this.path[ahead >= 0 ? ahead : this.pathIdx];
    if (!target) return null;
    if (Math.abs(target.y - s.y) <= REACH_MAX_HEIGHT_UNITS) {
      if (ahead >= 0) {
        this.pathIdx = ahead + 1;
        this.waypointClosest = Infinity;
      }
      return null;
    }
    let buttons = 0;
    if (Math.hypot(target.x - s.x, target.z - s.z) > CAB_CENTRE_UNITS) {
      const [yaw] = anglesTo(s.x, 0, s.z, target.x, 0, target.z);
      if (!aiming) this.turnTo(yaw, 0, 1 / 60, this.aim.walkTurnDegPerSecond);
      buttons |= moveButtons(wrapAngle(yaw - this.yaw));
    }
    return buttons;
  }

  private advanceWhileAiming(self: BotAgent, env: BotEnv): number {
    const node = this.navigationNode(self, env);
    if (!node) {
      this.repathAt = Math.min(this.repathAt, env.tick + 10);
      return 0;
    }
    const s = self.state;
    const [yaw] = anglesTo(s.x, 0, s.z, node.x, 0, node.z);
    const angle = wrapAngle(yaw - this.yaw);
    let buttons = moveButtons(angle);
    if (this.jumps[this.pathIdx] && readyToJump(s, node)) buttons |= BTN.JUMP;
    return buttons;
  }

  private hasReloadAmmo(s: PlayerState): boolean {
    return (s.weapon === WEAPON.MGL && s.infiniteMgl) || s.reserve[s.weapon] > 0;
  }

  private wantsReload(s: PlayerState, def: ReturnType<typeof weaponDef>): boolean {
    return s.reload === 0 && def.mag > 0 && s.mag[s.weapon] < magCapacity(def, s.halvedAmmo) * 0.4 && this.hasReloadAmmo(s);
  }

  private cmd(s: PlayerState, buttons: number, weapon: number, env: BotEnv): Cmd {
    if (this.hurrying && s.onGround && (buttons & BTN.FWD) && !(buttons & (BTN.ATTACK | BTN.ATTACK2 | BTN.USE | BTN.DUCK | BTN.RELOAD))) buttons |= BTN.SPRINT;
    if (this.holdingShelter) {
      buttons &= ~(MOVE_KEYS | BTN.JUMP);
      // Brake landing momentum without turning away from the target.
      if (Math.hypot(s.vx, s.vz) > SHELTER_BRAKE_SPEED) buttons |= moveButtons(wrapAngle(Math.atan2(s.vx, s.vz) - this.yaw));
    }
    const pressed = rapButtons(s, buttons);
    this.prevButtons = pressed;
    return { seq: ++this.seq, buttons: pressed, yaw: this.yaw, pitch: clamp(this.pitch, -1.5, 1.5), weapon, interp: env.now };
  }
}

/**
 * A jammed gun clears only on fresh ATTACK presses, so a jammed bot taps fire once every
 * JAM_RAP_MIN_TICKS and releases it in between, whatever it was doing. USE holds are left alone.
 * The bot's aim and movement are unchanged; only the ATTACK bit of its own command moves.
 */
function rapButtons(s: PlayerState, buttons: number): number {
  if (s.jam[s.weapon] <= 0 || (buttons & BTN.USE) !== 0) return buttons;
  // applyCmd advances the tick before it fires, so this command runs at s.tick + 1
  const rapNow = (s.tick + 1) % JAM_RAP_MIN_TICKS === 0;
  return rapNow ? buttons | BTN.ATTACK : buttons & ~BTN.ATTACK;
}

export const BOT_NAMES = ['Brokkr', 'Sindri', 'Freya', 'Loki', 'Tyr', 'Skadi', 'Odin', 'Heimdall', 'Thor', 'Baldur', 'Frigg', 'Idun', 'Njord', 'Vidar', 'Sif', 'Bragi'];
