import { MASTER_GAIN_PER_VOLUME } from './audio.ts';

/** The menu music at full sliders, under the master gain: plain background behind the lobby, never loud (tuning value). */
export const MENU_MUSIC_GAIN = 0.35;
/** Seconds the menu music takes to swell in (tuning value). It stops at once when the lobby goes, so it never plays into a match. */
export const MENU_FADE_IN_SECONDS = 2.5;

/**
 * The loop's gain from the saved volume and music sliders (both 0..1) and the lobby's mute: silent when either slider is
 * at zero or the player muted the menu music. A zero gain builds nothing at all, no context and no render.
 */
export function menuMusicGain(volume: number, musicVolume: number, muted: boolean): number {
  if (muted) return 0;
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

/** Mouse unlocks audio on press, touch and pen on release; the listeners stay until the context runs. */
const GESTURES = ['pointerdown', 'pointerup', 'keydown'] as const;

/**
 * The lobby's music: a loop that swells in once the browser lets audio start and is cut the moment the lobby goes (joining
 * a match, the debug viewer). One per lobby screen: `start` arms it, `stop` is final and safe to call twice, and closes the
 * context, which silences it at once even if the context never ran. The loop starts when it is ready, unless the lobby has
 * gone by then.
 */
export class MenuMusic<Audio extends MenuAudio> {
  private readonly deps: MenuMusicDeps<Audio>;
  private audio: Audio | null = null;
  private stopped = false;
  private readonly onGesture = (): void => this.begin();

  constructor(deps: MenuMusicDeps<Audio>) {
    this.deps = deps;
  }

  start(): void {
    if (this.stopped || this.deps.gain <= 0) return;
    for (const type of GESTURES) this.deps.target.addEventListener(type, this.onGesture);
    if (this.deps.hasGesture()) this.begin();
  }

  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.unlisten();
    void this.audio?.close().catch(() => {});
  }

  private unlisten(): void {
    for (const type of GESTURES) this.deps.target.removeEventListener(type, this.onGesture);
  }

  /** Each gesture tries to start audio; the first builds the context and the loop, later ones only resume it. */
  private begin(): void {
    if (this.stopped) return;
    if (this.audio) {
      this.resume(this.audio);
      return;
    }
    const audio = this.deps.createAudio();
    this.audio = audio;
    this.resume(audio);
    void this.deps.loadLoop(audio).then((buffer) => this.play(audio, buffer), () => {
      // No worker or no audio: the lobby stays quiet.
    });
  }

  private resume(audio: Audio): void {
    if (audio.state === 'running') {
      this.unlisten();
      return;
    }
    audio.resume().then(() => {
      if (audio.state === 'running') this.unlisten();
    }, () => {
      // Not allowed yet: the next gesture tries again.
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
  }
}
