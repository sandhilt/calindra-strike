import type { Box, LunchSeat } from '@calindra-strike/shared';

/** How far a colleague walks to a seat, in units (tuning value: the third chair of a counter's row sits about 250 units off). */
export const LUNCH_SEAT_REACH_UNITS = 260;
/** A solid that tops the floor by no more than this does not block the walk (units): the floor itself and a seat's own step. */
const STEP_UNITS = 2;
/** The walk is blocked by a solid that reaches into a standing body's height (units). */
const BODY_HEIGHT_UNITS = 72;

/** A point on the floor, in the plane the walk runs in. */
export interface Flat { x: number; z: number }

/** Whether the segment from `a` to `b` passes through the box's footprint (Liang-Barsky clipping on x and z). */
function segmentCrossesFootprint(a: Flat, b: Flat, box: Box): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let enter = 0;
  let leave = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > leave) return false;
      enter = Math.max(enter, r);
    } else {
      if (r < enter) return false;
      leave = Math.min(leave, r);
    }
    return true;
  };
  return clip(-dx, a.x - box.min.x) && clip(dx, box.max.x - a.x) && clip(-dz, a.z - box.min.z) && clip(dz, box.max.z - a.z);
}

function insideFootprint(p: Flat, box: Box): boolean {
  return p.x >= box.min.x && p.x <= box.max.x && p.z >= box.min.z && p.z <= box.max.z;
}

/**
 * Whether a body walking straight from `from` to `to` on the floor at `floorY` runs into a solid box. The box the walk ends
 * in (the chair the colleague sits on) does not count.
 */
export function walkBlocked(from: Flat, to: Flat, floorY: number, boxes: readonly Box[]): boolean {
  return boxes.some((box) =>
    box.solid
    && box.max.y > floorY + STEP_UNITS
    && box.min.y < floorY + BODY_HEIGHT_UNITS
    && !insideFootprint(to, box)
    && segmentCrossesFootprint(from, to, box));
}

/**
 * The seat a colleague at `from` walks to: the nearest seat not in `taken`, within `reach`, with a clear walk. Null when
 * no seat is near, so the colleague sits where it stands.
 */
export function pickLunchSeat(from: Flat, seats: readonly LunchSeat[], taken: readonly number[], boxes: readonly Box[], reach = LUNCH_SEAT_REACH_UNITS): number | null {
  let best: number | null = null;
  let bestDistance = reach;
  for (let i = 0; i < seats.length; i++) {
    if (taken.includes(i)) continue;
    const seat = seats[i];
    const distance = Math.hypot(seat.x - from.x, seat.z - from.z);
    if (distance > bestDistance || (best !== null && distance === bestDistance)) continue;
    if (walkBlocked(from, seat, seat.y, boxes)) continue;
    best = i;
    bestDistance = distance;
  }
  return best;
}

/** The heading (`rotation.y`) that faces the point `to` from `from`, as the avatar's forward (-z) does. */
export function headingTo(from: Flat, to: Flat): number {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}

/** Turns `current` toward `wanted` by the shorter way, at `rate` per second, so a colleague never spins the long way round. */
export function turnToward(current: number, wanted: number, rate: number, dt: number): number {
  const gap = Math.atan2(Math.sin(wanted - current), Math.cos(wanted - current));
  return current + gap * Math.min(1, dt * rate);
}
