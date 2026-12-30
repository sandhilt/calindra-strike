import { BASE_HALF_X, BASE_HALF_Z, DESERT_HALF_X, DESERT_HALF_Z, GATE, scale } from '../../../../shared/src/maps/base/geometry.ts';
import { BOOM_PEDESTAL, FLOODLIGHT_POLES, GUARD_POST } from '../../../../shared/src/maps/base/pieces.ts';

/** Outer face of the perimeter concrete walls (world units; walls are 32 * 1.4 = 44.8 thick). */
export const OUTER_WALL_X = BASE_HALF_X + 44.8;
export const OUTER_WALL_Z = BASE_HALF_Z + 44.8;
/** Perimeter wall top height (world units). */
export const WALL_TOP_Y = 240;

/** The barbed-wire desert fence drawn by `base-dressing.ts` (`EDGE_OUT_UNITS = 20`). */
export const FENCE_HALF_X = DESERT_HALF_X + 20;
export const FENCE_HALF_Z = DESERT_HALF_Z + 20;

/** Outer edge of the low dune mesh (just inside `SAND_HALF_UNITS = 4400` from `base-dressing.ts`). */
export const DUNE_OUTER_HALF = 4380;
/** Dune base elevation: 1.05 units above `dressing-sand` (`y = -0.5`) so the two never z-fight. */
export const DUNE_BASE_Y = 0.55;
/** Inner mountain ring radius in `world.ts` `horizon()`. Keep props and the patrol jeep inside it. */
export const MOUNTAIN_RING_RADIUS = 4300;

/** Flat painted asphalt strip elevation (1 to 2 units above sand, 1.05 units above `DUNE_BASE_Y`). */
export const ROAD_TOP_Y = 1.6;
export const ROAD_BOTTOM_Y = 0.6;
export const ROAD_HALF_WIDTH = 170;
export const ROAD_END_X = 4120;

/** Patrol jeep stadium loop running along the outside of the east desert fence, clear of the mountains. */
export const PATROL_TRACK = {
  innerX: 3400,
  outerX: 3610,
  halfStraightZ: 2000,
  turnRadius: 105,
  speedUnitsPerSecond: 110,
  /** Start approaching the east gate road at t = 0 so still frames looking out the gate show the jeep. */
  startS: 2960,
} as const;

/** A cooling tower's whole foot, and where the four stand: north and south of the desert, clear of the patrol and the gate roads. */
export const COOLING_TOWER_RADIUS = scale(306);
const TOWER_OUTSIDE_Z = DESERT_HALF_Z + COOLING_TOWER_RADIUS + 40;
export const COOLING_TOWERS: readonly (readonly [x: number, z: number])[] = [
  [1400, -TOWER_OUTSIDE_Z], [-420, -TOWER_OUTSIDE_Z], [-1400, TOWER_OUTSIDE_Z], [420, TOWER_OUTSIDE_Z],
];
/** Distance from `(x, z)` to the edge of the nearest cooling tower's foot (`<= 0` inside). */
export function distanceToCoolingTower(x: number, z: number): number {
  return Math.min(...COOLING_TOWERS.map(([cx, cz]) => Math.hypot(x - cx, z - cz) - COOLING_TOWER_RADIUS));
}

/** Watchtower dimensions and searchlight sweep parameters (world units). */
export const WATCHTOWER_WALL_CAP_TOP_Y = 260;
export const WATCHTOWER_DECK_Y = 374;
export const WATCHTOWER_DECK_THICKNESS = 8;
export const WATCHTOWER_HEAD_Y = 418;
export const SEARCHLIGHT_SPREAD_TAN = 0.115;
export const SEARCHLIGHT_MAX_STRETCH = 2.2;
const SEARCHLIGHT_ROOM_MARGIN = 4;

export interface RectXZ {
  readonly minX: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxZ: number;
}

export interface DesertPropPlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  readonly yaw: number;
}

export interface CactusArmPlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
}

export interface DesertScatter {
  readonly rocks: readonly DesertPropPlacement[];
  readonly cactusTrunks: readonly DesertPropPlacement[];
  readonly cactusArms: readonly CactusArmPlacement[];
  readonly bushes: readonly DesertPropPlacement[];
}

