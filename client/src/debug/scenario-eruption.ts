import type { DrainClock } from '../game/render/lava-drain-look.ts';
import { ERUPTION_FLOOD_SECONDS, ERUPTION_WARNING_SECONDS } from '@calindra-strike/shared';
import { floodSecondsOf, LAVA_RISE_MS, SOOT_CLEAR_MS, eruptionMood, type EruptionMood, type EruptionView } from '../game/eruption.ts';
import { eruptionSmoke, eruptionTension, neonLevel } from '../game/eruption-timeline.ts';

/**
 * The **erupção** row of the scenario explorer: a still of each phase of the Vulcão's eruption, or the whole sequence on a
 * loop with its sound. The explorer's clock is the eruption's clock, so the same look code runs as in a match.
 */
export const ERUPTION_CHOICES = [
  { v: 'none', label: 'nenhuma' },
  { v: 'cycle', label: 'tocar erupção' },
  { v: 'warning', label: 'aviso' },
  { v: 'rising', label: 'lava subindo' },
  { v: 'flood', label: 'lava cobrindo' },
  { v: 'after', label: 'depois (fuligem)' },
  { v: 'drain', label: 'lava escorrendo' },
  { v: 'cool', label: 'grelhas esfriando' },
] as const;

export type EruptionChoice = (typeof ERUPTION_CHOICES)[number]['v'];

const WARNING_MS = ERUPTION_WARNING_SECONDS * 1000;
const FLOOD_MS = ERUPTION_FLOOD_SECONDS * 1000;
export const FLOOD_END_MS = WARNING_MS + FLOOD_MS;
/** One loop of the sequence: the eruption, the soot clearing and a short pause before it starts again (ms). */
export const ERUPTION_CYCLE_MS = FLOOD_END_MS + SOOT_CLEAR_MS + 5000;

/** Where each still sits in the eruption, in ms from its start: mid warning, the lava half risen, its full height, and the soot 5 s after the flood. */
const STILL_MS: Record<Exclude<EruptionChoice, 'none' | 'cycle'>, number> = {
  drain: FLOOD_END_MS + 4500,
  cool: FLOOD_END_MS + 9000,
  warning: WARNING_MS / 2,
  rising: WARNING_MS + LAVA_RISE_MS / 2,
  flood: WARNING_MS + 6000,
  after: FLOOD_END_MS + 5000,
};

/** The look clock the lava grates read at this eruption moment, as a match's client would give them. */
export function explorerDrainClock(eruption: ExplorerEruption | null, nowMs = 0): DrainClock {
  if (!eruption) return { floodMs: null, sinceFloodMs: Infinity, ranMs: 0, nowMs };
  const floodSeconds = floodSecondsOf(eruption.view, eruption.at);
  return { floodMs: floodSeconds === null ? null : floodSeconds * 1000, sinceFloodMs: eruption.at >= FLOOD_END_MS ? eruption.at - FLOOD_END_MS : Infinity, ranMs: FLOOD_MS, nowMs: eruption.at };
}

export interface ExplorerEruption {
  readonly view: EruptionView | null;
  readonly mood: EruptionMood;
  /** The phase's time in ms from the start of the eruption, the clock the view and the mood are read at. */
  readonly at: number;
}

/** The eruption a choice shows at the explorer's clock `sceneMs`, or null for `none`. */
export function explorerEruption(choice: EruptionChoice, sceneMs: number, floodAt: number | null = null): ExplorerEruption | null {
  if (choice === 'none') return null;
  const at = choice === 'cycle'
    ? sceneMs % ERUPTION_CYCLE_MS
    : choice === 'flood' && floodAt !== null ? WARNING_MS + floodAt * 1000 : STILL_MS[choice];
  const view: EruptionView | null = at < WARNING_MS
    ? { phase: 'warning', untilMs: WARNING_MS }
    : at < FLOOD_END_MS
      ? { phase: 'flood', untilMs: FLOOD_END_MS }
      : null;
  return { view, mood: eruptionMood(view, at, FLOOD_END_MS), at };
}

/** The eruption's dense soot at the explorer's clock, read as the client reads it (`eruptionSmoke`), so the explorer shows the same column. */
export function explorerSmokeShare(eruption: ExplorerEruption | null): number {
  if (!eruption) return 0;
  const sinceFlood = explorerDrainClock(eruption, eruption.at).sinceFloodMs;
  return eruptionSmoke(eruption.view, eruption.at, Number.isFinite(sinceFlood) ? eruption.at - sinceFlood : 0);
}

/** The `?floodAt=` URL value: a second of the flood (0 to its length, decimals allowed), or null when missing or out of range. */
export function parseFloodAt(tag: string | null): number | null {
  if (tag === null || tag.trim() === '') return null;
  const seconds = Number(tag);
  return Number.isFinite(seconds) && seconds >= 0 && seconds <= ERUPTION_FLOOD_SECONDS ? seconds : null;
}

/** The `?eruption=` URL value, or null when the parameter is missing or unknown. `none` opens the explorer on the Vulcão with no eruption. */
export function parseEruption(tag: string | null): EruptionChoice | null {
  return ERUPTION_CHOICES.find((option) => option.v === tag)?.v ?? null;
}

/** The tension the music follows at the explorer's clock: 0 with no eruption, as in a match's quiet. */
export function explorerTension(eruption: ExplorerEruption | null): number {
  return eruption ? eruptionTension(eruption.view, eruption.at, FLOOD_END_MS) : 0;
}

/** The neon's light (0..1 of usual) at the explorer's clock, as a match's client reads it. */
export function explorerNeon(eruption: ExplorerEruption | null, reducedMotion: boolean): number {
  return eruption ? neonLevel(eruption.view, eruption.at, reducedMotion) : 1;
}
