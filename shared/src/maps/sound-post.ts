import type { MapBuilder } from './builder.ts';

/** Yard post dimensions in units (tuning values). Only the shaft blocks movement. */
export function soundPost(b: MapBuilder, x: number, z: number, station: 'forja' | 'escritorio', standoff: number): void {
  const halfWidth = 10;
  b.block(x, z, 2 * halfWidth, 2 * halfWidth, 130, station === 'forja' ? 'charcoal' : 'white');
  b.block(x, z, 32, 32, 8, 'metal', 0, { solid: false });
  b.block(x, z, 26, 26, 4, 'lime', 130, { solid: false });
  for (const side of [-1, 1]) {
    b.prop({ kind: 'speaker', station, x, y: 108, z: z + side * (halfWidth + standoff), yaw: side > 0 ? 0 : Math.PI });
  }
}