export interface GateSignSpec {
  readonly kind: 'radiation' | 'restricted';
  readonly title: string;
  readonly subtitle: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly width: number;
}

export interface GateBox {
  readonly minX: number;
  readonly minY: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly maxZ: number;
}

export interface GateCheckpointSpec {
  readonly side: 1 | -1;
  readonly road: RectXZ;
  readonly guardPost: GateBox;
  readonly guardRoof: GateBox;
  readonly guardWindows: readonly { readonly x: number; readonly y: number; readonly z: number; readonly w: number; readonly h: number; readonly d: number }[];
  readonly barrierPedestal: GateBox;
  readonly barrierPivot: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number; readonly liftRad: number };
  readonly floodlights: readonly { readonly x: number; readonly z: number; readonly poleMinX: number; readonly poleMaxX: number; readonly poleMinZ: number; readonly poleMaxZ: number; readonly side: 1 | -1 }[];
  readonly signs: readonly GateSignSpec[];
}

export interface WatchtowerSpec {
  readonly sx: 1 | -1;
  readonly sz: 1 | -1;
  readonly cx: number;
  readonly cz: number;
  readonly headX: number;
  readonly headY: number;
  readonly headZ: number;
  readonly sweepCenterX: number;
  readonly sweepCenterZ: number;
  readonly sweepAmpX: number;
  readonly sweepAmpZ: number;
  readonly phase: number;
}

export interface PatrolPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Heading around Y (radians); nose faces +X at yaw = 0, matching `VehiclesView`. */
  readonly yaw: number;
}

export interface SearchlightPose {
  readonly targetX: number;
  readonly targetZ: number;
  readonly distance: number;
  readonly minorRadius: number;
  readonly majorRadius: number;
  readonly discYaw: number;
  readonly visible: boolean;
}

const PI = Math.PI;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (v: number): number => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

function hash2(ix: number, iz: number): number {
  const q = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
  return q - Math.floor(q);
}

function valueNoise(x: number, z: number): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const fx = smoothstep(x - i);
  const fz = smoothstep(z - j);
  const a = hash2(i, j) * (1 - fx) + hash2(i + 1, j) * fx;
  const b = hash2(i, j + 1) * (1 - fx) + hash2(i + 1, j + 1) * fx;
  return a * (1 - fz) + b * fz;
}

/** Distance from `(x, z)` to the east patrol track centerline. */
export function distanceToPatrolTrack(x: number, z: number): number {
  const midX = (PATROL_TRACK.innerX + PATROL_TRACK.outerX) / 2;
  const halfZ = PATROL_TRACK.halfStraightZ;
  if (z >= -halfZ && z <= halfZ) {
    return Math.min(Math.abs(x - PATROL_TRACK.innerX), Math.abs(x - PATROL_TRACK.outerX));
  }
  const capZ = z > 0 ? halfZ : -halfZ;
  return Math.abs(Math.hypot(x - midX, z - capZ) - PATROL_TRACK.turnRadius);
}

/** Distance outside the desert barbed-wire fence rectangle (`<= 0` inside). */
export function distanceOutsideFence(x: number, z: number): number {
  return Math.max(Math.abs(x) - FENCE_HALF_X, Math.abs(z) - FENCE_HALF_Z);
}

/** Distance from `(x, z)` to the nearest gate road centerline on its own side of the base. */
export function distanceToGateRoad(x: number, z: number): number {
  if (Math.abs(x) <= OUTER_WALL_X - 60) return Infinity;
  const roadZ = x >= 0 ? GATE.z : -GATE.z;
  return Math.abs(z - roadZ);
}

/**
 * Low rolling dunes strictly beyond the desert barbed-wire fence. Flat at the fence edge, across both gate roads,
 * and along the east patrol jeep track so nothing floats or sinks.
 */
