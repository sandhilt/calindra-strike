import { windDrift } from './weather-motion.ts';

/** How far the clouds drift per unit of wind-seconds, in the sky shader's units (a tuning value): a storm drifts them fast, a calm sky barely at all. */
export const CLOUD_DRIFT_PER_WIND_SECOND = 0.004;

/** The clouds' drift so far, in units, with the server-clock time it was last advanced to (null before the first step). */
export interface CloudDrift {
  units: number;
  at: number | null;
}

export function createCloudDrift(): CloudDrift {
  return { units: 0, at: null };
}

/**
 * Moves the clouds on by the wind that blew since the last step and returns their offset for the sky shader. Summing the
 * wind over time (as the rain's lean does) keeps the clouds still when the wind changes, and the first step moves nothing.
 */
export function advanceCloudDrift(drift: CloudDrift, wind: number, now: number): number {
  const dtSeconds = drift.at === null ? 0 : Math.max(0, now - drift.at) / 1000;
  drift.at = now;
  drift.units = windDrift(drift.units, wind, dtSeconds);
  return drift.units * CLOUD_DRIFT_PER_WIND_SECOND;
}
