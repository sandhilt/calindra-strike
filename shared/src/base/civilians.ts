import { TICK_RATE } from '../constants.ts';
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

export interface CivilianInput {
  readonly tick: number;
  /** Living players only: a guide missing from here, down or turned is gone. */
  readonly people: readonly PresentPerson[];
  readonly heli: HeliView;
  readonly zombies: readonly Biter[];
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

const distance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const sameSpot = (a: Vec3, b: Vec3): boolean => a.x === b.x && a.y === b.y && a.z === b.z;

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
 * A follower walks this tick along its guide's trail, no further than `TRAIL_GAP_POINTS` behind the newest point. Its
 * speed grows with how far behind it is, so it catches up. Returns where it is and which point it walks to next.
 */
function walkTrail(c: Civilian, trail: readonly Vec3[]): { readonly at: Vec3; readonly next: number } {
  const limit = Math.max(0, trail.length - 1 - TRAIL_GAP_POINTS);
  const backlog = Math.max(0, limit - c.next + 1);
  const speed = Math.min(
    FOLLOW_SPEED_MAX_UNITS_PER_SECOND,
    FOLLOW_SPEED_MIN_UNITS_PER_SECOND + FOLLOW_SPEED_PER_BACKLOG_POINT * backlog,
  );
  let budget = speed * TICK_SECONDS;
  let at = c.at;
  let idx = c.next;
  while (idx <= limit && budget > 0) {
    const target = trail[idx];
    const d = distance(at, target);
    if (d > budget) {
      const t = budget / d;
      return { at: { x: at.x + (target.x - at.x) * t, y: at.y + (target.y - at.y) * t, z: at.z + (target.z - at.z) * t }, next: idx };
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
  const { tick, heli } = input;
  // Nobody follows a guide who fell or rose as a zombie.
  const people = new Map(input.people.filter((p) => p.survivor && p.able).map((p) => [p.id, p] as const));
  let next = state;

  // A follower whose guide has gone waits where it is.
  next = { ...next, civilians: next.civilians.map((c) => {
    if (c.status !== 'follow' || c.guide === null || people.has(c.guide)) return c;
    events.push({ kind: 'waiting', id: c.id, why: 'guide-gone' });
    return wait(c, tick);
  }) };

  // A guide who teleports leaves their followers behind, and their trail with them.
  for (const guide of Object.keys(next.trails)) {
    const person = people.get(guide);
    const trail = next.trails[guide];
    if (!person || trail.length === 0 || distance(trail[trail.length - 1], person.at) <= TELEPORT_UNITS) continue;
    next = { ...next, civilians: next.civilians.map((c) => {
      if (c.status !== 'follow' || c.guide !== guide) return c;
      events.push({ kind: 'waiting', id: c.id, why: 'teleported' });
      return wait(c, tick);
    }), trails: keepTrails(next.trails, (g) => g !== guide) };
  }

  // Each guide with followers keeps a trail, one point each time it has moved on.
  for (const guide of new Set(next.civilians.filter((c) => c.status === 'follow').map((c) => c.guide))) {
    const person = guide === null ? undefined : people.get(guide);
    if (!person) continue;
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
    if (heli.ready && !heli.flying && withinReach(heli.at, c.at, BOARD_START_UNITS)) return walkToHeli(c, heli, tick, events);
    const { at, next: idx } = walkTrail(c, next.trails[c.guide] ?? []);
    return { ...c, at, next: idx };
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
  if (!biting) return c.bite === 0 ? c : { ...c, bite: Math.max(0, c.bite - BITE_RECOVER_PER_SECOND * TICK_SECONDS) };
  const seconds = c.bite + TICK_SECONDS;
  if (seconds < BITE_SECONDS) {
    if (c.bite === 0) events.push({ kind: 'bitten', id: c.id });
    return { ...c, bite: seconds };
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