export function duneHeight(x: number, z: number): number {
  const d = distanceOutsideFence(x, z);
  if (d <= 0) return DUNE_BASE_Y;
  const roadDist = distanceToGateRoad(x, z);
  const roadMask = smoothstep((roadDist - (ROAD_HALF_WIDTH + 60)) / 180);
  const trackMask = smoothstep((distanceToPatrolTrack(x, z) - 95) / 135);
  const towerMask = smoothstep((distanceToCoolingTower(x, z) - 30) / 160);
  const ramp = smoothstep(d / 480);
  const wave = 18 + 56 * valueNoise(x / 520 + 7, z / 420 + 3) + 22 * valueNoise(x / 190, z / 170);
  return DUNE_BASE_Y + ramp * wave * roadMask * trackMask * towerMask;
}

/** Deterministic rocks, saguaro cacti and scrub bushes placed beyond the desert fence and inside the mountains. */
export function buildDesertScatter(): DesertScatter {
  const rocks: DesertPropPlacement[] = [];
  const cactusTrunks: DesertPropPlacement[] = [];
  const cactusArms: CactusArmPlacement[] = [];
  const bushes: DesertPropPlacement[] = [];
  const maxScatterRadius = MOUNTAIN_RING_RADIUS - 120;

  let placed = 0;
  for (let i = 0; placed < 220 && i < 5000; i++) {
    const x = (hash2(i, 1) - 0.5) * 8440;
    const z = (hash2(i, 2) - 0.5) * 8440;
    if (distanceOutsideFence(x, z) < 65) continue;
    if (Math.hypot(x, z) > maxScatterRadius) continue;
    if (distanceToGateRoad(x, z) < ROAD_HALF_WIDTH + 120) continue;
    if (distanceToPatrolTrack(x, z) < 115) continue;
    if (distanceToCoolingTower(x, z) < 60) continue;

    placed++;
    const y = duneHeight(x, z);
    const kind = hash2(i, 3);
    const q = hash2(i, 4);
    if (kind < 0.44) {
      const w = 14 + q * q * 64;
      rocks.push({ x, y: y + w * 0.2, z, sx: w, sy: w * 0.68, sz: w * 0.85, yaw: q * Math.PI * 3 });
    } else if (kind < 0.74) {
      const h = 68 + q * 88;
      cactusTrunks.push({ x, y: y + h * 0.5 - 2, z, sx: 1, sy: h, sz: 1, yaw: 0 });
      const armSides: readonly (1 | -1)[] = q > 0.35 ? [-1, 1] : [1];
      for (const side of armSides) {
        const armLen = h * (0.28 + q * 0.12);
        const armY = y + h * (0.42 + side * 0.07);
        cactusArms.push(
          { x: x + side * 13, y: armY, z, sx: 15, sy: 8, sz: 8 },
          { x: x + side * 21, y: armY + armLen * 0.5, z, sx: 8.5, sy: armLen, sz: 8.5 },
        );
      }
    } else {
      const r = 15 + q * 18;
      bushes.push({ x, y: y + 5, z, sx: r, sy: 8 + q * 9, sz: r, yaw: q * Math.PI * 2 });
    }
  }

  return { rocks, cactusTrunks, cactusArms, bushes };
}

function mirrorBox(box: GateBox, side: 1 | -1): GateBox {
  if (side === 1) return box;
  return {
    minX: -box.maxX,
    minY: box.minY,
    minZ: -box.maxZ,
    maxX: -box.minX,
    maxY: box.maxY,
    maxZ: -box.minZ,
  };
}

