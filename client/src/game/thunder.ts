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

/** Tuning values. Each rumble of the roll: start (s), decay (s) and share of the level. */
const ROLL = [
  { at: 0.12, decay: 1.6, share: 0.55 },
  { at: 0.7, decay: 1.4, share: 0.42 },
  { at: 1.4, decay: 1.8, share: 0.3 },
] as const;
/** A far strike's roll spreads out by up to this share. */
const ROLL_SPREAD_FAR = 0.5;
const FAR_LEVEL = 0.45;
const CRACK_HZ = 1800;
const CRACK_GAIN = 0.4;
const CRACK_MIN_GAIN = 0.02;
const CLAP_HZ_FAR = 160;
const CLAP_HZ_NEAR = 420;
const CLAP_GAIN = 0.5;
const ROLL_HZ_FAR = 220;
const ROLL_HZ_NEAR = 400;
const SUB_HZ = 80;
const SUB_GAIN = 0.45;

/**
 * The bursts of one thunder, by how far it struck. Every strike gets a clap and a roll in the band small speakers play
 * (above 150 Hz), so a far one is heard too, only duller and longer; a near one adds the crack. A bass layer under them
 * fills out speakers that reach it.
 */
export function thunderLayers(distanceUnits: number): ThunderLayer[] {
  const span = WEATHER_STRIKE_MAX_UNITS - WEATHER_STRIKE_MIN_UNITS;
  const near = Math.min(1, Math.max(0, 1 - (distanceUnits - WEATHER_STRIKE_MIN_UNITS) / span));
  const level = FAR_LEVEL + (1 - FAR_LEVEL) * near;
  const spread = 1 + (1 - near) * ROLL_SPREAD_FAR;
  const rollHz = ROLL_HZ_FAR + (ROLL_HZ_NEAR - ROLL_HZ_FAR) * near;
  const layers: ThunderLayer[] = [
    { at: 0, filter: 'bandpass', hz: CLAP_HZ_FAR + (CLAP_HZ_NEAR - CLAP_HZ_FAR) * near, q: 0.6, attack: 0.01, decay: 0.6, gain: CLAP_GAIN * level },
    ...ROLL.map((r) => ({ at: r.at * spread, filter: 'lowpass' as const, hz: rollHz, q: 0.7, attack: 0.08, decay: r.decay, gain: r.share * level })),
    { at: 0.05, filter: 'lowpass', hz: SUB_HZ, q: 0.7, attack: 0.05, decay: THUNDER_MAX_DECAY_SECONDS, gain: SUB_GAIN * level },
  ];
  const crack = CRACK_GAIN * near * near;
  if (crack >= CRACK_MIN_GAIN) layers.unshift({ at: 0, filter: 'highpass', hz: CRACK_HZ, q: 1, attack: 0.002, decay: 0.15, gain: crack });
  return layers;
}
