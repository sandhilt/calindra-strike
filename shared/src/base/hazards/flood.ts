import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';
import { insideBox, type BarrierBox } from '../barriers.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/** The valve fills the underground in 24 s and drains it in 13 s (preview). */
export const FLOOD_FILL_TICKS = ticks(24);
export const FLOOD_DRAIN_TICKS = ticks(13);
/** Air in ticks: a tick under water takes one, a tick in the dry gives back five. That is 10 s of air, refilled at 5 s a second. */
export const AIR_MAX_TICKS = ticks(10);
const AIR_REFILL_TICKS = 5;
/** The eyes sit this far above the feet, in units. The head is under when the eyes are. */
export const EYE_STANDING_UNITS = 60;
export const EYE_CROUCHED_UNITS = 27;

/** Water in one box of the map. The surface rises from `floor` to `floor + rise` as the flood fills. */
export interface WaterZone {
  readonly box: BarrierBox;
  readonly floor: number;
  readonly rise: number;
  /** Walking speed as a share of normal, with the feet under the surface. */
  readonly speed: number;
}

export interface FloodState {
  /** How full the flood is, 0 (dry) to 1 (full). */
  readonly level: number;
  /** The valve is open and the water rises. */
  readonly filling: boolean;
}

/** Dry, with the valve shut: how every round starts. */
export const RESTING_FLOOD: FloodState = { level: 0, filling: false };

export type FloodEvent = { readonly kind: 'valve'; readonly filling: boolean };
export type AirEvent = { readonly kind: 'drowned' };

export interface AirStep {
  readonly air: number;
  readonly events: readonly AirEvent[];
}

/** A person works the valve. The water goes on moving by itself afterwards. */
export function toggleValve(state: FloodState): { readonly state: FloodState; readonly events: readonly FloodEvent[] } {
  const filling = !state.filling;
  return { state: { ...state, filling }, events: [{ kind: 'valve', filling }] };
}

/** One tick of the water level. */
export function stepFlood(state: FloodState): FloodState {
  const change = state.filling ? 1 / FLOOD_FILL_TICKS : -1 / FLOOD_DRAIN_TICKS;
  return { ...state, level: Math.min(1, Math.max(0, state.level + change)) };
}

const zoneAt = (zones: readonly WaterZone[], at: Vec3): WaterZone | undefined => zones.find((zone) => insideBox(zone.box, at));

/** The surface of the water over a point, or null on dry ground. */
export function surfaceAt(zones: readonly WaterZone[], state: FloodState, at: Vec3): number | null {
  const zone = zoneAt(zones, at);
  return zone ? zone.floor + state.level * zone.rise : null;
}

/** Whether the head is under the surface. */
export function isSubmerged(surface: number | null, at: Vec3, crouched: boolean): boolean {
  return surface !== null && at.y + (crouched ? EYE_CROUCHED_UNITS : EYE_STANDING_UNITS) < surface;
}

/** Water no deeper than this over the feet does not slow anybody down (preview), in units. */
const WADE_DEPTH_UNITS = 18;

/** Walking speed in the water at a point: the zone's speed once the water is deep enough, else normal. */
export function wadeSpeed(zones: readonly WaterZone[], state: FloodState, at: Vec3): number {
  const zone = zoneAt(zones, at);
  if (!zone) return 1;
  return zone.floor + state.level * zone.rise - at.y > WADE_DEPTH_UNITS ? zone.speed : 1;
}

/** One tick of one person's air. Drowning gives the air back, as the respawn does. */
export function stepAir(air: number, submerged: boolean): AirStep {
  if (!submerged) return { air: Math.min(AIR_MAX_TICKS, air + AIR_REFILL_TICKS), events: [] };
  if (air > 1) return { air: air - 1, events: [] };
  return { air: AIR_MAX_TICKS, events: [{ kind: 'drowned' }] };
}
