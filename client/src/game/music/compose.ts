import type { Chord, Song } from './song.ts';

/** The parts a song is written for: the three pitched instruments and the three drums. */
export type Part = 'lead' | 'chords' | 'bass' | 'kick' | 'snare' | 'hat';

/** One note of the score: when it starts and how long it is held (seconds), its MIDI pitch and loudness (0..1). */
export interface Note {
  part: Part;
  at: number;
  len: number;
  midi: number;
  vel: number;
}

const STEPS_PER_BAR = 16;
/** Bars in a phrase: the melody is built as A A' B A over them. */
const PHRASE_BARS = 8;
/** The melody stays within this many scale steps of the key's root two octaves up (tuning value). */
const LEAD_RANGE_STEPS = 6;

/** A small seeded random source (mulberry32), so a song row always writes the same score. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The loop's length in seconds. */
export function songSeconds(song: Song): number {
  return song.bars * 4 * (60 / song.bpm);
}

/** The MIDI note of a scale degree index (0 the root, 7 the root an octave up, negative below). */
export function degreeMidi(song: Song, index: number): number {
  const octave = Math.floor(index / 7);
  return song.root + 12 * octave + song.scale[index - 7 * octave];
}

/** The scale degree indices of a chord: its root, third and fifth (and seventh), counted from `base`. */
function chordDegrees(chord: Chord, base: number): number[] {
  const tones = [0, 2, 4, ...(chord.seventh ? [6] : [])];
  return tones.map((t) => base + chord.degree + t);
}

/** The chord tone nearest a degree index, counting every octave of the chord. */
function nearestChordTone(chord: Chord, index: number): number {
  const classes = chordDegrees(chord, 0).map((d) => ((d % 7) + 7) % 7);
  for (let distance = 0; distance < 7; distance++) {
    for (const candidate of [index - distance, index + distance]) {
      if (classes.includes(((candidate % 7) + 7) % 7)) return candidate;
    }
  }
  return index;
}

/**
 * Writes a song's whole score: drums, bass, chords and a melody built from motifs, so it sounds composed rather than
 * random. Pure and seeded: the same song always gives the same notes.
 */
export function compose(song: Song): Note[] {
  const beat = 60 / song.bpm;
  const step = beat / 4;
  const bar = 4 * beat;
  const swing = song.swing ?? 0;
  const at = (barIndex: number, s: number) => barIndex * bar + s * step + (s % 2 === 1 ? swing * step : 0);
  const chordOf = (barIndex: number) => song.progression[barIndex % song.progression.length];
  const notes: Note[] = [];
  const random = seeded(song.seed);

  for (let b = 0; b < song.bars; b++) {
    const chord = chordOf(b);
    const next = chordOf(b + 1);
    writeDrums(song, b, at, step, notes);
    writeBass(song, chord, next, b, at, beat, notes);
    writeChords(song, chord, b, at, step, bar, notes);
  }
  writeMelody(song, at, step, bar, chordOf, random, notes);
  return notes.sort((a, b) => a.at - b.at);
}

function writeDrums(song: Song, b: number, at: (bar: number, step: number) => number, step: number, notes: Note[]): void {
  const pattern = song.fill && b % PHRASE_BARS === PHRASE_BARS - 1 ? song.fill : song.drums;
  if (!pattern) return;
  const gain = song.drumGain ?? 1;
  for (const part of ['kick', 'snare', 'hat'] as const) {
    pattern[part].forEach((hit, s) => {
      if (hit > 0) notes.push({ part, at: at(b, s), len: step, midi: 0, vel: hit * gain });
    });
  }
}

function writeBass(song: Song, chord: Chord, next: Chord, b: number, at: (bar: number, step: number) => number, beat: number, notes: Note[]): void {
  const root = chord.degree;
  const push = (s: number, index: number, beats: number, vel = 0.9) =>
    notes.push({ part: 'bass', at: at(b, s), len: beats * beat * 0.92, midi: degreeMidi(song, index), vel });
  switch (song.bass) {
    case 'off':
      return;
    case 'roots':
      push(0, root, 2);
      push(8, root + (b % 2 === 0 ? 4 : 0), 2, 0.8);
      return;
    case 'eighths':
      for (let s = 0; s < 16; s += 2) push(s, root, 0.45, s % 4 === 0 ? 0.95 : 0.75);
      return;
    case 'walking': {
      const target = next.degree < root - 3 ? next.degree + 7 : next.degree;
      const approach = target > root ? target - 1 : target + 1;
      [root, root + 2, root + 4, approach].forEach((index, beatIndex) => push(beatIndex * 4, index, 0.95, beatIndex === 0 ? 0.95 : 0.8));
      return;
    }
  }
}

