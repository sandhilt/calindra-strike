import { ERUPTION_FLOOD_SECONDS, ERUPTION_WARNING_SECONDS } from '@calindra-strike/shared';
import { clamp01, type EruptionView } from './eruption.ts';

/**
 * How the eruption builds up and dies down, as pure functions of the server state and clock: the neon, the music, the smoke
 * and the lava pouring off the volcano all read these. Each level joins the next phase where the last one ended, so nothing
 * jumps when the warning turns into the flood or the flood into quiet.
 */

/** The lava runs down the sides of the platform this long before the flood, and touches the floor as the flood starts (ms, tuning value). */
export const POUR_MS = 4000;
/** After the flood the pour stops at the top and its tail runs down the sides (ms, tuning value). */
export const POUR_TAIL_MS = 2500;
/** The music calms down over this long after the flood (ms, tuning value). */
export const TENSION_RELEASE_MS = 4000;
/** The black smoke stands while the lava runs down the grates, then thins out (ms, tuning values). */
export const SMOKE_HOLD_MS = 5000;
export const SMOKE_CLEAR_MS = 15_000;
/** The smoke's share when the lava breaks out; the flood takes it to full in SMOKE_RISE_MS (tuning values). */
const WARNING_SMOKE_SHARE = 0.55;
const SMOKE_RISE_MS = 2000;
/** The neon blinks this fast as the warning starts and as it ends. Under 3 flashes a second, the photosensitivity limit (Hz). */
export const NEON_BLINK_START_HZ = 0.8;
export const NEON_BLINK_END_HZ = 2.4;
/** The flood's slow breathing (Hz); both phases end on a whole cycle, so the neon is at full light at each change. */
const NEON_BREATH_HZ = 0.5;
/** How much light the neon loses in the dark half of a blink and of a breath, 0..1 (tuning values). */
const NEON_BLINK_DEPTH = 0.88;
const NEON_BREATH_DEPTH = 0.3;
const NEON_FADE_IN_SECONDS = 1.5;

const WARNING_MS = ERUPTION_WARNING_SECONDS * 1000;
const FLOOD_MS = ERUPTION_FLOOD_SECONDS * 1000;

function smooth(share: number): number {
  const t = clamp01(share);
  return t * t * (3 - 2 * t);
}

/** Milliseconds since the running phase began. */
function phaseAge(view: EruptionView, nowMs: number): number {
  return Math.max(0, nowMs - (view.untilMs - (view.phase === 'warning' ? WARNING_MS : FLOOD_MS)));
}

/** When a flood that just stopped ended: on time, or now when its round ended first. The smoke, the pour and the music calm down from it. */
export function floodEndedAt(untilMs: number, nowMs: number): number {
  return Math.min(untilMs, nowMs);
}

/** Milliseconds since the last flood ended, or Infinity when none has. */
function sinceFlood(nowMs: number, lastFloodEndMs: number): number {
  return lastFloodEndMs > 0 ? Math.max(0, nowMs - lastFloodEndMs) : Infinity;
}

/** The lava on the sides of the platform: it covers them from `tail` to `head`, each 0 at the top edge and 1 at the floor. */
export interface LavaPour {
  readonly head: number;
  readonly tail: number;
}

/** The pour now, or null while the sides are bare. */
export function lavaPour(view: EruptionView | null, nowMs: number, lastFloodEndMs: number): LavaPour | null {
  if (view?.phase === 'flood') return { head: 1, tail: 0 };
  if (view) {
    const share = clamp01(1 - (view.untilMs - nowMs) / POUR_MS);
    return share > 0 ? { head: share, tail: 0 } : null;
  }
  const tail = sinceFlood(nowMs, lastFloodEndMs) / POUR_TAIL_MS;
  return tail < 1 ? { head: 1, tail } : null;
}

/** How agitated the music is, 0..1: it climbs through the warning, holds through the flood and calms down after it. */
export function eruptionTension(view: EruptionView | null, nowMs: number, lastFloodEndMs: number): number {
  if (view?.phase === 'flood') return 1;
  if (view) return smooth(phaseAge(view, nowMs) / WARNING_MS);
  return 1 - smooth(sinceFlood(nowMs, lastFloodEndMs) / TENSION_RELEASE_MS);
}

/** The black smoke over the crater and the smokestacks, 0..1. The lava goes down the grates and comes up as this smoke. */
export function eruptionSmoke(view: EruptionView | null, nowMs: number, lastFloodEndMs: number): number {
  if (view?.phase === 'flood') return WARNING_SMOKE_SHARE + (1 - WARNING_SMOKE_SHARE) * smooth(phaseAge(view, nowMs) / SMOKE_RISE_MS);
  if (view) return WARNING_SMOKE_SHARE * smooth(phaseAge(view, nowMs) / WARNING_MS);
  return 1 - smooth((sinceFlood(nowMs, lastFloodEndMs) - SMOKE_HOLD_MS) / SMOKE_CLEAR_MS);
}

/**
 * The neon's light, 0..1 of its usual level. In the warning it blinks faster and faster; in the flood it breathes. A player
 * who asks for less motion keeps it steady.
 */
export function neonLevel(view: EruptionView | null, nowMs: number, reducedMotion: boolean): number {
  if (!view || reducedMotion) return 1;
  const seconds = phaseAge(view, nowMs) / 1000;
  if (view.phase === 'flood') return 1 - NEON_BREATH_DEPTH * dip(NEON_BREATH_HZ * seconds);
  // The blink's phase is the integral of its rising rate, so the light never skips as it speeds up.
  const cycles = NEON_BLINK_START_HZ * seconds + ((NEON_BLINK_END_HZ - NEON_BLINK_START_HZ) * seconds ** 2) / (2 * ERUPTION_WARNING_SECONDS);
  return 1 - NEON_BLINK_DEPTH * clamp01(seconds / NEON_FADE_IN_SECONDS) * dip(cycles);
}

/** 0 on a whole cycle, 1 halfway through it. */
function dip(cycles: number): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * cycles);
}
