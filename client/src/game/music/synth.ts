import { songSeconds, type Note, type Part } from './compose.ts';
import type { Instrument, Song } from './song.ts';

// Drum voices (tuning values): pitch sweep and decays in seconds and per-second rates.
const KICK_SECONDS = 0.45;
const SNARE_SECONDS = 0.25;
const HAT_SECONDS = 0.07;
/** The mix is scaled so its loudest sample reaches this (full scale 1). */
const MASTER_PEAK = 0.9;
/** Samples per control block: the envelope, the filter cutoff and the tremolo are updated once per block. */
const CONTROL_BLOCK = 16;
/** A released note stops being drawn below this envelope level (about -54 dB). */
const SILENT_LEVEL = 2e-3;

const midiHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** PolyBLEP: rounds the jump of a saw or square at its wrap, so the raw waves do not alias into a fizz. */
function blep(phase: number, dt: number): number {
  if (phase < dt) {
    const t = phase / dt;
    return t + t - t * t - 1;
  }
  if (phase > 1 - dt) {
    const t = (phase - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

/** One sample of a waveform at `phase` (0..1 through the cycle), `dt` the phase step per sample, `t` seconds into the note. */
function wave(kind: Instrument['wave'], phase: number, dt: number, t: number): number {
  switch (kind) {
    case 'sine':
      return Math.sin(2 * Math.PI * phase);
    case 'triangle':
      return 1 - 4 * Math.abs(phase - 0.5);
    case 'saw':
      return 2 * phase - 1 - blep(phase, dt);
    case 'square': {
      const half = (phase + 0.5) % 1;
      return (phase < 0.5 ? 1 : -1) + blep(phase, dt) - blep(half, dt);
    }
    case 'bell':
      // Inharmonic partials that die faster than the fundamental: a struck bell or a vibraphone bar.
      return Math.sin(2 * Math.PI * phase)
        + 0.45 * Math.exp(-t * 4) * Math.sin(2 * Math.PI * phase * 2.76)
        + 0.25 * Math.exp(-t * 9) * Math.sin(2 * Math.PI * phase * 5.4);
    case 'keys':
      // An electric piano: a sine with a bright second harmonic on the attack.
      return Math.sin(2 * Math.PI * phase) + 0.35 * Math.exp(-t * 6) * Math.sin(4 * Math.PI * phase) + 0.08 * Math.sin(6 * Math.PI * phase);
  }
}

/** The envelope level `t` seconds into a note held for `len` seconds. */
function envelope(inst: Instrument, t: number, len: number): number {
  const held = t < len;
  const level = (time: number) => {
    if (time < inst.attack) return time / inst.attack;
    const d = time - inst.attack;
    return inst.sustain + (1 - inst.sustain) * Math.exp(-d / Math.max(1e-3, inst.decay));
  };
  if (held) return level(t);
  return level(len) * Math.exp(-(t - len) / Math.max(1e-3, inst.release));
}

/** Adds one pitched note into `out` (a two-pole low-pass state variable filter, drive and tremolo per the instrument). */
function playNote(out: Float32Array, rate: number, note: Note, inst: Instrument): void {
  const start = Math.round(note.at * rate);
  const total = Math.round((note.len + inst.release * 5) * rate);
  const base = midiHz(note.midi);
  const spread = inst.detuneCents ?? 0;
  const detunes = spread > 0 ? [-spread, 0, spread] : [0];
  const phases = detunes.map((_, i) => (i * 0.37) % 1);
  const steps = detunes.map((cents) => (base * 2 ** (cents / 1200)) / rate);
  const drive = inst.drive ?? 1;
  const norm = drive > 1 ? 1 / Math.tanh(drive) : 1;
  let low = 0;
  let band = 0;
  let env = 0;
  let f = 0;
  let wobble = 1;
  for (let i = 0; i < total; i++) {
    const t = i / rate;
    // Envelope, filter and tremolo move slowly, so they are worked out once per control block, not per sample.
    if (i % CONTROL_BLOCK === 0) {
      env = envelope(inst, t, note.len);
      if (t > note.len && env < SILENT_LEVEL) break;
      const cutoff = Math.min(rate * 0.2, inst.cutoffHz + (inst.envCutoffHz ?? 0) * env);
      f = 2 * Math.sin((Math.PI * cutoff) / rate);
      wobble = inst.tremolo ? 1 - inst.tremolo[1] * (0.5 + 0.5 * Math.sin(2 * Math.PI * inst.tremolo[0] * (note.at + t))) : 1;
    }
    let x = 0;
    for (let k = 0; k < phases.length; k++) {
      x += wave(inst.wave, phases[k], steps[k], t);
      phases[k] = (phases[k] + steps[k]) % 1;
    }
    x /= phases.length;
    low += f * band;
    band += f * (x - low - 0.7 * band);
    let y = low;
    if (drive > 1) y = Math.tanh(y * drive) * norm;
    out[start + i] += y * wobble * env * note.vel * inst.gain;
  }
}

/** A seeded noise source for the drums, so a song renders the same every time. */
function noiseFrom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

function playDrum(out: Float32Array, rate: number, note: Note, part: 'kick' | 'snare' | 'hat', noise: () => number): void {
  const start = Math.round(note.at * rate);
  const seconds = part === 'kick' ? KICK_SECONDS : part === 'snare' ? SNARE_SECONDS : HAT_SECONDS;
  const total = Math.round(seconds * rate);
  let phase = 0;
  let prev = 0;
  let prev2 = 0;
  for (let i = 0; i < total; i++) {
    const t = i / rate;
    let y: number;
    if (part === 'kick') {
      phase += (48 + 110 * Math.exp(-t * 32)) / rate;
      y = Math.sin(2 * Math.PI * phase) * Math.exp(-t * 8) * 1.1;
    } else if (part === 'snare') {
      const n = noise();
      const bright = n - prev;
      prev = n;
      y = 0.55 * bright * Math.exp(-t * 20) + 0.45 * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t * 28);
    } else {
      const n = noise();
      const high = n - 2 * prev + prev2;
      prev2 = prev;
      prev = n;
      y = 0.22 * high * Math.exp(-t * 55);
    }
    out[start + i] += y * note.vel;
  }
}

/** A feedback echo over a looping buffer: it runs twice round the loop so the echoes of the last bars carry into the first. */
function loopEcho(buffer: Float32Array, delay: number, feedback: number): Float32Array<ArrayBuffer> {
  const wet = new Float32Array(buffer.length);
  const n = buffer.length;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      wet[i] = feedback * (buffer[(i - delay + n) % n] + wet[(i - delay + n) % n]);
    }
  }
  return wet;
}

