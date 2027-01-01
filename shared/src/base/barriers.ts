import { PLAYER_RADIUS, STAND_HEIGHT, TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';

/**
 * Barriers: the doors, fire shutters and duct grilles a map can open and shut. Each one is a fixed box. Whether it
 * blocks depends only on its state and the tick, so the server and every client's prediction agree on it, as they do on
 * a lift's doorways.
 */
export type BarrierKind = 'panel' | 'auto' | 'card' | 'fire' | 'grille' | 'gate';
export type CardId = 'blue' | 'red' | 'yellow' | 'master' | 'sandbox';

export interface BarrierDef extends Vec3 {
  readonly kind: BarrierKind;
  /** Portuguese, with its preposition: "do bunker". */
  readonly name: string;
  /** Its opening runs along this axis. `x`, `y`, `z` is the middle of the threshold. */
  readonly along: 'x' | 'z';
  /** Grille root yaw, with local +z pointing into the swing. */
  readonly swingYaw?: number;
  readonly width: number;
  readonly height: number;
  /** The card that opens it from outside; only on `card` barriers. */
  readonly card?: CardId;
  /** A point inside the room it closes, for a card door whose room no ground floor interior of the map marks. */
  readonly room?: Vec3;
}

export interface BarrierState {
  /** Where it is heading: open or shut. */
  readonly open: boolean;
  /** Tick it last changed heading, and how far open it was then (0 to 1). */
  readonly since: number;
  readonly from: number;
  /** Seconds of clawing left before zombies force it. */
  readonly health: number;
  /** A contained room holds it shut: nobody opens it and nobody breaks it. */
  readonly sealed: boolean;
  /** Last tick somebody stood near enough to keep it open. */
  readonly sensed: number;
}

interface BarrierRule {
  /** Shares of its full travel per second. */
  readonly speed: number;
  /** It blocks while it is open this much or less, or null when its two leaves block wherever they are (`gateLeaves`). */
  readonly blocksUpTo: number | null;
  readonly startsOpen: boolean;
  /** How far away a person works it, in units; 0 when nobody does. */
  readonly reach: number;
  /** Whether it needs power to be worked. */
  readonly powered: boolean;
  /** Whether zombies can claw it open. */
  readonly breakable: boolean;
  /** Nobody shuts it standing this near, in units. */
  readonly clearance: number;
}

/** Tuning values, from the approved preview. */
export const BARRIER_RULES: Readonly<Record<BarrierKind, BarrierRule>> = {
  panel: { speed: 1.6, blocksUpTo: 0.7, startsOpen: false, reach: 112, powered: true, breakable: true, clearance: 24 },
  card: { speed: 1.6, blocksUpTo: 0.7, startsOpen: false, reach: 112, powered: true, breakable: true, clearance: 24 },
  auto: { speed: 2.6, blocksUpTo: 0.7, startsOpen: false, reach: 0, powered: false, breakable: false, clearance: 0 },
  fire: { speed: 1.6, blocksUpTo: 0.7, startsOpen: true, reach: 0, powered: false, breakable: false, clearance: 0 },
  // A vehicle gate is wide, so it is worked from further away and moves slowly.
  gate: { speed: 0.45, blocksUpTo: null, startsOpen: false, reach: 230, powered: true, breakable: true, clearance: 24 },
  grille: { speed: 3, blocksUpTo: 0.4, startsOpen: false, reach: 78, powered: false, breakable: true, clearance: 22 },
};

/** Seconds one zombie claws at a door or grille before it gives way (tuning). Two zombies take half of it. */
export const BARRIER_HEALTH_SECONDS = 25;
/** How near its box a clawing zombie must be, in units (tuning). */
export const BARRIER_CLAW_REACH_UNITS = 40;
/** The sensor of an `auto` door, and how long it stays open after the last body leaves (tuning). */
export const AUTO_SENSE_UNITS = 115;
export const AUTO_HOLD_TICKS = Math.round(1.4 * TICK_RATE);
/** A card door shuts by itself this long after the last body leaves its reach (tuning). */
export const CARD_SENSE_UNITS = 130;
export const CARD_HOLD_TICKS = 5 * TICK_RATE;
/** Bodies further than this from the threshold, in height, are on another floor. */
const SAME_FLOOR_UNITS = 40;
/** Thickness of the box that blocks (units). */
const DOOR_THICKNESS_UNITS = 8;
const GRILLE_THICKNESS_UNITS = 6;

export interface BarrierBox { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }

export const insideBox = (box: BarrierBox, at: Vec3): boolean =>
  at.x >= box.minX && at.x <= box.maxX && at.y >= box.minY && at.y <= box.maxY && at.z >= box.minZ && at.z <= box.maxZ;

export function barrierBox(def: BarrierDef): BarrierBox {
  const deep = (def.kind === 'grille' ? GRILLE_THICKNESS_UNITS : DOOR_THICKNESS_UNITS) / 2;
  const [hx, hz] = def.along === 'x' ? [def.width / 2, deep] : [deep, def.width / 2];
  return { minX: def.x - hx, minY: def.y, minZ: def.z - hz, maxX: def.x + hx, maxY: def.y + def.height, maxZ: def.z + hz };
}

/** How near its box a body still stands in a doorway, and how far a room's wall may lie from its door, in units (tuning values). */
const DOORWAY_MARGIN_UNITS = 20;
const WALL_MARGIN_UNITS = 30;

const grown = (box: BarrierBox, by: number): BarrierBox =>
  ({ minX: box.minX - by, minY: box.minY - by, minZ: box.minZ - by, maxX: box.maxX + by, maxY: box.maxY + by, maxZ: box.maxZ + by });

/** Whether somebody stands in the opening, so that shutting it now would catch them. */
export const inDoorway = (def: BarrierDef, at: Vec3): boolean => insideBox(grown(barrierBox(def), DOORWAY_MARGIN_UNITS), at);

/** Whether it is one of the ways into a room, whose walls stand between the two boxes. */
export const opensInto = (def: BarrierDef, room: BarrierBox): boolean => insideBox(grown(room, WALL_MARGIN_UNITS), def);

export function restingBarrier(def: BarrierDef): BarrierState {
  const open = BARRIER_RULES[def.kind].startsOpen;
  return { open, since: 0, from: open ? 1 : 0, health: BARRIER_HEALTH_SECONDS, sealed: false, sensed: 0 };
}

/** How far open it is at a tick, 0 to 1: what the client draws. */
export function barrierOpening(def: BarrierDef, state: BarrierState, tick: number): number {
  const travelled = (Math.max(0, tick - state.since) / TICK_RATE) * BARRIER_RULES[def.kind].speed;
  return state.open ? Math.min(1, state.from + travelled) : Math.max(0, state.from - travelled);
}

/** What stays of a sliding leaf in the opening when it is all the way open, in units. */
const SLIDE_MARGIN_UNITS = 1;

/** How far each leaf of a sliding door stands from shut, in units: what the client draws and where a gate's leaves block. */
export function slideShift(def: BarrierDef, opening: number): number {
  const eased = opening * opening * (3 - 2 * opening);
  return eased * (def.width / 2 - SLIDE_MARGIN_UNITS);
}

/** The two leaves of a vehicle gate at a tick. It is wide and slow, so people see and use the gap long before it is open. */
export function gateLeaves(def: BarrierDef, state: BarrierState, tick: number): readonly [BarrierBox, BarrierBox] {
  const shift = slideShift(def, barrierOpening(def, state, tick));
  const box = barrierBox(def);
  return def.along === 'x'
    ? [{ ...box, minX: box.minX - shift, maxX: def.x - shift }, { ...box, minX: def.x + shift, maxX: box.maxX + shift }]
    : [{ ...box, minZ: box.minZ - shift, maxZ: def.z - shift }, { ...box, minZ: def.z + shift, maxZ: box.maxZ + shift }];
}

/** Whether nobody can get through it at a tick. */
export function barrierBlocks(def: BarrierDef, state: BarrierState, tick: number): boolean {
  const { blocksUpTo } = BARRIER_RULES[def.kind];
  const opening = barrierOpening(def, state, tick);
  return blocksUpTo === null ? slideShift(def, opening) <= PLAYER_RADIUS : opening <= blocksUpTo;
}

/** A shutting gate opens again when its leaves would meet a person within this time, before a client can predict the contact (tuning). */
const GATE_SENSE_TICKS = Math.round(0.25 * TICK_RATE);

const meets = (box: BarrierBox, at: Vec3): boolean => at.x + PLAYER_RADIUS > box.minX && at.x - PLAYER_RADIUS < box.maxX
  && at.z + PLAYER_RADIUS > box.minZ && at.z - PLAYER_RADIUS < box.maxZ && at.y + STAND_HEIGHT > box.minY && at.y < box.maxY;

const shutsOn = (def: BarrierDef, state: BarrierState, people: readonly Vec3[], tick: number): boolean =>
  barrierOpening(def, state, tick) > 0 && gateLeaves(def, state, tick + GATE_SENSE_TICKS).some((leaf) => people.some((at) => meets(leaf, at)));

/** Turns it towards open or shut from wherever it is now. */
function headed(def: BarrierDef, state: BarrierState, open: boolean, tick: number): BarrierState {
  if (state.open === open) return state;
  return { ...state, open, since: tick, from: barrierOpening(def, state, tick) };
}

const distance = (def: BarrierDef, at: Vec3): number => Math.hypot(at.x - def.x, at.z - def.z);
const onItsFloor = (def: BarrierDef, at: Vec3): boolean => Math.abs(at.y - def.y) < SAME_FLOOR_UNITS;
const near = (def: BarrierDef, at: Vec3, units: number): boolean => onItsFloor(def, at) && distance(def, at) < units;

export interface BarrierUser extends Vec3 {
  readonly cards: ReadonlySet<CardId>;
  /** Inside the room the door closes: leaving a room never needs a card. */
  readonly inside: boolean;
}

export type BarrierUse =
  | { readonly kind: 'moved'; readonly state: BarrierState; readonly paid?: CardId }
  | { readonly kind: 'refused'; readonly why: 'sealed' | 'power' | 'card' | 'doorway' };

/** Whether a person at `at` is near enough to work it. */
export const inBarrierReach = (def: BarrierDef, at: Vec3): boolean => near(def, at, BARRIER_RULES[def.kind].reach);

/** A person in reach presses USE on it. */
export function useBarrier(def: BarrierDef, state: BarrierState, user: BarrierUser, powered: boolean, tick: number): BarrierUse {
  const rule = BARRIER_RULES[def.kind];
  if (state.sealed) return { kind: 'refused', why: 'sealed' };
  // A blackout shuts nobody in: from the inside, a card door has a mechanical handle.
  const handle = def.kind === 'card' && user.inside;
  if (rule.powered && !powered && !handle) return { kind: 'refused', why: 'power' };
  if (state.open) {
    if (distance(def, user) < rule.clearance || (def.kind === 'gate' && inDoorway(def, user))) return { kind: 'refused', why: 'doorway' };
    return { kind: 'moved', state: { ...headed(def, state, false, tick), health: BARRIER_HEALTH_SECONDS } };
  }
  const opened = { ...headed(def, state, true, tick), sensed: tick };
  if (!def.card || user.inside) return { kind: 'moved', state: opened };
  const paid = user.cards.has(def.card) ? def.card : user.cards.has('master') ? 'master' : null;
  return paid ? { kind: 'moved', state: opened, paid } : { kind: 'refused', why: 'card' };
}

/** Shuts it from afar, whole again. A sealed one stays as it is. */
export function shutBarrier(def: BarrierDef, state: BarrierState, tick: number): BarrierState {
  return state.sealed || !state.open ? state : { ...headed(def, state, false, tick), health: BARRIER_HEALTH_SECONDS };
}

/** Holds it shut or lets go. A fire shutter goes back up; a door stays shut until somebody opens it. */
export function sealBarrier(def: BarrierDef, state: BarrierState, sealed: boolean, tick: number): BarrierState {
  if (state.sealed === sealed) return state;
  const open = sealed ? false : BARRIER_RULES[def.kind].startsOpen;
  return { ...headed(def, state, open, tick), sealed };
}

export interface BarrierInput {
  /** Everybody standing, people and zombies. */
  readonly bodies: readonly Vec3[];
  /** The people among them. A gate never shuts on one; a zombie in the gap does not hold it open. */
  readonly people: readonly Vec3[];
  /** Zombies clawing this tick. */
  readonly clawing: readonly Vec3[];
  readonly powered: boolean;
  readonly tick: number;
}

export interface BarrierStep { readonly state: BarrierState; readonly broken: boolean }

const claws = (box: BarrierBox, def: BarrierDef, at: Vec3): boolean => onItsFloor(def, at)
  && Math.hypot(at.x - Math.max(box.minX, Math.min(at.x, box.maxX)), at.z - Math.max(box.minZ, Math.min(at.z, box.maxZ))) <= BARRIER_CLAW_REACH_UNITS;

/** One tick of a barrier nobody pressed. Answers the same object while nothing changes. */
export function stepBarrier(def: BarrierDef, state: BarrierState, input: BarrierInput): BarrierStep {
  if (state.sealed) return { state, broken: false };
  const { tick, powered } = input;
  if (def.kind === 'auto') {
    // Without power it fails open, so a blackout never locks anybody in.
    const wanted = !powered || input.bodies.some((at) => near(def, at, AUTO_SENSE_UNITS));
    if (wanted) return { state: { ...headed(def, state, true, tick), sensed: tick }, broken: false };
    return { state: state.open && tick - state.sensed > AUTO_HOLD_TICKS ? headed(def, state, false, tick) : state, broken: false };
  }
  if (!state.open) {
    if (def.kind === 'gate' && shutsOn(def, state, input.people, tick)) return { state: headed(def, state, true, tick), broken: false };
    if (!BARRIER_RULES[def.kind].breakable) return { state, broken: false };
    const box = barrierBox(def);
    const hands = input.clawing.filter((at) => claws(box, def, at)).length;
    if (hands === 0) return { state, broken: false };
    const health = state.health - hands / TICK_RATE;
    if (health > 0) return { state: { ...state, health }, broken: false };
    return { state: { ...headed(def, state, true, tick), health: 0 }, broken: true };
  }
  // One that zombies forced stays open until a person shuts it.
  if (def.kind !== 'card' || !powered || state.health <= 0) return { state, broken: false };
  if (input.bodies.some((at) => near(def, at, CARD_SENSE_UNITS))) return { state: { ...state, sensed: tick }, broken: false };
  if (tick - state.sensed <= CARD_HOLD_TICKS) return { state, broken: false };
  return { state: { ...headed(def, state, false, tick), health: BARRIER_HEALTH_SECONDS }, broken: false };
}

/** What a client needs to block and draw one: `[index, flags, since, from]`, sent only when it is not at rest. */
export type BarrierRow = readonly [index: number, flags: number, since: number, from: number];
const ROW_OPEN = 1;
const ROW_SEALED = 2;
/** Steps of `from` on the wire. A hundredth put a turned-back gate leaf over a unit away from the server's, which the client collides with. */
const FROM_STEPS = 1e5;

export function barrierRows(defs: readonly BarrierDef[], states: readonly BarrierState[], tick: number): BarrierRow[] {
  return defs.flatMap((def, i): BarrierRow[] => {
    const state = states[i];
    const settled = barrierOpening(def, state, tick) === (BARRIER_RULES[def.kind].startsOpen ? 1 : 0);
    if (settled && state.open === BARRIER_RULES[def.kind].startsOpen && !state.sealed) return [];
    return [[i, (state.open ? ROW_OPEN : 0) | (state.sealed ? ROW_SEALED : 0), state.since, Math.round(state.from * FROM_STEPS) / FROM_STEPS]];
  });
}

/** The states a client holds from the rows of a snapshot. */
export function barriersFromRows(defs: readonly BarrierDef[], rows: readonly BarrierRow[]): BarrierState[] {
  const states = defs.map(restingBarrier);
  for (const [i, flags, since, from] of rows) {
    if (i in states) states[i] = { ...states[i], open: (flags & ROW_OPEN) !== 0, sealed: (flags & ROW_SEALED) !== 0, since, from };
  }
  return states;
}

/**
 * A zombie prying a duct grille with a press of USE: `units` of its health go, and it gives way at zero. Nothing else
 * touches a grille's health, so the press alone decides whether it opens.
 */
export function pryBarrier(def: BarrierDef, state: BarrierState, units: number, tick: number): BarrierStep {
  if (state.sealed || state.open || !BARRIER_RULES[def.kind].breakable) return { state, broken: false };
  const health = state.health - units;
  if (health > 0) return { state: { ...state, health }, broken: false };
  return { state: { ...headed(def, state, true, tick), health: 0 }, broken: true };
}

/** Health a zombie player takes from a grille with each press of USE (preview's value): thirteen presses open one. */
export const GRILLE_PRY_HEALTH = 2;
