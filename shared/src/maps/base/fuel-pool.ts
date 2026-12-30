import { type BaseGeometry, tintFor } from './geometry.ts';

/** The spent-fuel pool of the Ring 1 waste rooms, in world units: the water's centre and size. Mirrored on the other half. */
export const FUEL_POOL = { x: 700, y: -640, z: 28, width: 208, depth: 152, waterDepth: 22 } as const;

const KERB_WIDTH = 14;
const KERB_HEIGHT = 30;
const KERB_COLOR = '#c9b23a';
const GLOW_COLOR = '#2f9dff';

/** A low solid kerb round the water, which a jump clears, and the pool's blue halo. The client draws what is inside. */
export function addFuelPool(b: BaseGeometry): void {
  const { x, y, z, width, depth } = FUEL_POOL;
  const look = { tint: tintFor('concrete', KERB_COLOR) };
  const [halfX, halfZ] = [width / 2, depth / 2];
  for (const side of [-1, 1]) {
    b.builder.block(x, z + side * (halfZ + KERB_WIDTH / 2), width + 2 * KERB_WIDTH, KERB_WIDTH, KERB_HEIGHT, 'concrete', y, look);
    b.builder.block(x + side * (halfX + KERB_WIDTH / 2), z, KERB_WIDTH, depth, KERB_HEIGHT, 'concrete', y, look);
  }
  b.builder.light(x, y + 60, z, GLOW_COLOR);
}
