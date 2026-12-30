import { TICK_RATE } from '../constants.ts';
import { LIFT_CARRY_UNITS, type Lift, type LiftCab } from '../lift.ts';
import type { Vec3 } from '../math.ts';
import { withinReach, type PresentPerson } from './helicopter-supplies.ts';

/**
 * The scientists a survivor calls to the heliport. A called civilian walks along the trail its guide leaves behind, three
 * points back, so there is no path finding. A civilian with a zombie on it for long enough is lost and no longer counts.
 */

export type CivilianStatus = 'wait' | 'follow' | 'aboard' | 'lost';

export interface Civilian {
  readonly id: number;
  readonly at: Vec3;
  readonly status: CivilianStatus;
  /** The survivor it follows; set only while `follow`. */
  readonly guide: string | null;
  /** Index into the guide's trail of the point it walks to next. */
  readonly next: number;
  /** Seconds a zombie has been on it, decaying when none is. */
  readonly bite: number;
  /** Tick it last changed status: a lost civilian is hidden a while after. */
  readonly since: number;
}

export interface CiviliansState {
  readonly civilians: readonly Civilian[];
  /** Recent positions of each guide, oldest first. Kept only for guides who have followers. */
  readonly trails: Readonly<Record<string, readonly Vec3[]>>;
}

/** The helicopter as the civilians see it. `ready` is its state `ok`. */
export interface HeliView {
  readonly ready: boolean;
  readonly flying: boolean;
  readonly at: Vec3;
}

/** A zombie that can bite: not frozen and not shocked. */
export interface Biter {
  readonly at: Vec3;
  readonly biting: boolean;
}

type CivilianCab = Readonly<Pick<Lift, 'minX' | 'maxX' | 'minZ' | 'maxZ'>> & {
  readonly y: number;
  readonly moving: boolean | LiftCab['moving'];
};

export interface CivilianInput {
  readonly tick: number;
  /** Living players only: a guide missing from here, down or turned is gone. */
  readonly people: readonly PresentPerson[];
  readonly heli: HeliView;
  readonly zombies: readonly Biter[];
  readonly cabs?: readonly CivilianCab[];
}

export type CivilianEvent =
  | { readonly kind: 'waiting'; readonly id: number; readonly why: 'guide-gone' | 'teleported' | 'heli-not-ready' }
  | { readonly kind: 'boarded'; readonly id: number }
  | { readonly kind: 'bitten'; readonly id: number }
  | { readonly kind: 'lost'; readonly id: number };

export interface CivilianStep {
  readonly state: CiviliansState;
  readonly events: readonly CivilianEvent[];
}

export type CallAttempt =
  | { readonly kind: 'done'; readonly state: CiviliansState }
  | { readonly kind: 'refused'; readonly why: 'unknown' | 'not-survivor' | 'not-able' | 'not-waiting' | 'far' };

export interface CivilianCounts {
  /** Everybody not lost: the ones the helicopter must take. */
  readonly living: number;
  readonly aboard: number;
  readonly following: number;
  readonly waiting: number;
  readonly lost: number;
}

/** Tuning values, from the rules. Distances in world units, times in seconds unless the name says ticks. */
export const CALL_UNITS = 85;
/** A guide's trail gets a point each time it has moved this far from the last one. */
export const TRAIL_STEP_UNITS = 13;
export const TRAIL_MAX_POINTS = 900;
/** A follower keeps this many trail points behind its guide. */
export const TRAIL_GAP_POINTS = 3;
export const FOLLOW_SPEED_MIN_UNITS_PER_SECOND = 215;
export const FOLLOW_SPEED_MAX_UNITS_PER_SECOND = 400;
export const FOLLOW_SPEED_PER_BACKLOG_POINT = 9;
/** A guide who teleports this far in one go leaves their followers behind. */
export const TELEPORT_UNITS = 140;
/** A follower within this distance of a ready, grounded helicopter walks to it. */
export const BOARD_START_UNITS = 270;
export const BOARD_WALK_UNITS_PER_SECOND = 210;
export const BOARD_REACH_UNITS = 85;
/** Where the civilians are put when the helicopter is not ready for them: a ring round the helicopter. */
export const SEAT_RING_UNITS = 188;
export const BITE_REACH_UNITS = 46;
export const BITE_SECONDS = 2.5;
export const BITE_RECOVER_PER_SECOND = 0.5;

const TICK_SECONDS = 1 / TICK_RATE;
// Count half-ticks so that both biting and half-speed recovery use whole numbers.
const BITE_STEPS_PER_TICK = 2;
const BITE_STEPS_PER_SECOND = TICK_RATE * BITE_STEPS_PER_TICK;
const BITE_RECOVER_STEPS_PER_TICK = BITE_RECOVER_PER_SECOND * BITE_STEPS_PER_TICK;
const BITE_LOST_STEPS = BITE_SECONDS * BITE_STEPS_PER_SECOND;

