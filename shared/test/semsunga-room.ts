import { buildShopping } from '../src/maps/shopping.ts';
import type { Box } from '../src/maps/types.ts';

/**
 * The Semsunga store's footprint in the built Shopping map (world units). The room is 288 units wide, from the wall
 * centre line to the far wall, and runs from the back wall (z -1532) to the door (z -1268).
 */
export const shopping = buildShopping();
export const ROOM_MIN_X = 588;
export const ROOM_MAX_X = 876;
export const ROOM_MIN_Z = -1532;
export const ROOM_MAX_Z = -1268;
export const ROOM_CENTRE_X = (ROOM_MIN_X + ROOM_MAX_X) / 2;
/** The Mirante floor's height, and the ceiling's (the shops are 176 units tall). */
export const MIRANTE_FLOOR_Y = 384;
export const MIRANTE_CEILING_Y = 560;

/** Faces closer than this (units) are treated as touching rather than overlapping. */
export const SLACK_UNITS = 0.01;
const TABLE_TINT = 0xf2f4f8;
const TABLE_WIDTH_UNITS = 94;
const TABLE_DEPTH_UNITS = 56;

export const near = (a: number, b: number): boolean => Math.abs(a - b) < SLACK_UNITS;

/** The two front display tables: white solid tops of the table size. */
export function frontTables(): Box[] {
  return shopping.boxes.filter((b) => b.solid && b.mat === 'white' && b.tint === TABLE_TINT &&
    near(b.max.x - b.min.x, TABLE_WIDTH_UNITS) && near(b.max.z - b.min.z, TABLE_DEPTH_UNITS));
}

/** Whether a box lies inside a table's footprint, from its top up. */
export function onTable(b: Box, t: Box): boolean {
  return b.min.x >= t.min.x - SLACK_UNITS && b.max.x <= t.max.x + SLACK_UNITS &&
    b.min.z >= t.min.z - SLACK_UNITS && b.max.z <= t.max.z + SLACK_UNITS && b.min.y >= t.max.y - SLACK_UNITS;
}

/** Every box of the Semsunga room, from the Mirante floor to its ceiling. */
export function inRoom(b: Box): boolean {
  return b.min.x >= ROOM_MIN_X - SLACK_UNITS && b.max.x <= ROOM_MAX_X + SLACK_UNITS &&
    b.min.z >= ROOM_MIN_Z - SLACK_UNITS && b.max.z <= ROOM_MAX_Z + SLACK_UNITS &&
    b.min.y >= MIRANTE_FLOOR_Y - SLACK_UNITS && b.max.y <= MIRANTE_CEILING_Y + SLACK_UNITS;
}
