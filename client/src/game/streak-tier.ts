import type { StreakSound } from './sound-packs/types.ts';

/** One kill-streak call: the title on screen and the words the announcer voice says (24 characters at most). */
export interface StreakLine {
  readonly text: string;
  readonly voice: string;
}

export interface StreakTier {
  readonly sound: StreakSound;
  /** The calls of the tier, one per kill in order and round again, so a tier never says the same thing twice in a row. */
  readonly lines: readonly StreakLine[];
}

/** The call for one kill: the tier's stinger and the line its place in the tier picks. */
export interface StreakCall extends StreakLine {
  readonly sound: StreakSound;
}

const line = (text: string, voice: string): StreakLine => ({ text, voice });

/**
 * Kill-streak tiers and their stingers, keyed by the streak that first earns them. Each tier up to the god of the forge
 * opens with the Quake / Unreal announcer line it echoes; the ones past it are forge titles of their own. A tier holds
 * as many calls as it has kills before the next tier (the last one a long pool), so every kill gets new words.
 */
export const STREAKS: Readonly<Record<number, StreakTier>> = {
  2: { sound: 'double', lines: [line('double kill', 'Dobradinha!')] }, // Double Kill
  3: { sound: 'triple', lines: [line('triple kill', 'Trinca na forja!')] }, // Triple Kill
  4: { sound: 'multi', lines: [line('multi kill', 'Fornalha acesa!')] }, // Multi Kill
  5: { sound: 'rampage', lines: [line('rampage!', 'Martelada geral!'), line('marretada!', 'Marretada!')] }, // Rampage
  7: {
    sound: 'unstoppable', // Unstoppable
    lines: [line('imparável', 'Ninguém segura!'), line('fole a todo vapor', 'Fole a todo vapor!'), line('bigorna quente', 'Bigorna quente!')],
  },
  10: { sound: 'godlike', lines: [line('deus da forja', 'Deus da forja!'), line('faísca divina', 'Faísca divina!')] }, // Godlike
  12: {
    sound: 'glowing',
    lines: [line('ferro em brasa', 'Ferro em brasa!'), line('metal fundido', 'Metal fundido!'), line('têmpera perfeita', 'Têmpera perfeita!')],
  },
  15: {
    sound: 'smith',
    lines: [
      line('mestre ferreiro', 'Mestre ferreiro!'),
      line('forjado no fogo', 'Forjado no fogo!'),
      line('aço de calindra', 'Aço de Calindra!'),
      line('deploy na sexta', 'Deploy na sexta!'),
      line('merge sem conflito', 'Merge sem conflito!'),
    ],
  },
  20: {
    sound: 'legend',
    lines: [
      line('lenda da bigorna', 'Lenda da bigorna!'),
      line('fúria nórdica', 'Fúria nórdica!'),
      line('valhalla te espera', 'Valhalla te espera!'),
      line('saga de ferro', 'Saga de ferro!'),
      line('fogo de muspel', 'Fogo de Muspel!'),
      line('runa de guerra', 'Runa de guerra!'),
      line('tempestade de aço', 'Tempestade de aço!'),
      line('hotfix em produção', 'Hotfix em produção!'),
      line('zero bugs', 'Zero bugs!'),
      line('martelo dos deuses', 'Martelo dos deuses!'),
    ],
  },
  30: {
    sound: 'volcano',
    lines: [
      line('fúria do vulcão', 'Vulcão em fúria!'),
      line('lava na veia', 'Lava na veia!'),
      line('erupção!', 'Erupção!'),
      line('ragnarök', 'Ragnarök!'),
      line('magma puro', 'Magma puro!'),
      line('o martelo não para', 'O martelo não para!'),
      line('forja infinita', 'Forja infinita!'),
      line('cinzas por todo lado', 'Cinzas por todo lado!'),
      line('rei da fornalha', 'Rei da fornalha!'),
      line('build sempre verde', 'Build sempre verde!'),
      line('sem rollback', 'Sem rollback!'),
      line('crepúsculo dos deuses', 'Crepúsculo dos deuses!'),
    ],
  },
};

/** The call for a kill with a sniper rifle and no scope. It is rarer than a streak, so it takes the streak's words. */
export const NO_SCOPE_LINE: StreakLine = line('no scope', 'Sem mira, na raça!');

const TIER_STARTS = Object.keys(STREAKS).map(Number).toSorted((a, b) => b - a);

/**
 * The call a streak plays: the highest tier reached, and within it the line for this kill's place in the tier, round
 * again past the end. Every kill from the second on is announced and no streak goes quiet between tiers.
 */
export function streakCallOf(streak: number): StreakCall | undefined {
  const start = TIER_STARTS.find((from) => streak >= from);
  if (start === undefined) return undefined;
  const tier = STREAKS[start];
  return { sound: tier.sound, ...tier.lines[(streak - start) % tier.lines.length] };
}

/** What a kill by the local player plays: the streak's stinger, and the no-scope line or else the streak's own. */
export function killCallOf(streak: number, noScope: boolean): { readonly sound: StreakSound; readonly line: StreakLine | undefined } {
  const call = streakCallOf(streak);
  return { sound: call?.sound ?? 'kill', line: noScope ? NO_SCOPE_LINE : call };
}
