import type { MapProp } from '@calindra-strike/shared';

export type NeonWash = Extract<MapProp, { kind: 'neonWash' }>;

/** How far the light climbs the wall above the baseboard, and how far it spreads over the floor (units, tuning values). */
export const WASH_WALL_UNITS = 84;
export const WASH_FLOOR_UNITS = 96;
/** Brightness at the baseboard, as a share of the colour. The floor takes less, since it also has its own light (tuning values). */
export const WASH_WALL_PEAK = 0.7;
export const WASH_FLOOR_PEAK = 0.5;
/** The baseboard is 6 units tall and 3 deep; the light starts where it ends (units). */
export const BASEBOARD_HEIGHT_UNITS = 6;
export const BASEBOARD_DEPTH_UNITS = 3;
/** The wall sheet hangs this far off the wall, and the floor sheet floats this far over it, so neither z-fights (units). */
const SHEET_OFFSET_UNITS = 0.4;
/** Rows across a sheet's reach: each sits at a share of it and is as bright as a soft power fall allows, down to nothing at the far edge. */
const ROW_COUNT = 9;
const FALL_EXPONENT = 2.4;
/** A long strip is cut into pieces this wide, so no triangle spans a whole wall and the colours interpolate cleanly (units). */
export const WASH_PIECE_UNITS = 128;
const ROWS: readonly (readonly [number, number])[] = Array.from({ length: ROW_COUNT }, (_, i) => {
  const t = (i / (ROW_COUNT - 1)) ** 1.6;
  return [t, (1 - t) ** FALL_EXPONENT] as const;
});

/** Quads in one sheet of a strip `width` units long. */
export function quadsPerSheet(width: number): number {
  return Math.ceil(width / WASH_PIECE_UNITS) * (ROW_COUNT - 1);
}

export interface WashMesh {
  positions: number[];
  colors: number[];
  indices: number[];
}

function rgb(hex: number): readonly [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

/**
 * Two sheets of additive light per strip, both black at their far edge and the neon colour at the baseboard, so the
 * blend alone fades them out (no texture, no alpha). The wall sheet stands off the wall and climbs; the floor sheet
 * lies out from the baseboard. `yaw` turns the strip as an `adScreen` does: yaw 0 faces -z, into the room.
 */
export function washMesh(items: readonly NeonWash[]): WashMesh {
  const mesh: WashMesh = { positions: [], colors: [], indices: [] };
  for (const item of items) {
    const theta = Math.PI + item.yaw;
    const [cos, sin] = [Math.cos(theta), Math.sin(theta)];
    const [r, g, b] = rgb(item.color);
    // u runs along the wall, d out into the room; the same turn the planes of the other props get.
    const point = (u: number, y: number, d: number) => {
      mesh.positions.push(item.x + u * cos + d * sin, item.y + y, item.z - u * sin + d * cos);
    };
    const sheet = (heightOf: (t: number) => number, depthOf: (t: number) => number, peak: number) => {
      const pieces = Math.ceil(item.width / WASH_PIECE_UNITS);
      const first = mesh.positions.length / 3;
      const columns = pieces + 1;
      for (const [t, level] of ROWS) {
        for (let c = 0; c < columns; c++) {
          point(-item.width / 2 + (item.width * c) / pieces, heightOf(t), depthOf(t));
          mesh.colors.push(r * level * peak, g * level * peak, b * level * peak);
        }
      }
      for (let row = 0; row < ROWS.length - 1; row++) {
        for (let c = 0; c < pieces; c++) {
          const a = first + row * columns + c;
          mesh.indices.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns);
        }
      }
    };
    sheet((t) => BASEBOARD_HEIGHT_UNITS + t * WASH_WALL_UNITS, () => SHEET_OFFSET_UNITS, WASH_WALL_PEAK);
    sheet(() => SHEET_OFFSET_UNITS, (t) => BASEBOARD_DEPTH_UNITS + t * WASH_FLOOR_UNITS, WASH_FLOOR_PEAK);
  }
  return mesh;
}
