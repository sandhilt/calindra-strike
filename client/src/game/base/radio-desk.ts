import { garbleLine, type DeskSpeaker } from '@calindra-strike/shared';
import type { UseLine } from './escape-prompts.ts';

/**
 * The base's radio as the viewer reads it: the caption, the dip of the set and the station's duck, and the line a press on
 * a field radio shows. Words are Portuguese; a key is the viewer's own binding. The desk's lines come from the server.
 */

export const DESK_LABEL: Readonly<Record<DeskSpeaker, string>> = { base: 'Rádio, Base: ', suporte: 'Rádio, Suporte: ' };
export const DESK_COLOUR: Readonly<Record<DeskSpeaker, string>> = { base: '#63d471', suporte: '#ffb52e' };

/** The caption: who speaks, then the words through the viewer's own interference. */
export function deskCaption(speaker: DeskSpeaker, text: string, level: number): string {
  return DESK_LABEL[speaker] + garbleLine(text, level);
}

/** The set's gain while interference is high: it dips and now and then cuts out (the preview's `rfiDip`). */
export function radioDip(level: number, t: number): number {
  const v = Math.max(0, Math.min(1, level));
  if (v < 0.06) return 1;
  const wave = 0.5 + 0.5 * Math.sin(t * 11.3 + Math.sin(t * 4.7) * 2.1);
  const cut = v > 0.55 && wave < (v - 0.45) * 0.7 ? 0.18 : 1;
  return Math.max(0.12, Math.min(1, (1 - v * 0.62) * (0.7 + 0.3 * wave) * cut));
}

/** The station music's gain: silent without power, lower while the desk talks, and dipped by interference. */
export function stationDuck(input: { readonly powered: boolean; readonly talking: boolean; readonly level: number; readonly t: number }): number {
  if (!input.powered) return 0;
  return (input.talking ? 0.3 : 1) * (input.level > 0.55 ? radioDip(input.level, input.t) : 1);
}

/** The line for a press on a field radio, at the distance it is made at (the preview's radio prompts). */
export function fieldRadioLine(input: { readonly key: string; readonly distance: number; readonly talking: boolean; readonly asksHelicopter: boolean }): UseLine | null {
  if (!Number.isFinite(input.distance)) return null;
  const line = input.talking
    ? 'Rádio em uso: ouça o suporte'
    : input.asksHelicopter ? `${input.key} pede outro helicóptero pelo rádio` : `${input.key} fala com o suporte pelo rádio`;
  return { distance: input.distance, line };
}

/** The line of the nearest place. A tie keeps the earlier one, as `pickUseLine` does for the base and the escape. */
export function nearestUseLine(lines: readonly (UseLine | null)[]): string | null {
  let best: UseLine | null = null;
  for (const line of lines) if (line && (!best || line.distance < best.distance)) best = line;
  return best?.line ?? null;
}
