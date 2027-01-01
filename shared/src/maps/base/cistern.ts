import type { BaseGeometry } from './geometry.ts';

/**
 * The fuel cistern of the yard, a tank lying on two cradles, in world units: its middle, the height of its axis, and a cradle's
 * place either side of the middle. Mirrored on the other half. The client draws it from these numbers (`base-dressing.ts`).
 */
export const CISTERN = {
  x: -931, z: -1092, axisY: 46, radius: 28, length: 132, domeLength: 9,
  cradle: { offset: 44, width: 10, depth: 50, height: 24 },
} as const;

/** Half the height of the tank's full-width box. Over and under it the box narrows to what the round tank has there. */
const FULL_WIDTH_HALF_HEIGHT = 20;

/** Its solids follow the drawing, so a shot passes under the tank and between the cradles. */
export function addCistern(b: BaseGeometry): void {
  const { x, z, axisY, radius, length, domeLength, cradle } = CISTERN;
  const solid = (at: number, halfX: number, halfZ: number, bottom: number, top: number) =>
    b.builder.add(at - halfX, bottom, z - halfZ, at + halfX, top, z + halfZ, 'metal', { visible: false });
  const halfLength = length / 2 + domeLength / 2;
  const narrow = Math.sqrt(radius ** 2 - FULL_WIDTH_HALF_HEIGHT ** 2);
  solid(x, halfLength, radius, axisY - FULL_WIDTH_HALF_HEIGHT, axisY + FULL_WIDTH_HALF_HEIGHT);
  solid(x, halfLength, narrow, axisY - radius, axisY + radius);
  for (const side of [-1, 1]) solid(x + side * cradle.offset, cradle.width / 2, cradle.depth / 2, 0, cradle.height);
}