function writeChords(song: Song, chord: Chord, b: number, at: (bar: number, step: number) => number, step: number, bar: number, notes: Note[]): void {
  const tones = chordDegrees(chord, 7).map((d) => degreeMidi(song, d));
  const push = (s: number, len: number, midis: readonly number[], vel: number) => {
    for (const midi of midis) notes.push({ part: 'chords', at: at(b, s), len, midi, vel });
  };
  switch (song.comping) {
    case 'off':
      return;
    case 'pad':
      push(0, bar * 0.98, tones, 0.55);
      return;
    case 'stabs':
      for (const s of [2, 6, 10, 14]) push(s, step * 1.6, tones, s === 2 ? 0.7 : 0.6);
      return;
    case 'arpeggio': {
      const up = [...tones, ...tones.map((m) => m + 12)];
      for (let s = 0; s < 16; s += 2) push(s, step * 2.6, [up[(s / 2) % up.length]], 0.5);
      return;
    }
    case 'power-eighths': {
      const power = [degreeMidi(song, chord.degree), degreeMidi(song, chord.degree) + 7, degreeMidi(song, chord.degree) + 12];
      for (let s = 0; s < 16; s += 2) push(s, s % 8 === 0 ? step * 1.9 : step * 1.1, power, s % 8 === 0 ? 0.95 : 0.7);
      return;
    }
  }
}

/** A two-bar motif: which sixteenths start a note and how far each note steps from the one before (in scale steps). */
interface Motif {
  onsets: number[];
  moves: number[];
}

function drawMotif(song: Song, random: () => number): Motif {
  const onsets: number[] = [];
  for (let s = 0; s < 2 * STEPS_PER_BAR; s++) {
    const weight = song.melodyRhythm[s % STEPS_PER_BAR] ?? 0;
    // The first note of the motif always sounds, so it has a clear start.
    if (s === 0 || random() < weight) onsets.push(s);
  }
  const moves = onsets.map(() => {
    const r = random();
    // Mostly steps, some thirds, a rare leap: a singable line.
    if (r < 0.55) return random() < 0.5 ? 1 : -1;
    if (r < 0.8) return random() < 0.5 ? 2 : -2;
    if (r < 0.9) return 0;
    return random() < 0.5 ? 4 : -3;
  });
  return { onsets, moves };
}

function writeMelody(
  song: Song,
  at: (bar: number, step: number) => number,
  step: number,
  bar: number,
  chordOf: (barIndex: number) => Chord,
  random: () => number,
  notes: Note[],
): void {
  const home = 14;
  const a = drawMotif(song, random);
  const b = drawMotif(song, random);
  // Phrase plan over eight bars: A, A again over the next chords, B, then A closing on the root.
  const plan: readonly Motif[] = [a, a, b, a];
  const rests = new Set(song.melodyRests ?? []);
  for (let phraseStart = 0; phraseStart < song.bars; phraseStart += PHRASE_BARS) {
    let pitch = home + 2;
    plan.forEach((motif, half) => {
      const startBar = phraseStart + half * 2;
      if (startBar >= song.bars) return;
      const placed = motif.onsets.map((s, i) => {
        const barIndex = startBar + Math.floor(s / STEPS_PER_BAR);
        const inBar = s % STEPS_PER_BAR;
        pitch = Math.max(home - LEAD_RANGE_STEPS, Math.min(home + LEAD_RANGE_STEPS, pitch + motif.moves[i]));
        // Strong beats land on a chord tone, so the line agrees with the harmony.
        if (inBar % 4 === 0) pitch = nearestChordTone(chordOf(barIndex), pitch);
        return { barIndex, inBar, s, pitch };
      });
      placed.forEach((note, i) => {
        if (rests.has(note.barIndex % PHRASE_BARS)) return;
        const endStep = i + 1 < placed.length ? placed[i + 1].s : 2 * STEPS_PER_BAR;
        const closing = half === plan.length - 1 && i === placed.length - 1;
        const index = closing ? home : note.pitch;
        const len = closing ? bar * 0.9 : Math.min(8, endStep - note.s) * step * 0.9;
        notes.push({ part: 'lead', at: at(note.barIndex, note.inBar), len, midi: degreeMidi(song, index), vel: note.inBar % 4 === 0 ? 0.85 : 0.7 });
      });
    });
  }
}
