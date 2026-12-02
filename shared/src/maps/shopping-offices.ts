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

// Dimensions and offsets are in map units, measured from the centre of the room's bay end.
const OFFICES: readonly OfficeSpec[] = [
  {
    name: 'Sala de reuniões', x: 1272, z: -848, width: 272, depth: 144,
    doors: { bay: { offset: 0, width: 96 }, atrium: { offset: 0, width: 96 } },
    furnish: meetingRoom,
  },
];

function pingPong(r: Room, x: number, z: number): void {
  const width = 68;
  const length = 120;
  const topThickness = 3;
  const legHeight = PING_PONG_HEIGHT - topThickness;
  for (const dx of [-27, 27]) {
    for (const dz of [-48, 48]) r.solid(x + dx, z + dz, 5, 5, legHeight, 0, 'metal');
  }
  r.solid(x, z, width, length, topThickness, legHeight, 'wood', PING_PONG_TOP_TINT);
  r.box(x, z, 1, length, 0.2, PING_PONG_HEIGHT, 'white');
  r.box(x, z, width, 0.6, 6, PING_PONG_HEIGHT, 'glass', 0x383e47);
}

function projector(r: Room, x: number, z: number): void {
  const standHeight = 34;
  r.solid(x, z, 28, 24, standHeight, 0, 'desk');
  r.box(x, z, 18, 12, 5, standHeight, 'white', 0xe0e4e9);
  r.box(x - 5, z - 6.2, 5, 0.4, 3, standHeight + 1, 'screen', 0x92b6cf);
  r.box(x, WALL_THICKNESS + 0.5, 80, 1, 46, 72, 'white');
}

function meetingRoom(r: Room, depth: number): void {
  const deskX = 88;
  const deskZ = 94;
  r.solid(deskX, deskZ, 80, 56, SEMSUNGA_TABLE_TOP, 0, 'wood', 0xada193);
  const desk = new Room(r.b, r.ox + deskX, r.oy, r.oz + deskZ - SEMSUNGA_TABLE_Z);
  computer(desk, -25, { screen: 0xc3eeff, accent: 0x2ecc71 });
  computer(desk, 1, { screen: 0xd8d4ff, accent: 0x3b82f6 });
  laptop(r, deskX + 29, deskZ + 14, SEMSUNGA_TABLE_TOP);
  laptop(r, deskX + 29, deskZ - 9, SEMSUNGA_TABLE_TOP);

  projector(r, deskX, 30);
  pingPong(r, -87, 72);

  const adWidth = 72;
  const adHeight = 36;
  const adY = 112;
  const adWallZ = depth - WALL_THICKNESS;
  r.box(deskX, adWallZ - 0.5, adWidth + 4, 1, adHeight + 4, adY - adHeight / 2 - 2, 'charcoal');
  r.b.prop({ kind: 'adScreen', x: r.ox + deskX, y: adY, z: r.oz + adWallZ - 1.2, yaw: 0, width: adWidth, height: adHeight });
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
