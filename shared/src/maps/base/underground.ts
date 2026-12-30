import { BASE_SCENERY } from './scenery.ts';
import { type BaseGeometry, scale } from './geometry.ts';
import { BASE_HAZARDS } from './hazards.ts';
import { addFuelPool } from './fuel-pool.ts';
import { BASE_SANDBOX } from './sandbox.ts';

export const UNDERGROUND_FLOORS = [-200, -420, -640, -860] as const;
export const SHAFT = [654, 244, 746, 336] as const;
export const SUMP_PIT = [70, 170, 235, 285] as const;

const FLOOR = '#4b5248';
const ROCK = '#4a3c33';
const CONCRETE = '#8b9184';
const DUCT = '#9aa3a0';
const DUCT_FRAME = '#6f7a77';
const WARNING = '#ffd023';
const WALL_HEIGHT = 160;
const DUCT_HEIGHT = 60;
const METAL_DUCT = { mat: 'metal', duct: true } as const;
const DUCT_ROOF = { ...METAL_DUCT, roof: true };

export type Footprint = readonly [minX: number, minZ: number, maxX: number, maxZ: number];

export function footprint(x1: number, z1: number, x2: number, z2: number): Footprint {
  return [Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2)];
}

export function inside(x: number, z: number, [x1, z1, x2, z2]: Footprint, margin = 0): boolean {
  return x > x1 - margin && z > z1 - margin && x < x2 + margin && z < z2 + margin;
}

/** Merge adjacent selected cells so a cut-out never turns the entire slab into small boxes. */
export function horizontalRuns(
  xs: readonly number[], zs: readonly number[], selected: (x: number, z: number) => boolean,
  place: (rect: Footprint) => void,
): void {
  for (let j = 0; j + 1 < zs.length; j++) {
    const z = (zs[j] + zs[j + 1]) / 2;
    let start: number | undefined;
    for (let i = 0; i < xs.length; i++) {
      const filled = i + 1 < xs.length && selected((xs[i] + xs[i + 1]) / 2, z);
      if (filled) start ??= xs[i];
      else if (start !== undefined) {
        place([start, zs[j], xs[i], zs[j + 1]]);
        start = undefined;
      }
    }
  }
}

function slab(
  b: BaseGeometry, y: number, thickness: number, color: string, holes: readonly Footprint[],
): void {
  const xs = [...new Set([-790, 790, ...holes.flatMap(([x1, , x2]) => [x1, x2])])].sort((a, c) => a - c);
  const zs = [...new Set([-380, 380, ...holes.flatMap(([, z1, , z2]) => [z1, z2])])].sort((a, c) => a - c);
  horizontalRuns(xs, zs, (x, z) => !holes.some(rect => inside(x, z, rect)), ([x1, z1, x2, z2]) => {
    b.box(x1, y - thickness, z1, x2, y, z2, color, { mat: 'concrete' });
  });
}

function slabs(b: BaseGeometry): void {
  const mirrored = (rect: Footprint) => [rect, footprint(-rect[0], -rect[1], -rect[2], -rect[3])];
  for (const [level, y] of UNDERGROUND_FLOORS.entries()) {
    if (y === -860) {
      slab(b, y, 16, ROCK, mirrored(SUMP_PIT));
      continue;
    }
    const direction = level === 1 ? -1 : 1;
    const slopeOpening = footprint(90 * direction, -194, 290 * direction, -150);
    slab(b, y, 60, FLOOR, [...mirrored(SHAFT), ...mirrored(slopeOpening)]);
  }
}

function yardDuct(b: BaseGeometry): void {
  const steps = 12;
  const stepHeight = 200 / steps;
  for (let step = 0; step < steps; step++) {
    const tread = -stepHeight * (step + 1);
    const highZ = 702 - 28 * step;
    const lowZ = step === steps - 1 ? 346 : highZ - 28;
    const ceiling = tread + DUCT_HEIGHT;
    b.box(500, tread - 10, lowZ, 544, tread, highZ, DUCT, METAL_DUCT);
    b.box(500, ceiling, lowZ, 544, ceiling + 3, highZ, DUCT, DUCT_ROOF);
    if (step > 0 && ceiling > -60) {
      b.box(500, ceiling + 3, highZ - 2, 544, ceiling + stepHeight, highZ, DUCT, METAL_DUCT);
    }
    for (const x of [497, 544]) {
      b.box(x, tread - 10, lowZ, x + 3, ceiling + 3, highZ, DUCT, METAL_DUCT);
    }
    // The tunnel can be walked over once its ceiling is below the yard.
    if (step > 2 && step < 6) {
      b.box(497, Math.min(-1, ceiling + 3), lowZ, 547, 0, highZ, FLOOR, { mat: 'ground' });
    }
  }
  for (const x of [494, 544]) b.box(x, 0, 700, x + 6, 66, 706, DUCT_FRAME, { mat: 'metal' });
  b.box(494, 60, 700, 550, 66, 706, WARNING, { mat: 'metal' });
}

