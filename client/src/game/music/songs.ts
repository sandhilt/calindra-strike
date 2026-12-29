import type { StationId } from '@calindra-strike/shared';
import { MAJOR, MINOR, type DrumBar, type Song } from './song.ts';

/** A rest-free row of sixteenths, so drum bars read as grids. */
const grid = (hits: string, level = 1): number[] => [...hits].map((c) => (c === 'x' ? level : c === 'o' ? level * 0.5 : 0));
const bar = (kick: string, snare: string, hat: string, hatLevel = 0.6): DrumBar => ({ kick: grid(kick), snare: grid(snare), hat: grid(hat, hatLevel) });

/** Phrygian: the minor scale with a flat second, for the volcano's heavier riffs. */
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10] as const;

/**
 * The station music: one original song per map's radio, written by `compose` and played by `renderSong` in the browser
 * when the operator supplies no track. A `Record` over the stations, so a new station fails the typecheck until it has a
 * song. Every number is a tuning value.
 */
export const SONGS: Record<StationId, Song> = {
  // Rádio Quarentena: slow phrygian pads, a heartbeat kick and a far bell that rests more than it plays.
  base: {
    bpm: 63, root: 38, scale: PHRYGIAN,
    progression: [{ degree: 0 }, { degree: 0, seventh: true }, { degree: 1 }, { degree: 0 }, { degree: 5 }, { degree: 3 }, { degree: 1, seventh: true }, { degree: 0 }],
    bars: 16,
    drums: { kick: [1, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], hat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0, 0, 0] },
    comping: 'pad', bass: 'roots',
    melodyRhythm: [0.7, 0, 0, 0, 0, 0, 0.35, 0, 0, 0, 0.7, 0, 0, 0, 0, 0], melodyRests: [0, 2, 5, 7],
    instruments: {
      lead: { wave: 'bell', attack: 0.01, decay: 1.1, sustain: 0.1, release: 1.2, cutoffHz: 2100, gain: 0.24 },
      chords: { wave: 'saw', attack: 1.2, decay: 1.5, sustain: 0.8, release: 1.4, cutoffHz: 620, envCutoffHz: 260, gain: 0.2, detuneCents: 16, tremolo: [0.23, 0.3] },
      bass: { wave: 'triangle', attack: 0.05, decay: 0.8, sustain: 0.6, release: 0.4, cutoffHz: 420, gain: 0.42 },
    },
    echo: [1.5, 0.45, 0.35], drumGain: 0.5, seed: 1313,
  },
  // Rádio Ping: a clipped arpeggio against a steady pulse, with a delayed bell answering it.
  servidores: {
    bpm: 112,
    root: 42,
    scale: MINOR,
    progression: [{ degree: 0, seventh: true }, { degree: 3 }, { degree: 5, seventh: true }, { degree: 2 }],
    bars: 32,
    drums: bar('x...x...x...x...', '....x.......x..o', '..x...x...x..ox.', 0.4),
    fill: bar('x...x..ox.....x.', '....x...o.o.xx..', '..x...x...x.....', 0.4),
    comping: 'arpeggio',
    bass: 'roots',
    melodyRhythm: grid('x..o..x...o.x...'),
    melodyRests: [1, 3, 7],
    instruments: {
      lead: { wave: 'bell', attack: 0.006, decay: 0.4, sustain: 0.12, release: 0.3, cutoffHz: 2600, gain: 0.26 },
      chords: { wave: 'triangle', attack: 0.008, decay: 0.12, sustain: 0.25, release: 0.1, cutoffHz: 1300, gain: 0.24 },
      bass: { wave: 'saw', attack: 0.02, decay: 0.3, sustain: 0.45, release: 0.1, cutoffHz: 250, gain: 0.32 },
    },
    echo: [0.75, 0.28, 0.2],
    drumGain: 0.55,
    seed: 7919,
  },
  // Rock de oficina: E minor power chords in eighths over a straight rock beat.
  forja: {
    bpm: 128,
    root: 40,
    scale: MINOR,
    progression: [{ degree: 0 }, { degree: 5 }, { degree: 2 }, { degree: 6 }],
    bars: 32,
    drums: bar('x.......x.x.....', '....x.......x...', 'x.x.x.x.x.x.x.x.'),
    fill: bar('x.......x.x.....', '....x.....x.xxxx', 'x.x.x.x.x.x.....'),
    comping: 'power-eighths',
    bass: 'eighths',
    melodyRhythm: grid('x.o.x.o.x.oox.o.'),
    melodyRests: [0, 1],
    instruments: {
      lead: { wave: 'saw', attack: 0.005, decay: 0.3, sustain: 0.7, release: 0.12, cutoffHz: 1800, envCutoffHz: 1600, drive: 3, gain: 0.32, detuneCents: 6 },
      chords: { wave: 'saw', attack: 0.003, decay: 0.12, sustain: 0.55, release: 0.05, cutoffHz: 900, envCutoffHz: 1400, drive: 5, gain: 0.22, detuneCents: 9 },
      bass: { wave: 'square', attack: 0.004, decay: 0.15, sustain: 0.6, release: 0.05, cutoffHz: 420, envCutoffHz: 500, drive: 1.5, gain: 0.5 },
    },
    echo: [0.75, 0.25, 0.25],
    drumGain: 0.9,
    seed: 1777,
  },
  // Rock de oficina com lava: a slower, heavier Phrygian riff in D with half-time drums.
  'forja-vulcao': {
    bpm: 96,
    root: 38,
    scale: PHRYGIAN,
    progression: [{ degree: 0 }, { degree: 1 }, { degree: 0 }, { degree: 6 }],
    bars: 24,
    drums: bar('x..x......x.....', '........x.......', 'x.x.x.x.x.x.x.x.', 0.5),
    fill: bar('x..x......x.....', '........x.x.xxxx', 'x.x.x.x.........', 0.5),
    comping: 'power-eighths',
    bass: 'eighths',
    melodyRhythm: grid('x.....o.x...o...'),
    melodyRests: [0, 1, 4],
    instruments: {
      lead: { wave: 'saw', attack: 0.01, decay: 0.5, sustain: 0.75, release: 0.25, cutoffHz: 1400, envCutoffHz: 1200, drive: 4, gain: 0.3, detuneCents: 8 },
      chords: { wave: 'saw', attack: 0.003, decay: 0.2, sustain: 0.6, release: 0.08, cutoffHz: 700, envCutoffHz: 1100, drive: 7, gain: 0.24, detuneCents: 12 },
      bass: { wave: 'saw', attack: 0.004, decay: 0.2, sustain: 0.7, release: 0.08, cutoffHz: 300, envCutoffHz: 400, drive: 2, gain: 0.5 },
    },
    echo: [1, 0.3, 0.2],
    drumGain: 1,
    seed: 4242,
  },
  // Instrumental de escritório: a swung ii-V-I-vi in F on an electric piano, walking bass and brushed drums.
  escritorio: {
    bpm: 86,
    root: 41,
    scale: MAJOR,
    progression: [{ degree: 1, seventh: true }, { degree: 4, seventh: true }, { degree: 0, seventh: true }, { degree: 5, seventh: true }],
    bars: 24,
    drums: bar('x.......x.......', '....o.......o...', 'x.x.x.x.x.x.x.x.', 0.35),
    comping: 'stabs',
    bass: 'walking',
    swing: 0.3,
    melodyRhythm: grid('x.o.o.x.o.o.x...', 0.8),
    melodyRests: [3, 7],
    instruments: {
      lead: { wave: 'bell', attack: 0.004, decay: 0.6, sustain: 0.25, release: 0.4, cutoffHz: 3200, gain: 0.34 },
      chords: { wave: 'keys', attack: 0.004, decay: 0.5, sustain: 0.3, release: 0.25, cutoffHz: 2000, gain: 0.2, tremolo: [4.5, 0.25] },
      bass: { wave: 'triangle', attack: 0.006, decay: 0.3, sustain: 0.5, release: 0.08, cutoffHz: 600, gain: 0.6 },
    },
    echo: [0.75, 0.2, 0.2],
    drumGain: 0.45,
    seed: 2024,
  },
  // Música ambiente de shopping: a light bossa in C with a vibraphone over a soft pad.
  shopping: {
    bpm: 100,
    root: 36,
    scale: MAJOR,
    progression: [{ degree: 0, seventh: true }, { degree: 5, seventh: true }, { degree: 1, seventh: true }, { degree: 4, seventh: true }],
    bars: 24,
    drums: bar('x..x....x..x....', '...x..x...x..x..', 'xxxxxxxxxxxxxxxx', 0.25),
    comping: 'pad',
    bass: 'roots',
    melodyRhythm: grid('x..o..x...o.x...', 0.85),
    melodyRests: [7],
    instruments: {
      lead: { wave: 'bell', attack: 0.003, decay: 0.8, sustain: 0.2, release: 0.6, cutoffHz: 4000, gain: 0.36 },
      chords: { wave: 'saw', attack: 0.6, decay: 1, sustain: 0.8, release: 0.8, cutoffHz: 900, gain: 0.12, detuneCents: 10 },
      bass: { wave: 'sine', attack: 0.01, decay: 0.4, sustain: 0.6, release: 0.15, cutoffHz: 500, gain: 0.7 },
    },
    echo: [0.75, 0.35, 0.3],
    drumGain: 0.35,
    seed: 3030,
  },
  // Clássicos de Natal no shopping: an original carol in G, bells arpeggiating, a flute-like tune and sleigh-bell sixteenths.
  'shopping-natal': {
    bpm: 112,
    root: 43,
    scale: MAJOR,
    progression: [{ degree: 0 }, { degree: 3 }, { degree: 4 }, { degree: 0 }, { degree: 5 }, { degree: 1 }, { degree: 4 }, { degree: 0 }],
    bars: 32,
    drums: bar('x.......x.......', '....x.......x...', 'xoxoxoxoxoxoxoxo', 0.45),
    comping: 'arpeggio',
    bass: 'roots',
    melodyRhythm: grid('x...x...x.o.x...', 0.9),
    melodyRests: [],
    instruments: {
      lead: { wave: 'triangle', attack: 0.02, decay: 0.3, sustain: 0.7, release: 0.15, cutoffHz: 2600, gain: 0.42 },
      chords: { wave: 'bell', attack: 0.002, decay: 0.5, sustain: 0.1, release: 0.4, cutoffHz: 5000, gain: 0.22 },
      bass: { wave: 'sine', attack: 0.01, decay: 0.3, sustain: 0.6, release: 0.1, cutoffHz: 500, gain: 0.6 },
    },
    echo: [0.5, 0.25, 0.2],
    drumGain: 0.4,
    seed: 2512,
  },
};

