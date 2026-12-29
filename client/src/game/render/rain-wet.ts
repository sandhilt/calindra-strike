import { surfaceHeight, type RainReach } from '@calindra-strike/shared';

/** Seconds of full rain that take dry ground to soaked, and that soaked ground takes to dry (tuning values). */
export const SOAK_SECONDS = 12;
export const DRY_SECONDS = 45;

/** A point of a rain streak, lifted onto the highest surface under it, so no streak runs through a roof. */
export function clearOfSurface(reach: RainReach, x: number, y: number, z: number): number {
  return Math.max(y, surfaceHeight(reach, x, z));
}

/** The rain surfaces are needed only by a tier that shows rain or snow on them, so performance builds no grid for rendering. */
export function needsRainReach(tier: { readonly wetGround: boolean; readonly groundHits: number; readonly weatherParticles: number }): boolean {
  return tier.wetGround || tier.groundHits > 0 || tier.weatherParticles > 0;
}

/** How wet the open ground is (0 dry, 1 soaked) after `dt` seconds of `rain` (0..1). A drizzle still soaks it, only less. */
export function stepWetness(wetness: number, rain: number, dt: number): number {
  const target = Math.sqrt(Math.min(1, Math.max(0, rain)));
  if (wetness < target) return Math.min(target, wetness + dt / SOAK_SECONDS);
  return Math.max(target, wetness - dt / DRY_SECONDS);
}
