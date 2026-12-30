import { firstBloodVoice, flagVoice } from './sound-packs/classic.ts';
import { breathVoice } from './breath-voice.ts';
import type { Breath } from './panting.ts';
import { mulberry32, SPRAY_EMPTY_BURSTS, WEATHER_VOLUME_MAX_DEFAULT, talkLineMs, weatherVolumeGain, type AircraftKind, type CookVoice, type ReloadCue, type BarrierKind, type StationId, type Vec3, type WeaponId } from '@calindra-strike/shared';

import { playReloadCue } from './reload-sounds.ts';
import { announceFirstBlood, announceLine, announceStreak, browserSpeaker } from './sound-packs/announcer.ts';
import { GALE_CALL } from './weather-call.ts';
import { JAM_TAUNT } from './jam-notice.ts';
import { TSUNAMI_CALL } from './alarm.ts';
import { DEFAULT_SOUND_PACK, findSoundPack } from './sound-packs/index.ts';
import type { Speak } from './speech.ts';
import type { Pos, SoundKit, Sounds, StreakSound } from './sound-packs/types.ts';
import { renderSpec } from './render/weapon-render-spec.ts';
import type { Surface } from './surface.ts';
import { IMPACT_SOUND } from './surface-sound.ts';
import { LAVA_PLOP_GAP_SECONDS } from './lava-splash.ts';
import { SPEAKER_AUDIBLE_UNITS, trackOffsetSeconds } from './station-tracks.ts';
import { BEATLESS_RISER_SECONDS, TEMPO_STATION, advanceWarp, renderRiser, riserGainOf, tempoRateOf } from './music/eruption-music.ts';
import { AIR_AUDIBLE_UNITS } from './render/prop-motion.ts';
import { DUCT_LEAK_SECONDS, ductHissCurve } from './render/duct-leak.ts';
import { GURGLE_SECONDS, gurgleBubbles } from './lava-gurgle.ts';
import { thunderLayers } from './thunder.ts';
import { startBabble, type BabbleVoice } from './babble-voice.ts';
import { SILENT_WEATHER, type WeatherBedLevels } from './weather-bed.ts';
import { crashWhineOf } from './crash-whine.ts';

/** Longest sound (sniper tail) ends about 1.2 s after it starts; the margin covers timer jitter. */
const VOICE_LIFETIME_MS = 2000;
/** Two impacts closer than this are one: a shotgun's pellets land together and would stack into a burst of noise. */
const IMPACT_GAP_SECONDS = 0.02;

/** Tuning values of the lava's gurgle at a draining grate: how near a listener must be (units), the level it holds full, the bed's filter (Hz) and gains. */
const GURGLE_AUDIBLE_UNITS = 500;
const GURGLE_FULL_LEVEL_UNITS = 140;
const GURGLE_BED_HZ = 420;
const GURGLE_BED_GAIN = 0.12;
const GURGLE_POP_GAIN = 0.05;
/** The drowning gurgle under the flood water: one gurgle's length (s) and its level (tuning values, the preview's). */
export const DROWN_GURGLE_SECONDS = 2.2;
const DROWN_BED_HZ = 380;
const DROWN_BED_GAIN = 0.1;
const DROWN_POP_GAIN = 0.1;
/** A shotgun's pellets can open several holes in one duct together; the hiss of one leak stands for them. */
/** The alarm siren, synthesized: the two tones it wails between, the hum under them and its level (tuning values). */
const SIREN_LOW_HZ = 440;
const SIREN_HIGH_HZ = 880;
const SIREN_HUM_HZ = 110;
const SIREN_GAIN = 0.12;
/** The roar of a Tsunami de Zumbis: swells of low noise that climb to this level over a rising drone (tuning values). */
const TSUNAMI_SWELLS = 5;
const TSUNAMI_ROAR_GAIN = 0.55;
/** A cough is at full level this close and falls off beyond it (units). */
const COUGH_FULL_LEVEL_UNITS = 160;
/** Seconds from the first yap of a dog's bark to the second (tuning value). */
const DOG_BARK_GAP_SECONDS = 0.13;
/** A zombie's babble is at full level this close and falls off with distance, the preview's reference distance (units). */
const TALK_FULL_LEVEL_UNITS = 70;

const DUCT_HISS_GAP_SECONDS = 0.25;
/** Tuning values of the hiss of air out of a shot duct: its filter (Hz), peak gain and the distance it holds full level. */
const DUCT_HISS_HIGHPASS_HZ = 2400;
const DUCT_HISS_BAND_HZ = 5200;
const DUCT_HISS_GAIN = 0.16;
/** One Geiger tick: a dry crack of band noise near 4 kHz with a faint square click on top (tuning values). */
const GEIGER_TICK_HZ = 4400;
const GEIGER_TICK_GAIN = 0.25;
const GEIGER_CLICK_GAIN = 0.05;
const DUCT_HISS_FULL_LEVEL_UNITS = 140;
/** Length of the shared noise buffer, in seconds. */
const NOISE_BUFFER_SEC = 4;
/**
 * Music gain at full slider (tuning value): 0.24 is +6 dB over the 0.12 it was, so a station reads clearly at 220 units and
 * still sits under the shots and footsteps close by. The default slider (0.8) gets the same +6 dB.
 */
const MUSIC_BASE_GAIN = 0.24;
const AMBIENT_FULL_LEVEL_UNITS = 40;
const AMBIENT_FADE_SECONDS = 0.25;
const NOISE_OFFSET_MARGIN_SECONDS = 0.5;
const COOK_AUDIBLE_UNITS = 380;
/** How far a hazard's continuous sound (sprinklers, a leak, a cable) carries (units, tuning value). */
const HAZARD_LOOP_AUDIBLE_UNITS = 300;

/* The rescue helicopter's rotor (tuning values): a blade bed that grows with the rotor's speed, and fades with distance. */
const ROTOR_GAIN = 0.09;
const ROTOR_HZ_STOPPED = 260;
const ROTOR_HZ_FULL = 900;
/** Blade passes a second at full speed: four blades at 26 rad/s, about 16 a second. */
const ROTOR_BLADE_HZ_FULL = 16;
const ROTOR_PULSE_DEPTH = 0.35;
const ROTOR_AUDIBLE_UNITS = 1400;
const ROTOR_SMOOTH_SECONDS = 0.25;
const ROTOR_STOP_SECONDS = 1.5;

/** A fly-over passing the base: its level at the closest point and how far it carries (tuning values). */
const FLYBY_FULL_LEVEL_UNITS = 300;

export type AmbientVoice = 'air' | 'water' | 'fan' | 'toyTrain' | 'sprinkler' | 'leak' | 'hum' | CookVoice;

type AmbientFilter =
  | { type: 'bandpass'; hz: number; q: number }
  | { type: 'lowpass' | 'highpass'; hz: number };

interface VoiceSpec {
  filters: readonly [AmbientFilter, AmbientFilter];
  gain: number;
  fadeSeconds: number;
  audibleUnits: number;
  /** Heard only from the floor it sounds on: a kitchen is not heard through the slab by the shop below it. */
  sameFloor?: boolean;
  lfo?: { hz: number; depth: number };
}