/**
 * Renders a song to one channel of samples at `rate`, exactly one loop long. Notes that ring past the end and the echo
 * wrap round into the start, so the loop joins without a click or a gap. Pure and deterministic.
 */
export function renderSong(song: Song, notes: readonly Note[], rate: number): Float32Array<ArrayBuffer> {
  const length = Math.round(songSeconds(song) * rate);
  const tail = Math.round(4 * rate);
  const dry = new Float32Array(length + tail);
  const send = new Float32Array(length + tail);
  const noise = noiseFrom(song.seed);
  const pitched: Record<'lead' | 'chords' | 'bass', Instrument> = song.instruments;
  for (const note of notes) {
    const part: Part = note.part;
    if (part === 'kick' || part === 'snare' || part === 'hat') playDrum(dry, rate, note, part, noise);
    else playNote(part === 'bass' ? dry : send, rate, note, pitched[part]);
  }
  const fold = (buffer: Float32Array<ArrayBuffer>) => {
    const loop = buffer.slice(0, length);
    for (let i = 0; i < tail; i++) loop[i % length] += buffer[length + i];
    return loop;
  };
  const mix = fold(dry);
  const melodic = fold(send);
  const echo = song.echo ? loopEcho(melodic, Math.round(song.echo[0] * (60 / song.bpm) * rate), song.echo[1]) : undefined;
  for (let i = 0; i < length; i++) mix[i] += melodic[i] + (echo ? echo[i] * (song.echo?.[2] ?? 0) : 0);
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(mix[i]));
  const scale = peak > 0 ? MASTER_PEAK / peak : 0;
  for (let i = 0; i < length; i++) mix[i] *= scale;
  return mix;
}
