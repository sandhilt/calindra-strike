import { BABBLE_FORMANTS, BABBLE_HZ_MAX, BABBLE_HZ_MIN, babbleBaseHz, babbleTimeline, type BabbleStep } from './babble.ts';

/** The level of one babble voice before the distance (the preview's 0.42). */
const VOICE_LEVEL = 0.42;

/** One line being voiced: `stop` cuts it short, for a speaker who falls or a line that replaces it. */
export interface BabbleVoice {
  stop(): void;
}

/**
 * Voices a line from the speaker's place: a sawtooth with a throat wobble, shaped by two formant filters for each vowel
 * and noise for the consonants. It runs for `durationSeconds` and then cuts itself off. `dest` is the speaker's output
 * (positional, quieter with distance), `noise` a shared buffer of white noise.
 */
export function startBabble(
  ctx: AudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  text: string,
  speaker: number,
  durationSeconds: number,
): BabbleVoice {
  const t0 = ctx.currentTime + 0.02;
  const level = ctx.createGain();
  level.gain.value = VOICE_LEVEL;
  level.connect(dest);

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = babbleBaseHz(speaker);
  const wobble = ctx.createOscillator();
  wobble.type = 'triangle';
  wobble.frequency.value = 19 + (speaker % 7) * 1.7;
  const wobbleGain = ctx.createGain();
  wobbleGain.gain.value = 5.5;
  wobble.connect(wobbleGain).connect(osc.frequency);

  const env = ctx.createGain();
  env.gain.value = 0;
  // The throat's flutter: the voice swells and fades about 14 to 24 times a second.
  const flutter = ctx.createGain();
  flutter.gain.value = 0.72;
  const flutterLfo = ctx.createOscillator();
  flutterLfo.frequency.value = 14 + (speaker % 5) * 2.2;
  const flutterDepth = ctx.createGain();
  flutterDepth.gain.value = 0.28;
  flutterLfo.connect(flutterDepth).connect(flutter.gain);

  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.value = 420;
  f1.Q.value = 4.6;
  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.frequency.value = 1050;
  f2.Q.value = 6.8;
  const f2Gain = ctx.createGain();
  f2Gain.gain.value = 0.68;

  osc.connect(env).connect(flutter);
  flutter.connect(f1).connect(level);
  flutter.connect(f2).connect(f2Gain).connect(level);

  const hiss = ctx.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  const hissFilter = ctx.createBiquadFilter();
  hissFilter.type = 'bandpass';
  hissFilter.frequency.value = 1250;
  hissFilter.Q.value = 1.1;
  const hissGain = ctx.createGain();
  hissGain.gain.value = 0.03;
  hiss.connect(hissFilter).connect(hissGain).connect(level);

  const steps = babbleTimeline(text, durationSeconds);
  for (const step of steps) scheduleStep(step, t0, env, hissGain, osc, f1, f2, speaker);

  const endAt = t0 + durationSeconds;
  env.gain.setTargetAtTime(0, Math.max(t0, endAt - 0.06), 0.02);
  hissGain.gain.setTargetAtTime(0, Math.max(t0, endAt - 0.06), 0.02);

  const sources = [osc, wobble, flutterLfo, hiss];
  const hissStart = Math.random() * 0.8;
  osc.start(t0);
  wobble.start(t0);
  flutterLfo.start(t0);
  hiss.start(t0, hissStart);
  for (const source of sources) source.stop(endAt + 0.04);

  let done = false;
  const release = () => {
    if (done) return;
    done = true;
    for (const node of [level, env, flutter, flutterDepth, f1, f2, f2Gain, hissFilter, hissGain, wobbleGain]) node.disconnect();
  };
  osc.onended = release;

  return {
    stop() {
      if (done) return;
      const now = ctx.currentTime;
      try {
        level.gain.cancelScheduledValues(now);
        level.gain.setValueAtTime(level.gain.value, now);
        level.gain.linearRampToValueAtTime(0, now + 0.02);
        for (const source of sources) source.stop(now + 0.03);
      } catch {
        release();
      }
    },
  };
}

/** Shapes the voice for one piece of the line: a vowel's formants and pitch, a consonant's hiss, a pause's quiet. */
function scheduleStep(
  step: BabbleStep,
  t0: number,
  env: GainNode,
  hissGain: GainNode,
  osc: OscillatorNode,
  f1: BiquadFilterNode,
  f2: BiquadFilterNode,
  speaker: number,
): void {
  const at = t0 + step.at;
  if (step.kind === 'pause') {
    env.gain.setTargetAtTime(0.01, at, 0.02);
    hissGain.gain.setTargetAtTime(0.06, at, 0.02);
    return;
  }
  if (step.kind === 'consonant') {
    hissGain.gain.setTargetAtTime(step.sibilant ? 0.28 : 0.14, at, 0.01);
    hissGain.gain.setTargetAtTime(0.03, at + step.len, 0.015);
    return;
  }
  const [a1, a2] = BABBLE_FORMANTS[step.first] ?? BABBLE_FORMANTS.a;
  const [b1, b2] = BABBLE_FORMANTS[step.last] ?? BABBLE_FORMANTS.a;
  const base = babbleBaseHz(speaker);
  osc.frequency.setTargetAtTime(Math.max(BABBLE_HZ_MIN, Math.min(BABBLE_HZ_MAX, base + (Math.random() - 0.5) * 9)), at, 0.025);
  f1.frequency.setTargetAtTime(a1, at, 0.02);
  f2.frequency.setTargetAtTime(a2, at, 0.02);
  f1.frequency.setTargetAtTime(b1, at + step.len * 0.5, 0.03);
  f2.frequency.setTargetAtTime(b2, at + step.len * 0.5, 0.03);
  env.gain.setTargetAtTime(1.15, at, 0.015);
  env.gain.setTargetAtTime(0.08, at + Math.max(0.02, step.len - 0.03), 0.018);
  hissGain.gain.setTargetAtTime(0.09, at, 0.02);
}
