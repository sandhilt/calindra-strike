import type { BaseSandbox, SandboxTube } from '../../base/sandbox.ts';

const FLOOR_Y = -640;
/** The rows stand against the long walls, six on each side, facing the aisle. */
const ROW_X = [-1230, -1310, -1390, -1470, -1550, -1630] as const;
const ROW_Z = 190;

const standing = (x: number, z: number, yaw: number): SandboxTube => ({ x, y: FLOOR_Y, z, yaw, lying: false });
const lying = (x: number, z: number, yaw: number): SandboxTube => ({ x, y: FLOOR_Y, z, yaw, lying: true });

/**
 * The Sandbox, in world units: a room dug out behind the west wall of Ring 1, with its door in that wall at z = 0.
 * The aisle from the door to the console (|z| < 60, x over -1360) stays clear.
 */
export const BASE_SANDBOX: BaseSandbox = {
  room: { minX: -1700, maxX: -1104, minZ: -230, maxZ: 230, y: FLOOR_Y, height: 130 },
  tubes: [
    ...ROW_X.map((x) => standing(x, -ROW_Z, 0)),
    standing(-1668, -70, Math.PI / 2),
    ...ROW_X.toReversed().map((x) => standing(x, ROW_Z, Math.PI)),
    lying(-1545, -85, 0.5), lying(-1270, 95, -0.35), lying(-1560, 100, 2.4), lying(-1255, -100, 1.2),
  ],
  broken: [standing(-1668, 70, Math.PI / 2), lying(-1440, 100, -0.8), standing(-1145, 190, Math.PI)],
  spare: [],
  trailEnd: { x: -1698, y: FLOOR_Y, z: 0 },
  console: { x: -1400, y: FLOOR_Y, z: 0, yaw: Math.PI / 2 },
};
