import { MASTER_GAIN_PER_VOLUME } from './audio.ts';

/** The menu music at full sliders, under the master gain: plain background behind the lobby, never loud (tuning value). */
export const MENU_MUSIC_GAIN = 0.35;
/** Seconds the menu music takes to swell in, and to fade out when the lobby is left (tuning values). */
export const MENU_FADE_IN_SECONDS = 2.5;
export const MENU_FADE_OUT_SECONDS = 0.6;

/** The loop's gain from the saved volume and music sliders (both 0..1): silent when either is at zero. */
export function menuMusicGain(volume: number, musicVolume: number): number {
  return volume * MASTER_GAIN_PER_VOLUME * musicVolume * MENU_MUSIC_GAIN;
}

/** The parts of an AudioContext the menu music touches, so a test can hand in a fake. */
export interface MenuAudio {
  readonly state: AudioContextState;
  readonly currentTime: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  close(): Promise<void>;
  createGain(): GainNode;
  createBufferSource(): AudioBufferSourceNode;
}

export interface MenuMusicDeps<Audio extends MenuAudio> {
  /** Builds the context, called on the first gesture (or at once when the page has already had one). */
  createAudio(): Audio;
  /** The rendered loop for that context; the result is the caller's to cache. */
  loadLoop(audio: Audio): Promise<AudioBuffer>;
  /** Whether the page has had a user gesture, so audio may start without waiting for one. */
  hasGesture(): boolean;
  /** Where the first gesture is listened for. */
  target: EventTarget;
  gain: number;
}

const GESTURES = ['pointerdown', 'keydown'] as const;

/**
 * The lobby's music: a loop that swells in once the browser lets audio start and fades out when the lobby goes. One per
 * lobby screen: `start` arms it, `stop` is final and safe to call twice. A gesture before the loop is rendered is fine,
 * the loop starts when it is ready, unless the lobby has gone by then.
 */
export class MenuMusic<Audio extends MenuAudio> {
  private readonly deps: MenuMusicDeps<Audio>;
  private audio: Audio | null = null;
  private output: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private stopped = false;
  private readonly onGesture = (): void => this.begin();

  constructor(deps: MenuMusicDeps<Audio>) {
    this.deps = deps;
  }

  start(): void {
    if (this.stopped || this.deps.gain <= 0) return;
    if (this.deps.hasGesture()) {
      this.begin();
      return;
    }
    for (const type of GESTURES) this.deps.target.addEventListener(type, this.onGesture);
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.unlisten();
    const { audio, output, source } = this;
    if (!audio) return;
    if (!output || !source) {
      void audio.close();
      return;
    }
    const now = audio.currentTime;
    output.gain.cancelScheduledValues(now);
    output.gain.setValueAtTime(output.gain.value, now);
    output.gain.linearRampToValueAtTime(0, now + MENU_FADE_OUT_SECONDS);
    source.stop(now + MENU_FADE_OUT_SECONDS);
    source.addEventListener('ended', () => void audio.close());
  }

  private unlisten(): void {
    for (const type of GESTURES) this.deps.target.removeEventListener(type, this.onGesture);
  }

  private begin(): void {
    this.unlisten();
    if (this.stopped || this.audio) return;
    const audio = this.deps.createAudio();
    this.audio = audio;
    if (audio.state !== 'running') void audio.resume();
    void this.deps.loadLoop(audio).then((buffer) => this.play(audio, buffer), () => {
      // No worker or no audio: the lobby stays quiet.
    });
  }

  private play(audio: Audio, buffer: AudioBuffer): void {
    if (this.stopped) return;
    const output = audio.createGain();
    const now = audio.currentTime;
    output.gain.setValueAtTime(0, now);
    output.gain.linearRampToValueAtTime(this.deps.gain, now + MENU_FADE_IN_SECONDS);
    output.connect(audio.destination);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(output);
    source.start(now);
    this.output = output;
    this.source = source;
  }
}
