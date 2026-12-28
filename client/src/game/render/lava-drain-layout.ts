/**
 * Pure layout of one lava grate, with no three import: the cast iron frame, its bars and the gaps the lava falls
 * through, all in world units on the floor. The bars run across the grate's short side and are spaced along its long
 * side, so the wide yard grate and the long gutter both read as grates.
 */

/** Height of the frame and the bars above the floor (tuning value, units). */
export const DRAIN_TOP_UNITS = 1;
/** Thickness of the frame's rim (tuning value, units). */
export const DRAIN_RIM_UNITS = 3;
/** Depth of the shaft under the opening, in units: the walls the glow lights (tuning value). */
export const DRAIN_WELL_UNITS = 14;
/** Width of the concrete collar around the frame, flush with the ground (tuning value, units). */
export const DRAIN_COLLAR_UNITS = 4;
/** Thickness of one bar along the grate's long side (tuning value, units). */
export const DRAIN_BAR_UNITS = 1.2;
/** Rough distance between bar centres; each grate gets the nearest whole count of bars (tuning value, units). */
export const DRAIN_BAR_SPACING_UNITS = 12;

/** A box lying on the floor, by its centre and its size along x and z. */
export interface DrainBox {
  readonly x: number;
  readonly z: number;
  readonly sx: number;
  readonly sz: number;
}

export interface DrainLayout {
  /** The four sides of the frame, each DRAIN_RIM_UNITS thick. */
  readonly rim: readonly DrainBox[];
  /** The concrete collar around the frame, four flat sides. */
  readonly collar: readonly DrainBox[];
  /** The bars across the short side. */
  readonly bars: readonly DrainBox[];
  /** The centres of the gaps between bars, and at the two ends: where the lava falls through. */
  readonly gaps: readonly { readonly x: number; readonly z: number }[];
  /** The shaft's floor, the footprint inside the frame. */
  readonly floor: DrainBox;
}

interface Footprint {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
}

export function drainLayout(drain: Footprint): DrainLayout {
  const alongX = drain.width >= drain.depth;
  const long = alongX ? drain.width : drain.depth;
  const short = alongX ? drain.depth : drain.width;
  const barCount = Math.max(1, Math.round(long / DRAIN_BAR_SPACING_UNITS) - 1);
  const cell = long / (barCount + 1);
  // (u) runs along the long side from the centre, (v) across the short side from the centre.
  const boxAt = (u: number, v: number, lengthU: number, lengthV: number): DrainBox =>
    alongX
      ? { x: drain.x + u, z: drain.z + v, sx: lengthU, sz: lengthV }
      : { x: drain.x + v, z: drain.z + u, sx: lengthV, sz: lengthU };
  const rim: DrainBox[] = [
    boxAt(0, short / 2 - DRAIN_RIM_UNITS / 2, long, DRAIN_RIM_UNITS),
    boxAt(0, -(short / 2 - DRAIN_RIM_UNITS / 2), long, DRAIN_RIM_UNITS),
    boxAt(long / 2 - DRAIN_RIM_UNITS / 2, 0, DRAIN_RIM_UNITS, short),
    boxAt(-(long / 2 - DRAIN_RIM_UNITS / 2), 0, DRAIN_RIM_UNITS, short),
  ];
  const outside = DRAIN_RIM_UNITS + DRAIN_COLLAR_UNITS / 2;
  const collar: DrainBox[] = [
    boxAt(0, short / 2 + outside - DRAIN_COLLAR_UNITS / 2, long + 2 * DRAIN_COLLAR_UNITS, DRAIN_COLLAR_UNITS),
    boxAt(0, -(short / 2 + outside - DRAIN_COLLAR_UNITS / 2), long + 2 * DRAIN_COLLAR_UNITS, DRAIN_COLLAR_UNITS),
    boxAt(long / 2 + outside - DRAIN_COLLAR_UNITS / 2, 0, DRAIN_COLLAR_UNITS, short + 2 * DRAIN_COLLAR_UNITS),
    boxAt(-(long / 2 + outside - DRAIN_COLLAR_UNITS / 2), 0, DRAIN_COLLAR_UNITS, short + 2 * DRAIN_COLLAR_UNITS),
  ];
  const bars: DrainBox[] = [];
  const gaps: { x: number; z: number }[] = [];
  for (let i = 0; i <= barCount; i++) {
    const gap = boxAt(-long / 2 + (i + 0.5) * cell, 0, 0, 0);
    gaps.push({ x: gap.x, z: gap.z });
    if (i < barCount) bars.push(boxAt(-long / 2 + (i + 1) * cell, 0, DRAIN_BAR_UNITS, short - DRAIN_RIM_UNITS));
  }
  const floor: DrainBox = { x: drain.x, z: drain.z, sx: drain.width - 2 * DRAIN_RIM_UNITS, sz: drain.depth - 2 * DRAIN_RIM_UNITS };
  return { rim, collar, bars, gaps, floor };
}
