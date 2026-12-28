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

/**
 * The timeline a track is written on. A magazine, belt or drum track runs out, in, bolt. A shotgun track runs start, load (the whole
 * loading of every round, one share of it per round) and pump, so a track holds its gun across the rounds without a key per round.
 */
export type MovePhase = 'out' | 'in' | 'bolt' | 'start' | 'load' | 'pump';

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

/**
 * The bolt, handle or slide held by the track, not by the action: the value replaces the action's own stroke wherever the track
 * has a key for it, so a gun can hold its bolt open through the magazine change. `pull` 0 closed .. 1 drawn back, `lift` 0 down .. 1 raised.
 */
export interface BoltMove {
  readonly pull?: number;
  readonly lift?: number;
}

/** The supporting hand's target in the gun's frame, added to the target the magazine or grip gives it. A Corvo has no supporting hand: its grip hand takes these offsets too. */
export interface SupportMove {
  readonly x?: number;
  readonly y?: number;
  readonly z?: number;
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
  /** A loose part held by the supporting hand, such as a stripper clip: its offset from its rest. */
  readonly clip?: PartMove;
  /** Whether the loose part is shown, 0 hidden .. 1 shown. */
  readonly show?: number;
  /** How far the rounds on a stripper clip have been pushed down into the gun, 0..1. */
  readonly push?: number;
  /** How far the emptied stripper clip has flown off the gun, 0..1. */
  readonly fling?: number;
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
  clipX: number;
  clipY: number;
  clipZ: number;
  clipShow: number;
  clipPush: number;
  clipFling: number;
  boltPull: number;
  boltLift: number;
}

export const NO_MOVES: Readonly<MoveOffsets> = {
  gunRoll: 0, gunPitch: 0, gunYaw: 0, gunSide: 0, gunUp: 0, gunToward: 0,
  spareX: 0, spareY: 0, spareZ: 0, spareRx: 0, spareRy: 0, spareRz: 0,
  oldX: 0, oldY: 0, oldZ: 0, oldRx: 0, oldRy: 0, oldRz: 0,
  supportX: 0, supportY: 0, supportZ: 0,
  clipX: 0, clipY: 0, clipZ: 0, clipShow: 0, clipPush: 0, clipFling: 0,
  boltPull: 0, boltLift: 0,
};

/**
 * One channel of the track: the pose field it writes, the key value it reads, and how it lands. An `add` channel adds its offset to
 * the field, so a gun's own value (the drum's loading turn) is kept. A `set` channel takes over the field, but only where the track
 * has a key for it, so the action keeps the bolt wherever the track says nothing.
 */
interface Channel {
  readonly field: keyof MoveOffsets;
  readonly read: (k: MoveKey) => number | undefined;
  readonly mode: 'add' | 'set';
}

const add = (field: keyof MoveOffsets, read: Channel['read']): Channel => ({ field, read, mode: 'add' });

export const CHANNELS: readonly Channel[] = [
  add('gunRoll', (k) => k.gun?.roll),
  add('gunPitch', (k) => k.gun?.pitch),
  add('gunYaw', (k) => k.gun?.yaw),
  add('gunSide', (k) => k.gun?.side),
  add('gunUp', (k) => k.gun?.up),
  add('gunToward', (k) => k.gun?.toward),
  add('spareX', (k) => k.spare?.x),
  add('spareY', (k) => k.spare?.y),
  add('spareZ', (k) => k.spare?.z),
  add('spareRx', (k) => k.spare?.rx),
  add('spareRy', (k) => k.spare?.ry),
  add('spareRz', (k) => k.spare?.rz),
  add('oldX', (k) => k.old?.x),
  add('oldY', (k) => k.old?.y),
  add('oldZ', (k) => k.old?.z),
  add('oldRx', (k) => k.old?.rx),
  add('oldRy', (k) => k.old?.ry),
  add('oldRz', (k) => k.old?.rz),
  add('supportX', (k) => k.support?.x),
  add('supportY', (k) => k.support?.y),
  add('supportZ', (k) => k.support?.z),
  add('clipX', (k) => k.clip?.x),
  add('clipY', (k) => k.clip?.y),
  add('clipZ', (k) => k.clip?.z),
  add('clipPush', (k) => k.push),
  add('clipFling', (k) => k.fling),
  { field: 'clipShow', read: (k) => k.show, mode: 'set' },
  { field: 'boltPull', read: (k) => k.bolt?.pull, mode: 'set' },
  { field: 'boltLift', read: (k) => k.bolt?.lift, mode: 'set' },
];