export const AMBIENT_VOICES: Record<AmbientVoice, VoiceSpec> = {
  air: {
    // Air through a vent, not a leak: a soft mid band that breathes slowly. 380 Hz at gain 0.05 measured 0.006 RMS and went
    // unheard, a 3.2 kHz band at 0.065 measured 0.020 and sounded like a gas leak; this one measures 0.010.
    filters: [{ type: 'bandpass', hz: 1100, q: 0.4 }, { type: 'lowpass', hz: 2200 }],
    gain: 0.05, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: AIR_AUDIBLE_UNITS,
    lfo: { hz: 0.25, depth: 0.25 },
  },
  fan: {
    // A soft whir at the blade rate. It sat at 110 Hz, below what laptop speakers and most headphones reproduce, so nobody heard it;
    // a 700 Hz band carries more audible energy at the same gain, which stays the lowest of the beds.
    filters: [{ type: 'bandpass', hz: 700, q: 0.7 }, { type: 'lowpass', hz: 1500 }],
    gain: 0.024, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: 210, sameFloor: true,
    lfo: { hz: 3, depth: 0.2 },
  },
  toyTrain: {
    filters: [{ type: 'bandpass', hz: 440, q: 1.2 }, { type: 'lowpass', hz: 950 }],
    gain: 0.026, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: 300, sameFloor: true,
    lfo: { hz: 4, depth: 0.75 },
  },
  boil: {
    filters: [{ type: 'highpass', hz: 950 }, { type: 'bandpass', hz: 2400, q: 0.65 }],
    gain: 0.055, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: COOK_AUDIBLE_UNITS, sameFloor: true,
    lfo: { hz: 5, depth: 0.45 },
  },
  water: {
    filters: [{ type: 'bandpass', hz: 1600, q: 0.5 }, { type: 'lowpass', hz: 5000 }],
    gain: 0.07, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: 640,
    lfo: { hz: 0.7, depth: 0.15 },
  },
  fryer: {
    filters: [{ type: 'highpass', hz: 3000 }, { type: 'bandpass', hz: 6000, q: 0.8 }],
    gain: 0.08, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: COOK_AUDIBLE_UNITS, sameFloor: true,
    lfo: { hz: 13, depth: 0.4 },
  },
  griddle: {
    filters: [{ type: 'highpass', hz: 2200 }, { type: 'bandpass', hz: 8000, q: 0.7 }],
    gain: 0.07, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: COOK_AUDIBLE_UNITS, sameFloor: true,
    lfo: { hz: 7, depth: 0.3 },
  },
  charcoal: {
    filters: [{ type: 'bandpass', hz: 900, q: 0.6 }, { type: 'lowpass', hz: 2500 }],
    gain: 0.07, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: COOK_AUDIBLE_UNITS, sameFloor: true,
    lfo: { hz: 9, depth: 0.5 },
  },
  wood: {
    filters: [{ type: 'lowpass', hz: 1200 }, { type: 'bandpass', hz: 500, q: 0.5 }],
    gain: 0.065, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: COOK_AUDIBLE_UNITS, sameFloor: true,
    lfo: { hz: 4.5, depth: 0.5 },
  },
  // The sprinklers of a sealed room: the spray band of the preview, fluttering as the heads turn.
  sprinkler: {
    filters: [{ type: 'bandpass', hz: 2800, q: 0.8 }, { type: 'lowpass', hz: 7000 }],
    gain: 0.05, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: HAZARD_LOOP_AUDIBLE_UNITS, sameFloor: true,
    lfo: { hz: 6, depth: 0.25 },
  },
  // A pipe, a duct or a tank venting: a soft hiss that puffs, the band of the duct hiss.
  leak: {
    filters: [{ type: 'highpass', hz: 2400 }, { type: 'bandpass', hz: 5200, q: 0.7 }],
    gain: 0.04, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: HAZARD_LOOP_AUDIBLE_UNITS, sameFloor: true,
    lfo: { hz: 0.6, depth: 0.35 },
  },
  // A loose cable: a low buzz at mains rate, so it sounds electric rather than like wind.
  hum: {
    filters: [{ type: 'lowpass', hz: 320 }, { type: 'bandpass', hz: 150, q: 2 }],
    gain: 0.05, fadeSeconds: AMBIENT_FADE_SECONDS, audibleUnits: HAZARD_LOOP_AUDIBLE_UNITS, sameFloor: true,
    lfo: { hz: 100, depth: 0.3 },
  },
};

/** Tuning values of the weather bed and the thunder: filters (Hz), peak gains and timings. */
const WEATHER_RAIN_HIGHPASS_HZ = 1800;
const WEATHER_RAIN_LOWPASS_HZ = 7000;
// Softened by about 40% (0.12, 0.09, 0.022 before): the bed is a mood under the game, never something to concentrate through.
const WEATHER_RAIN_GAIN = 0.07;
const WEATHER_WIND_HZ = 520;
const WEATHER_WIND_GAIN = 0.05;
/** The dense fog's hush: band-limited white noise, kept very low so it is felt more than heard (tuning values). */
const WEATHER_HUSH_HIGHPASS_HZ = 250;
const WEATHER_HUSH_LOWPASS_HZ = 3200;
const WEATHER_HUSH_GAIN = 0.014;
/** The hail: hard grains on the ground and roofs, a bright band that taps as the stones land (tuning values). */
const WEATHER_HAIL_HIGHPASS_HZ = 3000;
const WEATHER_HAIL_LOWPASS_HZ = 9000;
const WEATHER_HAIL_GAIN = 0.06;
const WEATHER_HAIL_TAP_HZ = 9;
const WEATHER_HAIL_TAP_DEPTH = 0.5;
/** The thunder's share of its authored level: a strike should be noticed, not startle. */
const WEATHER_THUNDER_GAIN_SHARE = 0.6;
const WEATHER_GUST_HZ = 0.13;
const WEATHER_GUST_DEPTH = 0.3;
const WEATHER_BED_SMOOTH_SECONDS = 0.8;
const WEATHER_THUNDER_PAN = 0.6;

/** A looping sound that keeps running until stopped. */
export interface AmbientLoop {
  move?(pos: NonNullable<Pos>): void;
  stop(): void;
}

/** The rescue helicopter's rotor loop: `speed` takes the rotor's share (0 still, 1 full flight), `move` its place. */
export interface RotorLoop {
  move(pos: NonNullable<Pos>): void;
  speed(share: number): void;
  stop(): void;
}

/** How one kind of fly-over sounds: its filter, its sweep in pitch, its level, and its blade chop if it has one. */
interface FlybyShape {
  readonly filter: 'bandpass' | 'lowpass';
  readonly hz: number;
  readonly q: number;
  /** The pitch it sweeps up to at the middle of the pass, and back down by the end; 0 for none. */
  readonly sweepHz: number;
  readonly gain: number;
  /** Blade chop: pulses a second and how deep they cut the level; 0 for none. */
  readonly chopHz: number;
  readonly chopDepth: number;
  readonly audibleUnits: number;
}

const FLYBY_SHAPES: Readonly<Record<AircraftKind, FlybyShape>> = {
  jet: { filter: 'bandpass', hz: 700, q: 0.7, sweepHz: 2400, gain: 0.2, chopHz: 0, chopDepth: 0, audibleUnits: 4200 },
  heli: { filter: 'lowpass', hz: 420, q: 0, sweepHz: 0, gain: 0.22, chopHz: 9, chopDepth: 0.5, audibleUnits: 2600 },
};

/** A volcano loop's song, its riser and the riser's level: the nodes `setEruptionTension` drives. */
interface TempoLoop {
  readonly song: AudioBufferSourceNode;
  readonly riser: AudioBufferSourceNode;
  readonly level: GainNode;
}

/** The seed of the riser's noise: the same on every client. */
const RISER_SEED = 1971;

/** Settings volume 0..1 maps to master gain by this factor; the announcer voice reads the same knob back. */
export const MASTER_GAIN_PER_VOLUME = 0.9;

/**
 * All sound effects are synthesized with WebAudio at runtime: no sampled
 * assets, nothing copyrighted, nothing to download.
 */
export class Sfx {
  readonly ctx: AudioContext;
  private master: GainNode;
  private readonly music: GainNode;
  /** The station music's duck: silent in a blackout, lower while the base's radio talks (`setStationDuck`). */
  private readonly stationDuck: GainNode;
  /** The two-way radio's bus: its voice and static go through it (`radioBus`). */
  private readonly radio: GainNode;
  /** The weather bus: the rain, wind, hush and thunder pass through it, so the operator's WEATHER_VOLUME_MAX scales them together. */
  private readonly weather: GainNode;
  private readonly trackClocks = new Map<StationId, {
    serverMs: number; audioSeconds: number; active: number; fadesUntil: number;
  }>();
  private noise: AudioBuffer;
  private wind: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private listenerPos = { x: 0, y: 0, z: 0 };
  private lastImpactAt = -1;
  private lastHissAt = -1;
  private lastPlopAt = -1;
  private weatherBed: { rain: GainNode; wind: GainNode; hush: GainNode; hail: GainNode } | null = null;
  /** Thunder queued and not yet over, so leaving the weather can drop it before it sounds. */
  private readonly thunders = new Set<StereoPannerNode>();
  /** The zombie line being voiced, if any: a new line stops it (`zombieTalk`). */
  private talk: BabbleVoice | null = null;
  /** The volcano song's tension (0..1) and how far its playhead runs ahead of server time, in seconds (`setEruptionTension`). */
  private tension = 0;
  private tempoWarp = 0;
  private tempoAt = 0;
  private readonly tempoLoops = new Set<TempoLoop>();
  private readonly risers = new WeakMap<AudioBuffer, AudioBuffer>();

  private readonly kit: SoundKit;
  private readonly packs = new Map<string, Partial<Sounds>>();
  private packId: string = '';
  private overrides: Partial<Sounds> = {};
  private announcer: Speak | null = null;

  constructor(volume: number, packId: string) {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.music = this.ctx.createGain();
    this.stationDuck = this.ctx.createGain();
    this.music.connect(this.stationDuck).connect(this.master);
    this.radio = this.ctx.createGain();
    this.radio.connect(this.master);
    this.weather = this.ctx.createGain();
    this.weather.gain.value = weatherVolumeGain(WEATHER_VOLUME_MAX_DEFAULT);
    this.weather.connect(this.master);
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(this.ctx.destination);
    this.setVolume(volume);
    // Bursts start up to 1.5 s into this buffer and play at up to 1.2x, so 4 s
    // still leaves over 1.2 s for the longest tail (sniper).
    const len = this.ctx.sampleRate * NOISE_BUFFER_SEC;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.kit = {
      ctx: this.ctx,
      master: this.master,
      out: this.out.bind(this),
      noiseBurst: this.noiseBurst.bind(this),
      tone: this.tone.bind(this),
      release: this.release.bind(this),
    };
    this.setPack(DEFAULT_SOUND_PACK);
    this.setPack(packId);
  }

