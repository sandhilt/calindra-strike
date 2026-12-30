import { type BarrierDef } from '../../base/barriers.ts';
import type { SandboxTube } from '../../base/sandbox.ts';
import { CONCRETE, DARK_CONCRETE, FLOOR, scale, tintFor, type BaseGeometry } from './geometry.ts';
import { BASE_SANDBOX } from './sandbox.ts';

/**
 * The shell of the Sandbox and its solids, on the west side only: world units, outside the mirrored() halves. The room
 * is drawn by these boxes; the containers and the console are drawn by the client, so their solids are not.
 */

const { room, tubes, broken, console: desk } = BASE_SANDBOX;
const CEILING_Y = room.y + room.height;
/** How thick the room's walls and ceiling are (units). */
const WALL_UNITS = 16;
/** The floor slab of the storey is this thick, and the room's floor matches it. */
const SLAB_UNITS = 60;
/** The west wall of the Ring 1 hall, and where its floor slab ends, placed as `underground.ts` places them. */
const HALL_WALL = { minX: scale(-788), maxX: scale(-772), halfZ: scale(346), height: 160 } as const;
const HALL_SLAB_EDGE_X = scale(-790);

const DOOR_WIDTH_UNITS = 112;
const DOOR_HEIGHT_UNITS = 112;

export const SANDBOX_DOOR: BarrierDef = {
  kind: 'card', card: 'sandbox', name: 'da Sandbox',
  x: (HALL_WALL.minX + HALL_WALL.maxX) / 2, y: room.y, z: 0, along: 'z',
  width: DOOR_WIDTH_UNITS, height: DOOR_HEIGHT_UNITS,
  room: { x: desk.x, y: room.y, z: desk.z },
};

/** Footprints of the solids, in units: a standing container, one lying on its side (long across its yaw), the console. */
// The containers are the client's glass tubes (base radius 21.5, top of the cap at 59, or 43 lying on its side).
const STANDING = { width: 44, depth: 44, height: 59 } as const;
const LYING = { width: 60, depth: 44, height: 43 } as const;
const CONSOLE = { width: 72, depth: 36, height: 52 } as const;

/** Dim lamps, look only: violet over the console, a sick green over the broken containers. */
const LAMP_DROP_UNITS = 20;
const LAMPS = [
  { x: desk.x, z: desk.z, color: '#7b4dd8' },
  { x: broken[0].x + 60, z: broken[0].z, color: '#4f9a5a' },
] as const;

/** An undrawn solid under a model: the axis-aligned box round a `width` by `depth` footprint turned by `yaw`. */
function solid(
  g: BaseGeometry, at: { readonly x: number; readonly z: number; readonly yaw: number },
  size: { readonly width: number; readonly depth: number; readonly height: number },
): void {
  const cos = Math.abs(Math.cos(at.yaw));
  const sin = Math.abs(Math.sin(at.yaw));
  const width = Math.round(size.width * cos + size.depth * sin);
  const depth = Math.round(size.width * sin + size.depth * cos);
  g.builder.block(at.x, at.z, width, depth, size.height, 'metal', room.y, { visible: false });
}

const container = (g: BaseGeometry, tube: SandboxTube): void => solid(g, tube, tube.lying ? LYING : STANDING);

function shell(g: BaseGeometry): void {
  const slab = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color: string): void => {
    g.builder.add(x1, y1, z1, x2, y2, z2, 'concrete', { tint: tintFor('concrete', color) });
  };
  const outerX = room.minX - WALL_UNITS;
  g.builder.add(outerX, room.y - SLAB_UNITS, room.minZ - WALL_UNITS, HALL_SLAB_EDGE_X, room.y, room.maxZ + WALL_UNITS,
    'ground', { tint: tintFor('ground', FLOOR) });
  slab(outerX, room.y, room.minZ, room.minX, CEILING_Y, room.maxZ, DARK_CONCRETE);
  slab(outerX, room.y, room.minZ - WALL_UNITS, HALL_WALL.minX, CEILING_Y, room.minZ, DARK_CONCRETE);
  slab(outerX, room.y, room.maxZ, HALL_WALL.minX, CEILING_Y, room.maxZ + WALL_UNITS, DARK_CONCRETE);
  slab(outerX, CEILING_Y, room.minZ - WALL_UNITS, HALL_WALL.minX, CEILING_Y + WALL_UNITS, room.maxZ + WALL_UNITS, DARK_CONCRETE);

  // The hall's west wall, with the doorway and its lintel.
  const half = DOOR_WIDTH_UNITS / 2;
  const top = room.y + HALL_WALL.height;
  slab(HALL_WALL.minX, room.y, -HALL_WALL.halfZ, HALL_WALL.maxX, top, -half, CONCRETE);
  slab(HALL_WALL.minX, room.y, half, HALL_WALL.maxX, top, HALL_WALL.halfZ, CONCRETE);
  slab(HALL_WALL.minX, room.y + DOOR_HEIGHT_UNITS, -half, HALL_WALL.maxX, top, half, CONCRETE);
}

export function addSandbox(g: BaseGeometry): void {
  shell(g);
  for (const tube of [...tubes, ...broken]) container(g, tube);
  solid(g, desk, CONSOLE);
  g.builder.landmark('Sandbox', desk.x, desk.z);
  for (const { x, z, color } of LAMPS) g.builder.light(x, CEILING_Y - LAMP_DROP_UNITS, z, color);
}
