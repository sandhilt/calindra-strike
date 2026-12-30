import { TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';

/**
 * Spare parts and fuel for the base's helicopter. A part or a can lies on the floor or is carried by one player, who drops
 * it when they die or leave. Fuel is a percentage that only goes up, by pouring cans at the pad: it never drains, so a
 * survivor who fetched fuel earlier can still fly.
 */

export const PART_KINDS = ['pa', 'bateria', 'mangueira', 'vela'] as const;
export type PartKind = (typeof PART_KINDS)[number];

/** Weight of each part in the draw for the one the helicopter needs next (tuning). */
export const PART_WEIGHTS: Readonly<Record<PartKind, number>> = { pa: 0.4, bateria: 0.2, mangueira: 0.2, vela: 0.2 };
const PART_WEIGHT_TOTAL = PART_KINDS.reduce((sum, kind) => sum + PART_WEIGHTS[kind], 0);

/** Where each kind of part can be dealt, in world units. The map supplies them. */
export type PartSpots = Readonly<Record<PartKind, readonly Vec3[]>>;

/** Reach of each action, in world units, from the rules. */
export const PICKUP_UNITS = 78;
export const TANK_REACH_UNITS = 110;
export const PAD_REACH_UNITS = 150;
/** Bodies further apart than this in height are on another floor (the same figure the barriers use). */
export const SAME_FLOOR_UNITS = 40;

/** Fuel in percent of the bar. */
export const FUEL_START = 70;
export const FUEL_FULL = 100;
export const CAN_FUEL = 30;
/** Filling a can and pouring one each take this long (tuning, from the rules). */
export const FUEL_JOB_TICKS = 4 * TICK_RATE;
/** Maximum cans on the floor, carried or being filled in one round (tuning). */
export const FUEL_CAN_LIMIT = 16;

export type Holder =
  | { readonly kind: 'floor'; readonly at: Vec3 }
  | { readonly kind: 'carried'; readonly by: string };

export interface Can {
  readonly id: number;
  readonly holder: Holder;
}

export type FuelJobKind = 'fill' | 'pour';

export interface FuelJob {
  readonly by: string;
  readonly kind: FuelJobKind;
  /** The tank or the pad. The player must stay within reach of it. */
  readonly site: Vec3;
  readonly ticksLeft: number;
}

export interface SupplyState {
  readonly parts: Readonly<Record<PartKind, Holder>>;
  readonly percent: number;
  readonly cans: readonly Can[];
  readonly jobs: readonly FuelJob[];
  readonly nextCanId: number;
}

/** A player as the server sees them this tick. `able` is set while they can use things (on foot, not down). */
export interface PresentPerson {
  readonly id: string;
  readonly at: Vec3;
  readonly survivor: boolean;
  readonly able: boolean;
}

/** A player who died or left, with where they were. Their parts and cans drop there. */
export interface Departure {
  readonly id: string;
  readonly at: Vec3;
}

export type SupplyEvent =
  | { readonly kind: 'part-dropped'; readonly part: PartKind; readonly by: string; readonly at: Vec3 }
  | { readonly kind: 'can-dropped'; readonly by: string; readonly at: Vec3 }
  | { readonly kind: 'filled'; readonly by: string }
  | { readonly kind: 'poured'; readonly by: string; readonly percent: number }
  | { readonly kind: 'cancelled'; readonly by: string; readonly job: FuelJobKind; readonly why: 'moved' | 'not-ready' | 'stopped' };

export type Attempt<Why extends string> =
  | { readonly kind: 'done'; readonly state: SupplyState }
  | { readonly kind: 'refused'; readonly why: Why };

export interface SupplyInput {
  readonly people: readonly PresentPerson[];
  readonly departed: readonly Departure[];
  /** The helicopter is ready to be poured into: its state is `ok`. */
  readonly padReady: boolean;
}

export interface SupplyStep {
  readonly state: SupplyState;
  readonly events: readonly SupplyEvent[];
}

/** Whether a point is within `units` of another, on the same floor. */
export const withinReach = (site: Vec3, at: Vec3, units: number): boolean =>
  Math.abs(site.y - at.y) < SAME_FLOOR_UNITS && Math.hypot(site.x - at.x, site.z - at.z) < units;

const heldBy = (holder: Holder, id: string): boolean => holder.kind === 'carried' && holder.by === id;

/** One spot of a list, drawn with the injected random source. */
function pickSpot(spots: readonly Vec3[], random: () => number): Vec3 {
  if (spots.length === 0) throw new Error('no spot to deal a part to');
  return spots[Math.min(spots.length - 1, Math.floor(random() * spots.length))];
}

const dealt = (spots: PartSpots, random: () => number): Readonly<Record<PartKind, Holder>> => ({
  pa: { kind: 'floor', at: pickSpot(spots.pa, random) },
  bateria: { kind: 'floor', at: pickSpot(spots.bateria, random) },
  mangueira: { kind: 'floor', at: pickSpot(spots.mangueira, random) },
  vela: { kind: 'floor', at: pickSpot(spots.vela, random) },
});

/** A round starts with one of each part on the floor and the fuel at its starting level. */
export function startSupplies(spots: PartSpots, random: () => number): SupplyState {
  return { parts: dealt(spots, random), percent: FUEL_START, cans: [], jobs: [], nextCanId: 0 };
}

/** The part the helicopter asks for when it breaks: a weighted draw. */
export function drawNeededPart(random: () => number): PartKind {
  let roll = random() * PART_WEIGHT_TOTAL;
  for (const kind of PART_KINDS) {
    roll -= PART_WEIGHTS[kind];
    if (roll < 0) return kind;
  }
  return 'pa';
}

export type TakeWhy = 'not-survivor' | 'held' | 'far';

export const carriedPart = (state: SupplyState, id: string): PartKind | undefined =>
  PART_KINDS.find((kind) => heldBy(state.parts[kind], id));

/** A survivor in reach picks a part up from the floor and drops any part they already carry at their feet. */
export function takePart(state: SupplyState, kind: PartKind, by: PresentPerson): Attempt<TakeWhy> {
  if (!by.survivor || !by.able) return { kind: 'refused', why: 'not-survivor' };
  const holder = state.parts[kind];
  if (holder.kind !== 'floor') return { kind: 'refused', why: 'held' };
  if (!withinReach(holder.at, by.at, PICKUP_UNITS)) return { kind: 'refused', why: 'far' };
  const { x, y, z } = by.at;
  const previous = carriedPart(state, by.id);
  const parts = { ...state.parts };
  if (previous) parts[previous] = { kind: 'floor', at: { x, y, z } };
  parts[kind] = { kind: 'carried', by: by.id };
  return { kind: 'done', state: { ...state, parts } };
}

/** A survivor in reach picks up a can that was dropped on the floor. Each survivor carries at most one. */
export function takeCan(state: SupplyState, by: PresentPerson): Attempt<'not-survivor' | 'carrying' | 'far'> {
  if (!by.survivor || !by.able) return { kind: 'refused', why: 'not-survivor' };
  if (carriesCan(state, by.id)) return { kind: 'refused', why: 'carrying' };
  const can = state.cans.find((c) => c.holder.kind === 'floor' && withinReach(c.holder.at, by.at, PICKUP_UNITS));
  if (!can) return { kind: 'refused', why: 'far' };
  return { kind: 'done', state: { ...state, cans: state.cans.map((c) => (c === can ? { ...c, holder: { kind: 'carried', by: by.id } } : c)) } };
}

/**
 * The helicopter took a part the carrier fitted: it is used up and dealt again to a random spot of its kind, so a repaired
 * helicopter can break again on the same part.
 */
export function spendPart(
  state: SupplyState,
  kind: PartKind,
  by: string,
  spots: PartSpots,
  random: () => number,
): Attempt<'not-carried'> {
  if (!heldBy(state.parts[kind], by)) return { kind: 'refused', why: 'not-carried' };
  const at = pickSpot(spots[kind], random);
  return { kind: 'done', state: { ...state, parts: { ...state.parts, [kind]: { kind: 'floor', at } } } };
}

const carriesCan = (state: SupplyState, id: string): boolean => state.cans.some((can) => heldBy(can.holder, id));
const hasJob = (state: SupplyState, id: string): boolean => state.jobs.some((job) => job.by === id);

export type FuelWhy = 'not-survivor' | 'busy' | 'carrying' | 'far' | 'no-can' | 'not-ready' | 'stock-full';

/** A survivor at a tank starts filling a can. Each survivor carries at most one. */
export function beginFill(state: SupplyState, tank: Vec3, by: PresentPerson): Attempt<FuelWhy> {
  if (!by.survivor || !by.able) return { kind: 'refused', why: 'not-survivor' };
  if (hasJob(state, by.id)) return { kind: 'refused', why: 'busy' };
  if (carriesCan(state, by.id)) return { kind: 'refused', why: 'carrying' };
  if (state.cans.length + state.jobs.filter((job) => job.kind === 'fill').length >= FUEL_CAN_LIMIT) {
    return { kind: 'refused', why: 'stock-full' };
  }
  if (!withinReach(tank, by.at, TANK_REACH_UNITS)) return { kind: 'refused', why: 'far' };
  return { kind: 'done', state: addJob(state, { by: by.id, kind: 'fill', site: tank, ticksLeft: FUEL_JOB_TICKS }) };
}

/** A survivor at the pad pours the can they carry, once the helicopter is ready for it. */
export function beginPour(state: SupplyState, pad: Vec3, by: PresentPerson, padReady: boolean): Attempt<FuelWhy> {
  if (!by.survivor || !by.able) return { kind: 'refused', why: 'not-survivor' };
  if (hasJob(state, by.id)) return { kind: 'refused', why: 'busy' };
  if (!carriesCan(state, by.id)) return { kind: 'refused', why: 'no-can' };
  if (!padReady) return { kind: 'refused', why: 'not-ready' };
  if (!withinReach(pad, by.at, PAD_REACH_UNITS)) return { kind: 'refused', why: 'far' };
  return { kind: 'done', state: addJob(state, { by: by.id, kind: 'pour', site: pad, ticksLeft: FUEL_JOB_TICKS }) };
}

const addJob = (state: SupplyState, job: FuelJob): SupplyState => ({ ...state, jobs: [...state.jobs, job] });

/** Whether the helicopter has the fuel to take off. */
export const fuelReady = (state: SupplyState): boolean => state.percent >= FUEL_FULL;

/** Drops everything a departed player carried on the floor where they were, and ends their job. */
export function releaseSupplies(state: SupplyState, gone: Departure): SupplyStep {
  const events: SupplyEvent[] = [];
  let next = state;
  for (const kind of PART_KINDS) {
    if (!heldBy(next.parts[kind], gone.id)) continue;
    next = { ...next, parts: { ...next.parts, [kind]: { kind: 'floor', at: gone.at } } };
    events.push({ kind: 'part-dropped', part: kind, by: gone.id, at: gone.at });
  }
  const dropped = next.cans.filter((can) => heldBy(can.holder, gone.id));
  for (const can of dropped) events.push({ kind: 'can-dropped', by: gone.id, at: gone.at });
  next = {
    ...next,
    cans: next.cans.map((can) => (heldBy(can.holder, gone.id) ? { ...can, holder: { kind: 'floor', at: gone.at } } : can)),
  };
  const job = next.jobs.find((j) => j.by === gone.id);
  if (job) events.push({ kind: 'cancelled', by: gone.id, job: job.kind, why: 'stopped' });
  return { state: { ...next, jobs: next.jobs.filter((j) => j.by !== gone.id) }, events };
}

/** Why a running job stops this tick, or null when it carries on. */
function stopReason(state: SupplyState, job: FuelJob, input: SupplyInput): 'moved' | 'not-ready' | 'stopped' | null {
  const person = input.people.find((p) => p.id === job.by);
  if (!person || !person.survivor || !person.able) return 'stopped';
  const reach = job.kind === 'fill' ? TANK_REACH_UNITS : PAD_REACH_UNITS;
  if (!withinReach(job.site, person.at, reach)) return 'moved';
  if (job.kind === 'fill') return carriesCan(state, job.by) ? 'stopped' : null;
  return !input.padReady || fuelReady(state) ? 'not-ready' : null;
}

/**
 * One tick of the supplies. Players who died or left drop what they carried. Each job runs while its player stays in
 * reach and still has a can to fill or fuel to add. Earlier jobs in the tick can fill the tank before later pours.
 */
export function stepSupplies(state: SupplyState, input: SupplyInput): SupplyStep {
  const events: SupplyEvent[] = [];
  let next = state;
  for (const gone of input.departed) {
    const released = releaseSupplies(next, gone);
    next = released.state;
    events.push(...released.events);
  }

  const jobs: FuelJob[] = [];
  for (const job of next.jobs) {
    const why = stopReason(next, job, input);
    if (why) {
      events.push({ kind: 'cancelled', by: job.by, job: job.kind, why });
      continue;
    }
    const ticksLeft = job.ticksLeft - 1;
    if (ticksLeft > 0) {
      jobs.push({ ...job, ticksLeft });
      continue;
    }
    if (job.kind === 'fill') {
      next = { ...next, cans: [...next.cans, { id: next.nextCanId, holder: { kind: 'carried', by: job.by } }], nextCanId: next.nextCanId + 1 };
      events.push({ kind: 'filled', by: job.by });
    } else {
      const spent = next.cans.find((can) => heldBy(can.holder, job.by));
      const percent = Math.min(FUEL_FULL, next.percent + CAN_FUEL);
      next = { ...next, percent, cans: next.cans.filter((can) => can !== spent) };
      events.push({ kind: 'poured', by: job.by, percent });
    }
  }
  return { state: { ...next, jobs }, events };
}
