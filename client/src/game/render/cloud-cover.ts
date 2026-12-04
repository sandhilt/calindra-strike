/**
 * The cloud shape of the sky dome (tuning values). Cover 0 is a few soft puffs in a clear sky; cover 1 is a continuous
 * deck. The sky shader reads the level as a uniform, so the shape lives in this one table.
 */
export const CLOUD_THRESHOLD_CLEAR = 0.76;
export const CLOUD_THRESHOLD_OVERCAST = 0.16;
/** Width of the soft edge where a puff fades into the sky, in noise units. Wide, so the puffs do not read as smudges. */
export const CLOUD_EDGE = 0.3;
/** Scale of the cloud pattern across the dome: below 1 the puffs are larger. */
export const CLOUD_SCALE = 0.9;
/** Horizon brightness (linear luma) at which the lit side of a cloud is fully white (tuning value). Darker skies light their clouds less. */
export const CLOUD_LIT_FULL_LUMA = 0.3;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** The noise level a point must pass to show cloud, for a cover (0..1). More cover lowers it, so overcast covers the dome. */
export function cloudThreshold(cover: number): number {
  return CLOUD_THRESHOLD_CLEAR + (CLOUD_THRESHOLD_OVERCAST - CLOUD_THRESHOLD_CLEAR) * clamp01(cover);
}
