/**
 * The babble of a zombie's line: a guttural voice that says the words' shape, not the words. The line is cut into vowel
 * runs, consonant runs and punctuation, each with a share of the time (the preview's timing). `babbleTimeline` is pure,
 * so the voice on the Web Audio graph (`babble-voice.ts`) and the tests read the same plan.
 */

/** The first and second formant of each vowel in Hz (the preview's table). */
export const BABBLE_FORMANTS: Readonly<Record<string, readonly [number, number]>> = {
  a: [560, 1060],
  e: [390, 1480],
  i: [275, 1780],
  o: [380, 740],
  u: [290, 610],
};

/** The lowest and highest base pitch of a voice, in Hz (tuning values, from the preview). */
export const BABBLE_HZ_MIN = 62;
export const BABBLE_HZ_MAX = 95;

/** The base pitch of each speaker, taken round this table so neighbours sound different (Hz). */
const BABBLE_PITCHES_HZ: readonly number[] = [64, 70, 76, 82, 88, 67, 93];

/** Seconds from the start of the voice to the first sound, and the silence at its end (the preview's). */
export const BABBLE_LEAD_S = 0.04;
export const BABBLE_TAIL_S = 0.12;

/** One piece of the line on the timeline: its kind, when it starts and how long it lasts, both in seconds. */
export interface BabbleStep {
  readonly kind: 'vowel' | 'consonant' | 'pause';
  readonly at: number;
  readonly len: number;
  /** The first and last letter of a vowel run: its formants glide from the first to the last. */
  readonly first: string;
  readonly last: string;
  /** A consonant run that hisses (s, f, x, z, c, j, t, r): it gets more noise. */
  readonly sibilant: boolean;
}

/** The base pitch of a speaker: a value of the table, nudged by its id, kept in the babble range. */
export function babbleBaseHz(speaker: number): number {
  const nudge = ((speaker * 3) % 5) - 2;
  const pitch = BABBLE_PITCHES_HZ[speaker % BABBLE_PITCHES_HZ.length] + nudge;
  return Math.max(BABBLE_HZ_MIN, Math.min(BABBLE_HZ_MAX, pitch));
}

/** The line in plain letters, lower case, without accents: what the babble is cut from. */
function plainOf(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const PUNCTUATION = /[.,!?:…]/;
const VOWELS = /[aeiou]/;
const PIECES = /[aeiou]+|[bcdfghjklmnpqrstvwxyz]+|[.,!?:…]+/g;

/** The relative weight of one piece before the line is stretched to its time. */
function weightOf(piece: string): number {
  if (PUNCTUATION.test(piece)) return piece[0] === ',' ? 0.11 : 0.22;
  if (VOWELS.test(piece)) return 0.12 + (piece.length - 1) * 0.04;
  return 0.04 + Math.min(piece.length, 3) * 0.014;
}

/**
 * The timeline of a line spoken for `durationSeconds`: every piece in order, starting after the lead and ending before
 * the tail. A line with no letters still gets one vowel, so it is never silent.
 */
export function babbleTimeline(text: string, durationSeconds: number): BabbleStep[] {
  const pieces = plainOf(text).match(PIECES) ?? ['a'];
  const weights = pieces.map(weightOf);
  const total = weights.reduce((sum, w) => sum + w, 0) || 1;
  const scale = (durationSeconds - BABBLE_TAIL_S) / total;
  let at = BABBLE_LEAD_S;
  return pieces.map((piece, i) => {
    const len = weights[i] * scale;
    const step: BabbleStep = {
      kind: PUNCTUATION.test(piece) ? 'pause' : VOWELS.test(piece) ? 'vowel' : 'consonant',
      at,
      len,
      first: piece[0],
      last: piece[piece.length - 1],
      sibilant: /[sfxzcjtr]/.test(piece),
    };
    at += len;
    return step;
  });
}
