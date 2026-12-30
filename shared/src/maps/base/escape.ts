import type { CrashBounds } from '../../base/aircraft.ts';
import type { CodeRedPostDef } from '../../base/code-red.ts';
import type { PartSpots } from '../../base/helicopter-supplies.ts';
import type { TurretConsoleDef, TurretDef } from '../../base/turrets.ts';
import type { Vec3 } from '../../math.ts';

/**
 * Escape places of the Base Militar in world units, the units the map's walls use (`scale()` in geometry.ts). The
 * preview wrote horizontal positions in its own units, scaled by K = 1.4; each value here is already converted and
 * its origin is noted beside it. Heights are floor heights, and a turret head sits 42 units above its base.
 */
export interface BaseEscape {
  readonly turrets: readonly TurretDef[];
  readonly consoles: readonly TurretConsoleDef[];
  readonly codeRedPosts: readonly CodeRedPostDef[];
  readonly satellite: Vec3;
  readonly fuelTanks: readonly (Vec3 & { yaw?: number })[];
  readonly helicopterPad: Vec3;
  readonly partSpots: PartSpots;
  readonly civilians: readonly Vec3[];
  /** The two field radios, by the terminal and on the heliport: a press at one talks to the support desk. */
  readonly radios: readonly Vec3[];
  /** Where a falling aircraft may crash inside the base: the walled footprint. */
  readonly crashBounds: CrashBounds;
}

const TURRET_TURN = Math.PI / 2 + 0.26;

export const BASE_ESCAPE: BaseEscape = {
  // Preview: [1104, 96, -816] range 640, half arc 0.56; [250, 176, -236] range 500, half arc 0.72.
  turrets: [
    { id: 'east-1', side: 'east', x: 1545.6, y: 138, z: -1142.4, homeYaw: TURRET_TURN, range: 896, halfArc: 0.56 },
    { id: 'east-2', side: 'east', x: 350, y: 218, z: -330.4, homeYaw: 0, range: 700, halfArc: 0.72 },
    { id: 'west-1', side: 'west', x: -1545.6, y: 138, z: 1142.4, homeYaw: TURRET_TURN - Math.PI, range: 896, halfArc: 0.56 },
    { id: 'west-2', side: 'west', x: -350, y: 218, z: 330.4, homeYaw: Math.PI, range: 700, halfArc: 0.72 },
  ],
  // Preview: (1162, 230) x K, on the floor.
  consoles: [
    { side: 'east', x: 1626.8, y: 0, z: 322 },
    { side: 'west', x: -1626.8, y: 0, z: -322 },
  ],
  // Preview spots before its nudge to a free floor: the bunker one is unscaled, the others are (1290 x K x 0.97, 250 x K x 0.8).
  codeRedPosts: [
    { id: 'bunker', x: -170, y: 0, z: 120 },
    { id: 'reactor', x: 1751.8, y: 0, z: 280 },
    { id: 'lab', x: -1751.8, y: 0, z: -280 },
  ],
  satellite: { x: -540, y: 0, z: 240 },
  fuelTanks: [
    { x: 1500, y: 0, z: -620 },
    { x: -1500, y: 0, z: 620, yaw: Math.PI },
  ],
  helicopterPad: { x: 0, y: 176, z: 0 },
  // The layout lists parts as [x, z, y]; the preview's partDeal reads them that way.
  partSpots: {
    pa: [{ x: 2184, y: 0, z: 20 }],
    bateria: [
      { x: -1480, y: 0, z: -1130 },
      { x: 1480, y: 0, z: 1130 },
      { x: 1032, y: -420, z: 296 },
    ],
    mangueira: [
      { x: -442, y: -200, z: -458 },
      // Layout spot (98, 442) is inside a solid; nearest free standing spot on S1.
      { x: 112, y: -200, z: 446.4 },
      { x: -2200, y: 0, z: -30 },
    ],
    vela: [
      // Layout spot (1066, 769) is inside a solid; nearest free standing spot in the mine.
      { x: 1088, y: -860, z: 734.4 },
      { x: -1088, y: -860, z: -740 },
      { x: -740, y: -640, z: 456 },
    ],
  },
  // Layout `civilians`: four on the ground floor, one on each underground level.
  civilians: [
    { x: 1716.08, y: 0, z: -270.27 },
    { x: -1597.37, y: 0, z: 342.66 },
    { x: 532.6, y: -200, z: -334 },
    { x: 84.6, y: 0, z: -1762 },
    { x: -731.27, y: -420, z: 335.67 },
    { x: -116.17, y: 0, z: 1742.66 },
    { x: 882.28, y: -640, z: 260.29 },
    { x: 715.23, y: -860, z: 341.22 },
  ],
  // Layout `radios`: by the terminal and on the heliport, already in world units (the satellite's layout matches too).
  radios: [
    { x: 190, y: 0, z: -60 },
    { x: 190, y: 176, z: 120 },
  ],
  // Preview: CRASH.x = 1728 x K and CRASH.z = 1344 x K, the same half sizes as the walls.
  crashBounds: { minX: -2419.2, maxX: 2419.2, minZ: -1881.6, maxZ: 1881.6 },
};
