import { TICK_RATE } from '../constants.ts';
import { clamp, type Vec3 } from '../math.ts';
import type { BarrierBox } from './barriers.ts';
import { drawNeededPart, PAD_REACH_UNITS, type PartKind } from './helicopter-supplies.ts';

export const HELICOPTER_CALL_TICKS = 12 * TICK_RATE;
export const HELICOPTER_LANDING_TICKS = 13 * TICK_RATE;
export const HELICOPTER_REPAIR_TICKS = 7 * TICK_RATE;
export const HELICOPTER_REPAIR_WINDOW_TICKS = 200 * TICK_RATE;
export const HELICOPTER_CRITICAL_TICKS = 6 * TICK_RATE;
export const HELICOPTER_BURNING_TICKS = 35 * TICK_RATE;
export const HELICOPTER_LAST_CALL_TICKS = 10 * TICK_RATE;

const LANDING_BREAK_MIN_TICKS = 240 * TICK_RATE;
const LANDING_BREAK_SPAN_TICKS = 120 * TICK_RATE;
const REPAIR_BREAK_MIN_TICKS = 130 * TICK_RATE;
const REPAIR_BREAK_SPAN_TICKS = 90 * TICK_RATE;
const REPAIRABLE_CHANCE = 0.85;

const USE_HEIGHT_UNITS = 60;
const PAD_HEIGHT_UNITS = 120;
const LANDING_CLEARANCE_UNITS = 95;
const ZOMBIE_BLAST_HEIGHT_UNITS = 90;
const ZOMBIE_BLAST_RADIUS_UNITS = 220;
const ZOMBIE_BLAST_DAMAGE = 900;
const SURVIVOR_BLAST_RADIUS_UNITS = 260;
const SURVIVOR_BLAST_FALLOFF_UNITS = 300;
const SURVIVOR_BLAST_DAMAGE = 130;
const FIRE_RADIUS_UNITS = 105;
const FIRE_DAMAGE_PER_TICK = 24 / TICK_RATE;
const FIRE_RISE_TICKS = TICK_RATE;
const FIRE_FADE_START_TICKS = 20 * TICK_RATE;
const FIRE_FADE_TICKS = 9 * TICK_RATE;

const SOLID_HALF_WIDTH_UNITS = 52;
const SOLID_HALF_DEPTH_UNITS = 72;
const SOLID_HEIGHT_UNITS = 94;

interface RepairJob {
  readonly actorId: string;
  readonly doneAtTick: number;
}

export type HelicopterState =
  | { readonly phase: 'gone'; readonly firstCall: boolean }
  | { readonly phase: 'called'; readonly sinceTick: number }
  | { readonly phase: 'landing'; readonly sinceTick: number }
  | { readonly phase: 'ok'; readonly sinceTick: number; readonly breakAtTick: number; readonly takeOffAtTick: number | null }
  | { readonly phase: 'broken'; readonly sinceTick: number; readonly part: PartKind; readonly repair: RepairJob | null }
  | { readonly phase: 'critical'; readonly sinceTick: number }
  | { readonly phase: 'burning'; readonly sinceTick: number }
  | { readonly phase: 'departed'; readonly sinceTick: number };

export interface HelicopterActor {
  readonly id: string;
  readonly at: Readonly<Vec3>;
  readonly alive: boolean;
  readonly survivor: boolean;
  /** On foot and able to use things. Coughing survivors can still use them. */
  readonly able: boolean;
  readonly hasNeededPart: boolean;
}

export interface HelicopterInput {
  readonly tick: number;
  /** True from the first zombie rise until the round resets. */
  readonly active: boolean;
  readonly actors: readonly HelicopterActor[];
  /** Pad USE presses in director processing order. */
  readonly useBy: readonly string[];
  /** A call already cleared by the satellite, from Code Red or released from the waiting order. */
  readonly callRequested: boolean;
  /** Pass aircraft's answer to landingStarted on the following tick, if a rescue crash actually started. */
  readonly rescueCrashed?: boolean;
  readonly rebooted: boolean;
  readonly fuelReady: boolean;
  readonly civiliansOutside: number;
  readonly random: () => number;
}

