import type { GameMode, MatchInfo } from '@calindra-strike/shared';
import type { ICONS } from '../ui/icons.ts';

/** What a mode is about, told once when a match of it starts: an icon, a title and two or three short sentences. */
export interface ModeBrief {
  icon: keyof typeof ICONS;
  title: string;
  text: string;
}

/** How long the brief stays on screen (ms, tuning value): long enough to read three short sentences. */
export const MODE_BRIEF_MS = 7000;

/**
 * The explanation of every mode, shown as a banner like the Carrapeta Dourada's when its match starts. A `Record` over
 * `GameMode`, so a new mode fails the typecheck until it explains itself.
 */
export const MODE_BRIEFS: Record<GameMode, ModeBrief> = {
  tdm: {
    icon: 'users',
    title: 'Team deathmatch',
    text: 'Bulldogs contra Martelos. Cada abate soma um ponto para o seu time. Vence quem chegar primeiro ao limite de abates, ou quem tiver mais no fim do tempo.',
  },
  ffa: {
    icon: 'crosshair',
    title: 'Todos contra todos',
    text: 'Cada um por si, sem times. Abata quem aparecer e evite morrer. Quem tiver mais abates no fim do tempo vence.',
  },
  ctf: {
    icon: 'backpack',
    title: 'Eu Entrego',
    text: 'Roube a mochila do outro time e entregue na sua base, com a sua mochila em casa. Quem carrega anda um pouco mais devagar. Vence quem fizer mais entregas.',
  },
  defuse: {
    icon: 'bug',
    title: 'Debug defusion',
    text: 'Os atacantes levam o bug até um ponto A ou B e seguram E para plantar. Os defensores seguram E no laptop para corrigir antes que a prod caia. Os lados trocam a cada rodada.',
  },
  almoco: {
    icon: 'target',
    title: 'Hora de almoçar',
    text: 'Os atacantes seguram E perto dos colegas de branco e os levam até o restaurante marcado. Os defensores impedem até o tempo acabar. Os lados trocam a cada rodada.',
  },
  carrapeta: {
    icon: 'carrapeta',
    title: 'Carrapeta Dourada',
    text: 'Pegue a Carrapeta e sobreviva para pontuar. Com um portador, só ele fere e só ele é ferido: todos contra ele. Sem portador, cada um por si.',
  },
  lms: {
    icon: 'eye',
    title: 'Último homem a sair do escritório',
    text: 'Cada um por si, uma vida por rodada. O último vivo vence a rodada. Quem cai assiste até a próxima. Vence quem ganhar mais rodadas.',
  },
  gincana: {
    icon: 'users',
    title: 'Gincana da Calindra',
    text: 'Times, uma vida por rodada. O time com alguém vivo no fim vence a rodada. Quem cai assiste até a próxima. Vence o time com mais rodadas.',
  },
};

/** The match a brief belongs to: null outside a live match, so the next live match, even of the same mode, is explained again. */
export function briefKey(match: Pick<MatchInfo, 'phase' | 'mode' | 'map'>): string | null {
  return match.phase === 'live' ? `${match.mode}:${match.map}` : null;
}
