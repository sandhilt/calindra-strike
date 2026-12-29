import { WEATHER_VOLUME_MAX_DEFAULT } from './constants.ts';

/** A valid WEATHER_VOLUME_MAX: a whole percent from 0 (silent) to 100 (the weather's old full level). */
export function isWeatherVolume(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100;
}

/** The operator's ceiling as a welcome message carries it; a server that sends none, or a bad value, gets the default. */
export function weatherVolumeFromWelcome(raw: unknown): number {
  return isWeatherVolume(raw) ? raw : WEATHER_VOLUME_MAX_DEFAULT;
}

/**
 * Gain of the weather bus for the operator's ceiling, 0..1. Every weather sound passes through it, so the ceiling scales
 * a drizzle and a storm alike and the storm stays the louder one. A value out of range means the default.
 */
export function weatherVolumeGain(percent: number): number {
  return weatherVolumeFromWelcome(percent) / 100;
}
