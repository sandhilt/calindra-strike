import type { PlaqueId } from '@calindra-strike/shared';

export interface PlaqueText {
  readonly title: string;
  readonly lines: readonly string[];
}

/** What each plaque says, in Portuguese. Pure data, so the text is checked without a canvas. */
export const PLAQUE_TEXT: Readonly<Record<PlaqueId, PlaqueText>> = {
  'ice-rink': { title: 'PISTA DE GELO', lines: ['Entre pelas pontas', 'e deslize!'] },
  backup: { title: 'BACKUP DIÁRIO', lines: ['Amanhã a gente começa.', 'Promessa de ontem.'] },
  uptime: { title: '99,99% NO AR', lines: ['O resto é a hora', 'da demonstração.'] },
  'frozen-fountain': { title: 'CHAFARIZ CONGELADO', lines: ['O frio chegou ao Rio!', 'A água volta na primavera.'] },
};