const distance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const sameSpot = (a: Vec3, b: Vec3): boolean => a.x === b.x && a.y === b.y && a.z === b.z;
const inShaft = (cab: CivilianCab, at: Vec3): boolean =>
  at.x > cab.minX && at.x < cab.maxX && at.z > cab.minZ && at.z < cab.maxZ;
const atCabFloor = (cab: CivilianCab, y: number): boolean => Math.abs(cab.y - y) <= LIFT_CARRY_UNITS;
const lerp = (from: Vec3, to: Vec3, t: number): Vec3 => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t,
  z: from.z + (to.z - from.z) * t,
});

/** First closed shaft edge that the walk would cross. */
function closedShaftEdge(from: Vec3, to: Vec3, cabs: readonly CivilianCab[]): { at: Vec3; fraction: number } | undefined {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  let limit = 1;
  let edge: Vec3 | undefined;
  for (const cab of cabs) {
    if (!cab.moving && atCabFloor(cab, from.y)) continue;
    if (dx === 0 && (from.x <= cab.minX || from.x >= cab.maxX)) continue;
    if (dz === 0 && (from.z <= cab.minZ || from.z >= cab.maxZ)) continue;
    const tx1 = dx === 0 ? -Infinity : (cab.minX - from.x) / dx;
    const tx2 = dx === 0 ? Infinity : (cab.maxX - from.x) / dx;
    const tz1 = dz === 0 ? -Infinity : (cab.minZ - from.z) / dz;
    const tz2 = dz === 0 ? Infinity : (cab.maxZ - from.z) / dz;
    const enterX = Math.min(tx1, tx2);
    const enterZ = Math.min(tz1, tz2);
    const enter = Math.max(0, enterX, enterZ);
    const exit = Math.min(limit, Math.max(tx1, tx2), Math.max(tz1, tz2));
    if (enter >= exit) continue;
    limit = enter;
    edge = lerp(from, to, enter);
    // A rounded position just inside the edge would be mistaken for a rider next tick.
    if (enter === enterX) edge.x = dx > 0 ? cab.minX : cab.maxX;
    if (enter === enterZ) edge.z = dz > 0 ? cab.minZ : cab.maxZ;
  }
  return edge && { at: edge, fraction: limit };
}

/** Civilians start where the map puts them, waiting. */
export function startCivilians(spots: readonly Vec3[]): CiviliansState {
  return {
    civilians: spots.map((at, id): Civilian => ({ id, at, status: 'wait', guide: null, next: 0, bite: 0, since: 0 })),
    trails: {},
  };
}

const update = (state: CiviliansState, id: number, change: (c: Civilian) => Civilian): CiviliansState => ({
  ...state,
  civilians: state.civilians.map((c) => (c.id === id ? change(c) : c)),
});

/** Adds a point to a guide's trail. Followers keep their place as the oldest points are dropped. */
function recordPoint(state: CiviliansState, guide: string, at: Vec3): CiviliansState {
  const trail = [...(state.trails[guide] ?? []), at];
  const cut = Math.max(0, trail.length - TRAIL_MAX_POINTS);
  return {
    trails: { ...state.trails, [guide]: cut > 0 ? trail.slice(cut) : trail },
    civilians: state.civilians.map((c) =>
      c.status === 'follow' && c.guide === guide ? { ...c, next: Math.max(0, c.next - cut) } : c),
  };
}

/** A survivor on foot in reach calls a waiting civilian, who then follows them. */
export function callCivilian(state: CiviliansState, id: number, by: PresentPerson, tick: number): CallAttempt {
  const civilian = state.civilians.find((c) => c.id === id);
  if (!civilian) return { kind: 'refused', why: 'unknown' };
  if (!by.survivor) return { kind: 'refused', why: 'not-survivor' };
  if (!by.able) return { kind: 'refused', why: 'not-able' };
  if (civilian.status !== 'wait') return { kind: 'refused', why: 'not-waiting' };
  if (!withinReach(by.at, civilian.at, CALL_UNITS)) return { kind: 'refused', why: 'far' };

  const trail = state.trails[by.id] ?? [];
  const last = trail[trail.length - 1];
  const seeded = last && sameSpot(last, by.at) ? state : recordPoint(state, by.id, by.at);
  // It walks to the guide's position at the call first, then along the trail.
  const next = (seeded.trails[by.id]?.length ?? 1) - 1;
  return {
    kind: 'done',
    state: update(seeded, id, (c) => ({ ...c, status: 'follow', guide: by.id, next, since: tick })),
  };
}

