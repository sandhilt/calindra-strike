/** What a player wears over the soldier. Look only: hitboxes, speed and the player or team colour stay the same. */
export type OutfitKey = 'none' | 'honey-bear' | 'frog' | 'capybara' | 'debug-duck' | 'viking';

export interface OutfitDef {
  readonly key: OutfitKey;
  /** The name on the outfit screen. */
  readonly name: string;
  readonly blurb: string;
}

/** The index in this table is what travels on the wire, so append new outfits and never reorder. 0 is the plain soldier. */
export const OUTFITS = [
  { key: 'none', name: 'Sem traje', blurb: 'O uniforme de sempre' },
  { key: 'honey-bear', name: 'Ursinho do Mel', blurb: 'Camiseta vermelha e pote na mochila' },
  { key: 'frog', name: 'Sapo', blurb: 'Olhos grandes e barriga clara' },
  { key: 'capybara', name: 'Capivara', blurb: 'Calma, com uma laranja na cabeça' },
  { key: 'debug-duck', name: 'Pato de Debug', blurb: 'Explique o bug para ele' },
  { key: 'viking', name: 'Viking', blurb: 'Direto do Valhalla' },
] as const satisfies readonly OutfitDef[];

export type OutfitId = number;
export const NO_OUTFIT: OutfitId = 0;

export function isOutfitId(value: unknown): value is OutfitId {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < OUTFITS.length;
}