type BoardingBlock = 'reboot' | 'fuel' | 'civilians';

export type HelicopterEvent =
  | { readonly type: 'helicopterCalled'; readonly firstCall: boolean }
  | { readonly type: 'landingStarted' }
  | { readonly type: 'landingCrashed' }
  | { readonly type: 'helicopterLanded' }
  | { readonly type: 'helicopterBroke'; readonly part: PartKind }
  | { readonly type: 'repairStarted'; readonly actorId: string; readonly doneAtTick: number }
  | { readonly type: 'repairCancelled'; readonly actorId: string; readonly why: 'moved' | 'unavailable' | 'part' }
  | { readonly type: 'helicopterRepaired'; readonly actorId: string; readonly part: PartKind }
  | { readonly type: 'helicopterCritical' }
  | { readonly type: 'helicopterExploded' }
  | { readonly type: 'helicopterDamage'; readonly actorId: string; readonly damage: number; readonly cause: 'blast' | 'fire' }
  | { readonly type: 'wreckGone' }
  | { readonly type: 'padUseRefused'; readonly actorId: string; readonly why: BoardingBlock | 'part' | 'busy' }
  | { readonly type: 'lastCallStarted'; readonly actorId: string; readonly takeOffAtTick: number }
  | { readonly type: 'lastCallCancelled'; readonly why: BoardingBlock | 'empty' | 'not-ready' }
  | { readonly type: 'helicopterTookOff'; readonly survivorIds: readonly string[] };

export interface HelicopterStep {
  readonly state: HelicopterState;
  readonly events: readonly HelicopterEvent[];
}

export function initialHelicopterState(): HelicopterState {
  return { phase: 'gone', firstCall: true };
}

/** A fixed, map-relative collision proxy shared by both sides, including while the wreck burns. */
export function helicopterBox(pad: Readonly<Vec3>, state: HelicopterState): Readonly<BarrierBox> | null {
  if (state.phase !== 'ok' && state.phase !== 'broken' && state.phase !== 'critical' && state.phase !== 'burning') return null;
  return {
    minX: pad.x - SOLID_HALF_WIDTH_UNITS, minY: pad.y, minZ: pad.z - SOLID_HALF_DEPTH_UNITS,
    maxX: pad.x + SOLID_HALF_WIDTH_UNITS, maxY: pad.y + SOLID_HEIGHT_UNITS, maxZ: pad.z + SOLID_HALF_DEPTH_UNITS,
  };
}

const distanceToPad = (pad: Readonly<Vec3>, at: Readonly<Vec3>): number => Math.hypot(at.x - pad.x, at.z - pad.z);
const eligible = (actor: HelicopterActor): boolean => actor.alive && actor.survivor && actor.able;

export function inHelicopterReach(pad: Readonly<Vec3>, at: Readonly<Vec3>): boolean {
  return Math.abs(at.y - pad.y) < USE_HEIGHT_UNITS && distanceToPad(pad, at) < PAD_REACH_UNITS;
}

function padUsers(pad: Readonly<Vec3>, input: HelicopterInput): HelicopterActor[] {
  return input.useBy.flatMap(id => {
    const actor = input.actors.find(candidate => candidate.id === id);
    return actor && eligible(actor) && inHelicopterReach(pad, actor.at) ? [actor] : [];
  });
}

function ready(tick: number, delayTicks: number): HelicopterState {
  return { phase: 'ok', sinceTick: tick, breakAtTick: tick + delayTicks, takeOffAtTick: null };
}

function boardingBlock(input: HelicopterInput): BoardingBlock | null {
  if (input.civiliansOutside > 0) return 'civilians';
  if (!input.rebooted) return 'reboot';
  if (!input.fuelReady) return 'fuel';
  return null;
}

