/**
 * The world camera's depth range. A 24 bit depth buffer resolves about `z * z / (near * 2^24)` units at distance z, so the near
 * plane sets how far apart two faces must be before they stop flickering: 0.015 units at 1000 and 0.06 at 2000 with 4, against
 * 0.06 and 0.24 with 1. The closest the eye gets to a wall is PLAYER_RADIUS (16), so 4 clips nothing a player can reach.
 */
export const WORLD_NEAR_UNITS = 4;
export const WORLD_FAR_UNITS = 12000;

/** Units the 24 bit depth buffer cannot tell apart at `distance` from the camera. */
export function depthResolutionUnits(distance: number): number {
  return (distance * distance) / (WORLD_NEAR_UNITS * 2 ** 24);
}
