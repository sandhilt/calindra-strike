import type { ReloadCursor } from '@calindra-strike/shared';

/**
 * Per-style choreography for a reload: keyframes of the whole gun, of the spare and the old magazine, and of the supporting
 * hand's target. A style names its track as `moves`; a style without one looks as it always did.
 *
 * Keys are placed by reload phase and share of that phase, exactly as `RELOAD_CUE_AT` places its cues. Every channel starts and
 * ends at rest (0) on the whole track, eases between its own keys, and eases back to rest once its last key has passed. The evaluator writes into
 * the pose's own fields, so a frame allocates nothing. Pure, so `client/test/reload-moves.test.ts` can check the tracks without WebGL.
 *
 * Conventions, the same on every gun and in the gun's own frame: `side` and `x` are toward the middle of the view, `up` and
 * `y` up, `toward` and `z` toward the eye. Angles are radians about the gun's own axes (`roll`/`rz` as the group's z turn).
 * Lengths are model units, the same as the magazine's fall (`MAG_FALL_UNITS`).
 */

export type MovePhase = 'out' | 'in' | 'bolt';

/** The whole gun. */
export interface GunMove {
  readonly roll?: number;
  readonly pitch?: number;
  readonly yaw?: number;
  readonly side?: number;
  readonly up?: number;
  readonly toward?: number;
}

/** A magazine: its offset from its seat and its turn. */
export interface PartMove {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
}

/** The supporting hand's target in the gun's frame, added to the target the magazine or grip gives it. */
export interface SupportMove {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
}

/** The handle or slide the track holds back, 0..1 of its stroke. It adds to the action's own draw (a catch that keeps a bolt locked back). */
export interface BoltMove {
  readonly pull?: number;
  /** The handle raised into its notch, 0..1, as a lock that holds it there does. It adds to the action's own lift. */
  readonly lift?: number;
}

export interface MoveKey {
  readonly phase: MovePhase;
  /** Share of the phase, 0..1. */
  readonly at: number;
  /** Which of a pair of guns the key is for; without it the key holds for both. Only the Corvos have two. */
  readonly lane?: 0 | 1;
  readonly gun?: GunMove;
  readonly spare?: PartMove;
  readonly old?: PartMove;
  readonly support?: SupportMove;
  readonly bolt?: BoltMove;
}

export interface MovesTrack {
  readonly keys: readonly MoveKey[];
}

/** The offsets one frame of a track gives, written into the pose. */
export interface MoveOffsets {
  gunRoll: number;
  gunPitch: number;
  gunYaw: number;
  gunSide: number;
  gunUp: number;
  gunToward: number;
  spareX: number;
  spareY: number;
  spareZ: number;
  spareRx: number;
  spareRy: number;
  spareRz: number;
  oldX: number;
  oldY: number;
  oldZ: number;
  oldRx: number;
  oldRy: number;
  oldRz: number;
  supportX: number;
  supportY: number;
  supportZ: number;
  boltHold: number;
  boltRaise: number;
}

export const NO_MOVES: Readonly<MoveOffsets> = {
  gunRoll: 0, gunPitch: 0, gunYaw: 0, gunSide: 0, gunUp: 0, gunToward: 0,
  spareX: 0, spareY: 0, spareZ: 0, spareRx: 0, spareRy: 0, spareRz: 0,
  oldX: 0, oldY: 0, oldZ: 0, oldRx: 0, oldRy: 0, oldRz: 0,
  supportX: 0, supportY: 0, supportZ: 0,
  boltHold: 0,
  boltRaise: 0,
};

/** One channel of the track: the pose field it writes and the key value it reads. */
interface Channel {
  readonly field: keyof MoveOffsets;
  readonly read: (k: MoveKey) => number | undefined;
}

