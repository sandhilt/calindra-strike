/**
 * Pure shape of the lava that falls through a grate, with no three import: the sheet pulled in over the ground and the
 * streams that drop through the gaps. Each stream breaks at its own share of the fall, so they end one by one.
 */
import { DRAIN_COLLAR_UNITS, type DrainLayout } from './lava-drain-layout.ts';

/** Height of the shaft's opening over the ground, in units. */
export const DRAIN_OPENING_UNITS = 0.06;
/** How far the sheet of lava reaches out from the frame when it is fully out on the ground (tuning value, units). */
export const DRAIN_SHEET_REACH_UNITS = 60;
/** Height of the sheet over the ground, just over the collar (tuning value, units). */
export const DRAIN_SHEET_UNITS = 0.7;
/** Height where the streams start, where the lava folds over the edge (tuning value, units). */
export const DRAIN_STREAM_TOP_UNITS = 2.5;
/** Spacing of the streams across one gap (tuning value, units). */
export const DRAIN_STREAM_SPACING_UNITS = 2.6;

export interface DrainStream {
  readonly x: number;
  readonly z: number;
  /** Size of the stream along x and z, in units; uneven from stream to stream. */
  readonly sx: number;
  readonly sz: number;
  /** The share of the fall, 0 to 1, at which this stream breaks and ends. */
  readonly breakAt: number;
}

/** A value in 0..1 that depends only on `n`, so the streams keep their places from one frame to the next. */
function unit(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** The streams of one grate: a row of them across the bars' length in every gap, jittered and of uneven size. */
export function drainStreams(layout: DrainLayout): DrainStream[] {
  const { floor, gaps } = layout;
  const alongX = floor.sx >= floor.sz;
  const across = alongX ? floor.sz : floor.sx;
  const perGap = Math.max(2, Math.round(across / DRAIN_STREAM_SPACING_UNITS));
  const streams: DrainStream[] = [];
  let n = 0;
  for (const gap of gaps) {
    for (let k = 0; k < perGap; k++) {
      const along = -across / 2 + ((k + 0.5) * across) / perGap + (unit(n++) - 0.5) * DRAIN_STREAM_SPACING_UNITS * 0.6;
      const across1 = 1.2 + 1.4 * unit(n++);
      const across2 = 1.2 + 1.4 * unit(n++);
      const breakAt = 0.3 + 0.7 * unit(n++);
      const x = alongX ? gap.x + (unit(n++) - 0.5) * 1.2 : floor.x + along;
      const z = alongX ? floor.z + along : gap.z + (unit(n++) - 0.5) * 1.2;
      streams.push({ x, z, sx: across1, sz: across2, breakAt });
    }
  }
  return streams;
}

/** Where a stream is at `sink`, the fall's share: its lower end rises to the top as it breaks, and it thins; null once it has ended. */
export function streamShape(stream: DrainStream, sink: number): { readonly bottom: number; readonly scale: number } | null {
  if (sink >= stream.breakAt) return null;
  const share = sink / stream.breakAt;
  return { bottom: DRAIN_OPENING_UNITS + (DRAIN_STREAM_TOP_UNITS - DRAIN_OPENING_UNITS) * share, scale: 1 - 0.5 * share };
}

/** How far the lava sheet reaches out from the frame at `front` (0 to 1): the collar at least, the whole reach at 1. */
export function sheetReachUnits(front: number): number {
  return Math.max(DRAIN_COLLAR_UNITS, DRAIN_SHEET_REACH_UNITS * front);
}
