import type { MapBuilder } from './builder.ts';
import { Room } from './room.ts';
import { computer, laptop, SEMSUNGA_TABLE_TOP, SEMSUNGA_TABLE_Z } from './shopping-boutiques.ts';
import { DECK, SLAB } from './shopping-levels.ts';
import { PLAYER_RADIUS } from '../constants.ts';
import type { BombPoint } from '../defuse.ts';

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
/** The walkway through a room: its doorways and the strip of floor between the two wings that no solid stands on. */
const WALKWAY_WIDTH = 96;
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
/** The inside face of the side walls: a room 448 wide has its 8 thick walls at 216 to 224 from the centre. */
const INNER_HALF_WIDTH = 216;
const CHAIR_SEAT_HEIGHT = 17;
/** Tints that mark the meeting chairs and plant leaves on the map, so a test can count them. */
export const OFFICE_TINTS = { chairSeat: 0x3b4a66, plantLeaf: 0x2f8f4e } as const;

// Dimensions and offsets are in map units, measured from the centre of the room's bay end. The east wall stays
// at x 1408, the edge of the escalator bay's walkway, so the room grows toward the west.
const OFFICES: readonly OfficeSpec[] = [
  {
    name: 'Sala de reuniões', x: 1184, z: -848, width: 448, depth: 144,
    doors: { bay: { offset: 0, width: WALKWAY_WIDTH }, atrium: { offset: 0, width: WALKWAY_WIDTH } },
    furnish: meetingRoom,
  },
];

const [MEETING_ROOM] = OFFICES;
/** The open floor on the centre line of the east meeting room, where the walkway crosses it (the west room is its 180 degree mirror). */
export const MEETING_ROOM_CENTRE: BombPoint = { x: MEETING_ROOM.x, y: 0, z: MEETING_ROOM.z + MEETING_ROOM.depth / 2 };
/**
 * The debug defusion disc of a meeting room: the biggest one whose planter's hull still fits the floor all round, between
 * the walkway's furniture (half its width) and the two walls (half the inside depth less the hull). A disc that fits
 * cannot reach through a wall, so a bug is planted inside the room, never from the atrium or the bay.
 */
export const MEETING_ROOM_SITE_RADIUS_UNITS = Math.min(WALKWAY_WIDTH / 2, (MEETING_ROOM.depth - 2 * WALL_THICKNESS) / 2 - PLAYER_RADIUS);
/** A table-tennis table whose length runs along x, so it fits a wing with room to walk round both ends. */
function pingPong(r: Room, x: number, z: number): void {
  const width = 68;
  const length = 120;
  const topThickness = 3;
  const legHeight = PING_PONG_HEIGHT - topThickness;
  for (const dx of [-48, 48]) {
    for (const dz of [-27, 27]) r.solid(x + dx, z + dz, 5, 5, legHeight, 0, 'metal');
  }
  r.solid(x, z, length, width, topThickness, legHeight, 'white', PING_PONG_TOP_TINT);
  r.box(x, z, length, 1, 0.2, PING_PONG_HEIGHT, 'white');
  r.box(x, z, 0.6, width, 6, PING_PONG_HEIGHT, 'glass', 0x383e47);
}

/** A projector hung from the ceiling behind the sitters, throwing at the board on the back wall. */
function projector(r: Room, x: number, z: number): void {
  const bodyY = CEILING_HEIGHT - 20;
  r.box(x, z, 2.4, 2.4, 20 - LAMP_BAR_HEIGHT - 6, bodyY + 6, 'metal');
  r.box(x, z, 22, 16, 6, bodyY, 'white', 0xe0e4e9);
  r.box(x, z - 8.2, 6, 0.4, 4, bodyY + 1, 'screen', 0x92b6cf);
  r.box(x, WALL_THICKNESS + 0.5, BOARD_WIDTH, 1, BOARD_HEIGHT, BOARD_Y, 'white');
}

/** A swivel chair on a single post, its back toward +z so the sitter faces the table at -z. */
function chair(r: Room, x: number, z: number): void {
  r.box(x, z, 15, 15, 1.5, 0, 'metal', 0x20242c);
  r.box(x, z, 3, 3, CHAIR_SEAT_HEIGHT - 3.5, 1.5, 'metal');
  r.box(x, z, 16, 16, 3.5, CHAIR_SEAT_HEIGHT - 2, 'white', OFFICE_TINTS.chairSeat);
  r.box(x, z + 7.2, 15, 2.6, 15, CHAIR_SEAT_HEIGHT + 1.5, 'white', OFFICE_TINTS.chairSeat);
}

/** A pot on the floor with a leafy crown. The pot is solid, so nobody walks through the trunk. */
function plant(r: Room, x: number, z: number): void {
  r.solid(x, z, 14, 14, 14, 0, 'desk', 0xb5653a);
  r.box(x, z, 20, 20, 20, 14, 'white', OFFICE_TINTS.plantLeaf);
  r.box(x, z, 11, 11, 11, 34, 'white', OFFICE_TINTS.plantLeaf);
}

/** A whiteboard on the wall at +x, at the table's end, with a marker tray. */
function whiteboard(r: Room, z: number): void {
  r.box(INNER_HALF_WIDTH - 0.4, z, 0.8, 70, 44, 68, 'charcoal');
  r.box(INNER_HALF_WIDTH - 1, z, 0.6, 64, 38, 71, 'white', 0xf4f6f8);
  r.box(INNER_HALF_WIDTH - 1.6, z, 1.6, 40, 0.8, 71, 'metal');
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
  const tableZ = depth / 2;
  const chairZ = tableZ + MEETING_TABLE_DEPTH / 2 + 6;
  r.solid(WING_CENTRE, tableZ, MEETING_TABLE_WIDTH, MEETING_TABLE_DEPTH, SEMSUNGA_TABLE_TOP, 0, 'desk', 0xf0e6d6);
  const desk = new Room(r.b, r.ox + WING_CENTRE, r.oy, r.oz + tableZ - SEMSUNGA_TABLE_Z);
  const computerSlots = [-46, -20, 6];
  computer(desk, computerSlots[0], { screen: 0xc3eeff, accent: 0x2ecc71 });
  computer(desk, computerSlots[1], { screen: 0xd8d4ff, accent: 0x3b82f6 });
  computer(desk, computerSlots[2], { screen: 0xb5edff, accent: 0xff7a1a });
  laptop(r, WING_CENTRE + 40, tableZ + 8, SEMSUNGA_TABLE_TOP);
  for (const slot of [...computerSlots, 40]) chair(r, WING_CENTRE + slot, chairZ);

  // The board stands behind the table with a low cabinet under it. The projector hangs behind the sitters.
  r.solid(WING_CENTRE, WALL_THICKNESS + 8, BOARD_WIDTH + 8, 16, 28, 0, 'desk', 0xc9ab85);
  projector(r, WING_CENTRE, chairZ + 4);
  whiteboard(r, tableZ);
  plant(r, INNER_HALF_WIDTH - 12, depth - WALL_THICKNESS - 12);

  // The game wing answers it: the table in the middle, the score board with a bench under it, a plant in the corner.
  pingPong(r, -WING_CENTRE, tableZ);
  scoreBoard(r, -WING_CENTRE);
  r.solid(-WING_CENTRE, WALL_THICKNESS + 8, 96, 16, 16, 0, 'desk', 0xd8c3a5);
  plant(r, -INNER_HALF_WIDTH + 12, depth - WALL_THICKNESS - 12);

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
