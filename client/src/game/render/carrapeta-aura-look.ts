/** Pure look of the holder's aura: a gold floor ring and the gold flame around the body, with a red layer of each during Batata Quente. No three import. */

/** Gold pulse rate, radians per second (tuning value). The calm floor ring is this, unchanged. */
export const AURA_PULSE_RATE = 5;
/** Red pulse rate, radians per second: a little faster than the gold one (tuning value). */
export const BATATA_PULSE_RATE = 6;

/** Flame aura opacity: a steady base with a swing on top of it (tuning values). */
export const GLOW_GOLD_OPACITY = 0.16;
export const GLOW_GOLD_SWING = 0.06;
export const GLOW_RED_OPACITY = 0.2;
export const GLOW_RED_SWING = 0.12;

export interface AuraPulse {
  readonly opacity: number;
  /** Uniform scale in x and z, applied to the ring's own geometry. */
  readonly scale: number;
}

export interface CarrapetaAuraLook {
  /** The floor ring under the holder's feet. */
  readonly gold: AuraPulse;
  /** Null outside Batata Quente: the red floor ring is not shown at all. */
  readonly red: AuraPulse | null;
  /** Opacity of the flame layers. The red one is null outside Batata Quente. */
  readonly glow: { readonly gold: number; readonly red: number | null };
}

/** 0 to 1, peaking at `elapsed` seconds where the phase is a quarter turn. */
function beat(elapsed: number, rate: number, phase = 0): number {
  return 0.5 + 0.5 * Math.sin(elapsed * rate + phase);
}

/**
 * The aura at `elapsed` seconds. Calm is the gold ring and the gold flame. During the frenzy a red ring sits just
 * outside the gold one and a red flame layer over the gold one, both out of phase with the gold beat, so they are
 * brightest while the gold dims. Their opacity never drops to zero, so the red stays visible as a second colour.
 * A steady tier passes `elapsed` 0, which gives the mid values and no change from frame to frame.
 */
export function carrapetaAuraLook(frenzy: boolean, elapsed: number): CarrapetaAuraLook {
  const gold = beat(elapsed, AURA_PULSE_RATE);
  const goldLook: AuraPulse = { opacity: 0.6 + 0.4 * gold, scale: 1 + 0.2 * gold };
  const goldGlow = GLOW_GOLD_OPACITY + GLOW_GOLD_SWING * gold;
  if (!frenzy) return { gold: goldLook, red: null, glow: { gold: goldGlow, red: null } };
  // Starts half a turn out of phase with the gold beat (tuning value), so red is low when gold first peaks.
  const red = beat(elapsed, BATATA_PULSE_RATE, Math.PI);
  return {
    gold: goldLook,
    red: { opacity: 0.2 + 0.5 * red, scale: 1 + 0.2 * red },
    glow: { gold: goldGlow, red: GLOW_RED_OPACITY + GLOW_RED_SWING * red },
  };
}
