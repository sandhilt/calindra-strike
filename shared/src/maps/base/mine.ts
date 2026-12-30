import type { BaseGeometry } from './geometry.ts';
import { footprint, horizontalRuns, inside, SUMP_PIT, type Footprint } from './underground.ts';

export const FLOOR_Y = -860;
const ROCK = '#4a3c33';
const PIT = '#3d4a47';
const WALL_THICKNESS = 20;
export const WALL_TOP = -700;
/** The tunnels' roof, under the hall's ceiling (preview units). */
export const TUNNEL_ROOF = -732;
/** The big hall of the bottom level (preview units). */
export const HALL: Footprint = [-772, -346, 772, 346];
export const TUNNELS: readonly Footprint[] = [
  [772, -230, 1200, -130], [1100, -230, 1200, 560],
  [0, 460, 1200, 560], [-50, 346, 50, 560],
  [1200, 150, 1520, 250], [772, 20, 1100, 110],
];
export const SUMPS: readonly Footprint[] = [[220, 460, 760, 560], [1220, 150, 1430, 250]];

function recess(b: BaseGeometry): void {
  const [x1, z1, x2, z2] = SUMP_PIT;
  const bottom = -924;
  const lip = FLOOR_Y - 0.2;
  b.box(x1 - 8, -944, z1 - 8, x2 + 8, bottom, z2 + 8, PIT);
  for (const [a, c, d, f] of [
    [x1 - 8, z1 - 8, x1, z2 + 8], [x2, z1 - 8, x2 + 8, z2 + 8],
    [x1, z1 - 8, x2, z1], [x1, z2, x2, z2 + 8],
  ]) b.box(a, bottom, c, d, lip, f, PIT);
  // The first tread meets the upper floor with a 13-unit drop; the last meets the bottom with 12.
  for (let i = 0; i < 4; i++) {
    b.box(x1 + i * 15, bottom, z1, x1 + (i + 1) * 15, FLOOR_Y - 13 * (i + 1), z2, PIT);
  }
}

function drySump(b: BaseGeometry, [x1, z1, x2, z2]: Footprint): void {
  const steps = 7;
  const width = Math.min(15, (x2 - x1) / 21);
  const floor = FLOOR_Y - 16 * steps;
  const run = width * (steps - 1);
  const shelf = width * steps + 28;
  b.box(x1, -990, z1, x2, floor, z2, ROCK);
  b.stairs(x1, x1 + run, z1, z2, '-x', 16 * (steps - 1), 'concrete', floor, ROCK);
  b.stairs(x2 - run, x2, z1, z2, '+x', 16 * (steps - 1), 'concrete', floor, ROCK);
  // The hanging rock divides the trench above a continuous, dry passage.
  b.box(x1 + shelf, -886, z1, x2 - shelf, -732, z2, ROCK);
  b.box(x1 - 10, -990, z1 - 20, x2 + 10, FLOOR_Y, z1, ROCK);
  b.box(x1 - 10, -990, z2, x2 + 10, FLOOR_Y, z2 + 20, ROCK);
  b.box(x1 - 10, -990, z1, x1, -876, z2, ROCK);
  b.box(x2, -990, z1, x2 + 10, -876, z2, ROCK);
}

function tunnel(b: BaseGeometry, [x1, z1, x2, z2]: Footprint): void {
  const sump = SUMPS.find(s => s[0] >= x1 && s[2] <= x2 && s[1] >= z1 && s[3] <= z2);
  if (sump) {
    b.box(x1, -876, z1, sump[0], FLOOR_Y, z2, ROCK);
    b.box(sump[2], -876, z1, x2, FLOOR_Y, z2, ROCK);
  } else {
    b.box(x1, -876, z1, x2, FLOOR_Y, z2, ROCK);
  }
  b.box(x1, TUNNEL_ROOF, z1, x2, WALL_TOP, z2, ROCK, { roof: true });
}

export function addMine(b: BaseGeometry): void {
  const walkable: Footprint[] = [
    HALL,
    ...TUNNELS,
    ...TUNNELS.map(([x1, z1, x2, z2]) => footprint(-x1, -z1, -x2, -z2)),
  ];
  const boundaries = (axis: 0 | 1) => [...new Set(walkable.flatMap(rect => [
    rect[axis] - WALL_THICKNESS, rect[axis], rect[axis + 2], rect[axis + 2] + WALL_THICKNESS,
  ]))].sort((a, c) => a - c);
  horizontalRuns(boundaries(0), boundaries(1),
    (x, z) => walkable.some(rect => inside(x, z, rect, WALL_THICKNESS)) && !walkable.some(rect => inside(x, z, rect)),
    ([x1, z1, x2, z2]) => b.box(x1, FLOOR_Y, z1, x2, WALL_TOP, z2, ROCK),
  );
  b.mirrored(() => {
    recess(b);
    for (const sump of SUMPS) drySump(b, sump);
    for (const area of TUNNELS) tunnel(b, area);
  });
}