/** Puts a civilian back to waiting where it is. */
const wait = (c: Civilian, tick: number): Civilian => ({ ...c, status: 'wait', guide: null, since: tick });

/**
 * A follower walks along its guide's trail, leaving a gap on foot and catching up at a cab. Its speed grows with the
 * backlog. Returns where it is and which point it walks to next.
 */
function walkTrail(c: Civilian, trail: readonly Vec3[], cabs: readonly CivilianCab[]): { readonly at: Vec3; readonly next: number } {
  const last = trail[trail.length - 1];
  const riding = cabs.find((cab) => inShaft(cab, c.at));
  // Close the gap at lift doors so both can board and leave even if the guide stops nearby.
  const gap = riding || (last && cabs.some((cab) => inShaft(cab, last))) ? 0 : TRAIL_GAP_POINTS;
  const limit = Math.max(0, trail.length - 1 - gap);
  const backlog = Math.max(0, limit - c.next + 1);
  const speed = Math.min(
    FOLLOW_SPEED_MAX_UNITS_PER_SECOND,
    FOLLOW_SPEED_MIN_UNITS_PER_SECOND + FOLLOW_SPEED_PER_BACKLOG_POINT * backlog,
  );
  let budget = speed * TICK_SECONDS;
  let at = riding ? { ...c.at, y: riding.y } : c.at;
  let idx = c.next;
  if (riding?.moving) return { at, next: idx };
  while (idx <= limit && budget > 0) {
    const point = trail[idx];
    const cab = cabs.find((cab) => inShaft(cab, at));
    const targetCab = cabs.find((candidate) => inShaft(candidate, point));
    if (cab && cab !== targetCab && !atCabFloor(cab, point.y)) break;
    // The trail can record this point during the ride. Walking to it does not change floors.
    const target = targetCab ? { ...point, y: at.y } : point;
    const d = distance(at, target);
    const edge = closedShaftEdge(at, target, cabs);
    if (edge && d * edge.fraction <= budget) return { at: edge.at, next: idx };
    if (d > budget) {
      return { at: lerp(at, target, budget / d), next: idx };
    }
    at = target;
    budget -= d;
    idx++;
  }
  return { at, next: idx };
}

/** Stands the aboard civilians in a ring round a helicopter that cannot fly. */
function ring(c: Civilian, index: number, count: number, heli: HeliView, tick: number): Civilian {
  const angle = (2 * Math.PI * index) / count;
  const at = { x: heli.at.x + Math.cos(angle) * SEAT_RING_UNITS, y: heli.at.y, z: heli.at.z + Math.sin(angle) * SEAT_RING_UNITS };
  return { ...wait(c, tick), at };
}

/** One tick of the civilians: followers walk, boarding and biting are checked, and unused trails are dropped. */
export function stepCivilians(state: CiviliansState, input: CivilianInput): CivilianStep {
  const events: CivilianEvent[] = [];
  const { tick, heli, cabs = [] } = input;
  // Nobody follows a guide who fell or rose as a zombie.
  const people = new Map(input.people.filter((p) => p.survivor && p.able).map((p) => [p.id, p] as const));
  let next = state;

  // A follower whose guide has gone waits where it is.
  next = { ...next, civilians: next.civilians.map((c) => {
    if (c.status !== 'follow' || c.guide === null || people.has(c.guide)) return c;
    events.push({ kind: 'waiting', id: c.id, why: 'guide-gone' });
    return wait(c, tick);
  }) };

  // A guide who teleports leaves their followers behind, except those still riding a cab.
  const teleported = new Set<string>();
  for (const guide of Object.keys(next.trails)) {
    const person = people.get(guide);
    const trail = next.trails[guide];
    const last = trail[trail.length - 1];
    if (!person || !last || distance(last, person.at) <= TELEPORT_UNITS) continue;
    if (cabs.some((cab) => inShaft(cab, last) && inShaft(cab, person.at) && atCabFloor(cab, person.at.y))) continue;
    teleported.add(guide);
    next = { ...next, civilians: next.civilians.map((c) => {
      if (c.status !== 'follow' || c.guide !== guide) return c;
      if (cabs.some((cab) => inShaft(cab, c.at))) return c;
      events.push({ kind: 'waiting', id: c.id, why: 'teleported' });
      return wait(c, tick);
    }) };
  }

  // Each guide with followers keeps a trail, one point each time it has moved on.
  for (const guide of new Set(next.civilians.filter((c) => c.status === 'follow').map((c) => c.guide))) {
    const person = guide === null ? undefined : people.get(guide);
    if (!person || teleported.has(person.id)) continue;
    const trail = next.trails[person.id] ?? [];
    const last = trail[trail.length - 1];
    if (!last || distance(last, person.at) > TRAIL_STEP_UNITS) next = recordPoint(next, person.id, person.at);
  }

  // The helicopter cannot take them: the aboard ones step out round it.
  if (!heli.ready) {
    const aboard = next.civilians.filter((c) => c.status === 'aboard');
    const ids = aboard.map((c) => c.id);
    next = { ...next, civilians: next.civilians.map((c) => {
      const index = ids.indexOf(c.id);
      if (index < 0) return c;
      events.push({ kind: 'waiting', id: c.id, why: 'heli-not-ready' });
      return ring(c, index, ids.length, heli, tick);
    }) };
  }

  next = { ...next, civilians: next.civilians.map((c) => {
    if (c.status === 'aboard') return { ...c, at: { ...heli.at } };
    if (c.status !== 'follow' || c.guide === null) return c;
    if (heli.ready && !heli.flying && withinReach(heli.at, c.at, BOARD_START_UNITS)
      && !cabs.some((cab) => inShaft(cab, c.at)) && !closedShaftEdge(c.at, heli.at, cabs)) {
      return walkToHeli(c, heli, tick, events);
    }
    const { at, next: idx } = walkTrail(c, next.trails[c.guide] ?? [], cabs);
    const cab = cabs.find((candidate) => inShaft(candidate, at));
    return { ...c, at: cab && at.y !== cab.y ? { ...at, y: cab.y } : at, next: idx };
  }) };

  next = { ...next, civilians: next.civilians.map((c) => bite(c, input, tick, events)) };

  return { state: pruneTrails(next), events };
}

