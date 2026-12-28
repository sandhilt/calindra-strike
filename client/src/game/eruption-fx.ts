import type { EruptionMood } from './eruption.ts';

/**
 * The eruption's extra particles, as a plan: which bursts to spawn this frame. Pure, so the client and the scenario explorer
 * spawn the same ones and the rules are tested without a scene. The caller spends the share of the tier (`eruptionFx`).
 */

/** Bursts a second at full share (tuning values). */
export const LAVA_BLOCK_RATE_PER_S = 7;
export const EMBER_RATE_PER_S = 4;
export const ASH_RATE_PER_S = 12;

export const LAVA_BLOCK_COLOURS = ['#ff5a14', '#ffb020', '#ff7a1a'] as const;
export const EMBER_COLOUR = '#ff8a3c';
export const ASH_COLOUR = '#4a4240';

/** A cube burst at the crater (the lava blocks, the embers) or in the air over the players (the ash). */
export interface EruptionBurst {
  readonly at: 'crater' | 'sky';
  readonly colour: string;
  readonly count: number;
}

/** The bursts for one frame: each kind fires on a roll against its rate times dt times the share. `random` is uniform in 0..1. */
export function eruptionBursts(mood: EruptionMood, dt: number, share: number, random: () => number): EruptionBurst[] {
  const bursts: EruptionBurst[] = [];
  if (share <= 0) return bursts;
  if (mood.flood > 0 && random() < dt * LAVA_BLOCK_RATE_PER_S * share) {
    bursts.push({ at: 'crater', colour: LAVA_BLOCK_COLOURS[Math.floor(random() * LAVA_BLOCK_COLOURS.length)], count: 10 });
  }
  if (mood.glow > 0 && random() < dt * EMBER_RATE_PER_S * share) bursts.push({ at: 'crater', colour: EMBER_COLOUR, count: 3 });
  if (mood.flood > 0 && random() < dt * ASH_RATE_PER_S * share) bursts.push({ at: 'sky', colour: ASH_COLOUR, count: 4 });
  return bursts;
}

/** A point in the air over an origin, spread across it and well above, where the ash starts falling (units). */
export function ashSpot(origin: { readonly x: number; readonly y: number; readonly z: number }, random: () => number): { x: number; y: number; z: number } {
  return {
    x: origin.x + (random() - 0.5) * 600,
    y: origin.y + 250,
    z: origin.z + (random() - 0.5) * 600,
  };
}
