/** One instrument's synth settings: a waveform with an envelope, a low-pass filter and a drive (tuning values). */
export interface Instrument {
  wave: 'sine' | 'triangle' | 'saw' | 'square' | 'bell' | 'keys';
  /** Seconds. */
  attack: number;
  decay: number;
  /** 0..1 level held after the decay while the note is down. */
  sustain: number;
  release: number;
  /** Low-pass cutoff in Hz, and how far it opens with the envelope (Hz at the peak). */
  cutoffHz: number;
  envCutoffHz?: number;
  /** Soft-clip drive (1 is clean). */
  drive?: number;
  gain: number;
  /** Detuned copies spread this many cents apart (pads and guitars), 0 for one oscillator. */
  detuneCents?: number;
  /** Slow volume wobble: rate in Hz and depth 0..1 (electric piano tremolo). */
  tremolo?: readonly [rateHz: number, depth: number];
}

/** A chord as the scale degree it stands on (0 is the key's root) and whether it adds the seventh. */
export interface Chord {
  degree: number;
  seventh?: boolean;
}

/** Drum hits per sixteenth step of one bar (16 steps): 1 a hit, 0.5 a ghost, 0 none. */
export interface DrumBar {
  kick: readonly number[];
  snare: readonly number[];
  hat: readonly number[];
}

/** How each part plays the chords. */
export type Comping = 'pad' | 'stabs' | 'arpeggio' | 'power-eighths' | 'off';
export type BassLine = 'roots' | 'eighths' | 'walking' | 'off';

/**
 * A station's song: everything the composer needs to write its notes. Each row of `SONGS` is one original
 * piece; the melody is drawn from `seed`, so the same row always gives the same music.
 */
export interface Song {
  bpm: number;
  /** MIDI note of the key's root (the chords sit an octave or two above it). */
  root: number;
  /** Semitone steps of the scale from the root, seven of them. */
  scale: readonly number[];
  /** One chord per bar, repeated to fill the song. */
  progression: readonly Chord[];
  /** Bars in the loop (a multiple of the progression's length). */
  bars: number;
  /** The drum bar, and the fill played on the last bar of every eight. */
  drums?: DrumBar;
  fill?: DrumBar;
  comping: Comping;
  bass: BassLine;
  /** Sixteenth steps of the bar on which the melody may start a note, with the weight of each (0 never). */
  melodyRhythm: readonly number[];
  /** The melody rests on these bars of every eight (0-based), so it breathes. */
  melodyRests?: readonly number[];
  instruments: {
    lead: Instrument;
    chords: Instrument;
    bass: Instrument;
  };
  /** Swing of the off sixteenths (0 straight, 0.33 a triplet feel). */
  swing?: number;
  /** Feedback echo: time in beats, feedback and wet level. */
  echo?: readonly [beats: number, feedback: number, wet: number];
  /** Drum loudness (0..1). */
  drumGain?: number;
  seed: number;
}

/** Major and natural minor, as semitone steps from the root. */
export const MAJOR = [0, 2, 4, 5, 7, 9, 11] as const;
export const MINOR = [0, 2, 3, 5, 7, 8, 10] as const;
export const DORIAN = [0, 2, 3, 5, 7, 9, 10] as const;
