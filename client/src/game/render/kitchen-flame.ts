/**
 * Where a flame's tongues stand and how far the outer cone of each can reach. Pure: no three import. `props.ts` draws the
 * sites as one instanced mesh, and `client/test/kitchen-flame.test.ts` checks every flame of every map against the cookware
 * that stands over it, so a tongue never passes through a pan, pot, grate or skewer.
 *
 * A plain flame is one cone. A ring flame (`ring: true`) stands under a pan or a pot: its tongues are placed round the
 * outside of the cookware's footprint, so they lick out from below and around the rim instead of passing through it.
 */
import type { MapProp } from '@calindra-strike/shared';

export type Flame = Extract<MapProp, { kind: 'flame' }>;

export interface FlameSite {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly burner: boolean;
}

/** The flicker range of `flamePose` (prop-motion.ts): height 1 plus or minus 0.25, width 1 plus or minus 0.18, sway 0.17 radians. */
export const FLAME_HEIGHT_RANGE: readonly [number, number] = [0.75, 1.25];
export const FLAME_WIDTH_RANGE: readonly [number, number] = [0.82, 1.18];
export const FLAME_SWAY_RADIANS = 0.17;
/** Half the footprint of a pan or a pot, the cookware a ring flame licks around (units). */
export const FLAME_RING_HALF_UNITS = 8;
/**
 * Each tongue's height as a share of the ring's size, by its place round the square: 0 is the +x side, the index goes round
 * counter-clockwise (tuning values). The two tongues on the z sides are short, since a pan's handle stands on one of them.
 */
const RING_SHARES: readonly number[] = [1, 0.7, 0.35, 0.6, 0.95, 0.65, 0.35, 0.75];
/** Which tongues a ring has: all of them, or only the two at the ends (0 and 4), where a grill's skewers stand behind the pan. */
const RING_PLACES: Record<'all' | 'sides', readonly number[]> = { all: [0, 1, 2, 3, 4, 5, 6, 7], sides: [0, 4] };
/** Base radius of a tongue as a share of its size, the widest its cone spreads from its foot (half of 1.18 times its size). */
const TONGUE_RADIUS_SHARE = 0.59;
/** Air kept between a tongue's widest spread and the cookware's edge (units). */
const RING_CLEARANCE_UNITS = 0.25;

/** The places a flame's cones stand, one per tongue for a ring and one for a plain flame. */
export function flameSites(flame: Flame): readonly FlameSite[] {
  const burner = flame.burner === true;
  if (!flame.ring) return [{ x: flame.x, y: flame.y, z: flame.z, size: flame.size, burner }];
  return RING_PLACES[flame.ring ?? 'all'].map((k) => {
    const share = RING_SHARES[k];
    const angle = (k / RING_SHARES.length) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const size = flame.size * share;
    // Out to the square that surrounds the footprint, at the distance a tongue of this size needs to stand clear of it.
    const reach = ringReach(size);
    const scale = reach / Math.max(Math.abs(dx), Math.abs(dz));
    return { x: flame.x + dx * scale, y: flame.y, z: flame.z + dz * scale, size, burner };
  });
}

function ringReach(size: number): number {
  return FLAME_RING_HALF_UNITS + TONGUE_RADIUS_SHARE * size + RING_CLEARANCE_UNITS;
}

export interface FlamePose {
  readonly height: number;
  readonly width: number;
  readonly sway: number;
}

const POSE_STEPS = { height: 9, width: 5, sway: 9 } as const;

function steps(range: readonly [number, number], count: number): number[] {
  return Array.from({ length: count }, (_, i) => range[0] + ((range[1] - range[0]) * i) / (count - 1));
}

/** A grid over the flicker range that includes both ends of every factor, so the swept reach is covered. */
export function flamePoses(): FlamePose[] {
  const poses: FlamePose[] = [];
  for (const height of steps(FLAME_HEIGHT_RANGE, POSE_STEPS.height)) {
    for (const width of steps(FLAME_WIDTH_RANGE, POSE_STEPS.width)) {
      for (const sway of steps([-FLAME_SWAY_RADIANS, FLAME_SWAY_RADIANS], POSE_STEPS.sway)) poses.push({ height, width, sway });
    }
  }
  return poses;
}

export type Vec3 = readonly [number, number, number];

/** The outer cone of props.ts (five sides, open at the foot): its foot ring and its tip, in world units. */
export interface FlameCone {
  readonly foot: readonly Vec3[];
  readonly tip: Vec3;
}

/**
 * The cone of a site at a pose, placed the way `createFlames` places its instance: scaled by (width, height, width), turned
 * about z by the sway, then moved to the site.
 */
export function flameCone(site: FlameSite, pose: FlamePose): FlameCone {
  const radius = 0.5 * pose.width * site.size;
  const turn = (x: number, y: number): [number, number] => [
    x * Math.cos(pose.sway) - y * Math.sin(pose.sway),
    x * Math.sin(pose.sway) + y * Math.cos(pose.sway),
  ];
  const foot: Vec3[] = [];
  for (let k = 0; k < 5; k++) {
    const theta = (k / 5) * Math.PI * 2;
    const [rx, ry] = turn(radius * Math.sin(theta), 0);
    foot.push([site.x + rx, site.y + ry, site.z + radius * Math.cos(theta)]);
  }
  const [tx, ty] = turn(0, site.size * pose.height);
  return { foot, tip: [site.x + tx, site.y + ty, site.z] };
}

export interface BoxCorners {
  readonly min: Vec3;
  readonly max: Vec3;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const AXES: readonly Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/**
 * Whether a flame cone touches an axis-aligned box (separating axis test on a convex pyramid: the box's three axes, the
 * pyramid's face normals and each box axis crossed with each of its edges).
 */
export function coneTouchesBox(cone: FlameCone, box: BoxCorners): boolean {
  const verts = [...cone.foot, cone.tip];
  const edges: Vec3[] = [];
  for (let k = 0; k < 5; k++) {
    edges.push(sub(cone.foot[(k + 1) % 5], cone.foot[k]));
    edges.push(sub(cone.tip, cone.foot[k]));
  }
  const faces: [Vec3, Vec3, Vec3][] = [
    [cone.foot[0], cone.foot[1], cone.foot[2]],
    [cone.tip, cone.foot[0], cone.foot[1]],
    [cone.tip, cone.foot[1], cone.foot[2]],
    [cone.tip, cone.foot[2], cone.foot[3]],
    [cone.tip, cone.foot[3], cone.foot[4]],
    [cone.tip, cone.foot[4], cone.foot[0]],
  ];
  const axes: Vec3[] = [...AXES];
  for (const edge of edges) for (const axis of AXES) axes.push(cross(axis, edge));
  for (const [a, b, c] of faces) axes.push(cross(sub(b, a), sub(c, a)));
  for (const axis of axes) {
    if (dot(axis, axis) < 1e-12) continue;
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of verts) {
      const d = dot(v, axis);
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    let blo = Infinity;
    let bhi = -Infinity;
    for (let corner = 0; corner < 8; corner++) {
      const v: Vec3 = [
        corner & 1 ? box.max[0] : box.min[0],
        corner & 2 ? box.max[1] : box.min[1],
        corner & 4 ? box.max[2] : box.min[2],
      ];
      const d = dot(v, axis);
      if (d < blo) blo = d;
      if (d > bhi) bhi = d;
    }
    if (hi < blo || bhi < lo) return false;
  }
  return true;
}
