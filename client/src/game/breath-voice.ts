import type { Breath } from './panting.ts';

/**
 * What one winded breath sounds like, as a voice: noise shaped by the vocal tract's formants. A breath in is a thin, high
 * "hhh" sucked in slowly, its formants rising; a breath out is an open "haa" pushed out fast, its formants falling, over a
 * low chest layer. Pure, so it is testable without Web Audio. Frequencies in Hz, times in seconds; every number is a
 * tuning value.
 */

export interface Formant {
  /** Centre at the start and at the end of the breath: the glide is what makes it read as a breath, not a hiss. */
  readonly from: number;
  readonly to: number;
  readonly q: number;
  /** Share of the breath's level through this formant. */
  readonly weight: number;
}

export interface BreathVoice {
  readonly formants: readonly Formant[];
  /** The low body under the voice: a lowpass at `freq`, `weight` of the level (0 for none). */
  readonly chest: { readonly freq: number; readonly weight: number };
  /** Peak level of the whole breath. */
  readonly gain: number;
  /** Rise to the peak, then the fall to silence; together they are the breath's length. */
  readonly attack: number;
  readonly release: number;
}

interface Shape {
  readonly formants: readonly Formant[];
  readonly chest: { readonly freq: number; readonly weight: number };
  readonly gain: number;
  /** Share of the breath spent rising to the peak. */
  readonly rise: number;
}

const SHAPES: Readonly<Record<Breath, Shape>> = {
  in: {
    formants: [
      { from: 950, to: 1150, q: 5, weight: 0.5 },
      { from: 2000, to: 2350, q: 7, weight: 0.32 },
      { from: 3300, to: 3700, q: 9, weight: 0.18 },
    ],
    chest: { freq: 320, weight: 0.1 },
    gain: 0.07,
    rise: 0.55,
  },
  out: {
    formants: [
      { from: 760, to: 610, q: 4, weight: 0.55 },
      { from: 1280, to: 1080, q: 5, weight: 0.33 },
      { from: 2600, to: 2350, q: 8, weight: 0.17 },
    ],
    chest: { freq: 280, weight: 0.45 },
    gain: 0.1,
    rise: 0.14,
  },
};

/** The breath fills this share of its slot, so two breaths never overlap and a short gap reads as the catch between them. */
const SLOT_SHARE = 0.88;
const MIN_SECONDS = 0.18;
const MAX_SECONDS = 0.85;
/** Each breath moves its formants by up to this share either way, so no two sound alike. */
const JITTER_SHARE = 0.06;

/**
 * The voice of one breath of `kind`, at `loud` (0..1), in a slot of `slotSeconds`. `jitter` (0..1) picks this breath's
 * small shift, so the caller passes its own random draw and the rule stays pure.
 */
export function breathVoice(kind: Breath, loud: number, slotSeconds: number, jitter: number): BreathVoice {
  const shape = SHAPES[kind];
  const seconds = Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, slotSeconds * SLOT_SHARE));
  const shift = 1 + (jitter * 2 - 1) * JITTER_SHARE;
  return {
    formants: shape.formants.map((f) => ({ ...f, from: f.from * shift, to: f.to * shift })),
    chest: shape.chest,
    gain: shape.gain * Math.max(0, Math.min(1, loud)),
    attack: seconds * shape.rise,
    release: seconds * (1 - shape.rise),
  };
}
