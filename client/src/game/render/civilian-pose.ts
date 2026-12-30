import { STAND_EYE, type Box, type Vec3 } from '@calindra-strike/shared';
import { walkYaw } from './walk-facing.ts';

/**
 * How a civilian looks, derived from where it stands and what the player sees. The escape's snapshots carry no pose, so
 * everything here reads positions and the statuses the server already sends.
 */

/** The crawl vents' roof: a duct slab whose underside sits at this height, and whose top stays under the next band. */
const CRAWL_ROOF_MIN_Y = 39;
const CRAWL_ROOF_MAX_Y = 44;

/** A civilian shows its alert, and turns to the player, within these units (tuning values). */
export const ALERT_RANGE_UNITS = 170;
export const TURN_RANGE_UNITS = 240;
export const TURN_HEIGHT_UNITS = 56;
/** How fast a civilian turns to the player, per second (tuning value). */
export const TURN_RATE_PER_SECOND = 4;
/** A lost civilian falls over for this long, then is hidden (seconds, tuning values). */
export const LOST_FALL_SECONDS = 0.6;
export const LOST_HIDE_SECONDS = 9;
/** Height of the alert above the feet, in units: over the name tag, which sits at the standing height plus 18 (tuning value). */
export const ALERT_HEIGHT_UNITS = 112;

export interface CrawlRoof {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly y: number;
}

/** The crawl vents' roofs of a map: the thin duct slabs that sit at crawl height. */
export function crawlRoofsOf(boxes: readonly Box[]): readonly CrawlRoof[] {
  return boxes
    .filter((b) => b.duct && b.min.y >= CRAWL_ROOF_MIN_Y && b.min.y <= CRAWL_ROOF_MAX_Y && b.max.y <= CRAWL_ROOF_MAX_Y)
    .map((b) => ({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z, y: b.min.y }));
}

/** True when the civilian stands on the floor of a crawl vent, right under its roof and not on a level below it. */
export function isCrawling(roofs: readonly CrawlRoof[], at: Vec3): boolean {
  return roofs.some((r) => at.y < r.y && at.y > r.y - CRAWL_ROOF_MAX_Y - 1 && at.x >= r.minX && at.x <= r.maxX && at.z >= r.minZ && at.z <= r.maxZ);
}

/** The yaw that faces the player from the civilian's place. */
export function yawTowards(from: Vec3, to: Vec3): number {
  return walkYaw(to.x - from.x, to.z - from.z);
}

/** A waiting civilian turns to a player who is near and on the same floor: `eye` is the eyes, `at` the feet. */
export function turnsToPlayer(at: Vec3, eye: Vec3): boolean {
  return Math.hypot(eye.x - at.x, eye.z - at.z) < TURN_RANGE_UNITS && Math.abs(eye.y - STAND_EYE - at.y) < TURN_HEIGHT_UNITS;
}

/** The alert over a waiting civilian shows while the player is about the same height as it. */
export function alertShown(at: Vec3, eye: Vec3): boolean {
  return Math.abs(eye.y - at.y) < ALERT_RANGE_UNITS;
}

/** A lost civilian's fall: how far it has tipped (radians, to -PI/2), how far it sinks into the floor, and whether it is still shown. */
export function lostPose(seconds: number): { readonly tilt: number; readonly lift: number; readonly visible: boolean } {
  const f = Math.min(1, seconds / LOST_FALL_SECONDS);
  return { tilt: (-Math.PI / 2) * f, lift: 7 * f, visible: seconds < LOST_HIDE_SECONDS };
}
