import { LUNCH_COLLEAGUES, type Box, type LunchSeat, type MapDef } from '@calindra-strike/shared';
import { headingTo, pickLunchSeat, walkBlocked, type Flat } from '../game/lunch-seats.ts';

/** How far the colleagues start from the counter, in units (tuning value: about five seconds of walking). */
export const ARRIVAL_START_UNITS = 500;
/** The gap between the colleagues walking in one behind the other (units). */
export const ARRIVAL_SPACING_UNITS = 60;
/** The pace of the arrival (units per second). */
export const ARRIVAL_WALK_UNITS_PER_SECOND = 100;
/** The arrival is over after this long; the colleagues hold their seats from then on (seconds). */
export const ARRIVAL_SECONDS = 9;
/** Directions tried for the walk in from the far side, and how finely the floor under it is checked (units). */
const DIRECTIONS = 24;
const FLOOR_SAMPLE_UNITS = 20;
/** A floor is a solid whose top is this close to the counter's floor height. */
const FLOOR_MATCH_UNITS = 0.5;

/** One colleague's walk: from the far start to the counter, then to the seat it sits on. */
export interface ArrivalLeg {
  name: string;
  start: Flat & { y: number };
  counter: Flat & { y: number };
  seat: LunchSeat;
  /** The walk from the counter to the seat, in units. */
  seatWalk: number;
  /** The walk from the start to the counter, in units. */
  farWalk: number;
}

/** The three colleagues walking in one behind the other from a free direction, each to its own seat. */
export type ArrivalPlan = readonly ArrivalLeg[];

export interface ArrivalPose extends Flat { name: string; y: number; yaw: number; seated: boolean }

function onFloor(p: Flat, floorY: number, boxes: readonly Box[]): boolean {
  return boxes.some((b) => b.solid && Math.abs(b.max.y - floorY) < FLOOR_MATCH_UNITS && p.x >= b.min.x && p.x <= b.max.x && p.z >= b.min.z && p.z <= b.max.z);
}

/** Whether the straight walk from the counter out to `far` stays on the floor and clear of every solid. */
function freeWalk(counter: Flat & { y: number }, far: Flat, boxes: readonly Box[]): boolean {
  const length = Math.hypot(far.x - counter.x, far.z - counter.z);
  const steps = Math.max(1, Math.ceil(length / FLOOR_SAMPLE_UNITS));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const p = { x: counter.x + (far.x - counter.x) * t, z: counter.z + (far.z - counter.z) * t };
    if (!onFloor(p, counter.y, boxes)) return false;
  }
  // Asked from the far end, so a start inside a table counts as blocked: the walk forgives only the box it ends in.
  return !walkBlocked(far, counter, counter.y, boxes);
}

/** Directions from the counter, the one toward the middle of the mall first, so the walk comes in from the mall's side. */
function directionsFrom(counter: Flat): Flat[] {
  const toward = Math.atan2(-counter.x, -counter.z);
  const angles = Array.from({ length: DIRECTIONS }, (_, i) => (i / DIRECTIONS) * Math.PI * 2);
  const gap = (a: number) => Math.abs(Math.atan2(Math.sin(a - toward), Math.cos(a - toward)));
  return angles.toSorted((a, b) => gap(a) - gap(b)).map((a) => ({ x: Math.sin(a), z: Math.cos(a) }));
}

/**
 * The arrival for the restaurant at `index`: a column of the three colleagues starting `ARRIVAL_START_UNITS` away on a free
 * straight walk, each then sitting on its own nearest seat. Null when no free direction and three seats exist for it.
 */
