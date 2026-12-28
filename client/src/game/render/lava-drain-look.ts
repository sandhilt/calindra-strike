/**
 * Pure look of the lava grates over one eruption, with no three import. The bars glow red hot while the flood runs and
 * for a short hold after it. Then the lava falls through them and the glow sinks into the shaft, and the iron cools from
 * orange to black with a little soot. Quiet, the shaft keeps a faint red glow deep down and now and then a wisp of heat,
 * so players learn where the lava goes. While it falls, the yard's lava runs in from the ground (`eruption-lava.ts`) and streams drop
 * through the gaps, each breaking off on its own. The warning changes nothing: it reads as quiet.
 */

export type DrainPhase = 'quiet' | 'warning' | 'flood';

export interface DrainClock {
  readonly phase: DrainPhase;
  /** Milliseconds since the last flood ended, Infinity before any flood. */
  readonly sinceFloodMs: number;
  /** The client clock in milliseconds, for the wisps of heat. */
  readonly nowMs: number;
}

export interface DrainLook {
  /** Red heat of the iron: 0 cold, 1 red hot. */
  heat: number;
  /** Lava falling between the bars: 0 none, 1 full. */
  falling: number;
  /** How far the glow has sunk into the shaft: 0 at the bars, 1 at the bottom. */
  sink: number;
  /** Soot above the grate: 0 to 1. */
  smoke: number;
  /** Brightness of the glow in the shaft: 0 to 1. */
  glow: number;
}

/** The timeline after a flood ends (tuning values, ms): the hold, the fall of the lava, then the cooling. */
export const DRAIN_HOLD_MS = 400;
export const DRAIN_FALL_MS = 5200;
export const DRAIN_COOL_MS = 8000;
/** Share of the fall in which the yard's sheet of lava runs off to the frames (tuning value, 0..1). */
export const DRAIN_PULL_SHARE = 0.85;
/** How long the yard's lava takes to run off into the grates once the flood ends (ms): the streams break off just after it. */
export const DRAIN_SHEET_MS = DRAIN_HOLD_MS + DRAIN_FALL_MS * DRAIN_PULL_SHARE;
/** The quiet glow deep in the shaft (tuning value, 0..1). */
export const DRAIN_QUIET_GLOW = 0.45;
/** The wisps of heat over a quiet grate: one every period, each lasting its length (tuning values, ms). */
export const DRAIN_WISP_PERIOD_MS = 6000;
export const DRAIN_WISP_MS = 1200;
/** Peak soot of a wisp and of the cooling, 0..1 (tuning values). */
export const DRAIN_WISP_PEAK = 0.5;
export const DRAIN_COOL_SMOKE_PEAK = 0.35;

/**
 * The hiss and gurgle of the lava running off, once per completed flood. Armed with the server time the flood ended, so
 * nothing sounds before a flood has ended, and a cue that comes due after the fall is dropped, not played late.
 */
export class DrainCue {
  private endMs: number | null = null;

  arm(floodEndMs: number): void {
    this.endMs = floodEndMs;
  }

  clear(): void {
    this.endMs = null;
  }

  /** True on the one call that finds the armed flood's lava falling. */
  take(nowMs: number): boolean {
    if (this.endMs === null) return false;
    const since = nowMs - this.endMs;
    if (since < DRAIN_HOLD_MS) return false;
    this.endMs = null;
    return since < DRAIN_HOLD_MS + DRAIN_FALL_MS;
  }
}

/** Writes the look for `clock` into `out` and returns it, so the caller keeps one object and allocates nothing per frame. */
export function drainLookInto(out: DrainLook, clock: DrainClock): DrainLook {
  const { phase, sinceFloodMs: since, nowMs } = clock;
  if (phase === 'flood' || since < DRAIN_HOLD_MS) return set(out, 1, 0, 0, 0, 1);
  const fall = since - DRAIN_HOLD_MS;
  if (fall < DRAIN_FALL_MS) {
    const u = fall / DRAIN_FALL_MS;
    return set(out, 1, 1 - u, u, 0, 1 - (1 - DRAIN_QUIET_GLOW) * u);
  }
  const cool = fall - DRAIN_FALL_MS;
  if (cool < DRAIN_COOL_MS) {
    const u = cool / DRAIN_COOL_MS;
    return set(out, 1 - u, 0, 1, DRAIN_COOL_SMOKE_PEAK * Math.sin(Math.PI * u), DRAIN_QUIET_GLOW);
  }
  return set(out, 0, 0, 1, wisp(nowMs), DRAIN_QUIET_GLOW);
}

function set(out: DrainLook, heat: number, falling: number, sink: number, smoke: number, glow: number): DrainLook {
  out.heat = heat;
  out.falling = falling;
  out.sink = sink;
  out.smoke = smoke;
  out.glow = glow;
  return out;
}

/** A wisp of heat: a half sine over its length, once per period. */
function wisp(nowMs: number): number {
  const at = nowMs % DRAIN_WISP_PERIOD_MS;
  return at < DRAIN_WISP_MS ? DRAIN_WISP_PEAK * Math.sin((Math.PI * at) / DRAIN_WISP_MS) : 0;
}
