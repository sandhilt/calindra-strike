/**
 * Who burns, and how the fire grows and dies down. Pure: no three import, so the rules run under node:test.
 *
 * Lava burns the same players the server burns (`burnsInLava` for the pools, `floodReaches` for the flood), from the
 * positions each client already has. Look only: no damage is taken here, and the fire is never sent over the wire.
 */
import { burnsInLava, ERUPTION_FLOOD_SECONDS, floodReaches, LAVA_BATCH_TICKS, QUIET, TICK_MS, TICK_RATE, type EruptionState, type MapDef } from '@calindra-strike/shared';
import type { EruptionView } from './eruption.ts';

/** Seconds for the flames to climb from the feet to the chest, and to die down after leaving the lava (tuning values). */
export const BURN_GROW_SECONDS = 0.4;
export const BURN_FADE_SECONDS = 1.5;
/** How long a player who dies in the lava lies there burning: the fire and the body last this long, then the fire dies down to smoke (tuning value, seconds). */
export const BURN_CORPSE_SECONDS = 4;
/** The first-person screen: how fast the fire comes up over the view, and how long it takes to clear (tuning values, seconds). */
export const BURN_SCREEN_GROW_SECONDS = 0.25;
export const BURN_SCREEN_FADE_SECONDS = 1;
/** One pulse per batch of lava damage, and how long the pulse fades (seconds). */
export const BURN_BATCH_SECONDS = (LAVA_BATCH_TICKS * TICK_MS) / 1000;
export const BURN_PULSE_SECONDS = 0.25;

/** What a burn needs of a player: where the feet are, and the flags the snapshot or the prediction carry. */
export interface BurnBody {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly alive: boolean;
  readonly dropping: boolean;
  /** Respawn protection (or a lift cab): the lava does not hurt a shielded player. */
  readonly protect: boolean;
}

/** The flood as the shared rule reads it: its state, and the tick that the front is measured from. */
export interface FloodNow {
  readonly state: EruptionState;
  readonly tick: number;
}

/**
 * The flood at `nowMs`, in the shape `floodReaches` takes. The rule measures the front from the flood's start, so a
 * state whose end is one flood long puts `tick` at the seconds since the flood began.
 */
export function floodAt(view: EruptionView | null, nowMs: number): FloodNow {
  if (view?.phase !== 'flood') return { state: QUIET, tick: 0 };
  const floodStartMs = view.untilMs - ERUPTION_FLOOD_SECONDS * 1000;
  const state: EruptionState = { kind: 'flood', untilTick: ERUPTION_FLOOD_SECONDS * TICK_RATE };
  return { state, tick: Math.max(0, ((nowMs - floodStartMs) / 1000) * TICK_RATE) };
}

/** Whether lava burns this body now: alive, not dropping in, not shielded, and standing in a pool or inside the flood's front. */
export function burnsAt(map: MapDef, flood: FloodNow, body: BurnBody): boolean {
  if (!body.alive || body.dropping || body.protect) return false;
  return burnsInLava(map, body, false) || floodReaches(map, flood.state, flood.tick, body);
}

/** One step of a fire's level, 0 to 1: it climbs at `1 / growSeconds` while burning, and falls at `1 / fadeSeconds` after. */
export function stepLevel(level: number, burning: boolean, dt: number, growSeconds: number, fadeSeconds: number): number {
  return burning ? Math.min(1, level + dt / growSeconds) : Math.max(0, level - dt / fadeSeconds);
}

/**
 * The first-person pulse: 1 at each batch of lava damage, falling to 0 over `BURN_PULSE_SECONDS`. The batches come every
 * `BURN_BATCH_SECONDS` on the local clock, so the pulse keeps its rhythm while the player stands in the lava.
 */
export function batchPulse(elapsedSeconds: number, burning: boolean): number {
  if (!burning) return 0;
  const since = elapsedSeconds - Math.floor(elapsedSeconds / BURN_BATCH_SECONDS) * BURN_BATCH_SECONDS;
  return Math.min(1, Math.max(0, 1 - since / BURN_PULSE_SECONDS));
}
