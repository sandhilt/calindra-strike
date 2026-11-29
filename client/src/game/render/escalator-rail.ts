/**
 * The see-through sides and the dark handrail of a moving staircase, as outlines in its own frame: `u` runs up the
 * incline from the foot (0) to the top (`length`) and `v` is up from the floor it stands on. Pure, so the top end
 * can be checked without a renderer.
 */

/** Height of the glass pane over the step nose line. The step blockers stand this high too (units). */
export const ESCALATOR_GLASS_UNITS = 80;
/** Depth of the dark handrail on top of the glass (units). */
export const ESCALATOR_HANDRAIL_UNITS = 4;
/** How far the glass and handrail sink at the top end, so they finish level with the floor railing (units). The glass ends 16 below the blockers. */
export const ESCALATOR_TOP_DROP_UNITS = 16;
/** Length of the stretch at the top end over which the glass and handrail sink (units, tuning value). */
export const ESCALATOR_TOP_TAPER_UNITS = 96;

export interface RailShape {
  readonly length: number;
  readonly height: number;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/**
 * The top edge of a band `lift` over the step nose line, its top end sunk by `drop`. Up the incline it follows the
 * nose line, then runs flat over the top landing; the sink ramps in over the last `ESCALATOR_TOP_TAPER_UNITS`.
 * The kinks are the only points, so the polyline is exact.
 */
export function railEdge(shape: RailShape, rise: number, lift: number, drop: number): [number, number][] {
  const slope = shape.height / shape.length;
  const flatFrom = (shape.height - rise) / slope;
  const taperFrom = Math.max(0, shape.length - ESCALATOR_TOP_TAPER_UNITS);
  const heightAtU = (u: number): number => Math.min(rise + lift + slope * u, shape.height + lift) - drop * clamp((u - taperFrom) / ESCALATOR_TOP_TAPER_UNITS, 0, 1);
  const knots = [...new Set([0, flatFrom, taperFrom, shape.length].map((u) => clamp(u, 0, shape.length)))].sort((a, b) => a - b);
  return knots.map((u): [number, number] => [u, heightAtU(u)]);
}

/** A closed outline of a band between two edges: the lower one up the climb, the upper one back down. */
function band(lower: readonly [number, number][], upper: readonly [number, number][]): [number, number][] {
  return [...lower, ...upper.toReversed()];
}

/** The glass pane of one side: from the step nose line up to the top of the glass. */
export function glassOutline(shape: RailShape, rise: number): [number, number][] {
  return band(railEdge(shape, rise, 0, 0), railEdge(shape, rise, ESCALATOR_GLASS_UNITS, ESCALATOR_TOP_DROP_UNITS));
}

/** The handrail of one side, on top of the glass. */
export function handrailOutline(shape: RailShape, rise: number): [number, number][] {
  return band(railEdge(shape, rise, ESCALATOR_GLASS_UNITS, ESCALATOR_TOP_DROP_UNITS), railEdge(shape, rise, ESCALATOR_GLASS_UNITS + ESCALATOR_HANDRAIL_UNITS, ESCALATOR_TOP_DROP_UNITS));
}