/** Where each phase starts on the track's one timeline: out, in, bolt, or start, load, pump, each one unit long. */
const PHASE_START: Readonly<Record<MovePhase, number>> = { out: 0, in: 1, bolt: 2, start: 0, load: 1, pump: 2 };
const TRACK_END = 3;
const LOAD_PHASES: readonly MovePhase[] = ['start', 'load', 'pump'];

/** A channel's keys in timeline order, bracketed by rest at both ends. */
interface Curve {
  readonly at: Float64Array;
  readonly value: Float64Array;
}

/**
 * A track compiled for one gun of a pair (lane 0 for a single gun): one curve per channel, `null` for a `set` channel the track
 * never keys. `loads` says the track runs on the shotgun's timeline (start, load, pump) and not the magazine's.
 */
export interface CompiledMoves {
  readonly curves: readonly (Curve | null)[];
  readonly loads: boolean;
}

const compiled = new WeakMap<MovesTrack, CompiledMoves[]>();

function curveOf(track: MovesTrack, lane: 0 | 1, channel: Channel): Curve | null {
  const points: [number, number][] = [[0, 0]];
  for (const k of track.keys) {
    if (k.lane !== undefined && k.lane !== lane) continue;
    const v = channel.read(k);
    if (v === undefined) continue;
    points.push([PHASE_START[k.phase] + clamp01(k.at), v]);
  }
  if (channel.mode === 'set' && points.length === 1) return null;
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
  const loads = track.keys.some((k) => LOAD_PHASES.includes(k.phase));
  const result: CompiledMoves = { curves: CHANNELS.map((c) => curveOf(track, lane, c)), loads };
  lanes[lane] = result;
  return result;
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

/** Where the cursor is on the track's timeline, or undefined when the track does not run in that phase of the reload. */
function timelineAt({ phase, t, shell }: ReloadCursor, loads: boolean, shells: number): number | undefined {
  if (loads) {
    if (phase === 'shell') return PHASE_START.load + clamp01((shell + clamp01(t)) / Math.max(1, shells));
    if (phase === 'start' || phase === 'pump') return PHASE_START[phase] + clamp01(t);
    return undefined;
  }
  if (phase === 'out' || phase === 'in' || phase === 'bolt') return PHASE_START[phase] + clamp01(t);
  return undefined;
}

/**
 * Writes the track's offsets for one moment of a reload into `out`, on top of what `out` already holds (`add` channels) or over it
 * where the track keys the field (`set` channels). A phase the track does not run in leaves `out` as it is. `shells` is the number
 * of rounds a shotgun loads, so its one load timeline spans all of them.
 */
export function sampleMoves(moves: CompiledMoves, cursor: ReloadCursor, out: MoveOffsets, shells = 1): void {
  const at = timelineAt(cursor, moves.loads, shells);
  if (at === undefined) return;
  for (let i = 0; i < CHANNELS.length; i++) {
    const curve = moves.curves[i];
    if (!curve) continue;
    const { field, mode } = CHANNELS[i];
    const v = sample(curve, at);
    out[field] = mode === 'add' ? out[field] + v : v;
  }
}

/** The offsets of a style's track at one moment, for tests and for the pose writer. Allocates: not for the frame loop. */
export function movesAt(track: MovesTrack, lane: 0 | 1, cursor: ReloadCursor, shells = 1): MoveOffsets {
  const out: MoveOffsets = { ...NO_MOVES };
  sampleMoves(compileMoves(track, lane), cursor, out, shells);
  return out;
}
