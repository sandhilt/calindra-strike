import type { StationId } from '@calindra-strike/shared';

/**
 * The volcano's song as the eruption builds: its station plays faster, and a riser layer comes in on the song's beat. The
 * rules are pure and driven by the eruption tension (0..1, `eruptionTension`); `Sfx` applies them to the speakers' loops.
 */

/** The station whose speakers take the eruption's tempo and riser. */
export const TEMPO_STATION: StationId = 'forja-vulcao';
/** The tempo at full tension is this much faster than the song (tuning value: 1.12x at most). */
export const TEMPO_SHARE = 0.12;
/** The riser's gain on its loop at full tension (tuning value). */
export const RISER_GAIN = 0.35;
/** A supplied track has no known tempo, so its riser is a swell of noise this long, looped (seconds, tuning value). */
export const BEATLESS_RISER_SECONDS = 4;
/** The riser's phrase: a sweep builds over the last bar of each of these (bars, tuning value). */
export const PHRASE_BARS = 4;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** The playback rate of the song at this tension. Exactly 1 in quiet, so the normal song plays unchanged. */
export function tempoRateOf(tension: number): number {
  return 1 + TEMPO_SHARE * clamp01(tension);
}

/**
 * The song time the tempo has run ahead of server time, in seconds. Every loop of the station takes its start from it, so a
 * speaker that starts mid-eruption lands where the others are; the sum is taken once a frame for all of them alike.
 */
export function advanceWarp(warpSeconds: number, tension: number, dtSeconds: number): number {
  return warpSeconds + (tempoRateOf(tension) - 1) * dtSeconds;
}

/** The riser's gain on its loop at this tension: nothing in quiet. */
export function riserGainOf(tension: number): number {
  return RISER_GAIN * clamp01(tension);
}

/** One event of the riser pattern, in seconds of song time. */
export interface RiserEvent {
  readonly kind: 'hat' | 'snare' | 'sweep';
  readonly at: number;
  readonly length: number;
  readonly level: number;
}

/**
 * The riser pattern of `bars` bars at `bpm`: a hat on every eighth, a snare on beats 2 and 4, and a sweep across the last bar
 * of each phrase. Every event sits on the beat grid, so a loop that starts on the downbeat stays locked to the song.
 */
export function riserEvents(bpm: number, bars: number): RiserEvent[] {
  const beat = 60 / bpm;
  const events: RiserEvent[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * 4 * beat;
    for (let eighth = 0; eighth < 8; eighth++) events.push({ kind: 'hat', at: start + (eighth * beat) / 2, length: 0.04, level: 0.2 });
    for (const offBeat of [1, 3]) events.push({ kind: 'snare', at: start + offBeat * beat, length: 0.14, level: 0.5 });
    if ((bar + 1) % PHRASE_BARS === 0) events.push({ kind: 'sweep', at: start, length: 4 * beat, level: 0.8 });
  }
  return events;
}

/** A small seeded generator, so the same riser is rendered on every client. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RiserSpec {
  readonly sampleRate: number;
  readonly lengthSamples: number;
  /** The song's tempo, or null for a track of unknown tempo (then a beatless swell). */
  readonly bpm: number | null;
  readonly seed: number;
}

/**
 * The riser loop as mono samples. With a tempo it is the `riserEvents` pattern, one whole song loop long; without one it is a
 * soft noise swell that is silent at both ends, so the loop has no click at its seam.
 */
export function renderRiser({ sampleRate, lengthSamples, bpm, seed }: RiserSpec): Float32Array<ArrayBuffer> {
  const out = new Float32Array(lengthSamples);
  const random = seededRandom(seed);
  const noise = () => random() * 2 - 1;
  if (bpm === null) {
    let state = 0;
    for (let i = 0; i < lengthSamples; i++) {
      state += 0.1 * (noise() - state);
      out[i] = state * Math.sin((Math.PI * i) / lengthSamples) ** 2 * 0.3;
    }
    return out;
  }
  const bars = Math.floor((lengthSamples / sampleRate) * (bpm / 60) / 4);
  for (const event of riserEvents(bpm, bars)) {
    const first = Math.round(event.at * sampleRate);
    const count = Math.round(event.length * sampleRate);
    let state = 0;
    for (let j = 0; j < count && first + j < lengthSamples; j++) {
      const i = first + j;
      const t = j / sampleRate;
      if (event.kind === 'hat') {
        out[i] += noise() * Math.exp(-t / (event.length * 0.5)) * event.level;
      } else if (event.kind === 'snare') {
        const body = Math.sin(2 * Math.PI * 180 * t) * 0.4;
        out[i] += (noise() * 0.6 + body) * Math.exp(-t / (event.length * 0.4)) * event.level;
      } else {
        // The sweep opens its filter and rises in level, so the riser brightens as it builds.
        const ramp = j / count;
        state += (0.05 + 0.9 * ramp) * (noise() - state);
        out[i] += state * ramp * ramp * event.level;
      }
    }
  }
  return out;
}
