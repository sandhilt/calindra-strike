/**
 * The see-through sides and the steel handrail of a moving staircase, as outlines in its own frame: `u` runs up the
 * incline from the foot (0) to the top (`length`) and `v` is up from the floor it stands on. Pure, so the top end
 * can be checked without a renderer.
 */

/**
 * Height of the glass pane over the step nose line: the floor railing's glass (`RAIL`), so the escalator ends level with it
 * and reads in proportion to its handrail (units). The invisible step blockers stand higher (80), so nobody climbs
 * onto a lower panel from a step.
 */
export const ESCALATOR_GLASS_UNITS = 48;
/** Height of the handrail on top of the glass, the floor railing's cap (units). */
export const ESCALATOR_HANDRAIL_UNITS = 4;
/** The band beside the steps the balustrade stands in, as wide as the map's step blockers (units). */
export const ESCALATOR_SIDE_BAND_UNITS = 6;
/** Thickness of the glass pane, the floor railing's pane (units). */
export const ESCALATOR_GLASS_DEPTH_UNITS = 4;
/** Thickness of the handrail: a hair proud of the glass on each side, as the floor railing's cap is (units). */
export const ESCALATOR_HANDRAIL_DEPTH_UNITS = ESCALATOR_GLASS_DEPTH_UNITS + 2;

export interface RailShape {
  readonly length: number;
  readonly height: number;
}

/**
 * The top edge of a band `lift` over the step nose line: up the incline it follows the nose line, then runs flat over
 * the top landing. The kink is the only inner point, so the polyline is exact.
 */
export function railEdge(shape: RailShape, rise: number, lift: number): [number, number][] {
  const slope = shape.height / shape.length;
  const flatFrom = Math.min(shape.length, Math.max(0, (shape.height - rise) / slope));
  const heightAtU = (u: number): number => Math.min(rise + lift + slope * u, shape.height + lift);
  const knots = [...new Set([0, flatFrom, shape.length])].sort((a, b) => a - b);
  return knots.map((u): [number, number] => [u, heightAtU(u)]);
}

/** A closed outline of a band between two edges: the lower one up the climb, the upper one back down. */
function band(lower: readonly [number, number][], upper: readonly [number, number][]): [number, number][] {
  return [...lower, ...upper.toReversed()];
}

/** The glass pane of one side: from the step nose line up to the top of the glass. */
export function glassOutline(shape: RailShape, rise: number): [number, number][] {
  return band(railEdge(shape, rise, 0), railEdge(shape, rise, ESCALATOR_GLASS_UNITS));
}

/** The handrail of one side, on top of the glass. */
export function handrailOutline(shape: RailShape, rise: number): [number, number][] {
  return band(railEdge(shape, rise, ESCALATOR_GLASS_UNITS), railEdge(shape, rise, ESCALATOR_GLASS_UNITS + ESCALATOR_HANDRAIL_UNITS));
}