/**
 * The main menu's own music, "Briefing": a tactical piece in D minor for the lobby before a match. A dark detuned pad holds
 * i, i, VI and VII under a pulsing eighth-note bass, the kit is a syncopated kick with a ghosted military snare, and a soft
 * triangle lead plays a sparse call over a dotted-eighth echo, silent through the first bars of every eight so it builds.
 * Not a station: it plays only on the lobby (`MenuMusic`). Every number is a tuning value.
 */
export const MENU_SONG: Song = {
  bpm: 96,
  root: 38,
  scale: MINOR,
  progression: [{ degree: 0 }, { degree: 0 }, { degree: 5 }, { degree: 6 }],
  bars: 32,
  drums: bar('x.....x...x.....', '....x..o......oo', 'x.......x.......', 0.22),
  fill: bar('x.....x...x.....', '....x..o..x.xxxx', 'x.x.x.x.x.......', 0.3),
  comping: 'pad',
  bass: 'eighths',
  melodyRhythm: grid('x.......o...o...', 0.8),
  melodyRests: [0, 1, 4],
  instruments: {
    lead: { wave: 'triangle', attack: 0.03, decay: 0.5, sustain: 0.6, release: 0.35, cutoffHz: 1100, envCutoffHz: 900, drive: 1.4, gain: 0.2, detuneCents: 5 },
    chords: { wave: 'saw', attack: 0.9, decay: 1.2, sustain: 0.8, release: 1, cutoffHz: 650, envCutoffHz: 250, gain: 0.15, detuneCents: 14 },
    bass: { wave: 'saw', attack: 0.004, decay: 0.18, sustain: 0.55, release: 0.06, cutoffHz: 280, envCutoffHz: 380, drive: 1.6, gain: 0.5 },
  },
  echo: [0.75, 0.25, 0.18],
  drumGain: 0.55,
  seed: 1606,
};