  setPack(id: string): boolean {
    const pack = findSoundPack(id);
    if (!pack || id === this.packId) return false;
    let overrides = this.packs.get(id);
    if (!overrides) {
      overrides = pack.create(this.kit);
      this.packs.set(id, overrides);
    }
    this.packId = id;
    this.overrides = overrides;
    return true;
  }

  flag(action: 'take' | 'capture' | 'return', ownTeam: boolean): void {
    (this.overrides.flag ?? flagVoice(this.kit))(action, ownTeam);
  }

  resume(): void {
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }

  setVolume(v: number): void {
    this.master.gain.value = v * MASTER_GAIN_PER_VOLUME;
  }

  /** The operator's ceiling for the weather, in percent of its old full level (WEATHER_VOLUME_MAX), from the welcome message. */
  setWeatherVolume(percent: number): void {
    this.weather.gain.value = weatherVolumeGain(percent);
  }

  setMusicVolume(volume: number): void {
    this.music.gain.value = volume * MUSIC_BASE_GAIN;
  }

  /** The two-way radio's bus, where its voice and static are played. */
  radioBus(): AudioNode {
    return this.radio;
  }

  /** The station music's duck, smoothly: 0 silences it (a blackout), 0.3 lowers it while the radio talks. */
  setStationDuck(gain: number): void {
    this.stationDuck.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.12);
  }

  /** The two-way radio's own gain, dipped by interference. */
  setRadioGain(gain: number): void {
    this.radio.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.06);
  }

  setListener(x: number, y: number, z: number, fx: number, fy: number, fz: number): void {
    const l = this.ctx.listener;
    this.listenerPos = { x, y, z };
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setValueAtTime(x, t);
      l.positionY.setValueAtTime(y, t);
      l.positionZ.setValueAtTime(z, t);
      l.forwardX.setValueAtTime(fx, t);
      l.forwardY.setValueAtTime(fy, t);
      l.forwardZ.setValueAtTime(fz, t);
      l.upX.setValueAtTime(0, t);
      l.upY.setValueAtTime(1, t);
      l.upZ.setValueAtTime(0, t);
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  /** Output node for a sound: positional (with distance muffling) or direct. */
  private out(pos: Pos, ref = 220): AudioNode {
    if (!pos) return this.master;
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.1;
    p.maxDistance = 8000;
    p.positionX.value = pos.x;
    p.positionY.value = pos.y;
    p.positionZ.value = pos.z;
    const dist = Math.hypot(pos.x - this.listenerPos.x, pos.y - this.listenerPos.y, pos.z - this.listenerPos.z);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.max(900, 16000 - dist * 7);
    lp.connect(p).connect(this.master);
    this.release(p, lp);
    return lp;
  }

  /**
   * Every sound builds fresh nodes. Once it has stopped they are cut from the
   * graph, otherwise a long match keeps thousands of finished panners and
   * filters connected to the master bus.
   */
  private release(...nodes: AudioNode[]): void {
    setTimeout(() => {
      for (const n of nodes) n.disconnect();
    }, VOICE_LIFETIME_MS);
  }

  private noiseBurst(dest: AudioNode, t: number, freq: number, q: number, attack: number, decay: number, gain: number, type: BiquadFilterType = 'bandpass'): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + attack + decay + 0.05);
    // Cut when it has played, not after a fixed lifetime: a burst can be queued seconds ahead (a far thunder).
    src.onended = () => {
      src.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }

  private tone(dest: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: number, attack = 0.002): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.05);
    this.release(o, g);
  }

  shot(weapon: WeaponId, pos: Pos, heavy = false): void {
    if (this.overrides.shot) return this.overrides.shot(weapon, pos, heavy);
    const t = this.ctx.currentTime;
    const { voice: v, family } = renderSpec(weapon);
    if (!v) {
      const out = this.out(pos, 120);
      this.noiseBurst(out, t, heavy ? 700 : 1100, 0.6, 0.005, heavy ? 0.22 : 0.14, 0.35, 'bandpass');
      return;
    }
    const out = this.out(pos, 260);
    const g = pos ? v.gain : v.gain * 0.75;
    this.noiseBurst(out, t, v.crack, 1.2, 0.0008, 0.025, g * 0.8, 'highpass');
    this.noiseBurst(out, t, v.noiseFreq * (0.95 + Math.random() * 0.1), v.noiseQ, 0.001, v.decay, g, 'bandpass');
    this.tone(out, t, 'sine', v.thump * 1.6, v.thump * 0.6, v.thumpDecay, g * 0.9);
    this.noiseBurst(out, t + 0.01, 600, 0.4, 0.02, v.tail, g * 0.18, 'lowpass');
    if (family === 'sniper' || family === 'shotgun') {
      // bolt / pump mechanics after the shot (only audible up close)
      const mech = pos ? out : this.master;
      this.noiseBurst(mech, t + 0.42, 2600, 2, 0.002, 0.04, 0.12);
      this.noiseBurst(mech, t + 0.58, 1900, 2, 0.002, 0.05, 0.12);
    }
  }

  spray(pos: Pos, last: boolean): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 160);
    [2800, 3600, 3100].forEach((freq, i) => this.noiseBurst(out, t + i * 0.05, freq, 3, 0.001, 0.018, 0.1));
    this.noiseBurst(out, t + 0.15, 6000, 0.7, 0.015, 0.9, 0.16);
    if (last) {
      for (const burst of SPRAY_EMPTY_BURSTS) {
        this.noiseBurst(out, t + burst.delaySeconds, burst.frequencyHz, 3, 0.001, burst.durationSeconds, burst.gain);
      }
    }
  }

  /** A bullet landing on `surface`. Pellets of one blast land together, so a short gap keeps a shotgun from stacking into noise. */
  impact(surface: Surface, pos: Pos): void {
    const now = this.ctx.currentTime;
    if (now - this.lastImpactAt < IMPACT_GAP_SECONDS) return;
    this.lastImpactAt = now;
    const out = this.out(pos, 200);
    const jitter = 0.9 + Math.random() * 0.2;
    for (const layer of IMPACT_SOUND[surface]) {
      if (layer.kind === 'noise') this.noiseBurst(out, now, layer.hz * jitter, layer.q, layer.attack ?? 0.001, layer.decay, layer.gain, layer.filter);
      else this.tone(out, now, layer.wave, layer.from * jitter, layer.to * jitter, layer.seconds, layer.gain);
    }
  }

  /** A round going into lava: a wet, low plop, its pitch falling under a soft bubble. Throttled, so one blast plops once. */
  lavaPlop(pos: Pos): void {
    const now = this.ctx.currentTime;
    if (now - this.lastPlopAt < LAVA_PLOP_GAP_SECONDS) return;
    this.lastPlopAt = now;
    const out = this.out(pos, 200);
    const jitter = 0.9 + Math.random() * 0.2;
    this.tone(out, now, 'sine', 240 * jitter, 70 * jitter, 0.2, 0.32, 0.004);
    this.noiseBurst(out, now, 420 * jitter, 0.7, 0.002, 0.14, 0.2, 'lowpass');
  }

  /** Air hissing out of a shot duct for as long as the leak lasts: bright noise that swells and fades with the puffs. */
  ductHiss(pos: Pos): void {
    const now = this.ctx.currentTime;
    if (this.ctx.state !== 'running' || now - this.lastHissAt < DUCT_HISS_GAP_SECONDS) return;
    this.lastHissAt = now;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const high = this.ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = DUCT_HISS_HIGHPASS_HZ;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = DUCT_HISS_BAND_HZ;
    band.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setValueCurveAtTime(ductHissCurve().map((level) => level * DUCT_HISS_GAIN), now, DUCT_LEAK_SECONDS);
    src.connect(high).connect(band).connect(gain).connect(this.out(pos, DUCT_HISS_FULL_LEVEL_UNITS));
    // The shared noise buffer is 4 s and the start offset at most 1.5 s, so a 2 s leak never runs off its end.
    src.start(now, Math.random() * 1.5);
    src.stop(now + DUCT_LEAK_SECONDS + 0.05);
    setTimeout(() => {
      for (const n of [src, high, band, gain]) n.disconnect();
    }, DUCT_LEAK_SECONDS * 1000 + VOICE_LIFETIME_MS);
  }

  footstep(pos: Pos, loud = 1): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 160);
    this.noiseBurst(out, t, 420 + Math.random() * 400, 1.4, 0.004, 0.07, 0.22 * loud);
    this.tone(out, t, 'sine', 95, 60, 0.06, 0.12 * loud);
  }

  slide(pos: Pos = null): void {
    this.noiseBurst(this.out(pos, 160), this.ctx.currentTime, 850, 0.7, 0.012, 0.18, 0.18);
  }

  /** Lighter than a footstep on a floor: a soft slosh of low noise with a short dip. */
  wetStep(pos: Pos, loud = 1): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 160);
    this.noiseBurst(out, t, 900 + Math.random() * 500, 0.9, 0.006, 0.11, 0.16 * loud);
    this.tone(out, t, 'sine', 330, 170, 0.07, 0.07 * loud);
  }

  /** Feet or a landing into water: a burst of noise, a bright spatter and a falling blip. */
  splash(heavy: boolean, pos: Pos = null): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 200);
    const gain = heavy ? 1 : 0.7;
    this.noiseBurst(out, t, 1500, 0.7, 0.004, 0.4, 0.3 * gain);
    this.noiseBurst(out, t + 0.03, 3600, 1.2, 0.004, 0.22, 0.12 * gain);
    this.tone(out, t, 'sine', 760, 230, 0.16, 0.12 * gain);
  }

  jump(): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, 700, 1, 0.005, 0.08, 0.08);
  }

  land(heavy: boolean, pos: Pos = null): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 160);
    this.tone(out, t, 'sine', heavy ? 120 : 90, 45, heavy ? 0.18 : 0.1, heavy ? 0.35 : 0.18);
    this.noiseBurst(out, t, 500, 0.8, 0.004, heavy ? 0.15 : 0.08, heavy ? 0.25 : 0.14);
  }

  /**
   * The server room alarm: a two-tone wail that rises and falls `wails` times over `seconds`, with a low hum under it.
   * Everything is synthesized here, so no file is shipped. Heard everywhere, like the gale call, so it has no position.
   */
  siren(seconds: number, wails: number): void {
    const t = this.ctx.currentTime;
    const step = seconds / wails;
    for (let i = 0; i < wails; i++) {
      const at = t + i * step;
      this.tone(this.master, at, 'sawtooth', SIREN_LOW_HZ, SIREN_HIGH_HZ, step * 0.5, SIREN_GAIN, 0.04);
      this.tone(this.master, at + step * 0.5, 'sawtooth', SIREN_HIGH_HZ, SIREN_LOW_HZ, step * 0.5, SIREN_GAIN, 0.04);
    }
    this.tone(this.master, t, 'sine', SIREN_HUM_HZ, SIREN_HUM_HZ, seconds, SIREN_GAIN * 0.5, 0.2);
  }

  /**
   * A Tsunami de Zumbis on its way: a low roar that grows for `seconds` under the siren, then the announcer's call. The
   * roar is several swells, since one noise burst is cut at the end of the shared buffer.
   */
  tsunami(seconds: number): void {
    const t = this.ctx.currentTime;
    const step = seconds / TSUNAMI_SWELLS;
    for (let i = 0; i < TSUNAMI_SWELLS; i++) {
      this.noiseBurst(this.master, t + i * step, 150 + i * 25, 0.6, step * 0.5, step * 0.6, (TSUNAMI_ROAR_GAIN * (i + 1)) / TSUNAMI_SWELLS, 'lowpass');
    }
    this.tone(this.master, t, 'sawtooth', 38, 86, seconds, TSUNAMI_ROAR_GAIN * 0.25, seconds * 0.8);
    if (this.announcer) announceLine(this.announcer, Math.min(1, this.master.gain.value / MASTER_GAIN_PER_VOLUME), TSUNAMI_CALL);
  }

  /** One human cough: two bursts, the second weaker. `speaker` sets the voice's pitch and formants, so people differ. */
  cough(pos: Pos, speaker: number): void {
    const voice = mulberry32(speaker + 1);
    const pitch = 115 + voice() * 120;
    const throat = 650 + voice() * 450;
    const mouth = throat * (1.9 + voice() * 0.9);
    const t = this.ctx.currentTime;
    const out = this.out(pos, COUGH_FULL_LEVEL_UNITS);
    this.coughBurst(out, t, 0.9, pitch, throat, mouth, 0.11);
    this.coughBurst(out, t + 0.36 + voice() * 0.1, 0.68, pitch * 0.93, throat * 1.06, mouth, 0.1);
  }

  /** One burst of a cough: breath through three formant bands, a short buzzing voice and the plosive that opens it. */
  private coughBurst(out: AudioNode, t: number, level: number, pitch: number, throat: number, mouth: number, seconds: number): void {
    for (const [hz, q] of [[throat, 6], [mouth, 9], [mouth * 1.7, 12]] as const) this.noiseBurst(out, t, hz, q, 0.012, seconds, 0.5 * level);
    const buzz = this.ctx.createBiquadFilter();
    buzz.type = 'bandpass';
    buzz.frequency.value = throat;
    buzz.Q.value = 4;
    buzz.connect(out);
    this.release(buzz);
    this.tone(buzz, t, 'sawtooth', pitch * 1.1, pitch * 0.85, seconds * 1.1, 0.35 * level, 0.008);
    this.noiseBurst(out, t, 1100, 0.7, 0.002, 0.04, 0.45 * level, 'lowpass');
  }

  /**
   * A zombie's line of zombie process, voiced where it stands (`babble-voice.ts`). One line is voiced at a time: the next
   * one cuts the last short. It is quieter with distance, like the other sounds of the yard.
   */
  zombieTalk(pos: Pos, text: string, speaker: number): void {
    this.talk?.stop();
    this.talk = startBabble(this.ctx, this.out(pos, TALK_FULL_LEVEL_UNITS), this.noise, text, speaker, talkLineMs(text) / 1000);
  }

  /** Cuts the line being voiced, when the round ends. */
  silenceTalk(): void {
    this.talk?.stop();
    this.talk = null;
  }

  /** An infected player hitting the floor: a dull body thud with a groan over it. */
  infectedFall(pos: Pos): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 220);
    this.tone(out, t, 'sine', 110, 40, 0.26, 0.34, 0.006);
    this.noiseBurst(out, t, 320, 0.7, 0.006, 0.2, 0.2, 'lowpass');
    this.tone(out, t + 0.04, 'sawtooth', 150, 70, 0.5, 0.1, 0.05);
  }

  /** A survivor rising on the zombie side: a rising growl out of the groan. */
  infectedRise(pos: Pos): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 260);
    this.tone(out, t, 'sawtooth', 70, 190, 0.7, 0.16, 0.08);
    this.noiseBurst(out, t + 0.1, 500, 0.9, 0.05, 0.5, 0.14, 'lowpass');
  }

  /** A dose taken from an antidote cabinet: the latch, the hiss of the injector and a clean confirmation beep. */
  antidote(pos: Pos): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 180);
    this.noiseBurst(out, t, 2400, 2.4, 0.002, 0.04, 0.16);
    this.noiseBurst(out, t + 0.08, 5200, 0.8, 0.01, 0.22, 0.12, 'highpass');
    this.tone(out, t + 0.3, 'triangle', 880, 1320, 0.14, 0.18, 0.004);
  }

  hitmarker(): void {
    const t = this.ctx.currentTime;
    this.tone(this.master, t, 'triangle', 1700, 1500, 0.05, 0.16);
  }

  headshot(): void {
    const t = this.ctx.currentTime;
    this.tone(this.master, t, 'sine', 2350, 2300, 0.35, 0.18);
    this.tone(this.master, t, 'sine', 3920, 3900, 0.22, 0.09);
    this.noiseBurst(this.master, t, 5000, 2, 0.001, 0.03, 0.12);
  }

  /** Turns the spoken kill-streak announcer on or off, on top of whichever sound pack is chosen. */
  setAnnouncer(on: boolean): void {
    this.announcer = on ? (this.announcer ?? browserSpeaker()) : null;
  }

  /** A kill by the local player: the pack's stinger for the tier, and the announcer says `voice` (the no-scope or streak call), or the headshot line. */
  kill(streak: number, sound: StreakSound, voice: string | null, headshot = false): void {
    this.killSound(streak, sound);
    if (this.announcer) announceStreak(voice, this.announcer, Math.min(1, this.master.gain.value / MASTER_GAIN_PER_VOLUME), headshot);
  }

  /** The round's first kill: the fanfare replaces the single-kill stinger, and the voice follows the announcer setting. */
  firstBlood(): void {
    (this.overrides.firstBlood ?? firstBloodVoice(this.kit))();
    if (this.announcer) announceFirstBlood(this.announcer, Math.min(1, this.master.gain.value / MASTER_GAIN_PER_VOLUME));
  }

  /** A gale is starting to build: the announcer voice calls it, when the announcer setting is on. */
  galeCall(): void {
    if (this.announcer) announceLine(this.announcer, Math.min(1, this.master.gain.value / MASTER_GAIN_PER_VOLUME), GALE_CALL);
  }

  /** The local gun jammed: the announcer voice shouts the taunt, when the announcer setting is on. */
  jamTaunt(): void {
    if (this.announcer) announceLine(this.announcer, Math.min(1, this.master.gain.value / MASTER_GAIN_PER_VOLUME), JAM_TAUNT);
  }

  private killSound(streak: number, sound: StreakSound): void {
    if (this.overrides.kill) return this.overrides.kill(streak, sound);
    const t = this.ctx.currentTime;
    const base = 660 * 2 ** (Math.min(streak - 1, 5) / 12);
    this.tone(this.master, t, 'sine', base, base, 0.18, 0.2);
    this.tone(this.master, t + 0.08, 'sine', base * 1.5, base * 1.5, 0.3, 0.2);
  }

  /** One deep breath of a winded player: a slow airy draw in, or a longer, lower push out. */
  breath(breath: Breath, loud: number, seconds: number): void {
    const voice = breathVoice(breath, loud, seconds, Math.random());
    if (voice.gain <= 0) return;
    const t = this.ctx.currentTime;
    const end = t + voice.attack + voice.release;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(voice.gain, t + voice.attack);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    const nodes: AudioNode[] = [env];
    const branch = (type: BiquadFilterType, from: number, to: number, q: number, weight: number) => {
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, t);
      filter.frequency.linearRampToValueAtTime(to, end);
      const level = this.ctx.createGain();
      level.gain.value = weight;
      src.connect(filter).connect(level).connect(env);
      nodes.push(filter, level);
    };
    for (const f of voice.formants) branch('bandpass', f.from, f.to, f.q, f.weight);
    if (voice.chest.weight > 0) branch('lowpass', voice.chest.freq, voice.chest.freq, 0.7, voice.chest.weight);
    env.connect(this.master);
    src.start(t, Math.random() * 1.5);
    src.stop(end + 0.05);
    src.onended = () => {
      src.disconnect();
      for (const node of nodes) node.disconnect();
    };
  }

  hurt(): void {
    const t = this.ctx.currentTime;
    this.tone(this.master, t, 'sine', 160, 70, 0.14, 0.3);
    this.noiseBurst(this.master, t, 300, 0.7, 0.003, 0.12, 0.2);
  }

  dryFire(): void {
    this.noiseBurst(this.master, this.ctx.currentTime, 3000, 3, 0.001, 0.03, 0.15);
  }

  reload(weapon: WeaponId, cue: ReloadCue, pos: Pos = null): void {
    playReloadCue(this.kit, weapon, cue, pos);
  }

  /** Scope zoom click, like the CS 1.6 zoom sound. */
  zoom(): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, 3600, 4, 0.001, 0.025, 0.16);
    this.tone(this.master, t, 'square', 900, 700, 0.03, 0.035);
  }

  deploy(): void {
    this.noiseBurst(this.master, this.ctx.currentTime, 2200, 2, 0.002, 0.06, 0.1);
  }

  airdrop(): void {
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const o = this.ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(380, t + i * 0.9);
      o.frequency.linearRampToValueAtTime(820, t + i * 0.9 + 0.75);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.9);
      g.gain.exponentialRampToValueAtTime(0.08, t + i * 0.9 + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.9 + 0.85);
      o.connect(f).connect(g).connect(this.master);
      o.start(t + i * 0.9);
      o.stop(t + i * 0.9 + 0.9);
      this.release(o, f, g);
    }
  }

  /** A soft chime, at the viewer or placed where it sounds (a base find or cache). */
  loot(pos: Pos = null): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 260);
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(out, t + i * 0.06, 'triangle', f, f, 0.25, 0.14));
  }

  /** A bag taken off the floor in LMS or Gincana: a magazine clack, and a bolt rack too when the taker swapped guns. */
  bagTake(swap: boolean): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, 2600, 3, 0.001, 0.03, 0.16, 'highpass');
    this.tone(this.master, t, 'square', 1400, 900, 0.05, 0.05);
    if (!swap) return;
    this.noiseBurst(this.master, t + 0.13, 1900, 2, 0.002, 0.07, 0.14);
    this.tone(this.master, t + 0.13, 'triangle', 700, 420, 0.08, 0.07);
  }

  /** A gun jams: the trigger falls on an empty chamber with a dry metallic click. */
  jam(pos: Pos = null): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 320);
    this.noiseBurst(out, t, 3200, 4, 0.001, 0.02, 0.2, 'highpass');
    this.tone(out, t, 'square', 1800, 900, 0.035, 0.05);
  }

  /** One shot of a base turret: a sharp crack over a low thump. `share` is the crowd's quieter share with distance. */
  turretFire(pos: Pos, share = 1): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 500);
    this.noiseBurst(out, t, 2600, 2.5, 0.001, 0.05, 0.7 * share, 'bandpass');
    this.tone(out, t, 'sine', 140, 60, 0.12, 0.5 * share);
  }

  /** A round stopped by a shield: a short metal clang with a ring after it. */
  block(pos: Pos = null): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 320);
    this.noiseBurst(out, t, 3400, 3, 0.001, 0.03, 0.2, 'highpass');
    this.tone(out, t, 'sine', 1900, 1850, 0.22, 0.09);
    this.tone(out, t + 0.01, 'triangle', 2950, 2900, 0.16, 0.05);
  }

  /** One rap on a jammed gun: the flat of the hand on the receiver, a dull thump. */
  jamRap(): void {
    const t = this.ctx.currentTime;
    this.tone(this.master, t, 'sine', 160, 70, 0.09, 0.22);
    this.noiseBurst(this.master, t, 500, 1.5, 0.002, 0.04, 0.12, 'lowpass');
  }

  /** The last rap clears the jam: the bolt snaps home. */
  jamClear(pos: Pos = null): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 320);
    this.noiseBurst(out, t, 2400, 3, 0.001, 0.025, 0.18);
    this.tone(out, t + 0.06, 'triangle', 900, 1300, 0.05, 0.08);
  }

  /** Armed bug ticking: a short blip that gets higher as the fuse burns down (urgency 0..1). */
  bombBeep(pos: Pos, urgency: number): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 320);
    const f = 1000 + urgency * 900;
    this.tone(out, t, 'square', f, f, 0.07, 0.07 + urgency * 0.05);
  }

  rushBeep(pos: Pos, urgency: number): void {
    const start = this.ctx.currentTime;
    const out = this.out(pos, 320);
    const frequency = 1400 + urgency * 900;
    const gain = 0.07 + urgency * 0.05;
    this.tone(out, start, 'square', frequency, frequency, 0.04, gain);
    this.tone(out, start + 0.06, 'square', frequency * 1.15, frequency * 1.15, 0.04, gain);
  }

  blackFriday(): void {
    const start = this.ctx.currentTime;
    this.noiseBurst(this.master, start, 2300, 2, 0.001, 0.065, 0.14);
    this.tone(this.master, start + 0.06, 'sine', 2350, 2320, 0.27, 0.16);
    this.tone(this.master, start + 0.06, 'sine', 3900, 3880, 0.19, 0.08);
    this.tone(this.master, start + 0.19, 'triangle', 500, 1450, 0.35, 0.14, 0.03);
  }

  boom(pos: Pos): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 700);
    this.tone(out, t, 'sine', 110, 28, 1.1, 0.9);
    this.noiseBurst(out, t, 220, 0.5, 0.004, 1.1, 0.7, 'lowpass');
    this.noiseBurst(out, t, 1400, 0.7, 0.002, 0.35, 0.45, 'bandpass');
  }

  /** One keystroke on the bug's keyboard; played in quick runs while someone plants or defuses. */
  keystroke(pos: Pos): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 260);
    this.noiseBurst(out, t, 3200 + Math.random() * 1800, 2.5, 0.001, 0.035, 0.22, 'bandpass');
    this.tone(out, t, 'square', 180, 120, 0.02, 0.03);
  }

  /** The warning: a siren that sweeps up and down over a low rumble, for the climb. */
  eruptionSiren(): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, 140, 0.6, 0.05, 2.6, 0.3, 'lowpass');
    this.tone(this.master, t, 'sawtooth', 620, 1180, 0.8, 0.1);
    this.tone(this.master, t + 0.8, 'sawtooth', 1180, 620, 0.8, 0.1);
    this.tone(this.master, t + 1.6, 'sawtooth', 620, 1180, 0.8, 0.1);
  }

  /** The flood: a long roar of low noise with a deep body under it. */
  /** Catching fire: a muffled roar of flame, low and long, with a little hiss on top. */
  burnRoar(): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, 320, 0.5, 0.08, 1.2, 0.4, 'lowpass');
    this.noiseBurst(this.master, t, 760, 0.6, 0.1, 0.9, 0.16);
  }

  /** A crackle of burning under the player: a few short bright clicks. */
  burnCrackle(pos: Pos = null): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 300);
    for (let i = 0; i < 3; i++) this.noiseBurst(out, t + i * 0.04 + Math.random() * 0.05, 2600 + Math.random() * 2200, 2.2, 0.001, 0.03, 0.1);
  }

  eruptionRoar(): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, 260, 0.5, 0.2, 2.8, 0.7, 'lowpass');
    this.noiseBurst(this.master, t, 900, 0.7, 0.3, 2.4, 0.35);
    this.tone(this.master, t, 'sine', 70, 38, 2.6, 0.5, 0.2);
  }

  /** The lava running down the grates: a low wet bed under bubble pops that thin out, heard only near a grate. */
  eruptionGurgle(points: readonly NonNullable<Pos>[]): void {
    const listener = this.listenerPos;
    if (!listener) return;
    const t = this.ctx.currentTime;
    for (const pos of points) {
      const dx = pos.x - listener.x;
      const dz = pos.z - listener.z;
      if (dx * dx + dz * dz > GURGLE_AUDIBLE_UNITS * GURGLE_AUDIBLE_UNITS) continue;
      const out = this.out(pos, GURGLE_FULL_LEVEL_UNITS);
      this.noiseBurst(out, t, GURGLE_BED_HZ, 0.6, 0.3, GURGLE_SECONDS, GURGLE_BED_GAIN, 'lowpass');
      for (const b of gurgleBubbles(Math.random)) this.tone(out, t + b.at, 'sine', b.hz, b.hz * 1.9, b.seconds, GURGLE_POP_GAIN, 0.003);
      setTimeout(() => out.disconnect(), (GURGLE_SECONDS + 0.5) * 1000);
    }
  }

  /** The lava sinking back: a low, thin hiss that fades. */
  eruptionHiss(): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, 5200, 0.8, 0.3, 1.5, 0.12, 'highpass');
  }

  /** A small eruption: a low thump under the spit, with no siren and no shake. */
  volcanoThump(): void {
    const t = this.ctx.currentTime;
    this.tone(this.master, t, 'sine', 58, 26, 0.9, 0.5, 0.01);
    this.noiseBurst(this.master, t, 180, 0.6, 0.01, 0.7, 0.25, 'lowpass');
  }

  bombTaken(): void {
    const t = this.ctx.currentTime;
    this.tone(this.master, t, 'triangle', 660, 660, 0.09, 0.12);
    this.tone(this.master, t + 0.08, 'triangle', 990, 990, 0.12, 0.12);
  }

  denied(): void {
    const t = this.ctx.currentTime;
    this.tone(this.master, t, 'square', 220, 160, 0.12, 0.08);
    this.tone(this.master, t + 0.13, 'square', 180, 130, 0.14, 0.08);
  }

  /** A card the door or the lift refused: the low buzz of a reader (190 to 150 Hz, the preview's). */
  cardDenied(): void {
    this.tone(this.master, this.ctx.currentTime, 'square', 190, 150, 0.14, 0.07);
  }

  /** A card accepted at a reader: the two-note chirp (1240 to 1660 Hz, the preview's). */
  cardAccepted(): void {
    this.tone(this.master, this.ctx.currentTime, 'triangle', 1240, 1660, 0.14, 0.12);
  }

  /** A card picked up from the floor: the short beep (880 to 1320 Hz, the preview's). */
  cardPicked(): void {
    this.tone(this.master, this.ctx.currentTime, 'sine', 880, 1320, 0.12, 0.12);
  }

  /** The power going out: a falling tone, quiet and not positional, since the whole base hears it. */
  powerDown(): void {
    this.tone(this.master, this.ctx.currentTime, 'sine', 220, 60, 1.2, 0.12, 0.02);
  }

  /** The power coming back: a rising tone and a click. */
  powerUp(): void {
    const t = this.ctx.currentTime;
    this.tone(this.master, t, 'sine', 60, 220, 0.8, 0.1, 0.02);
    this.tone(this.master, t + 0.8, 'triangle', 660, 660, 0.08, 0.08);
  }

  /** A door, shutter or grille starting to move, where it is: a slide, a rattle of guides or a wire-grille clang. */
  barrierMoved(kind: BarrierKind, at: Vec3): void {
    const t = this.ctx.currentTime;
    const out = this.out(at, 160);
    if (kind === 'fire') {
      this.noiseBurst(out, t, 900, 1.2, 0.01, 0.9, 0.12);
      for (let i = 0; i < 4; i++) this.tone(out, t + i * 0.12, 'square', 320, 260, 0.05, 0.04);
    } else if (kind === 'grille') {
      this.tone(out, t, 'square', 1400, 900, 0.08, 0.05);
      this.noiseBurst(out, t, 2600, 1.5, 0.004, 0.1, 0.05);
    } else {
      this.tone(out, t, 'sine', 90, 60, 0.45, 0.12, 0.03);
      this.noiseBurst(out, t, 700, 0.8, 0.03, 0.4, 0.06, 'lowpass');
    }
  }

  /** A door or grille clawed open by zombies: a crash and a low sawtooth fall. */
  barrierBroken(at: Vec3): void {
    const t = this.ctx.currentTime;
    const out = this.out(at, 200);
    this.noiseBurst(out, t, 300, 0.7, 0.005, 0.8, 0.3, 'lowpass');
    this.tone(out, t, 'sawtooth', 80, 40, 0.5, 0.12, 0.004);
  }

  /** A called cab setting off: a quiet motor hum, positional, under the doors. */
  liftMotor(at: Vec3): void {
    const t = this.ctx.currentTime;
    const out = this.out(at, 220);
    this.tone(out, t, 'sawtooth', 62, 58, 1.4, 0.03, 0.2);
    this.noiseBurst(out, t, 180, 0.6, 0.1, 1.2, 0.03, 'lowpass');
  }

  beep(high = false): void {
    this.tone(this.master, this.ctx.currentTime, 'sine', high ? 1320 : 880, high ? 1320 : 880, 0.12, 0.15);
  }

  fanfare(): void {
    const t = this.ctx.currentTime;
    [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => {
      this.tone(this.master, t + i * 0.13, 'triangle', f, f, 0.32, 0.16);
      this.tone(this.master, t + i * 0.13, 'sine', f / 2, f / 2, 0.32, 0.08);
    });
  }

  click(): void {
    this.tone(this.master, this.ctx.currentTime, 'sine', 1200, 900, 0.04, 0.06);
  }

  /** Under the flood water: a muffled wash with bubbles rising through it, thinning out. Not placed: it is in the viewer's ears. */
  drownGurgle(): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, DROWN_BED_HZ, 0.7, 0.3, DROWN_GURGLE_SECONDS, DROWN_BED_GAIN, 'lowpass');
    for (const b of gurgleBubbles(Math.random, DROWN_GURGLE_SECONDS)) this.tone(this.master, t + b.at, 'sine', b.hz, b.hz * 1.9, b.seconds, DROWN_POP_GAIN, 0.003);
  }

  /** One tick of the Geiger counter, its own sound, not the common click. Not placed: it is on the viewer. */
  geiger(): void {
    const t = this.ctx.currentTime;
    this.noiseBurst(this.master, t, GEIGER_TICK_HZ * (0.85 + 0.3 * Math.random()), 1.1, 0.0003, 0.0026, GEIGER_TICK_GAIN);
    this.tone(this.master, t, 'square', 2200, 1600, 0.003, GEIGER_CLICK_GAIN, 0.0002);
  }

  /** A jet or helicopter going down: a whine that falls in pitch as it comes in, placed at the crash. */
  crashWhine(kind: AircraftKind, pos: Pos): void {
    const now = this.ctx.currentTime;
    const out = this.out(pos);
    const { hz, endHz, seconds } = crashWhineOf(kind);
    this.tone(out, now, 'sawtooth', hz, endHz, seconds, 0.06, 0.05);
    this.tone(out, now, 'sine', hz / 2, endHz / 2, seconds, 0.04, 0.05);
  }

  /** The branch-eating dog's bark: two short yaps, the pitch falling, a little noise on each. Placed at the dog. */
  dogBark(pos: Pos): void {
    const now = this.ctx.currentTime;
    const out = this.out(pos);
    const jitter = 0.95 + Math.random() * 0.1;
    for (const [at, level] of [[0, 1], [DOG_BARK_GAP_SECONDS, 0.8]] as const) {
      this.tone(out, now + at, 'sawtooth', 330 * jitter, 190 * jitter, 0.08, 0.1 * level, 0.003);
      this.noiseBurst(out, now + at, 1400 * jitter, 1.2, 0.002, 0.05, 0.08 * level);
    }
  }

  /** Continuous wind while skydiving; level 0..1. */
  setWind(level: number): void {
    if (level <= 0.001) {
      if (this.wind) {
        this.wind.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
      }
      return;
    }
    if (!this.wind) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.6;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.master);
      src.start();
      this.wind = { src, gain, filter };
    }
    const t = this.ctx.currentTime;
    this.wind.gain.gain.setTargetAtTime(0.05 + level * 0.18, t, 0.1);
    this.wind.filter.frequency.setTargetAtTime(400 + level * 900, t, 0.1);
  }

  /**
   * The weather bed of a map with weather: a hiss of rain, a gusting wind and the hush of a dense fog, none positional,
   * each 0..1. Its gains ease toward the new levels, so a climate change is a slow fade. Called at the HUD rate, never
   * per frame.
   */
  setWeatherBed({ rain, wind, hush, hail }: WeatherBedLevels): void {
    if (!this.weatherBed) {
      if (rain <= 0.001 && wind <= 0.001 && hush <= 0.001 && hail <= 0.001) return;
      this.weatherBed = this.startWeatherBed();
    }
    const t = this.ctx.currentTime;
    this.weatherBed.rain.gain.setTargetAtTime(rain * WEATHER_RAIN_GAIN, t, WEATHER_BED_SMOOTH_SECONDS);
    this.weatherBed.wind.gain.setTargetAtTime(wind * WEATHER_WIND_GAIN, t, WEATHER_BED_SMOOTH_SECONDS);
    this.weatherBed.hush.gain.setTargetAtTime(hush * WEATHER_HUSH_GAIN, t, WEATHER_BED_SMOOTH_SECONDS);
    this.weatherBed.hail.gain.setTargetAtTime(hail * WEATHER_HAIL_GAIN, t, WEATHER_BED_SMOOTH_SECONDS);
  }

  private startWeatherBed(): { rain: GainNode; wind: GainNode; hush: GainNode; hail: GainNode } {
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.noise;
    rainSrc.loop = true;
    const rain = this.ctx.createGain();
    rain.gain.value = 0;
    rainSrc.connect(this.ambientFilter({ type: 'highpass', hz: WEATHER_RAIN_HIGHPASS_HZ })).connect(this.ambientFilter({ type: 'lowpass', hz: WEATHER_RAIN_LOWPASS_HZ })).connect(rain).connect(this.weather);

    // The gust is a slow swell on a gain of its own, so the wind level still scales it from zero.
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noise;
    windSrc.loop = true;
    const gust = this.ctx.createGain();
    const swell = this.ctx.createOscillator();
    const swellDepth = this.ctx.createGain();
    swell.frequency.value = WEATHER_GUST_HZ;
    swellDepth.gain.value = WEATHER_GUST_DEPTH;
    swell.connect(swellDepth).connect(gust.gain);
    gust.gain.value = 1;
    const wind = this.ctx.createGain();
    wind.gain.value = 0;
    windSrc.connect(this.ambientFilter({ type: 'bandpass', hz: WEATHER_WIND_HZ, q: 0.5 })).connect(gust).connect(wind).connect(this.weather);

    // The fog's hush: steady white noise with its harsh top and its rumble cut, so it is a soft air tone, not a hiss.
    const hushSrc = this.ctx.createBufferSource();
    hushSrc.buffer = this.noise;
    hushSrc.loop = true;
    const hush = this.ctx.createGain();
    hush.gain.value = 0;
    hushSrc.connect(this.ambientFilter({ type: 'highpass', hz: WEATHER_HUSH_HIGHPASS_HZ })).connect(this.ambientFilter({ type: 'lowpass', hz: WEATHER_HUSH_LOWPASS_HZ })).connect(hush).connect(this.weather);

    rainSrc.start(0, Math.random() * (NOISE_BUFFER_SEC - NOISE_OFFSET_MARGIN_SECONDS));
    windSrc.start(0, Math.random() * (NOISE_BUFFER_SEC - NOISE_OFFSET_MARGIN_SECONDS));
    // The hail taps: its band swells and fades on a tap of its own, so the stones land in bursts, not a steady hiss.
    const hailSrc = this.ctx.createBufferSource();
    hailSrc.buffer = this.noise;
    hailSrc.loop = true;
    const tapped = this.ctx.createGain();
    tapped.gain.value = 1;
    const tap = this.ctx.createOscillator();
    tap.frequency.value = WEATHER_HAIL_TAP_HZ;
    const tapDepth = this.ctx.createGain();
    tapDepth.gain.value = WEATHER_HAIL_TAP_DEPTH;
    tap.connect(tapDepth).connect(tapped.gain);
    const hail = this.ctx.createGain();
    hail.gain.value = 0;
    hailSrc.connect(this.ambientFilter({ type: 'highpass', hz: WEATHER_HAIL_HIGHPASS_HZ })).connect(this.ambientFilter({ type: 'lowpass', hz: WEATHER_HAIL_LOWPASS_HZ })).connect(tapped).connect(hail).connect(this.weather);

    hailSrc.start(0, Math.random() * (NOISE_BUFFER_SEC - NOISE_OFFSET_MARGIN_SECONDS));
    hushSrc.start(0, Math.random() * (NOISE_BUFFER_SEC - NOISE_OFFSET_MARGIN_SECONDS));
    swell.start();
    tap.start();
    return { rain, wind, hush, hail };
  }

  /**
   * A thunder `delaySeconds` from now, the bursts of `thunderLayers` for its distance, panned toward where it struck.
   * Not positional: the pan is the azimuth, the level the distance.
   */
  thunder(distanceUnits: number, azimuth: number, delaySeconds: number): void {
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delaySeconds;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.sin(azimuth) * WEATHER_THUNDER_PAN;
    pan.connect(this.weather);
    let end = 0;
    for (const l of thunderLayers(distanceUnits, Math.random())) {
      this.noiseBurst(pan, t + l.at, l.hz, l.q, l.attack, l.decay, l.gain * WEATHER_THUNDER_GAIN_SHARE, l.filter);
      end = Math.max(end, l.at + l.attack + l.decay);
    }
    this.thunders.add(pan);
    setTimeout(() => {
      pan.disconnect();
      this.thunders.delete(pan);
    }, (delaySeconds + end + 1) * 1000);
  }

  /** Leaves the weather: the bed fades out and any thunder still queued is dropped, so none sounds after it. */
  silenceWeather(): void {
    this.setWeatherBed(SILENT_WEATHER);
    for (const pan of this.thunders) pan.disconnect();
    this.thunders.clear();
  }

  private ambientFilter(spec: AmbientFilter): BiquadFilterNode {
    const filter = this.ctx.createBiquadFilter();
    filter.type = spec.type;
    filter.frequency.value = spec.hz;
    if (spec.type === 'bandpass') filter.Q.value = spec.q;
    return filter;
  }

  private ambientModulation(input: AudioNode, output: AudioNode, spec: VoiceSpec['lfo']): AmbientLoop | undefined {
    if (!spec) {
      input.connect(output);
      return;
    }
    // Keep modulation upstream of the fade so it falls silent with the loop.
    const gain = this.ctx.createGain();
    const depth = this.ctx.createGain();
    depth.gain.value = spec.depth;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = spec.hz;
    lfo.connect(depth).connect(gain.gain);
    input.connect(gain).connect(output);
    lfo.start();
    return {
      stop: () => {
        lfo.stop();
        lfo.disconnect();
        depth.disconnect();
        gain.disconnect();
      },
    };
  }

  private ambientPanner(pos: NonNullable<Pos>, audibleUnits: number): PannerNode {
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'linear';
    panner.refDistance = AMBIENT_FULL_LEVEL_UNITS;
    panner.maxDistance = audibleUnits;
    panner.rolloffFactor = 1;
    panner.positionX.value = pos.x;
    panner.positionY.value = pos.y;
    panner.positionZ.value = pos.z;
    return panner;
  }

  /**
   * Starts a station's track at its place in the station's time, looped, through this speaker. The volcano's station also
   * takes the eruption's tempo and riser (`setEruptionTension`); `beat` is the song's tempo, or null for a track of unknown
   * tempo, which then gets the rate and a beatless riser only.
   */
  trackLoop(buffer: AudioBuffer, pos: NonNullable<Pos>, station: StationId, serverMs: number, beat: number | null): AmbientLoop {
    const now = this.ctx.currentTime;
    let clock = this.trackClocks.get(station);
    if (!clock || (clock.active === 0 && now >= clock.fadesUntil)) {
      clock = { serverMs, audioSeconds: now, active: 0, fadesUntil: now };
      this.trackClocks.set(station, clock);
    }
    const timeline = clock;
    timeline.active += 1;
    // Keep overlaps sample-aligned even when network clock estimates are corrected.
    const trackMs = timeline.serverMs + (now - timeline.audioSeconds) * 1000;
    const tempo = station === TEMPO_STATION;
    const playheadMs = tempo ? trackMs + this.tempoWarp * 1000 : trackMs;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    const panner = this.ambientPanner(pos, SPEAKER_AUDIBLE_UNITS);
    source.connect(gain).connect(panner).connect(this.music);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + AMBIENT_FADE_SECONDS);
    source.start(now, trackOffsetSeconds(playheadMs, buffer.duration));
    const nodes: AudioNode[] = [source, gain, panner];
    let tempoLoop: TempoLoop | null = null;
    if (tempo) {
      // The riser runs from the same playhead and rate as the song, so it stays on the beat with it.
      const riser = this.ctx.createBufferSource();
      const riserBuffer = this.riserBuffer(buffer, beat);
      riser.buffer = riserBuffer;
      riser.loop = true;
      const level = this.ctx.createGain();
      riser.connect(level).connect(gain);
      riser.start(now, trackOffsetSeconds(playheadMs, riserBuffer.duration));
      tempoLoop = { song: source, riser, level };
      this.applyTempo(tempoLoop, this.tension);
      this.tempoLoops.add(tempoLoop);
      nodes.push(riser, level);
    }
    const release = () => {
      for (const node of nodes) node.disconnect();
      if (tempoLoop) this.tempoLoops.delete(tempoLoop);
    };
    source.addEventListener('ended', release, { once: true });
    let stopped = false;
    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        const stopAt = this.ctx.currentTime;
        const end = stopAt + AMBIENT_FADE_SECONDS;
        timeline.active -= 1;
        timeline.fadesUntil = end;
        if (tempoLoop) {
          this.tempoLoops.delete(tempoLoop);
          tempoLoop.riser.stop(end);
        }
        gain.gain.cancelAndHoldAtTime(stopAt);
        gain.gain.linearRampToValueAtTime(0, end);
        source.stop(end);
      },
    };
  }

  /**
   * The volcano song's tempo and riser at the eruption's tension (0..1), set once a frame. Every playing volcano loop gets the
   * same rate and riser gain in the same frame, and `tempoWarp` is summed from that rate, so the speakers stay in step and a
   * speaker that starts later joins them where they are. It is summed on the audio clock: a slow frame or a hidden tab stops
   * the game's frames, never the loops.
   */
  setEruptionTension(tension: number): void {
    const now = this.ctx.currentTime;
    this.tempoWarp = advanceWarp(this.tempoWarp, this.tension, now - this.tempoAt);
    this.tempoAt = now;
    this.tension = tension;
    for (const loop of this.tempoLoops) this.applyTempo(loop, tension);
  }

  private applyTempo(loop: TempoLoop, tension: number): void {
    const rate = tempoRateOf(tension);
    loop.song.playbackRate.value = rate;
    loop.riser.playbackRate.value = rate;
    loop.level.gain.value = riserGainOf(tension);
  }

  /** The riser loop for a track, rendered once per track: one song loop long when the tempo is known. */
  private riserBuffer(track: AudioBuffer, beat: number | null): AudioBuffer {
    const known = this.risers.get(track);
    if (known) return known;
    const lengthSamples = beat === null ? Math.round(BEATLESS_RISER_SECONDS * track.sampleRate) : track.length;
    const samples = renderRiser({ sampleRate: track.sampleRate, lengthSamples, bpm: beat, seed: RISER_SEED });
    const riser = this.ctx.createBuffer(1, lengthSamples, track.sampleRate);
    riser.copyToChannel(samples, 0);
    this.risers.set(track, riser);
    return riser;
  }

  toyTrainHorn(pos: NonNullable<Pos>): void {
    if (this.ctx.state !== 'running') return;
    const out = this.out(pos, AMBIENT_FULL_LEVEL_UNITS);
    const now = this.ctx.currentTime;
    this.tone(out, now, 'triangle', 670, 630, 0.22, 0.048, 0.015);
    this.tone(out, now, 'sine', 890, 845, 0.18, 0.024, 0.015);
  }

  ambientLoop(voice: AmbientVoice, pos: NonNullable<Pos>): AmbientLoop {
    const spec = AMBIENT_VOICES[voice];
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const first = this.ambientFilter(spec.filters[0]);
    const second = this.ambientFilter(spec.filters[1]);
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    const panner = this.ambientPanner(pos, spec.audibleUnits);
    src.connect(first).connect(second);
    const modulation = this.ambientModulation(second, gain, spec.lfo);
    gain.connect(panner).connect(this.master);
    src.start(0, Math.random() * (NOISE_BUFFER_SEC - NOISE_OFFSET_MARGIN_SECONDS));
    gain.gain.setTargetAtTime(spec.gain, this.ctx.currentTime, spec.fadeSeconds / 3);
    let stopped = false;
    return {
      move: (at) => {
        const now = this.ctx.currentTime;
        const glideSeconds = 0.08;
        panner.positionX.setTargetAtTime(at.x, now, glideSeconds);
        panner.positionY.setTargetAtTime(at.y, now, glideSeconds);
        panner.positionZ.setTargetAtTime(at.z, now, glideSeconds);
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        const now = this.ctx.currentTime;
        gain.gain.setTargetAtTime(0, now, spec.fadeSeconds / 3);
        // Retired on the audio clock, so a suspended context cannot cut the fade short.
        src.stop(now + spec.fadeSeconds * 2);
        src.addEventListener('ended', () => {
          modulation?.stop();
          for (const node of [src, first, second, gain, panner]) node.disconnect();
        });
      },
    };
  }

  /**
   * The rescue helicopter's rotor, as a loop that follows its place. It is silent while the rotor is still (`speed(0)`)
   * and grows louder, brighter and faster-pulsing as the rotor speeds up.
   */
  rotorLoop(pos: NonNullable<Pos>): RotorLoop {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bed = this.ctx.createBiquadFilter();
    bed.type = 'lowpass';
    bed.frequency.value = ROTOR_HZ_STOPPED;
    const pulse = this.ctx.createGain();
    const wobble = this.ctx.createOscillator();
    wobble.frequency.value = 0;
    const depth = this.ctx.createGain();
    depth.gain.value = ROTOR_PULSE_DEPTH;
    wobble.connect(depth).connect(pulse.gain);
    const level = this.ctx.createGain();
    level.gain.value = 0;
    const panner = this.ambientPanner(pos, ROTOR_AUDIBLE_UNITS);
    src.connect(bed).connect(pulse).connect(level).connect(panner).connect(this.master);
    src.start(0, Math.random() * (NOISE_BUFFER_SEC - NOISE_OFFSET_MARGIN_SECONDS));
    wobble.start();
    let stopped = false;
    return {
      move: (at) => {
        const now = this.ctx.currentTime;
        panner.positionX.setTargetAtTime(at.x, now, 0.08);
        panner.positionY.setTargetAtTime(at.y, now, 0.08);
        panner.positionZ.setTargetAtTime(at.z, now, 0.08);
      },
      speed: (share) => {
        const s = Math.min(1, Math.max(0, share));
        const now = this.ctx.currentTime;
        level.gain.setTargetAtTime(ROTOR_GAIN * s, now, ROTOR_SMOOTH_SECONDS);
        bed.frequency.setTargetAtTime(ROTOR_HZ_STOPPED + (ROTOR_HZ_FULL - ROTOR_HZ_STOPPED) * s, now, ROTOR_SMOOTH_SECONDS);
        wobble.frequency.setTargetAtTime(ROTOR_BLADE_HZ_FULL * s, now, ROTOR_SMOOTH_SECONDS);
      },
      stop: () => {
        if (stopped) return;
        stopped = true;
        const now = this.ctx.currentTime;
        level.gain.setTargetAtTime(0, now, ROTOR_SMOOTH_SECONDS);
        src.stop(now + ROTOR_STOP_SECONDS);
        wobble.stop(now + ROTOR_STOP_SECONDS);
        src.addEventListener('ended', () => {
          wobble.disconnect();
          depth.disconnect();
          for (const node of [src, bed, pulse, level, panner]) node.disconnect();
        });
      },
    };
  }

  /**
   * A fly-over going from `from` to `to` in `seconds`: the jet's roar swells as it comes and sweeps up in pitch, or the
   * helicopter's chop at the blade rate. Each kind is its own sound, so a pass of one does not cut the other.
   */
  flyby(kind: AircraftKind, from: Vec3, to: Vec3, seconds: number): void {
    if (this.ctx.state !== 'running' || seconds <= 0) return;
    const shape = FLYBY_SHAPES[kind];
    const now = this.ctx.currentTime;
    const end = now + seconds;
    const mid = now + seconds / 2;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = shape.filter;
    filter.frequency.setValueAtTime(shape.hz, now);
    if (shape.filter === 'bandpass') filter.Q.value = shape.q;
    if (shape.sweepHz > 0) {
      filter.frequency.linearRampToValueAtTime(shape.sweepHz, mid);
      filter.frequency.linearRampToValueAtTime(shape.hz, end);
    }
    const envelope = this.ctx.createGain();
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.linearRampToValueAtTime(shape.gain, mid);
    envelope.gain.linearRampToValueAtTime(0.0001, end);
    const chop = this.ctx.createGain();
    const beat = this.ctx.createOscillator();
    beat.frequency.value = shape.chopHz;
    const depth = this.ctx.createGain();
    depth.gain.value = shape.chopDepth;
    beat.connect(depth).connect(chop.gain);
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'linear';
    panner.refDistance = FLYBY_FULL_LEVEL_UNITS;
    panner.maxDistance = shape.audibleUnits;
    panner.rolloffFactor = 1;
    panner.positionX.setValueAtTime(from.x, now);
    panner.positionX.linearRampToValueAtTime(to.x, end);
    panner.positionY.setValueAtTime(from.y, now);
    panner.positionY.linearRampToValueAtTime(to.y, end);
    panner.positionZ.setValueAtTime(from.z, now);
    panner.positionZ.linearRampToValueAtTime(to.z, end);
    src.connect(filter).connect(envelope).connect(chop).connect(panner).connect(this.master);
    src.start(now, Math.random() * (NOISE_BUFFER_SEC - NOISE_OFFSET_MARGIN_SECONDS));
    beat.start(now);
    src.stop(end + 0.1);
    beat.stop(end + 0.1);
    src.addEventListener('ended', () => {
      beat.disconnect();
      depth.disconnect();
      for (const node of [src, filter, envelope, chop, panner]) node.disconnect();
    });
  }

  /** A loose cable arcing: three crackles and a buzz that drops, at the cable. */
  arc(pos: Pos): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 300);
    for (let i = 0; i < 3; i++) this.noiseBurst(out, t + i * 0.07, 2600 + Math.random() * 2400, 3, 0.002, 0.05, 0.22);
    this.tone(out, t, 'square', 140, 60, 0.12, 0.04);
  }

  /** The quake's rumble: a long low roar under the floor as the passage comes down. */
  rumble(pos: Pos): void {
    const t = this.ctx.currentTime;
    const out = this.out(pos, 900);
    this.noiseBurst(out, t, 90, 0.5, 0.6, 3.5, 0.6, 'lowpass');
    this.tone(out, t, 'sine', 48, 36, 3.5, 0.2, 0.3);
  }

  dispose(): void {
    void this.ctx.close();
  }
}