export function planArrival(map: Pick<MapDef, 'bounds' | 'seats' | 'boxes' | 'restaurants'>, index: number): ArrivalPlan | null {
  const counter = map.restaurants[index];
  if (!counter) return null;
  const taken: number[] = [];
  const seats: LunchSeat[] = [];
  for (let k = 0; k < LUNCH_COLLEAGUES.length; k++) {
    const seat = pickLunchSeat(counter, map.seats, taken, map.boxes);
    if (seat === null) return null;
    taken.push(seat);
    seats.push(map.seats[seat]);
  }
  const far = ARRIVAL_START_UNITS + ARRIVAL_SPACING_UNITS * (LUNCH_COLLEAGUES.length - 1);
  for (const dir of directionsFrom(counter)) {
    const at = (distance: number): Flat => ({ x: counter.x + dir.x * distance, z: counter.z + dir.z * distance });
    const last = at(far);
    const inside = last.x >= map.bounds.minX && last.x <= map.bounds.maxX && last.z >= map.bounds.minZ && last.z <= map.bounds.maxZ;
    if (!inside || !freeWalk({ ...counter, y: counter.y }, last, map.boxes)) continue;
    return LUNCH_COLLEAGUES.map((name, k) => {
      const start = at(ARRIVAL_START_UNITS + ARRIVAL_SPACING_UNITS * k);
      const seat = seats[k];
      return {
        name,
        start: { ...start, y: counter.y },
        counter: { x: counter.x, z: counter.z, y: counter.y },
        seat,
        seatWalk: Math.hypot(seat.x - counter.x, seat.z - counter.z),
        farWalk: Math.hypot(start.x - counter.x, start.z - counter.z),
      };
    });
  }
  return null;
}

/** Where each colleague is `seconds` into the arrival: walking in, walking to its seat, then seated (and held there). */
export function arrivalPoses(plan: ArrivalPlan, seconds: number): ArrivalPose[] {
  const walked = Math.max(0, seconds) * ARRIVAL_WALK_UNITS_PER_SECOND;
  return plan.map((leg) => {
    const { start, counter, seat } = leg;
    if (walked < leg.farWalk) {
      const t = walked / leg.farWalk;
      const x = start.x + (counter.x - start.x) * t;
      const z = start.z + (counter.z - start.z) * t;
      return { name: leg.name, x, y: counter.y, z, yaw: headingTo({ x, z }, counter), seated: false };
    }
    const along = walked - leg.farWalk;
    if (along < leg.seatWalk) {
      const t = along / leg.seatWalk;
      const x = counter.x + (seat.x - counter.x) * t;
      const z = counter.z + (seat.z - counter.z) * t;
      return { name: leg.name, x, y: counter.y, z, yaw: headingTo({ x, z }, seat), seated: false };
    }
    return { name: leg.name, x: seat.x, y: seat.y, z: seat.z, yaw: seat.yaw, seated: true };
  });
}

/** Where the arrival is filmed from: this far behind the counter and this far to the side of the walk in (units), looking along it. */
export const ARRIVAL_CAMERA_BEHIND_UNITS = 130;
export const ARRIVAL_CAMERA_SIDE_UNITS = 115;

/** The camera for the arrival: beside the walk in and a little behind the counter, turned to the seats, so they are in view. */
export function arrivalView(plan: ArrivalPlan, counter: Flat & { y: number }, eyeHeight: number): { x: number; y: number; z: number; yaw: number; pitch: number } {
  const first = plan[0].start;
  const length = Math.hypot(first.x - counter.x, first.z - counter.z);
  const dir = { x: (first.x - counter.x) / length, z: (first.z - counter.z) / length };
  const side = { x: -dir.z, z: dir.x };
  const x = counter.x - dir.x * ARRIVAL_CAMERA_BEHIND_UNITS + side.x * ARRIVAL_CAMERA_SIDE_UNITS;
  const z = counter.z - dir.z * ARRIVAL_CAMERA_BEHIND_UNITS + side.z * ARRIVAL_CAMERA_SIDE_UNITS;
  // Aimed at the middle of the three seats, so all of them are in frame whichever way the walk comes in.
  const middle = { x: plan.reduce((sum, leg) => sum + leg.seat.x, 0) / plan.length, z: plan.reduce((sum, leg) => sum + leg.seat.z, 0) / plan.length };
  return { x, y: counter.y + eyeHeight, z, yaw: headingTo({ x, z }, middle), pitch: 0 };
}

/** When each colleague sits down, in seconds from the start of the arrival. */
export function seatedAt(plan: ArrivalPlan): number[] {
  return plan.map((leg) => (leg.farWalk + leg.seatWalk) / ARRIVAL_WALK_UNITS_PER_SECOND);
}
