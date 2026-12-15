import {
  CTF_DELIVERY_RADIUS_UNITS, CTF_CARRY_SPEED_MULT, CTF_PICKUP_RADIUS_UNITS, CTF_RETURN_TICKS,
  EXPRESS_CAPTURE_POINTS, EXPRESS_DURATION_SECONDS, EXPRESS_WINDOW_END, EXPRESS_WINDOW_START, TICK_RATE,
} from './constants.ts';
import { slicedEventTicks } from './event-schedule.ts';
import type { MapDef } from './maps/types.ts';

/** Both spots at the ground height under them: the fallback for a map that gives no walking heights. */
export function groundedBases(spots: MapDef['flagBases'], groundY: GroundY): readonly [FlagBase, FlagBase] {
  const [first, second] = spots;
  return [{ ...first, y: groundY(first.x, first.z) }, { ...second, y: groundY(second.x, second.z) }];
}

/** CTF backpack bases by team: the map's explicit walking heights when set, else `flagBases` at ground height. */
export function ctfBases(map: Pick<MapDef, 'flagBases' | 'ctfBases'>, groundY: GroundY): readonly [FlagBase, FlagBase] {
  return map.ctfBases ?? groundedBases(map.flagBases, groundY);
}

export type FlagState =
  | { kind: 'home' }
  | { kind: 'carried'; carrier: number }
  | { kind: 'dropped'; x: number; y: number; z: number; returnAtTick: number };
export type FlagAction = 'take' | 'drop' | 'return' | 'capture';
export interface FlagBase { x: number; y: number; z: number }
export type GroundY = (x: number, z: number) => number;
export interface FlagActor extends FlagBase { id: number; team: number; alive: boolean; dropping: boolean }
export interface FlagEvent { k: 'flag'; what: FlagAction; team: number; by: number }

function touches(a: FlagBase, b: FlagBase, radius: number): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= radius;
}

export function dropCarried(flags: readonly FlagState[], carrierId: number, at: FlagBase, tick: number): { flags: FlagState[]; events: FlagEvent[] } {
  const events: FlagEvent[] = [];
  const next = flags.map((flag, team): FlagState => {
    if (flag.kind !== 'carried' || flag.carrier !== carrierId) return flag;
    events.push({ k: 'flag', what: 'drop', team, by: carrierId });
    return { kind: 'dropped', x: at.x, y: at.y, z: at.z, returnAtTick: tick + CTF_RETURN_TICKS };
  });
  return { flags: next, events };
}

/** Draws uniformly from the spots other than the previous one when there is a choice. */
export function pickDelivery(count: number, previous: number | undefined, roll: number): number {
  if (count <= 1) return 0;
  if (previous === undefined || previous < 0 || previous >= count) return Math.floor(roll * count);
  const index = Math.floor(roll * (count - 1));
  return index >= previous ? index + 1 : index;
}

export function stepFlags(flags: readonly FlagState[], bases: readonly FlagBase[], delivery: FlagBase, actors: readonly FlagActor[], tick: number): { flags: FlagState[]; events: FlagEvent[]; captured: number[] } {
  const next = [...flags];
  const events: FlagEvent[] = [];
  const captured: number[] = [];
  for (let team = 0; team < next.length; team++) {
    const flag = next[team];
    if (flag.kind === 'dropped' && tick >= flag.returnAtTick) {
      next[team] = { kind: 'home' };
      events.push({ k: 'flag', what: 'return', team, by: -1 });
    }
  }
  for (const actor of actors) {
    if (!actor.alive || actor.dropping || (actor.team !== 0 && actor.team !== 1)) continue;
    for (let team = 0; team < next.length; team++) {
      const flag = next[team];
      if (flag.kind === 'carried') continue;
      if (!touches(actor, flag.kind === 'home' ? bases[team] : flag, CTF_PICKUP_RADIUS_UNITS)) continue;
      if (team === actor.team) {
        if (flag.kind !== 'dropped') continue;
        next[team] = { kind: 'home' };
        events.push({ k: 'flag', what: 'return', team, by: actor.id });
      } else {
        next[team] = { kind: 'carried', carrier: actor.id };
        events.push({ k: 'flag', what: 'take', team, by: actor.id });
      }
    }
  }
  for (let team = 0; team < next.length; team++) {
    const flag = next[team];
    if (flag.kind !== 'carried') continue;
    const actor = actors.find((a) => a.id === flag.carrier);
    if (!actor || !actor.alive || actor.dropping || (actor.team !== 0 && actor.team !== 1) || actor.team === team) continue;
    if (next[actor.team]?.kind !== 'home' || !touches(actor, delivery, CTF_DELIVERY_RADIUS_UNITS)) continue;
    next[team] = { kind: 'home' };
    captured.push(actor.team);
    events.push({ k: 'flag', what: 'capture', team, by: actor.id });
  }
  return { flags: next, events, captured };
}

/** Whether this player carries a backpack now. The server copies it into `PlayerState.carrying` every tick. */
export function carriesBackpack(flags: readonly FlagState[], id: number): boolean {
  return flags.some((flag) => flag.kind === 'carried' && flag.carrier === id);
}

/** The carrier's backpack weighs them down a little; everyone else moves as usual. */
export function carrySpeedMult(s: { carrying: boolean }): number {
  return s.carrying ? CTF_CARRY_SPEED_MULT : 1;
}

export type ExpressState = { kind: 'off' } | { kind: 'on'; untilTick: number };
export type ExpressEvent = { k: 'express'; on: 1; until: number } | { k: 'express'; on: 0 };

const EXPRESS_DURATION_TICKS = EXPRESS_DURATION_SECONDS * TICK_RATE;

export function expressAtTicks(start: number, duration: number, rolls: readonly number[]): number[] {
  return slicedEventTicks(start, duration, rolls, {
    from: EXPRESS_WINDOW_START, to: EXPRESS_WINDOW_END, eventTicks: EXPRESS_DURATION_TICKS,
  });
}

export function stepExpress(state: ExpressState, tick: number, at?: number): ExpressState {
  if (state.kind === 'on') return tick >= state.untilTick ? { kind: 'off' } : state;
  if (at === undefined || tick < at) return state;
  return { kind: 'on', untilTick: tick + EXPRESS_DURATION_TICKS };
}

export function capturePoints(state: ExpressState): number {
  return state.kind === 'on' ? EXPRESS_CAPTURE_POINTS : 1;
}
