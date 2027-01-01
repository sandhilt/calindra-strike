import { ERUPTION_FLOOD_SECONDS, ERUPTION_SPREAD_SECONDS, ERUPTION_WARNING_SECONDS } from '@calindra-strike/shared';
import { DRAIN_COOL_MS, DRAIN_FALL_MS, DRAIN_HOLD_MS, DRAIN_SHEET_MS } from './render/lava-drain-look.ts';

/** The banner moves up and shrinks once it has been up this long in its phase, so it stops covering the aim (ms, tuning value). */
export const BANNER_COMPACT_AFTER_MS = 2000;

/**
 * The volcano's look and words, as pure functions of the server state: the `er` snapshot field (or the eruption event) and
 * the server clock. The HUD, the lava plane, the grade of the sky and the shake all read these, so a late joiner and a
 * spectator see the same eruption as the players.
 */

/** How long the lava takes to rise to its height at the start of the flood, and to sink at its end (ms, tuning value). */
export const LAVA_RISE_MS = 1500;
/** How long the soot takes to clear off the scenery after the flood (ms, tuning value). */
export const SOOT_CLEAR_MS = 40_000;
/** The warning's banner title, as the players read it. */
export const WARNING_TITLE = 'O VULCÃO VAI ENTRAR EM ERUPÇÃO';
export const FLOOD_TITLE = 'CHÃO DE LAVA';
export const CALM_TITLE = 'O VULCÃO SE ACALMOU';
export const CALM_SUBTITLE = 'a lava recua e a fuligem fica no chão';

export type EruptionPhase = 'warning' | 'flood';
/** An eruption in progress: its phase and the server time in ms when the phase ends. */
export interface EruptionView {
  readonly phase: EruptionPhase;
  readonly untilMs: number;
}

/** The snapshot's `er`: [flood, until], sent only while an eruption runs. */
export function eruptionViewOf(er: readonly [0 | 1, number] | undefined): EruptionView | null {
  return er ? { phase: er[0] === 1 ? 'flood' : 'warning', untilMs: er[1] } : null;
}

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** How far the flood has risen (0 at the floor, 1 at its full height). The rise and the sink each take `LAVA_RISE_MS`. */
export function floodShare(view: EruptionView | null, nowMs: number): number {
  if (view?.phase !== 'flood') return 0;
  const floodStartMs = view.untilMs - ERUPTION_FLOOD_SECONDS * 1000;
  const rise = (nowMs - floodStartMs) / LAVA_RISE_MS;
  const sink = (view.untilMs - nowMs) / LAVA_RISE_MS;
  return clamp01(Math.min(rise, sink));
}

/** Seconds since the flood began, or null while no flood runs. The lava's front is a pure function of this (`floodFrontUnits`). */
export function floodSecondsOf(view: EruptionView | null, nowMs: number): number | null {
  if (view?.phase !== 'flood') return null;
  const startMs = view.untilMs - ERUPTION_FLOOD_SECONDS * 1000;
  return clamp01((nowMs - startMs) / (ERUPTION_FLOOD_SECONDS * 1000)) * ERUPTION_FLOOD_SECONDS;
}

/** How far the yard's lava has run off into the grates, 0..1, or null before the flood ends and once it is gone. It no longer burns. */
export function drainShareOf(sinceFloodMs: number): number | null {
  return sinceFloodMs >= 0 && sinceFloodMs < DRAIN_SHEET_MS ? sinceFloodMs / DRAIN_SHEET_MS : null;
}

/**
 * The look's three levels, each 0..1: `glow` is the warning's build-up (the crater glows and smokes harder), `flood` is the
 * lava's rise and fall (the sky and the fog go dark red), and `soot` is the ash in the air. It thickens while the lava spreads,
 * so the light does not drop at once over floor the lava has not reached, and clears over `SOOT_CLEAR_MS` after the flood.
 */
export interface EruptionMood {
  readonly glow: number;
  readonly flood: number;
  readonly soot: number;
}

export function eruptionMood(view: EruptionView | null, nowMs: number, lastFloodEndMs: number): EruptionMood {
  if (view?.phase === 'warning') {
    const warningMs = ERUPTION_WARNING_SECONDS * 1000;
    return { glow: clamp01(1 - (view.untilMs - nowMs) / warningMs), flood: 0, soot: sootLeft(nowMs, lastFloodEndMs) };
  }
  if (view?.phase === 'flood') {
    const spread = clamp01((floodSecondsOf(view, nowMs) ?? 0) / ERUPTION_SPREAD_SECONDS);
    return { glow: 1, flood: floodShare(view, nowMs), soot: Math.max(spread, sootLeft(nowMs, lastFloodEndMs)) };
  }
  return { glow: 0, flood: 0, soot: sootLeft(nowMs, lastFloodEndMs) };
}

/** What is left of the last flood's soot, 0..1: it goes on clearing through the next eruption's warning. */
function sootLeft(nowMs: number, lastFloodEndMs: number): number {
  return lastFloodEndMs > 0 ? clamp01(1 - (nowMs - lastFloodEndMs) / SOOT_CLEAR_MS) : 0;
}