function stepReady(pad: Readonly<Vec3>, state: Extract<HelicopterState, { phase: 'ok' }>, input: HelicopterInput): HelicopterStep {
  const { tick, random } = input;
  const events: HelicopterEvent[] = [];
  if (tick >= state.breakAtTick) {
    if (state.takeOffAtTick !== null) events.push({ type: 'lastCallCancelled', why: 'not-ready' });
    if (random() >= REPAIRABLE_CHANCE) {
      events.push({ type: 'helicopterCritical' });
      return { state: { phase: 'critical', sinceTick: tick }, events };
    }
    const part = drawNeededPart(random);
    events.push({ type: 'helicopterBroke', part });
    return { state: { phase: 'broken', sinceTick: tick, part, repair: null }, events };
  }

  const why = boardingBlock(input);
  if (state.takeOffAtTick !== null) {
    if (why) return { state: { ...state, takeOffAtTick: null }, events: [{ type: 'lastCallCancelled', why }] };
    if (tick < state.takeOffAtTick) return { state, events };
    const survivorIds = input.actors.filter(actor => eligible(actor) && inHelicopterReach(pad, actor.at)).map(actor => actor.id);
    if (survivorIds.length === 0) {
      return { state: { ...state, takeOffAtTick: null }, events: [{ type: 'lastCallCancelled', why: 'empty' }] };
    }
    return { state: { phase: 'departed', sinceTick: tick }, events: [{ type: 'helicopterTookOff', survivorIds }] };
  }

  for (const actor of padUsers(pad, input)) {
    if (why) {
      events.push({ type: 'padUseRefused', actorId: actor.id, why });
      continue;
    }
    const takeOffAtTick = tick + HELICOPTER_LAST_CALL_TICKS;
    events.push({ type: 'lastCallStarted', actorId: actor.id, takeOffAtTick });
    return { state: { ...state, takeOffAtTick }, events };
  }
  return { state, events };
}

function repairBlock(pad: Readonly<Vec3>, actor: HelicopterActor | undefined): 'unavailable' | 'part' | 'moved' | null {
  if (!actor || !eligible(actor)) return 'unavailable';
  if (Math.abs(actor.at.y - pad.y) >= PAD_HEIGHT_UNITS || distanceToPad(pad, actor.at) > PAD_REACH_UNITS) return 'moved';
  return actor.hasNeededPart ? null : 'part';
}

function stepBroken(pad: Readonly<Vec3>, state: Extract<HelicopterState, { phase: 'broken' }>, input: HelicopterInput): HelicopterStep {
  const { tick, random } = input;
  const events: HelicopterEvent[] = [];
  let repair = state.repair;
  if (repair) {
    const { actorId, doneAtTick } = repair;
    const why = repairBlock(pad, input.actors.find(actor => actor.id === actorId));
    if (why) {
      events.push({ type: 'repairCancelled', actorId, why });
      repair = null;
    } else if (tick >= doneAtTick) {
      events.push({ type: 'helicopterRepaired', actorId, part: state.part });
      return { state: ready(tick, REPAIR_BREAK_MIN_TICKS + Math.round(random() * REPAIR_BREAK_SPAN_TICKS)), events };
    }
  }

  // A repair already in progress can finish past the deadline, as long as its carrier stays there.
  if (!repair && tick - state.sinceTick >= HELICOPTER_REPAIR_WINDOW_TICKS) {
    events.push({ type: 'helicopterCritical' });
    return { state: { phase: 'critical', sinceTick: tick }, events };
  }

  for (const actor of padUsers(pad, input)) {
    if (repair || !actor.hasNeededPart) {
      events.push({ type: 'padUseRefused', actorId: actor.id, why: repair ? 'busy' : 'part' });
      continue;
    }
    repair = { actorId: actor.id, doneAtTick: tick + HELICOPTER_REPAIR_TICKS };
    events.push({ type: 'repairStarted', ...repair });
  }
  return { state: repair === state.repair ? state : { ...state, repair }, events };
}

