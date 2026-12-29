import type { PlaqueId } from '@calindra-strike/shared';

export interface PlaqueText {
  readonly title: string;
  readonly lines: readonly string[];
}

/** What each plaque says, in Portuguese. Pure data, so the text is checked without a canvas. */
export const PLAQUE_TEXT: Readonly<Record<PlaqueId, PlaqueText>> = {
  'ice-rink': { title: 'PISTA DE GELO', lines: ['Entre pelas pontas', 'e deslize!'] },
  'frozen-fountain': { title: 'CHAFARIZ CONGELADO', lines: ['O frio chegou ao Rio!', 'A água volta na primavera.'] },
};