function makeGateCheckpoint(side: 1 | -1): GateCheckpointSpec {
  const s = side;
  const roadMinX = BASE_HALF_X + 1.8;
  const roadMaxX = ROAD_END_X;
  const road: RectXZ = s === 1
    ? { minX: roadMinX, minZ: GATE.z - ROAD_HALF_WIDTH, maxX: roadMaxX, maxZ: GATE.z + ROAD_HALF_WIDTH }
    : { minX: -roadMaxX, minZ: -GATE.z - ROAD_HALF_WIDTH, maxX: -roadMinX, maxZ: -GATE.z + ROAD_HALF_WIDTH };

  // Flush against the outer wall face (2 units clear) and south of the gate pillar (`z = 1335.6`).
  const guardPost = mirrorBox({ ...GUARD_POST, minY: 0, maxY: GUARD_POST.wallHeight }, s);
  const guardRoof = mirrorBox({ minX: 2465, minY: GUARD_POST.wallHeight, minZ: 1337, maxX: 2593, maxY: GUARD_POST.height, maxZ: 1466 }, s);

  const guardWindows = [
    { x: s * 2526, y: 88, z: s * 1339, w: 88, h: 44, d: 0.8 },
    { x: s * 2587, y: 88, z: s * 1400, w: 0.8, h: 44, d: 88 },
  ];

  // Clear of the gate pillar (`maxX = 2483.6`), guard post (`minZ = 1340`), and road edge (`maxZ = 1290`).
  const barrierPedestal = mirrorBox({ ...BOOM_PEDESTAL, minY: 0, maxY: BOOM_PEDESTAL.height }, s);
  const barrierPivot = { x: s * 2516, y: 46, z: s * 1316, yaw: s === 1 ? 0 : PI, liftRad: 1.05 };

  // Poles stand 3.5 units proud of the outer wall, clear of the gate pillars (`904..938`, `1302..1336`) and guard post.
  const floodlights = FLOODLIGHT_POLES.zs.map((lz) => ({
    x: s * FLOODLIGHT_POLES.x,
    z: s * lz,
    poleMinX: s === 1 ? 2467.5 : -2476.5,
    poleMaxX: s === 1 ? 2476.5 : -2467.5,
    poleMinZ: s === 1 ? lz - 4.5 : -(lz + 4.5),
    poleMaxZ: s === 1 ? lz + 4.5 : -(lz - 4.5),
    side: s,
  }));

  const yaw = s === 1 ? PI / 2 : -PI / 2;
  const signs: readonly GateSignSpec[] = [
    {
      kind: 'radiation',
      title: 'PERIGO',
      subtitle: 'Base nuclear Calindra',
      x: s * 2467,
      y: 150,
      z: s * 745,
      yaw,
      width: 170,
    },
    {
      kind: 'restricted',
      title: 'ÁREA RESTRITA',
      subtitle: 'Não ultrapasse o portão',
      x: s * 2467,
      y: 150,
      z: s * 1765,
      yaw,
      width: 170,
    },
  ];

  return { side: s, road, guardPost, guardRoof, guardWindows, barrierPedestal, barrierPivot, floodlights, signs };
}

export const GATE_CHECKPOINTS: readonly [GateCheckpointSpec, GateCheckpointSpec] = [
  makeGateCheckpoint(1),
  makeGateCheckpoint(-1),
];

/**
 * Total lap length of the patrol jeep stadium loop outside the east fence:
 * two straightaways (`2 * halfStraightZ` each) plus two semicircles (`PI * turnRadius` each).
 */
export const PATROL_LAP_UNITS =
  PATROL_TRACK.halfStraightZ * 4 + 2 * PI * PATROL_TRACK.turnRadius;

/** Pure function of time returning the patrol jeep's ground pose along the east outer fence track. */
export function patrolJeepPose(seconds: number): PatrolPose {
  const straight = PATROL_TRACK.halfStraightZ * 2;
  const arc = PI * PATROL_TRACK.turnRadius;
  const midX = (PATROL_TRACK.innerX + PATROL_TRACK.outerX) / 2;
  const r = PATROL_TRACK.turnRadius;
  const halfZ = PATROL_TRACK.halfStraightZ;

  let s = (PATROL_TRACK.startS + seconds * PATROL_TRACK.speedUnitsPerSecond) % PATROL_LAP_UNITS;
  if (s < 0) s += PATROL_LAP_UNITS;

  let x = 0;
  let z = 0;
  let vx = 0;
  let vz = 0;

  if (s < straight) {
    // Inner straightaway southbound (+z) facing the fence on the right.
    x = PATROL_TRACK.innerX;
    z = -halfZ + s;
    vx = 0;
    vz = 1;
  } else if (s < straight + arc) {
    // South semicircular U-turn from innerX (+z) around to outerX (-z).
    const theta = (s - straight) / r;
    x = midX - r * Math.cos(theta);
    z = halfZ + r * Math.sin(theta);
    vx = Math.sin(theta);
    vz = Math.cos(theta);
  } else if (s < straight * 2 + arc) {
    // Outer straightaway northbound (-z).
    const u = s - (straight + arc);
    x = PATROL_TRACK.outerX;
    z = halfZ - u;
    vx = 0;
    vz = -1;
  } else {
    // North semicircular U-turn from outerX (-z) back to innerX (+z).
    const theta = (s - (straight * 2 + arc)) / r;
    x = midX + r * Math.cos(theta);
    z = -halfZ - r * Math.sin(theta);
    vx = -Math.sin(theta);
    vz = -Math.cos(theta);
  }

  // Smoothly climb from `DUNE_BASE_Y` (0.55) onto the gate road asphalt (`ROAD_TOP_Y` 1.6).
  const roadBlend = 1 - smoothstep((Math.abs(z - GATE.z) - (ROAD_HALF_WIDTH - 15)) / 55);
  const y = DUNE_BASE_Y + (ROAD_TOP_Y - DUNE_BASE_Y) * roadBlend;
  const yaw = Math.atan2(-vz, vx);
  return { x, y, z, yaw };
}

