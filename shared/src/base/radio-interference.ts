/**
 * Interference on the base's radio, per person: the static a player hears and the words that break up on their screen.
 * Each survivor has a level from 0 to 1, computed by the server from what they stand in (weather, depth, dose, blackout,
 * a lost satellite, passing aircraft) plus a short spike on foot. Every number is a tuning value (preview `rfiTick`).
 */

export interface InterferenceInput {
  /** Rain or lightning out in the open. */
  readonly storm: boolean;
  /** How far below the ground floor the person stands, in units (0 on the ground). */
  readonly depthUnits: number;
  /** Radiation dose, 0 to 1. */
  readonly dose: number;
  readonly blackout: boolean;
  readonly satelliteDown: boolean;
  /** A plane or helicopter passes, burns or crashes. */
  readonly airEvent: boolean;
  readonly onFoot: boolean;
}

export interface InterferenceState {
  readonly level: number;
  /** The spike on the air now, 0 when none. */
  readonly spikeLevel: number;
  readonly spikeSeconds: number;
  /** Seconds to the next spike, counted on foot. */
  readonly nextSpikeSeconds: number;
}

export const INTERFERENCE_STORM = 0.35;
/** Per unit below ground: 0.15 at 200 units down, so -860 gives about 0.65. */
export const INTERFERENCE_PER_DEPTH_UNIT = 0.15 / 200;
export const INTERFERENCE_DOSE = 0.4;
export const INTERFERENCE_BLACKOUT = 0.2;
export const INTERFERENCE_SATELLITE_DOWN = 0.45;
export const INTERFERENCE_AIR_EVENT = 0.2;
/** A spike adds this much for a random time (seconds, tuning). */
export const SPIKE_LEVEL_MIN = 0.4;
export const SPIKE_LEVEL_SPAN = 0.5;
export const SPIKE_SECONDS_MIN = 0.4;
export const SPIKE_SECONDS_SPAN = 1.6;
/** The first spike comes 8 to 22 s in, then every 10 to 30 s (tuning). */
export const SPIKE_FIRST_MIN_SECONDS = 8;
export const SPIKE_FIRST_SPAN_SECONDS = 14;
export const SPIKE_GAP_MIN_SECONDS = 10;
export const SPIKE_GAP_SPAN_SECONDS = 20;
/** The level rises fast and falls slowly (per second, tuning). */
export const INTERFERENCE_RISE_PER_SECOND = 5.5;
export const INTERFERENCE_FALL_PER_SECOND = 2.8;

export const restingInterference = (random: () => number): InterferenceState => ({
  level: 0,
  spikeLevel: 0,
  spikeSeconds: 0,
  nextSpikeSeconds: SPIKE_FIRST_MIN_SECONDS + random() * SPIKE_FIRST_SPAN_SECONDS,
});

/** The level the conditions ask for now, before it eases towards them. */
export function interferenceGoal(input: InterferenceInput, spikeLevel: number): number {
  let goal = 0;
  if (input.storm) goal += INTERFERENCE_STORM;
  if (input.depthUnits > 0) goal += input.depthUnits * INTERFERENCE_PER_DEPTH_UNIT;
  goal += Math.min(1, Math.max(0, input.dose)) * INTERFERENCE_DOSE;
  if (input.blackout) goal += INTERFERENCE_BLACKOUT;
  if (input.satelliteDown) goal += INTERFERENCE_SATELLITE_DOWN;
  if (input.airEvent) goal += INTERFERENCE_AIR_EVENT;
  return goal + spikeLevel;
}