function walkToHeli(c: Civilian, heli: HeliView, tick: number, events: CivilianEvent[]): Civilian {
  if (withinReach(heli.at, c.at, BOARD_REACH_UNITS)) {
    events.push({ kind: 'boarded', id: c.id });
    return { ...c, status: 'aboard', guide: null, at: { ...heli.at }, since: tick };
  }
  const dx = heli.at.x - c.at.x;
  const dz = heli.at.z - c.at.z;
  const d = Math.hypot(dx, dz);
  const move = Math.min(d, BOARD_WALK_UNITS_PER_SECOND * TICK_SECONDS);
  return { ...c, at: { x: c.at.x + (dx / d) * move, y: c.at.y, z: c.at.z + (dz / d) * move } };
}

/** A zombie that can bite holds a civilian on foot; after `BITE_SECONDS` it is lost. */
function bite(c: Civilian, input: CivilianInput, tick: number, events: CivilianEvent[]): Civilian {
  if (c.status !== 'wait' && c.status !== 'follow') return c;
  const biting = input.zombies.some((z) => z.biting && withinReach(z.at, c.at, BITE_REACH_UNITS));
  const steps = Math.round(c.bite * BITE_STEPS_PER_SECOND);
  if (!biting) {
    if (steps === 0) return c;
    return { ...c, bite: Math.max(0, steps - BITE_RECOVER_STEPS_PER_TICK) / BITE_STEPS_PER_SECOND };
  }
  const next = steps + BITE_STEPS_PER_TICK;
  if (next < BITE_LOST_STEPS) {
    if (steps === 0) events.push({ kind: 'bitten', id: c.id });
    return { ...c, bite: next / BITE_STEPS_PER_SECOND };
  }
  events.push({ kind: 'lost', id: c.id });
  return { ...c, status: 'lost', guide: null, bite: 0, since: tick };
}

const keepTrails = (trails: CiviliansState['trails'], keep: (guide: string) => boolean): CiviliansState['trails'] =>
  Object.fromEntries(Object.entries(trails).filter(([guide]) => keep(guide)));

/** Drops the trails no follower uses any more. */
function pruneTrails(state: CiviliansState): CiviliansState {
  const guides = new Set(state.civilians.filter((c) => c.status === 'follow').map((c) => c.guide));
  return { ...state, trails: keepTrails(state.trails, (guide) => guides.has(guide)) };
}

export function countCivilians(state: CiviliansState): CivilianCounts {
  const count = (status: CivilianStatus): number => state.civilians.filter((c) => c.status === status).length;
  const lost = count('lost');
  return {
    living: state.civilians.length - lost,
    aboard: count('aboard'),
    following: count('follow'),
    waiting: count('wait'),
    lost,
  };
}

/** Whether the helicopter may leave: every civilian not lost is aboard. */
export const allAboard = (state: CiviliansState): boolean =>
  state.civilians.every((c) => c.status === 'aboard' || c.status === 'lost');