function blastEvents(pad: Readonly<Vec3>, actors: readonly HelicopterActor[]): HelicopterEvent[] {
  const events: HelicopterEvent[] = [{ type: 'helicopterExploded' }];
  for (const actor of actors) {
    if (!actor.alive) continue;
    const dist = distanceToPad(pad, actor.at);
    const height = Math.abs(actor.at.y - pad.y);
    if (actor.survivor && dist < SURVIVOR_BLAST_RADIUS_UNITS && height < PAD_HEIGHT_UNITS) {
      const damage = SURVIVOR_BLAST_DAMAGE * (1 - dist / SURVIVOR_BLAST_FALLOFF_UNITS);
      events.push({ type: 'helicopterDamage', actorId: actor.id, damage, cause: 'blast' });
    } else if (!actor.survivor && dist < ZOMBIE_BLAST_RADIUS_UNITS && height < ZOMBIE_BLAST_HEIGHT_UNITS) {
      events.push({ type: 'helicopterDamage', actorId: actor.id, damage: ZOMBIE_BLAST_DAMAGE, cause: 'blast' });
    }
  }
  return events;
}

function smooth(value: number): number {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function fireEvents(pad: Readonly<Vec3>, actors: readonly HelicopterActor[], ageTicks: number): HelicopterEvent[] {
  const strength = smooth(ageTicks / FIRE_RISE_TICKS) * (1 - smooth((ageTicks - FIRE_FADE_START_TICKS) / FIRE_FADE_TICKS));
  if (strength === 0) return [];
  return actors
    .filter(actor => actor.alive && actor.survivor && Math.abs(actor.at.y - pad.y) < PAD_HEIGHT_UNITS && distanceToPad(pad, actor.at) < FIRE_RADIUS_UNITS)
    .map(actor => ({ type: 'helicopterDamage', actorId: actor.id, damage: FIRE_DAMAGE_PER_TICK * strength, cause: 'fire' }));
}

/** Step once per server tick. Apply repair consumption and take-off from the emitted events on that tick. */
export function stepHelicopter(pad: Readonly<Vec3>, state: HelicopterState, input: HelicopterInput): HelicopterStep {
  if (!input.active) return { state, events: [] };
  const { tick } = input;
  switch (state.phase) {
    case 'gone':
      if (input.callRequested) {
        return { state: { phase: 'called', sinceTick: tick }, events: [{ type: 'helicopterCalled', firstCall: state.firstCall }] };
      }
      break;
    case 'called':
      if (tick - state.sinceTick >= HELICOPTER_CALL_TICKS) {
        return { state: { phase: 'landing', sinceTick: tick }, events: [{ type: 'landingStarted' }] };
      }
      break;
    case 'landing':
      if (input.rescueCrashed) return { state: { phase: 'gone', firstCall: false }, events: [{ type: 'landingCrashed' }] };
      if (tick - state.sinceTick < HELICOPTER_LANDING_TICKS) break;
      if (input.actors.some(actor => actor.alive && Math.abs(actor.at.y - pad.y) < PAD_HEIGHT_UNITS
        && distanceToPad(pad, actor.at) <= LANDING_CLEARANCE_UNITS)) break;
      return {
        state: ready(tick, LANDING_BREAK_MIN_TICKS + Math.round(input.random() * LANDING_BREAK_SPAN_TICKS)),
        events: [{ type: 'helicopterLanded' }],
      };
    case 'ok':
      return stepReady(pad, state, input);
    case 'broken':
      return stepBroken(pad, state, input);
    case 'critical':
      if (tick - state.sinceTick >= HELICOPTER_CRITICAL_TICKS) {
        return { state: { phase: 'burning', sinceTick: tick }, events: blastEvents(pad, input.actors) };
      }
      break;
    case 'burning': {
      const ageTicks = tick - state.sinceTick;
      if (ageTicks >= HELICOPTER_BURNING_TICKS) {
        return { state: { phase: 'gone', firstCall: false }, events: [{ type: 'wreckGone' }] };
      }
      return { state, events: fireEvents(pad, input.actors, ageTicks) };
    }
    case 'departed':
      break;
  }
  return { state, events: [] };
}
