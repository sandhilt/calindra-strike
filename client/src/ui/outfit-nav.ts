import { NO_OUTFIT, OUTFITS, type OutfitId, isOutfitId } from '@calindra-strike/shared';

/** One full turn of the figure takes this long (seconds). */
export const TURN_SECONDS = 20;
/**
 * The figure looks along -z, so the camera (on +z) sees its back at yaw 0. The figure starts turned half a turn plus
 * 0.6 rad (about 34 degrees), a three quarter view with the face towards the viewer (radians).
 */
export const START_YAW_RAD = Math.PI + 0.6;

/** Angle between where the figure looks and the camera, for a yaw (radians, 0 = facing the camera). */
export function faceAngleToCamera(yawRad: number): number {
  const lookZ = -Math.cos(yawRad);
  return Math.acos(Math.min(1, Math.max(-1, lookZ)));
}

export function turnRadPerSecond(): number {
  return (2 * Math.PI) / TURN_SECONDS;
}

/** The outfit cards sit in a grid this many wide; Up and Down move a whole row. */
export const OUTFIT_COLUMNS = 3;

export type OutfitArrow = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

const ARROW_STEP: Record<OutfitArrow, (columns: number) => number> = {
  ArrowLeft: () => -1,
  ArrowRight: () => 1,
  ArrowUp: (columns) => -columns,
  ArrowDown: (columns) => columns,
};

export function isOutfitArrow(key: string): key is OutfitArrow {
  return Object.hasOwn(ARROW_STEP, key);
}

/** The card an arrow key moves to, clamped to the table: the selection stops at the first and last card. */
export function moveOutfit(current: OutfitId, arrow: OutfitArrow, count: number = OUTFITS.length, columns: number = OUTFIT_COLUMNS): OutfitId {
  const next = current + ARROW_STEP[arrow](columns);
  return Math.min(count - 1, Math.max(0, next));
}

/** The outfit a saved setting opens on: the plain soldier when nothing valid was saved. */
export function startingOutfit(saved: unknown): OutfitId {
  return isOutfitId(saved) ? saved : NO_OUTFIT;
}

/** True when the named map is a Christmas one, where the kit is drawn from the name and the chosen outfit does not show. */
export function isFestiveMap(mapName: string, maps: readonly { readonly name: string; readonly festive?: true }[]): boolean {
  return maps.some((map) => map.name === mapName && map.festive === true);
}
