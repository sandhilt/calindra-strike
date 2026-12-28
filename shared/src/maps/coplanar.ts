import type { Box } from './types.ts';

const PLANE_TOLERANCE_UNITS = 0.01;
const AXES = ['x', 'y', 'z'] as const;
type Axis = typeof AXES[number];

interface Rect {
  u1: number;
  u2: number;
  v1: number;
  v2: number;
}

interface Face extends Rect {
  box: Box;
  plane: number;
}

export interface CoplanarOverlap {
  axis: Axis;
  side: 'min' | 'max';
  plane: number;
  boxes: readonly [Box, Box];
  /** Rectangles in the two remaining axes, in x/y/z order. */
  exposed: Rect[];
}

function intersection(a: Rect, b: Rect): Rect | undefined {
  const u1 = Math.max(a.u1, b.u1), u2 = Math.min(a.u2, b.u2);
  const v1 = Math.max(a.v1, b.v1), v2 = Math.min(a.v2, b.v2);
  if (u2 > u1 && v2 > v1) return { u1, u2, v1, v2 };
}

function subtract(rect: Rect, cover: Rect): Rect[] {
  const cut = intersection(rect, cover);
  if (!cut) return [rect];
  return [
    { ...rect, u2: cut.u1 },
    { ...rect, u1: cut.u2 },
    { ...cut, v1: rect.v1, v2: cut.v1 },
    { ...cut, v1: cut.v2, v2: rect.v2 },
  ].filter(r => r.u2 > r.u1 && r.v2 > r.v1);
}

function sameFinish(a: Box, b: Box): boolean {
  return (a.duct ? 'duct' : a.mat) === (b.duct ? 'duct' : b.mat)
    && (a.tint ?? 0xffffff) === (b.tint ?? 0xffffff);
}

/**
 * How a face of a box is shaded in the batched world (world.ts): the bottom of a vertical face darkens from its foot up, so two
 * faces of one finish only look the same where their feet and heights match. Top faces and bottoms are one shade each.
 */
function shade(box: Box, axis: Axis, side: 'min' | 'max'): string {
  if (axis === 'y') return side === 'max' ? 'top' : 'bottom';
  return `foot ${box.min.y} ${box.max.y - box.min.y > 120}`;
}

function opaque(box: Box): boolean {
  return box.mat !== 'glass' && box.mat !== 'water' && box.mat !== 'ice' && box.mat !== 'eitri';
}

/** Cell size (units) of the grid that finds the boxes which may cover an overlap, and the most cells a box may take before it is checked for every overlap. */
const GRID_CELL_UNITS = 32;
const GRID_MAX_CELLS = 64;

/** Boxes indexed by the cells their footprint touches, so an overlap is only checked against the boxes near it. */
function footprintGrid<T extends { u1: number; u2: number; v1: number; v2: number }>(rects: readonly T[]) {
  const cells = new Map<string, T[]>();
  const large: T[] = [];
  for (const rect of rects) {
    const cu1 = Math.floor(rect.u1 / GRID_CELL_UNITS), cu2 = Math.floor(rect.u2 / GRID_CELL_UNITS);
    const cv1 = Math.floor(rect.v1 / GRID_CELL_UNITS), cv2 = Math.floor(rect.v2 / GRID_CELL_UNITS);
    if ((cu2 - cu1 + 1) * (cv2 - cv1 + 1) > GRID_MAX_CELLS) { large.push(rect); continue; }
    for (let cu = cu1; cu <= cu2; cu++) for (let cv = cv1; cv <= cv2; cv++) {
      const key = cu + ',' + cv;
      const list = cells.get(key);
      if (list) list.push(rect);
      else cells.set(key, [rect]);
    }
  }
  return (rect: { u1: number; u2: number; v1: number; v2: number }): Set<T> => {
    const found = new Set<T>(large);
    for (let cu = Math.floor(rect.u1 / GRID_CELL_UNITS); cu <= Math.floor(rect.u2 / GRID_CELL_UNITS); cu++) {
      for (let cv = Math.floor(rect.v1 / GRID_CELL_UNITS); cv <= Math.floor(rect.v2 / GRID_CELL_UNITS); cv++) {
        for (const r of cells.get(cu + ',' + cv) ?? []) found.add(r);
      }
    }
    return found;
  };
}

/** Find same-facing map box overlaps with different finishes, as batched by buildWorld. */
export function coplanarOverlaps(boxes: readonly Box[]): CoplanarOverlap[] {
  const drawn = boxes.filter(box => box.visible && box.mat !== 'clip');
  const overlaps: CoplanarOverlap[] = [];
  for (const [axis, u, v] of [['x', 'y', 'z'], ['y', 'x', 'z'], ['z', 'x', 'y']] as const) {
    const projected = drawn.map(box => ({
      box, u1: box.min[u], u2: box.max[u], v1: box.min[v], v2: box.max[v],
    }));
    const occluders = projected.filter(({ box }) => opaque(box));
    const near = footprintGrid(occluders);
    for (const side of ['min', 'max'] as const) {
      const faces: Face[] = projected
        .filter(({ box }) => !(axis === 'y' && side === 'min' && box.min.y <= 0.01))
        .map(rect => ({ ...rect, plane: rect.box[side][axis] }))
        .sort((a, b) => a.plane - b.plane);
      for (const [i, a] of faces.entries()) {
        for (let j = i + 1; j < faces.length; j++) {
          const b = faces[j];
          if (b.plane - a.plane > PLANE_TOLERANCE_UNITS) break;
          const overlap = intersection(a, b);
          if (!overlap) continue;
          if (sameFinish(a.box, b.box) && shade(a.box, axis, side) === shade(b.box, axis, side)) continue;
          // Two drawn panes never fight: glass is transparent and writes no depth, so their order is only a blend.
          if (a.box.mat === 'glass' && b.box.mat === 'glass') continue;
          let exposed = [overlap];
          for (const cover of near(overlap)) {
            if (cover.box === a.box || cover.box === b.box) continue;
            // A third box must extend past both faces to cover their overlap.
            const { min, max } = cover.box;
            const coversPlane = side === 'max'
              ? min[axis] <= a.plane && max[axis] > b.plane
              : min[axis] < a.plane && max[axis] >= b.plane;
            if (!coversPlane || !intersection(overlap, cover)) continue;
            exposed = exposed.flatMap(rect => subtract(rect, cover));
            if (exposed.length === 0) break;
          }
          if (exposed.length) overlaps.push({ axis, side, plane: a.plane, boxes: [a.box, b.box], exposed });
        }
      }
    }
  }
  return overlaps;
}