/** One step: spikes start and end, and the level eases towards the goal, clamped to 0..1. */
export function stepInterference(state: InterferenceState, input: InterferenceInput, seconds: number, random: () => number): InterferenceState {
  let { spikeLevel, spikeSeconds, nextSpikeSeconds } = state;
  if (spikeSeconds > 0) {
    spikeSeconds = Math.max(0, spikeSeconds - seconds);
  } else if (input.onFoot) {
    nextSpikeSeconds -= seconds;
    if (nextSpikeSeconds <= 0) {
      spikeLevel = SPIKE_LEVEL_MIN + random() * SPIKE_LEVEL_SPAN;
      spikeSeconds = SPIKE_SECONDS_MIN + random() * SPIKE_SECONDS_SPAN;
      nextSpikeSeconds = SPIKE_GAP_MIN_SECONDS + random() * SPIKE_GAP_SPAN_SECONDS;
    }
  }
  if (spikeSeconds <= 0) spikeLevel = 0;
  const goal = Math.min(1, Math.max(0, interferenceGoal(input, spikeLevel)));
  const rate = goal > state.level ? INTERFERENCE_RISE_PER_SECOND : INTERFERENCE_FALL_PER_SECOND;
  const level = state.level + (goal - state.level) * Math.min(1, seconds * rate);
  return { level, spikeLevel, spikeSeconds, nextSpikeSeconds };
}

/** The level as the wire carries it: a whole percent. */
export const interferencePercent = (level: number): number => Math.round(Math.min(1, Math.max(0, level)) * 100);

/** Below this level the words come through whole. */
export const GARBLE_FLOOR = 0.08;
/** At most this share of a line's letters break up, so at least 60% stays readable (tuning). */
export const GARBLE_BUDGET = 0.38;
/** Above this level whole words can drop out, to `…`, at most 65% of the budget (tuning). */
export const GARBLE_DROP_LEVEL = 0.3;

const SYMBOLS = ['·', '▒', '#'] as const;

/**
 * The caption as the listener reads it: letters break into symbols and words drop out, in the same places every time for
 * the same line (a hash of the text), so the caption does not flicker. Pure, so the client and the tests share it.
 */
export function garbleLine(text: string, level: number): string {
  const v = Math.min(1, Math.max(0, level));
  if (v < GARBLE_FLOOR) return text;
  const seed = hashText(text);
  const hash01 = (n: number): number => {
    let x = Math.imul(seed ^ Math.imul(n, 374761393), 668265263);
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  };
  const tokens = text.match(/[A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9]+/g) ?? [text];
  const isWord = (token: string): boolean => /[A-Za-zÀ-ÿ0-9]/.test(token[0]);
  let total = 0;
  const droppable: number[] = [];
  let firstWord = true;
  tokens.forEach((token, i) => {
    if (!isWord(token)) return;
    total += token.length;
    if (!firstWord && token.length >= 3) droppable.push(i);
    firstWord = false;
  });
  const budget = Math.floor(total * GARBLE_BUDGET * v);
  if (budget <= 0) return text;
  let used = 0;
  const dropped = new Set<number>();
  if (v > GARBLE_DROP_LEVEL) {
    const dropCap = Math.floor(budget * 0.65);
    const order = droppable.map((i) => [hash01(i + 901), i] as const).toSorted((a, b) => a[0] - b[0]);
    for (const [r, i] of order) {
      if (r > (v - 0.25) * 0.75) break;
      if (used + tokens[i].length <= dropCap) {
        dropped.add(i);
        used += tokens[i].length;
      }
    }
  }
  const letters: [number, number, number][] = [];
  tokens.forEach((token, i) => {
    if (dropped.has(i) || !isWord(token)) return;
    for (let c = 0; c < token.length; c++) letters.push([hash01(i * 131 + c + 17), i, c]);
  });
  letters.sort((a, b) => a[0] - b[0]);
  const chars = tokens.map((token) => [...token]);
  for (let j = 0; j < letters.length && used < budget; j++) {
    const [, i, c] = letters[j];
    chars[i][c] = SYMBOLS[Math.floor(hash01(i * 257 + c + 53) * SYMBOLS.length) % SYMBOLS.length];
    used++;
  }
  return tokens.map((_, i) => (dropped.has(i) ? '…' : chars[i].join(''))).join('');
}

/** FNV-1a over the text's code units: the same line always breaks the same way. */
function hashText(text: string): number {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
  return seed;
}
