import { wrapSnow, type Snowflake } from './snow-motion.ts';

/** Side of the square the rain and embers gather in, centred on the camera (tuning values, world units). */
export const WEATHER_FIELD_UNITS = 900;
/** Rain falls through this band of height, and the embers rise through the lower one. */
export const RAIN_BAND_UNITS = 700;
export const RAIN_FALL_UNITS_PER_SECOND = 1100;
export const RAIN_STREAK_UNITS = 46;
/** How far a streak leans sideways at full wind, over its length: about 30 degrees at a storm's wind. */
export const RAIN_LEAN_UNITS = 34;
export const RAIN_STREAKS = 900;
export const EMBER_BAND_UNITS = 480;
export const EMBER_RISE_UNITS_PER_SECOND = 36;
export const EMBER_SWAY_UNITS = 26;
export const EMBER_SPARKS = 700;
/**
 * Dust rides low over the yard in a band of its own, as soft motes (small, many, quick) and wisps (big, faint, slow, so
 * they read as clouds of dust further off). Both are blown across the field and tossed about by gusts.
 */
export const DUST_BAND_UNITS = 260;
export const DUST_MOTES = 1600;
export const DUST_WISPS = 150;
/** How a layer of dust moves: its drift across the field (units per second) and how far it is tossed about (units). */
export interface DustLayer {
  speed: number;
  turbulence: number;
}
export const DUST_MOTE: DustLayer = { speed: 520, turbulence: 22 };
export const DUST_WISP: DustLayer = { speed: 260, turbulence: 40 };
/** Gusts come as surges that sweep across the field at a slant: the rate (radians per second), the slant (radians per unit of depth) and the surge (seconds of drift gained or lost). */
export const DUST_GUST_RATE = 0.45;
export const DUST_GUST_SLANT = 0.004;
export const DUST_GUST_SURGE_SECONDS = 0.8;

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** A square of the weather, centred on the camera: its lower corner on each axis. */
export interface Field {
  left: number;
  front: number;
}

export function fieldAround(camera: Point3, into: Field): Field {
  into.left = camera.x - WEATHER_FIELD_UNITS / 2;
  into.front = camera.z - WEATHER_FIELD_UNITS / 2;
  return into;
}

/** Scatters `count` seeded specks over the unit square and the height band, the same way for every run. */
export function seedSpecks(count: number, seed: number): Snowflake[] {
  let state = seed;
  const sample = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  return Array.from({ length: count }, () => ({
    x: WEATHER_FIELD_UNITS * sample(),
    y: sample(),
    z: WEATHER_FIELD_UNITS * sample(),
    pace: 0.8 + sample() * 0.4,
    phase: 2 * Math.PI * sample(),
  }));
}

/**
 * The wind's lean so far, in units: the wind's level summed over the time it has blown. Summing (not multiplying the
 * elapsed time by the current wind) keeps the streaks still when the wind changes, however long the view has run.
 */
export function windDrift(drift: number, wind: number, dt: number): number {
  return drift + wind * dt;
}

/** Where a streak's lower end is now. Wind leans the whole field; the square and the band repeat around the camera. */
export function rainHead(speck: Snowflake, seconds: number, drift: number, field: Field, out: Point3): void {
  out.x = wrapSnow(speck.x + drift * RAIN_LEAN_UNITS, field.left, WEATHER_FIELD_UNITS);
  out.y = wrapSnow(speck.y * RAIN_BAND_UNITS - seconds * RAIN_FALL_UNITS_PER_SECOND * speck.pace, 0, RAIN_BAND_UNITS);
  out.z = wrapSnow(speck.z, field.front, WEATHER_FIELD_UNITS);
}

/** The upper end of a streak: it leans against the wind and runs up its length. */
export function rainTail(head: Point3, wind: number, out: Point3): void {
  out.x = head.x - wind * RAIN_LEAN_UNITS;
  out.y = head.y + RAIN_STREAK_UNITS;
  out.z = head.z;
}

/** Where an ember is now: it rises slowly and sways on its own phase. */
export function emberPosition(speck: Snowflake, seconds: number, field: Field, out: Point3): void {
  out.x = wrapSnow(speck.x + Math.sin(seconds * 0.7 + speck.phase) * EMBER_SWAY_UNITS, field.left, WEATHER_FIELD_UNITS);
  out.y = wrapSnow(speck.y * EMBER_BAND_UNITS + seconds * EMBER_RISE_UNITS_PER_SECOND * speck.pace, 0, EMBER_BAND_UNITS);
  out.z = wrapSnow(speck.z + Math.cos(seconds * 0.5 + speck.phase) * EMBER_SWAY_UNITS, field.front, WEATHER_FIELD_UNITS);
}

/**
 * Where a speck of dust is now. It drifts across the field and wraps at its edge; a gust surges it forward and holds it
 * back in waves that slant across the depth of the field, so the dust bunches and thins instead of running in step.
 * It bobs and wanders on its own phase, so no two specks keep the same line.
 */
export function dustPosition(speck: Snowflake, seconds: number, layer: DustLayer, field: Field, out: Point3): void {
  const surge = Math.sin(seconds * DUST_GUST_RATE + speck.z * DUST_GUST_SLANT);
  out.x = wrapSnow(speck.x + layer.speed * speck.pace * (seconds + DUST_GUST_SURGE_SECONDS * surge), field.left, WEATHER_FIELD_UNITS);
  out.y = layer.turbulence + speck.y * DUST_BAND_UNITS + Math.sin(seconds * 1.1 + speck.phase) * layer.turbulence;
  out.z = wrapSnow(speck.z + Math.cos(seconds * 0.7 + 2 * speck.phase) * layer.turbulence * 1.5, field.front, WEATHER_FIELD_UNITS);
}

/** How hard the gust is blowing now, 0.5..1: the dust is thickest in the surge. */
export function dustGust(seconds: number): number {
  return 0.75 + 0.25 * Math.sin(seconds * DUST_GUST_RATE);
}

/** A stroke of lightning: a bright double pulse, the second one softer, dark again within half a second. 0..1. */
export function flashLevel(sinceMs: number): number {
  const pulse = (start: number, peak: number, height: number) => {
    const width = peak - start;
    if (sinceMs < start || sinceMs > peak + width) return 0;
    return height * (1 - Math.abs(sinceMs - peak) / width);
  };
  return Math.max(pulse(0, 40, 1), pulse(120, 200, 0.6));
}
