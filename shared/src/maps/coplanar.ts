import type { Box } from './types.ts';
import { vec3 } from '../math.ts';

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

function overlapBox(a: Box, b: Box): Box | undefined {
  const min = vec3(Math.max(a.min.x, b.min.x), Math.max(a.min.y, b.min.y), Math.max(a.min.z, b.min.z));
  const max = vec3(Math.min(a.max.x, b.max.x), Math.min(a.max.y, b.max.y), Math.min(a.max.z, b.max.z));
  if (AXES.some((k) => max[k] - min[k] <= 1e-9)) return undefined;
  return { ...a, min, max };
}

/** The pieces of `box` left when `cut` (lying inside it) is taken out: at most six, none empty. */
export function subtractBox(box: Box, cut: Box): Box[] {
  const c = overlapBox(box, cut);
  if (!c) return [box];
  const pieces: Box[] = [
    { ...box, max: { x: c.min.x, y: box.max.y, z: box.max.z } },
    { ...box, min: { x: c.max.x, y: box.min.y, z: box.min.z } },
    { ...box, min: { x: c.min.x, y: box.min.y, z: box.min.z }, max: { x: c.max.x, y: c.min.y, z: box.max.z } },
    { ...box, min: { x: c.min.x, y: c.max.y, z: box.min.z }, max: { x: c.max.x, y: box.max.y, z: box.max.z } },
    { ...box, min: { x: c.min.x, y: c.min.y, z: box.min.z }, max: { x: c.max.x, y: c.max.y, z: c.min.z } },
    { ...box, min: { x: c.min.x, y: c.min.y, z: c.max.z }, max: { x: c.max.x, y: c.max.y, z: box.max.z } },
  ];
  return pieces.filter((p) => AXES.every((k) => p.max[k] - p.min[k] > 1e-9));
}

/** Taking `loser` out of the overlap keeps the solids and the bullet blockers as they were (see `carveCoplanarOverlaps`). */
function mayLose(loser: Box, winner: Box): boolean {
  return (!loser.solid || winner.solid) && (loser.shootThrough || !winner.shootThrough);
}

const volumeOf = (b: Box): number => (b.max.x - b.min.x) * (b.max.y - b.min.y) * (b.max.z - b.min.z);

/**
 * Which of two overlapping boxes keeps its face: a pane or decoration (not solid) before a solid, then the smaller box (a sign
 * or band is drawn on a wall, not the other way round), and the later box on a tie.
 */
function pickWinner(a: number, b: number, boxes: readonly Box[]): { winner: number; loser: number } {
  const rank = (i: number) => [boxes[i].solid ? 1 : 0, volumeOf(boxes[i]), -i] as const;
  const [ra, rb] = [rank(a), rank(b)];
  const aWins = ra[0] !== rb[0] ? ra[0] < rb[0] : ra[1] !== rb[1] ? ra[1] < rb[1] : ra[2] > rb[2];
  return aWins ? { winner: a, loser: b } : { winner: b, loser: a };
}

/**
 * What remains of `loser` once the `cut` where `winner` covers it is dealt with: the cut is removed when the solids and the
 * bullet blockers can spare it, otherwise it stays as an undrawn copy of the loser, so the collision is unchanged.
 */
function giveUp(loser: Box, winner: Box, cut: Box): Box[] {
  const rest = subtractBox(loser, cut);
  return mayLose(loser, winner) ? rest : [...rest, { ...cut, visible: false }];
}

/**
 * Removes the flush overlaps the checker reports: where two same-facing faces of different looks (or shading) share a plane
 * and overlap, one box keeps its face (`pickWinner`) and the other gives up the overlap (`giveUp`), so one face remains. The
 * solids and the bullet blockers keep their union. Pure; `input` is not changed.
 */
export function carveCoplanarOverlaps(input: readonly Box[], maxPasses = 12): Box[] {
  let boxes = [...input];
  for (let pass = 0; pass < maxPasses; pass++) {
    const hits = coplanarOverlaps(boxes);
    if (hits.length === 0) break;
    const index = new Map(boxes.map((box, i) => [box, i]));
    // A box that gives up is never a winner in the same pass, so every cut is taken from a box that is still whole.
    const winners = new Set<number>();
    const gives = new Map<number, { winner: Box; cut: Box }>();
    for (const hit of hits) {
      const [a, b] = hit.boxes;
      const ia = index.get(a), ib = index.get(b);
      if (ia === undefined || ib === undefined || boxes[ia].stair || boxes[ib].stair) continue;
      // Panes are left whole: cutting a lens around an opaque bar leaves slivers that meet the bar's top (see ray-bao-glass.test.ts).
      if (boxes[ia].mat === 'glass' || boxes[ib].mat === 'glass') continue;
      const { winner, loser } = pickWinner(ia, ib, boxes);
      if (gives.has(loser) || winners.has(loser) || gives.has(winner)) continue;
      const cut = overlapBox(boxes[loser], boxes[winner]);
      if (!cut) continue;
      winners.add(winner);
      gives.set(loser, { winner: boxes[winner], cut });
    }
    if (gives.size === 0) break;
    boxes = boxes.flatMap((box, i) => {
      const give = gives.get(i);
      return give ? giveUp(box, give.winner, give.cut) : [box];
    });
  }
  return boxes;
}
