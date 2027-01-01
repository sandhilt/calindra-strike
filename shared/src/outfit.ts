/** What a player wears over the soldier. Look only: hitboxes, speed and the player or team colour stay the same. */
export type OutfitKey =
  | 'none' | 'honey-bear' | 'frog' | 'capybara' | 'debug-duck' | 'viking'
  | 'santa' | 'elf' | 'reindeer'
  | 'odin' | 'valkyrie' | 'frost-giant' | 'fenrir-wolf' | 'forge-dwarf' | 'draugr'
  | 'fire-giant' | 'light-elf' | 'freya' | 'nidhogg'
  | 'browser-orb' | 'fire-fox' | 'pointer' | 'code-critter' | 'codex-scribe'
  | 'open-terminal' | 'llama' | 'channels' | 'meetings' | 'whale';

/** The shelf an outfit stands on in the outfit screen. */
export type OutfitGroup = 'house' | 'nordic' | 'christmas' | 'tools';

export interface OutfitDef {
  readonly key: OutfitKey;
  readonly group: OutfitGroup;
  /** The name on the outfit screen. */
  readonly name: string;
  readonly blurb: string;
}

/** The index in this table is what travels on the wire, so append new outfits and never reorder. 0 is the plain soldier. */
export const OUTFITS = [
  { key: 'none', group: 'house', name: 'Sem traje', blurb: 'O uniforme de sempre' },
  { key: 'honey-bear', group: 'house', name: 'Ursinho do Mel', blurb: 'Camiseta vermelha e pote na mochila' },
  { key: 'frog', group: 'house', name: 'Sapo', blurb: 'Olhos grandes e barriga clara' },
  { key: 'capybara', group: 'house', name: 'Capivara', blurb: 'Calma, com uma laranja na cabeça' },
  { key: 'debug-duck', group: 'house', name: 'Pato de Debug', blurb: 'Explique o bug para ele' },
  { key: 'viking', group: 'nordic', name: 'Viking', blurb: 'Direto do Valhalla' },
  { key: 'santa', group: 'christmas', name: 'Papai Noel', blurb: 'Gorro e barba branca' },
  { key: 'elf', group: 'christmas', name: 'Duende', blurb: 'Ajudante de oficina' },
  { key: 'reindeer', group: 'christmas', name: 'Rena', blurb: 'Nariz vermelho e galhada' },
  { key: 'odin', group: 'nordic', name: 'Odin', blurb: 'Um olho só e um corvo no ombro' },
  { key: 'valkyrie', group: 'nordic', name: 'Valquíria', blurb: 'Elmo com asas e trança loira' },
  { key: 'frost-giant', group: 'nordic', name: 'Gigante de Gelo', blurb: 'Veio de Jotunheim' },
  { key: 'fenrir-wolf', group: 'nordic', name: 'Lobo Fenrir', blurb: 'Com a corrente arrebentada' },
  { key: 'forge-dwarf', group: 'nordic', name: 'Anão da Forja', blurb: 'Barba ruiva e óculos de solda' },
  { key: 'draugr', group: 'nordic', name: 'Draugr', blurb: 'Olhos azuis e elmo enferrujado' },
  { key: 'fire-giant', group: 'nordic', name: 'Gigante de Fogo', blurb: 'Da linhagem de Surtr, em Muspelheim' },
  { key: 'light-elf', group: 'nordic', name: 'Elfo da Luz', blurb: 'Diadema de ouro de Alfheim' },
  { key: 'freya', group: 'nordic', name: 'Freya', blurb: 'Deusa de Vanaheim com manto de falcão' },
  { key: 'nidhogg', group: 'nordic', name: 'Níðhöggr', blurb: 'Dragão de Niflheim que rói as raízes de Yggdrasil' },
  { key: 'browser-orb', group: 'tools', name: 'Navegador Cromo', blurb: 'Só mais uma aba e acaba a memória' },
  { key: 'fire-fox', group: 'tools', name: 'Raposa de Fogo', blurb: 'A cauda acende o caminho' },
  { key: 'pointer', group: 'tools', name: 'Ponteiro', blurb: 'Uma seta em busca de um clique' },
  { key: 'code-critter', group: 'tools', name: 'Cláudio Code', blurb: 'Mora no terminal e pede permissão' },
  { key: 'codex-scribe', group: 'tools', name: 'Escriba', blurb: 'Pena e pergaminho para escrever código' },
  { key: 'open-terminal', group: 'tools', name: 'Terminal Aberto', blurb: 'O cursor pisca à espera de um comando' },
  { key: 'llama', group: 'tools', name: 'Lhama Local', blurb: 'Servidor de bolso nas costas' },
  { key: 'channels', group: 'tools', name: 'Canaleta', blurb: 'Um sino para cada canal' },
  { key: 'meetings', group: 'tools', name: 'Reunião', blurb: 'Seu microfone está desligado' },
  { key: 'whale', group: 'tools', name: 'Baleia de Contêiner', blurb: 'Um jato de água e uma pilha de carga' },
] as const satisfies readonly OutfitDef[];

export type OutfitId = number;
export const NO_OUTFIT: OutfitId = 0;

export function isOutfitId(value: unknown): value is OutfitId {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < OUTFITS.length;
}

/** The outfit a server bot wears, drawn from a roll in [0, 1). Uniform over the real outfits: the plain soldier is never picked. */
export function botOutfit(roll: number): OutfitId {
  const realOutfits = OUTFITS.length - 1;
  return 1 + Math.floor(roll * realOutfits);
}