export const CHANNELS: readonly Channel[] = [
  { field: 'gunRoll', read: (k) => k.gun?.roll },
  { field: 'gunPitch', read: (k) => k.gun?.pitch },
  { field: 'gunYaw', read: (k) => k.gun?.yaw },
  { field: 'gunSide', read: (k) => k.gun?.side },
  { field: 'gunUp', read: (k) => k.gun?.up },
  { field: 'gunToward', read: (k) => k.gun?.toward },
  { field: 'spareX', read: (k) => k.spare?.x },
  { field: 'spareY', read: (k) => k.spare?.y },
  { field: 'spareZ', read: (k) => k.spare?.z },
  { field: 'spareRx', read: (k) => k.spare?.rx },
  { field: 'spareRy', read: (k) => k.spare?.ry },
  { field: 'spareRz', read: (k) => k.spare?.rz },
  { field: 'oldX', read: (k) => k.old?.x },
  { field: 'oldY', read: (k) => k.old?.y },
  { field: 'oldZ', read: (k) => k.old?.z },
  { field: 'oldRx', read: (k) => k.old?.rx },
  { field: 'oldRy', read: (k) => k.old?.ry },
  { field: 'oldRz', read: (k) => k.old?.rz },
  { field: 'supportX', read: (k) => k.support?.x },
  { field: 'supportY', read: (k) => k.support?.y },
  { field: 'supportZ', read: (k) => k.support?.z },
  { field: 'boltHold', read: (k) => k.bolt?.pull },
  { field: 'boltRaise', read: (k) => k.bolt?.lift },
];

/** Where each phase starts on the track's one timeline: out, then in, then bolt, each one unit long. */
const PHASE_START: Readonly<Record<MovePhase, number>> = { out: 0, in: 1, bolt: 2 };
const TRACK_END = 3;

/** A channel's keys in timeline order, bracketed by rest at both ends. */
interface Curve {
  readonly at: Float64Array;
  readonly value: Float64Array;
}

/** A track compiled for one gun of a pair (lane 0 for a single gun), one curve per channel. */
export type CompiledMoves = readonly Curve[];

const compiled = new WeakMap<MovesTrack, CompiledMoves[]>();

function curveOf(track: MovesTrack, lane: 0 | 1, channel: Channel): Curve {
  const points: [number, number][] = [[0, 0]];
  for (const k of track.keys) {
    if (k.lane !== undefined && k.lane !== lane) continue;
    const v = channel.read(k);
    if (v === undefined) continue;
    points.push([PHASE_START[k.phase] + clamp01(k.at), v]);
  }
  points.push([TRACK_END, 0]);
  points.sort((a, b) => a[0] - b[0]);
  return { at: Float64Array.from(points, (p) => p[0]), value: Float64Array.from(points, (p) => p[1]) };
}

/** The track as one gun of the pair sees it, compiled once and kept with the track. */
export function compileMoves(track: MovesTrack, lane: 0 | 1): CompiledMoves {
  let lanes = compiled.get(track);
  if (!lanes) {
    lanes = [];
    compiled.set(track, lanes);
  }
  const cached = lanes[lane];
  if (cached) return cached;
  const curves = CHANNELS.map((c) => curveOf(track, lane, c));
  lanes[lane] = curves;
  return curves;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};

function sample(curve: Curve, at: number): number {
  const { at: xs, value: ys } = curve;
  if (at <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++) {
    if (at > xs[i]) continue;
    const span = xs[i] - xs[i - 1];
    const u = span > 0 ? smooth((at - xs[i - 1]) / span) : 1;
    return ys[i - 1] + (ys[i] - ys[i - 1]) * u;
  }
  return ys[ys.length - 1];
}

/** Writes the track's offsets for one moment of a reload into `out`. A phase the track does not cover writes rest. */
export function sampleMoves(curves: CompiledMoves, cursor: ReloadCursor, out: MoveOffsets): void {
  const start = PHASE_START[cursor.phase as MovePhase];
  if (start === undefined) {
    Object.assign(out, NO_MOVES);
    return;
  }
  const at = start + clamp01(cursor.t);
  for (let i = 0; i < CHANNELS.length; i++) out[CHANNELS[i].field] = sample(curves[i], at);
}

/** The offsets of a style's track at one moment, for tests and for the pose writer. Allocates: not for the frame loop. */
export function movesAt(track: MovesTrack, lane: 0 | 1, cursor: ReloadCursor): MoveOffsets {
  const out: MoveOffsets = { ...NO_MOVES };
  sampleMoves(compileMoves(track, lane), cursor, out);
  return out;
}