/**
 * Every above-ground closed room, stand-up duct and lift canopy footprint in world units (multiplied by 1.4 from
 * `bunker.ts`, `rooms.ts`, `shell.ts`). Searchlight discs clamp strictly outside these rects so beams never enter rooms.
 */
export const CLOSED_ROOM_RECTS: readonly RectXZ[] = [
  // Bunker
  { minX: -436.8, minZ: -369.6, maxX: 436.8, maxZ: 369.6 },
  // Machine house (Reator / Laboratório)
  { minX: 1142.4, minZ: -470.4, maxX: 1680, maxZ: 470.4 },
  { minX: -1680, minZ: -470.4, maxX: -1142.4, maxZ: 470.4 },
  // Barracks (Alojamento oeste / leste)
  { minX: -1814.4, minZ: -1411.2, maxX: -1142.4, maxZ: -873.6 },
  { minX: 1142.4, minZ: 873.6, maxX: 1814.4, maxZ: 1411.2 },
  // Ward (Enfermaria / Necrotério)
  { minX: -420, minZ: -1848, maxX: 420, maxZ: -1545.6 },
  { minX: -420, minZ: 1545.6, maxX: 420, maxZ: 1848 },
  // Stores (Armazém / Arsenal)
  { minX: 1993.6, minZ: -504, maxX: 2374.4, maxZ: 504 },
  { minX: -2374.4, minZ: -504, maxX: -1993.6, maxZ: 504 },
  // Lift canopies
  { minX: 893.2, minZ: 319.2, maxX: 1066.8, maxZ: 492.8 },
  { minX: -1066.8, minZ: -492.8, maxX: -893.2, maxZ: -319.2 },
  // Stand-up ducts (east/west + side branches + north/south galleries)
  { minX: 436.8, minZ: -78.4, maxX: 1142.4, maxZ: 78.4 },
  { minX: -1142.4, minZ: -78.4, maxX: -436.8, maxZ: 78.4 },
  { minX: 694.4, minZ: -604.8, maxX: 851.2, maxZ: -78.4 },
  { minX: -851.2, minZ: 78.4, maxX: -694.4, maxZ: 604.8 },
  { minX: -940.8, minZ: -1489.6, maxX: 940.8, maxZ: -1332.8 },
  { minX: -940.8, minZ: 1332.8, maxX: 940.8, maxZ: 1489.6 },
];

const cornerTower = (
  sx: 1 | -1,
  sz: 1 | -1,
  sweepCenterX: number,
  sweepCenterZ: number,
  sweepAmpX: number,
  sweepAmpZ: number,
  phase: number,
): WatchtowerSpec => {
  const cx = sx * (BASE_HALF_X + 22.4);
  const cz = sz * (BASE_HALF_Z + 22.4);
  return {
    sx,
    sz,
    cx,
    cz,
    headX: cx - sx * 66,
    headY: WATCHTOWER_HEAD_Y,
    headZ: cz - sz * 66,
    sweepCenterX,
    sweepCenterZ,
    sweepAmpX,
    sweepAmpZ,
    phase,
  };
};

