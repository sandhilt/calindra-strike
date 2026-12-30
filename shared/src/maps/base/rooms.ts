import { hazardStripes } from './bunker.ts';
import { BLACK, CONCRETE, DARK_CONCRETE, WHITE, YELLOW, type BaseGeometry } from './geometry.ts';

const WARD_WALL = '#c3ccc6';

/** Open-floor barracks furniture footprints, shared by collision and its detailed client models. */
export interface BarracksOpenFurniture {
  readonly kind: 'cardTable' | 'footlocker' | 'bunkSouth';
  readonly x: number;
  readonly z: number;
  readonly halfX: number;
  readonly halfZ: number;
  readonly minY: number;
  readonly maxY: number;
}

export const BARRACKS_OPEN_FURNITURE: readonly BarracksOpenFurniture[] = [
  { kind: 'cardTable', x: -1335, z: -965, halfX: 22, halfZ: 22, minY: 0, maxY: 28 },
  { kind: 'footlocker', x: -1691, z: -1240, halfX: 18, halfZ: 10, minY: 0, maxY: 15 },
  { kind: 'footlocker', x: -1565, z: -1240, halfX: 18, halfZ: 11, minY: 0, maxY: 15 },
  { kind: 'footlocker', x: -1752, z: -1012, halfX: 18, halfZ: 10, minY: 0, maxY: 15 },
  ...([-1752, -1652] as const).flatMap((x): BarracksOpenFurniture[] => [
    { kind: 'bunkSouth', x, z: -944, halfX: 32, halfZ: 45, minY: 22, maxY: 30 },
    { kind: 'bunkSouth', x, z: -944, halfX: 32, halfZ: 45, minY: 68, maxY: 76 },
  ]),
];

function machineHouse(b: BaseGeometry, side: 1 | -1): void {
  for (const [z1, z2] of [[-336, -320], [320, 336]]) {
    b.box(816, 0, z1, 960, 176, z2, CONCRETE);
    b.box(1056, 0, z1, 1200, 176, z2, CONCRETE);
    b.box(960, 112, z1, 1056, 176, z2, CONCRETE);
  }
  hazardStripes(b, 960, -339, 1056, -339, 114);
  hazardStripes(b, 960, 336, 1056, 336, 114);

  for (const [x, lintel, vent] of [[816, 96, 150], [1184, 112, 110]]) {
    b.box(x, 0, -320, x + 16, 176, -48, CONCRETE);
    b.box(x, 0, 48, x + 16, 176, vent, CONCRETE);
    b.box(x, 0, vent + 44, x + 16, 176, 320, CONCRETE);
    b.box(x, 40, vent, x + 16, 176, vent + 44, CONCRETE);
    b.box(x, lintel, -48, x + 16, 176, 48, CONCRETE);
  }
  b.box(816, 176, -336, 1200, 192, 336, DARK_CONCRETE, { roof: true });
  b.box(936, 0, -84, 1080, 150, 84, CONCRETE, { ghost: true, mat: 'metal' });
  b.box(924, 0, -96, 1092, 14, 96, YELLOW, { look: true });
  b.box(932, 14, -88, 1084, 20, 88, BLACK, { look: true });
  b.box(974, 65, -60, 1042, 106, -59, side > 0 ? '#38c8ff' : '#58ff62', { look: true, mat: 'glow', ghost: true });
  b.box(1146.3, 0, 201.4, 1177.7, 50, 258.6, '#39443f', { mat: 'metal' });

  for (const [x, z] of [[880, -281], [880, 281], [1136, -281]]) {
    b.box(x - 40, 0, z - 19, x + 40, 38, z + 19, WHITE, { ghost: true, mat: 'desk' });
  }
  b.box(860, 192, -280, 950, 226, -200, '#7b8580', { roof: true, mat: 'metal' });
  b.box(1060, 192, 120, 1160, 232, 200, '#7b8580', { roof: true, mat: 'metal' });
  b.box(990, 192, -250, 1010, 330, -230, DARK_CONCRETE, { roof: true });
}

