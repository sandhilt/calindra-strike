import { WEATHER_STRIKE_MAX_UNITS, WEATHER_STRIKE_MIN_UNITS } from '@calindra-strike/shared';

/** One noise burst of a thunder: when it starts after the thunder is due (s), its filter, envelope (s) and peak gain. */
export interface ThunderLayer {
  at: number;
  filter: 'lowpass' | 'bandpass' | 'highpass';
  hz: number;
  q: number;
  attack: number;
  decay: number;
  gain: number;
}

/** Longest burst (s): a burst starts up to 1.5 s into the 4 s noise buffer and plays at up to 1.2x. */
export const THUNDER_MAX_DECAY_SECONDS = 2;

/**
 * Tuning values. Each rumble of the roll: start (s), decay (s) and share of the level. The rumbles are irregular, each
 * quieter than the one before, and each one is darker (`ROLL_DARKEN_PER_RUMBLE`), so the thunder rolls away and dulls
 * instead of repeating one note.
 */
const ROLL = [
  { at: 0.12, decay: 1.5, share: 0.5 },
  { at: 0.58, decay: 1.2, share: 0.4 },
  { at: 1.1, decay: 1.7, share: 0.34 },
  { at: 1.7, decay: 1.4, share: 0.25 },
  { at: 2.35, decay: 1.8, share: 0.17 },
] as const;
/** Each later rumble's filter sits this share lower than the one before (tuning value). */
const ROLL_DARKEN_PER_RUMBLE = 0.09;
/**
 * How far a variant moves a rumble's start, either side (s), and its share (tuning values). Small enough that the
 * rumbles keep their order and each stays quieter than the one before (the closest shares differ by 15%).
 */
const ROLL_JITTER_SECONDS = 0.22;
const ROLL_SHARE_JITTER = 0.08;
/** A far strike's roll spreads out by up to this share. */
const ROLL_SPREAD_FAR = 0.5;
const FAR_LEVEL = 0.45;
const CRACK_HZ = 1800;
const CRACK_GAIN = 0.4;
const CRACK_MIN_GAIN = 0.02;
/** A near strike's snap, a beat after the crack: the sheet of the bolt tearing (tuning values). */
const SNAP_HZ = 900;
const SNAP_GAIN = 0.3;
const SNAP_AT = 0.03;
const CLAP_HZ_FAR = 160;
const CLAP_HZ_NEAR = 420;
const CLAP_GAIN = 0.5;
/** The clap's onset: sharp when near, a slow swell when far, as the air blunts it (s, tuning values). */
const CLAP_ATTACK_NEAR = 0.01;
const CLAP_ATTACK_FAR = 0.16;
const ROLL_HZ_FAR = 220;
const ROLL_HZ_NEAR = 400;
const SUB_HZ = 80;
const SUB_GAIN = 0.45;
/** The low tail comes in again later, so the bass does not die with the first rumble. */
const SUB_TAIL_AT = 1.3;
const SUB_TAIL_SHARE = 0.6;

/**
 * The bursts of one thunder, by how far it struck. Every strike gets a clap and a roll in the band small speakers play
 * (above 150 Hz), so a far one is heard too, only duller and longer; a near one adds the crack and the snap. A bass
 * layer under them fills out speakers that reach it. `variant` (0..1) moves the rumbles in time and level, so two
 * strikes at one distance are not the same sound; the same variant always gives the same bursts.
 */
export function thunderLayers(distanceUnits: number, variant = 0.5): ThunderLayer[] {
  const span = WEATHER_STRIKE_MAX_UNITS - WEATHER_STRIKE_MIN_UNITS;
  const near = Math.min(1, Math.max(0, 1 - (distanceUnits - WEATHER_STRIKE_MIN_UNITS) / span));
  const level = FAR_LEVEL + (1 - FAR_LEVEL) * near;
  const spread = 1 + (1 - near) * ROLL_SPREAD_FAR;
  const rollHz = ROLL_HZ_FAR + (ROLL_HZ_NEAR - ROLL_HZ_FAR) * near;
  const clamped = Math.min(1, Math.max(0, variant));
  const layers: ThunderLayer[] = [
    {
      at: 0,
      filter: 'bandpass',
      hz: CLAP_HZ_FAR + (CLAP_HZ_NEAR - CLAP_HZ_FAR) * near,
      q: 0.6,
      attack: CLAP_ATTACK_NEAR + (CLAP_ATTACK_FAR - CLAP_ATTACK_NEAR) * (1 - near),
      decay: 0.6,
      gain: CLAP_GAIN * level,
    },
    ...ROLL.map((r, i) => {
      // Each rumble gets its own pull of the variant, so the jitter is not one shift of the whole roll.
      const pull = Math.sin((clamped + 0.37) * (i + 2) * 12.9898) * 0.5;
      return {
        at: Math.max(0.05, r.at * spread + pull * 2 * ROLL_JITTER_SECONDS),
        filter: 'lowpass' as const,
        hz: rollHz * (1 - ROLL_DARKEN_PER_RUMBLE * i),
        q: 0.7,
        attack: 0.08,
        decay: r.decay,
        gain: r.share * level * (1 + pull * 2 * ROLL_SHARE_JITTER),
      };
    }),
    { at: 0.05, filter: 'lowpass', hz: SUB_HZ, q: 0.7, attack: 0.05, decay: THUNDER_MAX_DECAY_SECONDS, gain: SUB_GAIN * level },
    { at: SUB_TAIL_AT * spread, filter: 'lowpass', hz: SUB_HZ, q: 0.7, attack: 0.2, decay: THUNDER_MAX_DECAY_SECONDS, gain: SUB_GAIN * SUB_TAIL_SHARE * level },
  ];
  const crack = CRACK_GAIN * near * near;
  if (crack >= CRACK_MIN_GAIN) {
    layers.unshift({ at: SNAP_AT, filter: 'bandpass', hz: SNAP_HZ, q: 0.8, attack: 0.004, decay: 0.28, gain: SNAP_GAIN * near * near });
    layers.unshift({ at: 0, filter: 'highpass', hz: CRACK_HZ, q: 1, attack: 0.002, decay: 0.15, gain: crack });
  }
  return layers;
}