/** Four watchtowers perched on the four perimeter wall corners, outside the walkable yard. */
export const WATCHTOWERS: readonly WatchtowerSpec[] = [
  cornerTower(1, -1, 1960, -1220, 300, 420, 0),
  cornerTower(-1, -1, -2120, -1180, 150, 380, 2.1),
  cornerTower(-1, 1, -1960, 1220, 300, 420, Math.PI),
  cornerTower(1, 1, 2120, 1180, 150, 380, Math.PI + 2.1),
];

function distancePointToRect(x: number, z: number, r: RectXZ): number {
  const dx = Math.max(r.minX - x, 0, x - r.maxX);
  const dz = Math.max(r.minZ - z, 0, z - r.maxZ);
  return Math.hypot(dx, dz);
}

function projectOutsideRect(x: number, z: number, r: RectXZ): [number, number] {
  const dLeft = x - r.minX;
  const dRight = r.maxX - x;
  const dTop = z - r.minZ;
  const dBot = r.maxZ - z;
  const min = Math.min(dLeft, dRight, dTop, dBot);
  if (min === dLeft) return [r.minX - SEARCHLIGHT_ROOM_MARGIN, z];
  if (min === dRight) return [r.maxX + SEARCHLIGHT_ROOM_MARGIN, z];
  if (min === dTop) return [x, r.minZ - SEARCHLIGHT_ROOM_MARGIN];
  return [x, r.maxZ + SEARCHLIGHT_ROOM_MARGIN];
}

/**
 * Clamps a candidate ground searchlight target and disc radii so the disc stays inside the open yard/desert
 * and strictly outside every closed room rectangle.
 */
export function clampSearchlightDisc(
  tower: WatchtowerSpec,
  rawX: number,
  rawZ: number,
  rooms: readonly RectXZ[] = CLOSED_ROOM_RECTS,
): SearchlightPose {
  let x = Math.max(-DESERT_HALF_X, Math.min(DESERT_HALF_X, rawX));
  let z = Math.max(-DESERT_HALF_Z, Math.min(DESERT_HALF_Z, rawZ));

  for (const room of rooms) {
    if (x > room.minX && x < room.maxX && z > room.minZ && z < room.maxZ) {
      [x, z] = projectOutsideRect(x, z, room);
    }
  }

  let clearance = Infinity;
  for (const room of rooms) {
    clearance = Math.min(clearance, distancePointToRect(x, z, room));
  }
  const wallClearance = Math.min(
    Math.abs(BASE_HALF_X - Math.abs(x)),
    Math.abs(BASE_HALF_Z - Math.abs(z)),
  );
  const inYard = Math.abs(x) < BASE_HALF_X && Math.abs(z) < BASE_HALF_Z;
  if (inYard) clearance = Math.min(clearance, wallClearance);

  const dx = x - tower.headX;
  const dz = z - tower.headZ;
  const distance = Math.hypot(dx, tower.headY, dz);
  const rawMinor = distance * SEARCHLIGHT_SPREAD_TAN;
  const stretch = Math.min(SEARCHLIGHT_MAX_STRETCH, distance / tower.headY);
  const rawMajor = rawMinor * stretch;
  const allowed = Math.max(0, clearance - SEARCHLIGHT_ROOM_MARGIN);
  const shrink = rawMajor > allowed && rawMajor > 0 ? allowed / rawMajor : 1;
  const majorRadius = rawMajor * shrink;
  const minorRadius = rawMinor * shrink;

  return {
    targetX: x,
    targetZ: z,
    distance,
    minorRadius,
    majorRadius,
    discYaw: Math.atan2(dx, dz),
    visible: majorRadius >= 4,
  };
}

/** Pure function of time returning a watchtower searchlight's clamped ground pose. */
export function searchlightPoseAt(tower: WatchtowerSpec, seconds: number): SearchlightPose {
  const rawX = tower.sweepCenterX + Math.sin(seconds * 0.33 + tower.phase) * tower.sweepAmpX;
  const rawZ = tower.sweepCenterZ + Math.sin(seconds * 0.47 + tower.phase * 2) * tower.sweepAmpZ;
  return clampSearchlightDisc(tower, rawX, rawZ);
}
