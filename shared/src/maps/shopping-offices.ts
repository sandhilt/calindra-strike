import type { MapBuilder } from './builder.ts';
import { Room } from './room.ts';
import { computer, laptop, SEMSUNGA_TABLE_TOP, SEMSUNGA_TABLE_Z } from './shopping-boutiques.ts';
import { DECK, SLAB } from './shopping-levels.ts';

interface OfficeSpec {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly doors: Readonly<Record<'bay' | 'atrium', { readonly offset: number; readonly width: number }>>;
  readonly furnish: (room: Room, depth: number) => void;
}

const WALL_THICKNESS = 8;
const DOOR_HEIGHT = 104;
const CEILING_HEIGHT = DECK - SLAB;
const PING_PONG_HEIGHT = 32;
const PING_PONG_TOP_TINT = 0x23754d;
/** The doors sit on the room's centre line, so the room is two equal wings either side of the walkway through it. */
const WING_CENTRE = 132;
const LAMP_BAR_HEIGHT = 1.4;
const MEETING_TABLE_WIDTH = 128;
const MEETING_TABLE_DEPTH = 56;
const BOARD_Y = 72;
const BOARD_WIDTH = 80;
const BOARD_HEIGHT = 46;

// Dimensions and offsets are in map units, measured from the centre of the room's bay end. The east wall stays
// at x 1408, the edge of the escalator bay's walkway, so the room grows toward the west.
const OFFICES: readonly OfficeSpec[] = [
  {
    name: 'Sala de reuniões', x: 1184, z: -848, width: 448, depth: 144,
    doors: { bay: { offset: 0, width: 96 }, atrium: { offset: 0, width: 96 } },
    furnish: meetingRoom,
  },
];

/** A table-tennis table whose length runs along x, so it fits a wing with room to walk round both ends. */
function pingPong(r: Room, x: number, z: number): void {
  const width = 68;
  const length = 120;
  const topThickness = 3;
  const legHeight = PING_PONG_HEIGHT - topThickness;
  for (const dx of [-48, 48]) {
    for (const dz of [-27, 27]) r.solid(x + dx, z + dz, 5, 5, legHeight, 0, 'metal');
  }
  r.solid(x, z, length, width, topThickness, legHeight, 'wood', PING_PONG_TOP_TINT);
  r.box(x, z, length, 1, 0.2, PING_PONG_HEIGHT, 'white');
  r.box(x, z, 0.6, width, 6, PING_PONG_HEIGHT, 'glass', 0x383e47);
}

function projector(r: Room, x: number, z: number): void {
  const standHeight = 34;
  r.solid(x, z, 28, 24, standHeight, 0, 'desk');
  r.box(x, z, 18, 12, 5, standHeight, 'white', 0xe0e4e9);
  r.box(x - 5, z - 6.2, 5, 0.4, 3, standHeight + 1, 'screen', 0x92b6cf);
  r.box(x, WALL_THICKNESS + 0.5, BOARD_WIDTH, 1, BOARD_HEIGHT, BOARD_Y, 'white');
}

/** The table-tennis wing's answer to the projector screen: a score board on the same wall at the same size. */
function scoreBoard(r: Room, x: number): void {
  r.box(x, WALL_THICKNESS + 0.5, BOARD_WIDTH, 1, BOARD_HEIGHT, BOARD_Y, 'charcoal');
  for (const dx of [-18, 18]) r.box(x + dx, WALL_THICKNESS + 1.2, 14, 0.4, 14, BOARD_Y + 18, 'screen', 0x92b6cf);
  r.box(x, WALL_THICKNESS + 1.2, 38, 0.4, 3, BOARD_Y + 8, 'white', 0xe0e4e9);
}

function adBoard(r: Room, x: number, depth: number): void {
  const adWidth = 72;
  const adHeight = 36;
  const adY = 112;
  const adWallZ = depth - WALL_THICKNESS;
  r.box(x, adWallZ - 0.5, adWidth + 4, 1, adHeight + 4, adY - adHeight / 2 - 2, 'charcoal');
  r.b.prop({ kind: 'adScreen', x: r.ox + x, y: adY, z: r.oz + adWallZ - 1.2, yaw: 0, width: adWidth, height: adHeight });
}

function lampBar(r: Room, x: number, z: number): void {
  const y = CEILING_HEIGHT - LAMP_BAR_HEIGHT;
  r.box(x, z, 80, 6, LAMP_BAR_HEIGHT, y, 'lamp');
  r.lamp(x, z, y);
}

function meetingRoom(r: Room, depth: number): void {
  const tableZ = 92;
  r.solid(WING_CENTRE, tableZ, MEETING_TABLE_WIDTH, MEETING_TABLE_DEPTH, SEMSUNGA_TABLE_TOP, 0, 'wood', 0xada193);
  const desk = new Room(r.b, r.ox + WING_CENTRE, r.oy, r.oz + tableZ - SEMSUNGA_TABLE_Z);
  computer(desk, -46, { screen: 0xc3eeff, accent: 0x2ecc71 });
  computer(desk, -20, { screen: 0xd8d4ff, accent: 0x3b82f6 });
  computer(desk, 6, { screen: 0xb5edff, accent: 0xff7a1a });
  laptop(r, WING_CENTRE + 40, tableZ + 14, SEMSUNGA_TABLE_TOP);
  laptop(r, WING_CENTRE + 40, tableZ - 9, SEMSUNGA_TABLE_TOP);

  projector(r, WING_CENTRE, 30);
  pingPong(r, -WING_CENTRE, depth / 2);
  scoreBoard(r, -WING_CENTRE);

  for (const x of [-WING_CENTRE, WING_CENTRE]) adBoard(r, x, depth);
  for (const x of [-WING_CENTRE, 0, WING_CENTRE]) lampBar(r, x, depth / 2);
}

export function shoppingOffices(b: MapBuilder): void {
  for (const spec of OFFICES) {
    const left = spec.x - spec.width / 2;
    const right = spec.x + spec.width / 2;
    const halfWall = WALL_THICKNESS / 2;
    const front = spec.z + spec.depth;
    for (const [side, wallZ] of [['bay', spec.z + halfWall], ['atrium', front - halfWall]] as const) {
      const door = spec.doors[side];
      const centre = spec.x + door.offset;
      b.wallX(left, right, wallZ, WALL_THICKNESS, CEILING_HEIGHT, 'white', [
        { from: centre - door.width / 2, to: centre + door.width / 2, bottom: 0, top: DOOR_HEIGHT },
      ]);
    }
    for (const wallX of [left + halfWall, right - halfWall]) {
      b.wallZ(spec.z + WALL_THICKNESS, front - WALL_THICKNESS, wallX, WALL_THICKNESS, CEILING_HEIGHT, 'white');
    }

    spec.furnish(new Room(b, spec.x, 0, spec.z), spec.depth);
    b.landmark(spec.name, spec.x, spec.z + spec.depth / 2);
    b.interior(spec.x, 0, spec.z + spec.depth / 2);
  }
}
