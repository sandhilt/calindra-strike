import type { DeskSpeaker } from '@calindra-strike/shared';

/**
 * The radio's voice: no files, a buzz with formants that follows the vowels of the line, so it sounds like somebody talking
 * through bad static without being understood. Ported from the preview's `talk.js`, the same synthesis and timing.
 */

const FORMANTS: Readonly<Record<string, readonly [number, number]>> = {
  a: [760, 1300], e: [480, 1900], i: [310, 2250], o: [480, 900], u: [340, 760],
};
/** One vowel's length in seconds (tuning). */
const SYLLABLE_SECONDS = 0.135;
/** The base's voice sits lower than the desk's (preview). */
const PITCH_HZ: Readonly<Record<DeskSpeaker, number>> = { base: 108, suporte: 176 };
const CURVE = new Float32Array(257).map((_, i) => Math.tanh((i / 128 - 1) * 3.2));

export class RadioVoice {
  private readonly ctx: AudioContext;
  private readonly out: AudioNode;
  private readonly noise: AudioBuffer;

  constructor(ctx: AudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = out;
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Speaks one line through the radio at `volume`. Returns the seconds the voice takes. */
  talk(text: string, speaker: DeskSpeaker, volume: number): number {
    const { ctx, out } = this;
    const t0 = ctx.currentTime + 0.03;
    const plain = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const parts = plain.match(/[aeiou]+|[bcdfghjklmnpqrstvwxyz]+|[.,!?:]+/g) ?? [];
    const bus = gain(ctx, volume);
    const low = filter(ctx, 'lowpass', 2900, 0.8);
    const high = filter(ctx, 'highpass', 420, 0.8);
    const dirt = ctx.createWaveShaper();
    dirt.curve = CURVE;
    const mix = gain(ctx, 1);
    mix.connect(high).connect(dirt).connect(low).connect(bus).connect(out);
    const buzz = ctx.createOscillator();
    const voice = gain(ctx, 0);
    const f1 = filter(ctx, 'bandpass', 500, 5);
    const f2 = filter(ctx, 'bandpass', 1500, 8);
    const g2 = gain(ctx, 0.75);
    buzz.type = 'sawtooth';
    buzz.connect(voice);
    voice.connect(f1).connect(mix);
    voice.connect(f2).connect(g2).connect(mix);
    const breath = gain(ctx, 0);
    const base = PITCH_HZ[speaker];
    let t = t0 + 0.2;
    let n = 0;
    for (const part of parts) {
      if (/[.,!?:]/.test(part)) {
        t += part[0] === ',' ? 0.12 : 0.26;
        n = 0;
        continue;
      }
      if (/[aeiou]/.test(part)) {
        const len = SYLLABLE_SECONDS * (0.85 + Math.random() * 0.4) + (part.length - 1) * 0.05;
        const hz = base * (1.16 - Math.min(n++, 9) * 0.028 + Math.random() * 0.08);
        const [a, b] = FORMANTS[part[0]];
        const [c, d] = FORMANTS[part[part.length - 1]];
        buzz.frequency.setTargetAtTime(hz, t, 0.03);
        f1.frequency.setTargetAtTime(a, t, 0.02);
        f2.frequency.setTargetAtTime(b, t, 0.02);
        f1.frequency.setTargetAtTime(c, t + len / 2, 0.03);
        f2.frequency.setTargetAtTime(d, t + len / 2, 0.03);
        voice.gain.setTargetAtTime(1.5, t, 0.012);
        voice.gain.setTargetAtTime(0.05, t + len - 0.03, 0.014);
        t += len;
      } else {
        const len = 0.035 + Math.min(part.length, 3) * 0.014;
        const hard = /[sfxzcjt]/.test(part);
        breath.gain.setValueAtTime(hard ? 0.4 : 0.1, t);
        breath.gain.setValueAtTime(0, t + len);
        t += len;
      }
    }
    const end = t + 0.12;
    const total = end - t0 + 0.28;
    voice.gain.setValueAtTime(0, end);
    buzz.start(t0);
    buzz.stop(end);
    this.hiss(t0, end - t0).connect(filter(ctx, 'highpass', 1800, 0.7)).connect(breath).connect(mix);
    const bed = gain(ctx, 0.05);
    this.hiss(t0, end - t0 + 0.2).connect(bed).connect(mix);
    // The static swells now and then and eats a syllable.
    for (let x = t0 + 0.6; x < end; x += 0.7 + Math.random() * 1.1) {
      bed.gain.setTargetAtTime(0.05 + Math.random() * 0.22, x, 0.02);
      bed.gain.setTargetAtTime(0.05, x + 0.1, 0.04);
    }
    const key = gain(ctx, 0);
    key.gain.setValueAtTime(0.7, t0);
    key.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);
    key.gain.setValueAtTime(0.6, end + 0.1);
    key.gain.exponentialRampToValueAtTime(0.001, end + 0.27);
    this.hiss(t0, end - t0 + 0.28).connect(key).connect(mix);
    this.beep(end, speaker === 'suporte' ? 1320 : 980, 0.09, 0.22, bus);
    const last = this.hiss(t0, total);
    last.onended = () => bus.disconnect();
    return total;
  }

  private hiss(t: number, seconds: number): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.start(t, Math.random() * 2);
    src.stop(t + seconds);
    return src;
  }

  private beep(t: number, hz: number, seconds: number, volume: number, to: AudioNode): void {
    const osc = this.ctx.createOscillator();
    const g = gain(this.ctx, 0);
    osc.frequency.value = hz;
    g.gain.setValueAtTime(volume, t);
    g.gain.setValueAtTime(volume, t + seconds - 0.01);
    g.gain.linearRampToValueAtTime(0, t + seconds);
    osc.connect(g).connect(to);
    osc.start(t);
    osc.stop(t + seconds + 0.01);
  }
}

function gain(ctx: AudioContext, value: number): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  return g;
}

function filter(ctx: AudioContext, type: BiquadFilterType, hz: number, q: number): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  return f;
}
