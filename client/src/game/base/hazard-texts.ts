import type { HazardEvent } from '@calindra-strike/shared';

/**
 * The words of the base's hazards that the viewer reads, verbatim from `retomada/regras/hazards.md`. The wire carries codes;
 * the words are written here, once.
 */

/** What a drip that hit the viewer says (preview `say`, 1.6 s). */
export const DRIP_CAPTION = 'Pingou radiação em você';
export const DRIP_CAPTION_MS = 1600;

export interface DripNotice {
  readonly text: string;
  readonly ms: number;
  /** The damage icon to light beside the health bar: radiation (amber, it builds up; a drip takes no health). */
  readonly harm: 'radiation';
}

/** The notice a drip gives the person it hit, or null: the others see the drop fall and hear nothing of it. */
export function dripNotice(event: HazardEvent, viewer: number): DripNotice | null {
  if (event.kind !== 'drip' || event.phase !== 'hit' || event.target !== viewer) return null;
  return { text: DRIP_CAPTION, ms: DRIP_CAPTION_MS, harm: 'radiation' };
}
