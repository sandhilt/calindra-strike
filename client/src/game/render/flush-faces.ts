import { coplanarOverlaps, type Box } from '@calindra-strike/shared';

/** How far a face is drawn in front of the flush face it covers, in units: hidden to the eye, clear to the depth buffer. */
export const FLUSH_LIFT_UNITS = 0.05;

type FaceSide = `${'x' | 'y' | 'z'}-${'min' | 'max'}`;
/** Units each lifted face stands out along its normal. Faces that are not listed stay where the map puts them. */
export type FlushLifts = ReadonlyMap<Box, Partial<Record<FaceSide, number>>>;

/** Maps never change once built, so coming back to one costs nothing. */
const cache = new WeakMap<readonly Box[], FlushLifts>();

const volumeOf = (b: Box): number => (b.max.x - b.min.x) * (b.max.y - b.min.y) * (b.max.z - b.min.z);

/**
 * Which faces to draw a hair in front, so that two flush faces of different looks do not z-fight. The smaller box wins (a band
 * is drawn on a wall, not the other way round), the later one on a tie, and a face on top of several stands above them all.
 * Only the drawing changes: the solids stay exactly as the simulation has them.
 */
export function flushLifts(boxes: readonly Box[]): FlushLifts {
  const known = cache.get(boxes);
  if (known) return known;
  const order = new Map(boxes.map((box, i) => [box, i]));
  const under = (a: Box, b: Box): number => volumeOf(b) - volumeOf(a) || (order.get(a) ?? 0) - (order.get(b) ?? 0);
  const pairs = coplanarOverlaps(boxes).map(({ axis, side, boxes: [a, b] }) => {
    const [loser, winner] = under(a, b) < 0 ? [a, b] : [b, a];
    return { face: `${axis}-${side}` as FaceSide, loser, winner };
  });
  const lifts = new Map<Box, Partial<Record<FaceSide, number>>>();
  // From the largest box up, so the height of what lies under a face is settled before the face is placed on it.
  for (const { face, loser, winner } of pairs.toSorted((p, q) => under(p.winner, q.winner))) {
    const faces = lifts.get(winner) ?? {};
    faces[face] = Math.max(faces[face] ?? 0, (lifts.get(loser)?.[face] ?? 0) + FLUSH_LIFT_UNITS);
    lifts.set(winner, faces);
  }
  cache.set(boxes, lifts);
  return lifts;
}

/** The lift of the face of `box` whose outward normal is `n`. */
export function liftOf(lifts: FlushLifts, box: Box, n: readonly [number, number, number]): number {
  const faces = lifts.get(box);
  if (!faces) return 0;
  const axis = n[0] !== 0 ? 'x' : n[1] !== 0 ? 'y' : 'z';
  return faces[`${axis}-${n[0] + n[1] + n[2] > 0 ? 'max' : 'min'}`] ?? 0;
}