/** The soot that lies on the volcano's ground all match, 0..1 (tuning value). The flood takes it to full. */
export const VOLCANO_SOOT_BASE = 0.45;

/**
 * What the lava does to the scenery it passes: `ahead` and `behind` are the soot (0..1) before and behind the flood's front,
 * `heat` (0..1) is how hot the floor behind it is, and `floodSeconds` places the front: where it is, or how far the last flood got.
 */
export interface GroundScorch {
  readonly ahead: number;
  readonly behind: number;
  readonly heat: number;
  readonly floodSeconds: number;
}

/** The last flood that ended: the server time, and the seconds it ran, which a round's end can cut short. */
export interface PastFlood {
  readonly endMs: number;
  readonly ranSeconds: number;
}

/** The flood `view` as it ended at `endMs`. */
export function pastFlood(view: EruptionView, endMs: number): PastFlood {
  return { endMs, ranSeconds: floodSecondsOf(view, endMs) ?? 0 };
}

/**
 * The floor changes only once the lava has been on it. Hot under the lava, it shows as the sheet runs off, then cools with
 * the grates; the soot stays longer. Floor a cut short flood never reached does not change. The soot is never below the base. For the map that
 * erupts only.
 */
export function groundScorch(view: EruptionView | null, nowMs: number, last: PastFlood | null): GroundScorch {
  const left = Math.max(VOLCANO_SOOT_BASE, sootLeft(nowMs, last?.endMs ?? 0));
  const floodSeconds = floodSecondsOf(view, nowMs);
  if (floodSeconds !== null) return { ahead: left, behind: 1, heat: 1, floodSeconds };
  if (!last) return { ahead: left, behind: left, heat: 0, floodSeconds: 0 };
  const cooling = (nowMs - last.endMs - DRAIN_HOLD_MS - DRAIN_FALL_MS) / DRAIN_COOL_MS;
  return { ahead: last.ranSeconds < ERUPTION_SPREAD_SECONDS ? VOLCANO_SOOT_BASE : left, behind: left, heat: clamp01(1 - cooling), floodSeconds: last.ranSeconds };
}

/** Whether the mood changes nothing on screen, so the day look can keep its cheap path. */
export function eruptionIdle(mood: EruptionMood): boolean {
  return mood.glow === 0 && mood.flood === 0 && mood.soot === 0;
}

export type EruptionTone = 'warn' | 'danger' | 'flood' | 'calm';

/** The big banner's words. `second` is the whole seconds left, the part that changes the banner each second. */
export interface EruptionBanner {
  readonly title: string;
  readonly subtitle: string;
  readonly tone: EruptionTone;
  readonly second: number;
  /** Up at the top and smaller, after `BANNER_COMPACT_AFTER_MS` of its phase. */
  readonly compact: boolean;
}

/**
 * The banner of an eruption in progress, or null while quiet. In the warning, a player still on the floor (feet under the
 * flood height) gets the `danger` tone, the stronger one; everyone else sees `warn`. It counts down for the whole warning.
 */
export function eruptionBanner(view: EruptionView | null, nowMs: number, onFloor: boolean): EruptionBanner | null {
  if (!view) return null;
  const second = Math.max(0, Math.ceil((view.untilMs - nowMs) / 1000));
  const phaseMs = (view.phase === 'warning' ? ERUPTION_WARNING_SECONDS : ERUPTION_FLOOD_SECONDS) * 1000;
  const compact = phaseMs - (view.untilMs - nowMs) >= BANNER_COMPACT_AFTER_MS;
  if (view.phase === 'warning') {
    return { title: WARNING_TITLE, subtitle: `Suba em algo! Lava em ${second} s`, tone: onFloor ? 'danger' : 'warn', second, compact };
  }
  return { title: FLOOD_TITLE, subtitle: `${second} s`, tone: 'flood', second, compact };
}

/** The short line when the flood is over. */
export function eruptionCalmBanner(): EruptionBanner {
  return { title: CALM_TITLE, subtitle: CALM_SUBTITLE, tone: 'calm', second: 0, compact: false };
}

/** The banner stays up until its phase ends, plus a second so the next offer takes over with no gap. */
export function eruptionBannerMs(view: EruptionView, nowMs: number): number {
  return Math.max(0, view.untilMs - nowMs) + 1000;
}

/** A small, fast shake of the camera while the lava is coming or covering the floor, in units. Zero when the player asks for less motion. */
export const QUAKE_UNITS = 1.6;
export function quakeOffset(mood: EruptionMood, seconds: number, reducedMotion: boolean): { x: number; y: number; z: number } {
  const share = reducedMotion ? 0 : Math.max(mood.glow * 0.5, mood.flood);
  if (share === 0) return { x: 0, y: 0, z: 0 };
  return {
    x: share * QUAKE_UNITS * Math.sin(seconds * 37),
    y: share * QUAKE_UNITS * 0.5 * Math.sin(seconds * 53 + 1),
    z: share * QUAKE_UNITS * Math.cos(seconds * 29),
  };
}