function levelDuct(b: BaseGeometry, y: number, direction: 1 | -1): void {
  const steps = 13;
  const stepHeight = 220 / steps;
  const run = 370 / steps;
  for (let step = 0; step < steps; step++) {
    const tread = y - stepHeight * (step + 1);
    const near = direction * (90 + run * step);
    const far = direction * (90 + run * (step + 1));
    const ceiling = tread + DUCT_HEIGHT;
    b.box(near, tread - 10, -194, far, tread, -150, DUCT, METAL_DUCT);
    b.box(near, ceiling, -194, far, ceiling + 3, -150, DUCT, DUCT_ROOF);
    if (step > 0) {
      b.box(near, ceiling + 3, -194, near + direction * 2, ceiling + 17, -150, DUCT, METAL_DUCT);
    }
    for (const z of [-197, -150]) b.box(near, tread - 10, z, far, ceiling + 3, z + 3, DUCT, METAL_DUCT);
    if (ceiling + 3 <= y && ceiling + 3 > y - 60) {
      b.box(near, ceiling + 3, -197, far, y, -147, FLOOR, { mat: 'concrete' });
    }
  }
  for (const z of [-200, -150]) b.box(direction * 86, y, z, direction * 91, y + 66, z + 6, DUCT_FRAME, { mat: 'metal' });
  b.box(direction * 86, y + 62, -200, direction * 91, y + 68, -144, WARNING, { mat: 'metal' });
}

function firstFloor(b: BaseGeometry): void {
  const y = UNDERGROUND_FLOORS[0];
  const top = y + WALL_HEIGHT;
  for (const [x1, z1, x2, z2] of [
    // The side room opens to the hall by the same two doorways as the levels below. The preview walled it in, with the
    // red card inside.
    [250, -346, 266, -215], [250, -130, 266, 130], [250, 215, 266, 234], [266, 218, 772, 234], [250, 346, 500, 362], [544, 346, 772, 362],
    [-266, 346, 250, 362], [756, 234, 772, 346],
    // Continue the edges of the slab where the preview's solid perimeter stops.
    [-788, 346, -266, 362], [772, -346, 788, 362],
  ]) b.box(x1, y, z1, x2, top, z2, CONCRETE);
  b.box(500, y + DUCT_HEIGHT, 346, 544, top, 362, CONCRETE);
  b.box(110, y, 70, 150, top, 110, '#59614f');
  b.box(-210, y, 196, -70, y + 4, 300, WARNING, { look: true, mat: 'concrete' });
  b.box(-200, y, 200, -80, y + 80, 290, '#5b6b3b', { ghost: true, mat: 'container' });
  b.box(250, -66, 250, 756, -54, 262, '#7f98a3', { look: true, mat: 'metal' });
  b.box(250, -66, 268, 756, -54, 280, '#c8472f', { look: true, mat: 'metal' });
  b.box(-250, -70, -150, 250, -56, -136, '#7f98a3', { look: true, mat: 'metal' });
  for (const [x1, z1, x2, z2] of [[-60, -316, 60, -256], [-40, 270, 60, 320], [596, 236, 646, 270], [330, 296, 390, 345]]) {
    b.box(x1, y, z1, x2, y + 24, z2, '#b98a3e', { mat: 'metal' });
  }
  yardDuct(b);
}

export function addUnderground(b: BaseGeometry): void {
  slabs(b);
  b.box(-24, -200, -24, 24, -150, 24, '#59614f');
  b.mirrored((side) => {
    firstFloor(b);
    addFuelPool(b);
    for (const [index, y] of UNDERGROUND_FLOORS.slice(1).entries()) {
      const tint = index === 0 ? '#c3ccc6' : index === 1 ? CONCRETE : ROCK;
      const top = y + WALL_HEIGHT;
      if (y !== -860) {
        b.box(-788, y, -362, 788, top, -346, tint);
        // The west wall of Ring 1 holds the Sandbox door: `addSandbox` builds that one.
        if (y !== BASE_SANDBOX.room.y || side === 1) b.box(772, y, -346, 788, top, 346, tint);
      }
      for (const [z1, z2] of [[-346, -215], [-130, 130], [215, 346]]) b.box(250, y, z1, 266, top, z2, tint);
      b.box(640, y, 234, 772, top, 240, tint);
      if (y === -420) b.box(-770, y + 150, -344, 770, top, -338, '#7f98a3', { look: true, mat: 'metal' });
    }
    for (const [index, y] of UNDERGROUND_FLOORS.slice(0, -1).entries()) levelDuct(b, y, index === 1 ? -1 : 1);
  });

  const { x: cageX, y: cageY, z: cageZ, height: cageHeight } = BASE_SCENERY.cage;
  // The strips approximate the three intact walls at the cage's authored yaw and leave the broken front open.
  for (const [x, z, width, depth] of [[-11, -92, 200, 28], [-92, 11, 28, 200], [92, -11, 28, 200]]) {
    b.builder.block(cageX + x, cageZ + z, width, depth, cageHeight, 'metal', cageY, { visible: false });
  }

  // Freestanding equipment uses world coordinates shared with the hazard layout and leaves the surrounding routes open.
  for (const at of BASE_HAZARDS.nitrogenTanks) {
    // The S2 tank nearest the lift entrance stops short of the player hull path.
    const nearLiftEntrance = Math.abs(at.at.x) === 826 && Math.abs(at.at.z) === 420;
    const halfWidth = nearLiftEntrance ? 26 : 34;
    b.builder.add(at.at.x - halfWidth, at.at.y, at.at.z - 34, at.at.x + halfWidth, at.at.y + 120, at.at.z + 34, 'metal', { visible: false });
  }
  for (const [x, z] of [[658, -182], [826, 168]] as const) {
    for (const side of [1, -1] as const) {
      const cx = x * side;
      const cz = z * side;
      b.builder.add(cx - 32, -420, cz - 22, cx + 32, -300, cz + 22, 'metal');
    }
  }
}