function barracks(b: BaseGeometry): void {
  b.box(-1296, 0, -1008, -900, 144, -992, CONCRETE);
  b.box(-856, 0, -1008, -816, 144, -992, CONCRETE);
  b.box(-900, 40, -1008, -856, 144, -992, CONCRETE);
  b.box(-1296, 0, -992, -1280, 144, -624, CONCRETE);
  b.box(-1280, 0, -640, -1104, 144, -624, CONCRETE);
  b.box(-1008, 0, -640, -816, 144, -624, CONCRETE);
  b.box(-1104, 112, -640, -1008, 144, -624, CONCRETE);
  b.box(-832, 0, -992, -816, 144, -864, CONCRETE);
  b.box(-832, 0, -768, -816, 144, -640, CONCRETE);
  b.box(-832, 112, -864, -816, 144, -768, CONCRETE);
  b.box(-1296, 144, -1008, -816, 160, -624, DARK_CONCRETE, { roof: true });

  for (const x of [-1240, -1150]) for (const y of [22, 68]) {
    b.box(x, y, -980, x + 64, y + 8, -890, '#6a7a4b', { ghost: true });
  }
  for (const x of [-1072, -1037, -1002]) {
    b.box(x, 0, -990, x + 30, 84, -962, '#4c5a58', { ghost: true, mat: 'metal' });
  }

  // Keep these collision-only: BaseDormView draws the detailed furniture at the same shared footprints.
  for (const item of BARRACKS_OPEN_FURNITURE) {
    b.builder.add(item.x - item.halfX, item.minY, item.z - item.halfZ, item.x + item.halfX, item.maxY, item.z + item.halfZ, 'metal');
  }
}

function ward(b: BaseGeometry, side: 1 | -1): void {
  b.box(-300, 0, -1320, 300, 144, -1304, WARD_WALL);
  b.box(-300, 0, -1120, 150, 144, -1104, WARD_WALL);
  b.box(194, 0, -1120, 300, 144, -1104, WARD_WALL);
  b.box(150, 40, -1120, 194, 144, -1104, WARD_WALL);
  b.box(-300, 0, -1304, -284, 144, -1290, WARD_WALL);
  b.box(-300, 40, -1290, -284, 144, -1246, WARD_WALL);
  b.box(-300, 0, -1246, -284, 144, -1216, WARD_WALL);
  b.box(-300, 112, -1216, -284, 144, -1136, WARD_WALL);
  b.box(-300, 0, -1136, -284, 144, -1120, WARD_WALL);
  b.box(284, 0, -1304, 300, 144, -1216, WARD_WALL);
  b.box(284, 112, -1216, 300, 144, -1136, WARD_WALL);
  b.box(284, 0, -1136, 300, 144, -1120, WARD_WALL);
  b.box(-300, 144, -1320, 300, 158, -1104, DARK_CONCRETE, { roof: true });
  hazardStripes(b, -303, -1216, -303, -1136, 114);
  hazardStripes(b, 300, -1216, 300, -1136, 114);

  for (const x of [-190, -90, 10, 110]) {
    b.box(x, 0, -1300, x + 40, side > 0 ? 26 : 34, -1222, side > 0 ? '#dfe5e0' : '#8d9a9c', { ghost: true, mat: 'desk' });
  }
  b.box(210, 0, -1302, 276, 100, -1270, side > 0 ? '#d5dcd6' : '#6e7c80', { ghost: true, mat: 'metal' });
  b.box(-120, 0, -1140, -20, 36, -1122, '#9fb0a8', { mat: 'desk' });
}

function stores(b: BaseGeometry): void {
  b.box(1424, 0, -360, 1510, 160, -344, CONCRETE);
  b.box(1610, 0, -360, 1696, 160, -344, CONCRETE);
  b.box(1510, 112, -360, 1610, 160, -344, CONCRETE);
  b.box(1424, 0, 344, 1696, 160, 360, CONCRETE);
  b.box(1680, 0, -344, 1696, 160, 344, CONCRETE);
  b.box(1424, 0, -344, 1440, 160, -48, CONCRETE);
  b.box(1424, 0, 48, 1440, 160, 110, CONCRETE);
  b.box(1424, 40, 110, 1440, 160, 154, CONCRETE);
  b.box(1424, 0, 154, 1440, 160, 344, CONCRETE);
  b.box(1424, 112, -48, 1440, 160, 48, CONCRETE);
  b.box(1424, 160, -360, 1696, 176, 360, DARK_CONCRETE, { roof: true });
  hazardStripes(b, 1510, -363, 1610, -363, 114);
  hazardStripes(b, 1421, -48, 1421, 48, 114);

  for (const z of [-250, -140, 60, 220]) {
    b.box(1510, 0, z, 1664, 104, z + 34, '#3a4038', { ghost: true, mat: 'metal' });
    for (const y of [4, 38, 72, 104]) {
      b.box(1510, y, z, 1664, y + 3, z + 34, '#6c7265', { look: true, ghost: true, mat: 'metal' });
    }
  }
}

export function addRooms(b: BaseGeometry): void {
  b.mirrored((side) => {
    machineHouse(b, side);
    barracks(b);
    ward(b, side);
    stores(b);
  });
}
