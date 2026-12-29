import type { GameMode, MatchInfo } from '@calindra-strike/shared';
import type { ICONS } from '../ui/icons.ts';

/** What a mode is about, told once when a match of it starts: an icon, a title and two or three short sentences. */
export interface ModeBrief {
  icon: keyof typeof ICONS;
  title: string;
  text: string;
}

/** How long the brief stays on screen at most (ms, tuning value): about the glider drop, so a player reads it on the way down. */
export const MODE_BRIEF_MS = 5000;

/**
 * Whether the brief may stay on screen: a spectator keeps it for its whole time, a player only while still in the drop,
 * so it is gone the moment they land and the fight can start. A mode that spawns on foot (`spawnsOnFoot`) has no drop
 * and no landing, so its brief stays for its whole time too.
 */
export function keepsModeBrief(viewer: { readonly spectator: boolean; readonly dropping: boolean; readonly onFoot: boolean }): boolean {
  return viewer.spectator || viewer.dropping || viewer.onFoot;
}

/**
 * The explanation of every mode, shown as a banner like the Carrapeta Dourada's when its match starts. A `Record` over
 * `GameMode`, so a new mode fails the typecheck until it explains itself.
 */
export const MODE_BRIEFS: Record<GameMode, ModeBrief> = {
  tdm: {
    icon: 'users',
    title: 'Team deathmatch',
    text: 'Dois reinos se enfrentam. Cada abate soma um ponto para o seu time. Vence quem chegar primeiro ao limite de abates, ou quem tiver mais no fim do tempo.',
  },
  ffa: {
    icon: 'crosshair',
    title: 'Todos contra todos',
    text: 'Cada um por si, sem times. Abata quem aparecer e evite morrer. Quem tiver mais abates no fim do tempo vence.',
  },
  ctf: {
    icon: 'backpack',
    title: 'Eu Entrego',
    text: 'Roube a mochila rival e leve-a ao ponto indicado enquanto a sua estiver na base. O destino muda a cada entrega. Quem carrega anda mais devagar e a Entrega Expressa vale o dobro.',
  },
  defuse: {
    icon: 'bug',
    title: 'Debug defusion',
    text: 'Os atacantes levam o bug até o ponto A ou B e seguram a tecla de usar para plantar. Os defensores seguram a mesma tecla no laptop para corrigir antes que a prod caia.',
  },
  almoco: {
    icon: 'target',
    title: 'Hora de almoçar',
    text: 'Os atacantes seguram a tecla de usar perto dos colegas de branco e os levam ao restaurante marcado. Os defensores impedem até o tempo acabar. Os lados trocam a cada rodada.',
  },
  carrapeta: {
    icon: 'carrapeta',
    title: 'Carrapeta Dourada',
    text: 'Pegue a Carrapeta e sobreviva para pontuar (no elevador não conta). Com um portador, só ele fere e só ele é ferido: todos contra ele. Sem portador, cada um por si.',
  },
  lms: {
    icon: 'eye',
    title: 'Último homem a sair do escritório',
    text: 'Cada um por si, uma vida por rodada. O último vivo vence a rodada; se o tempo acabar com mais de um vivo, empata. Quem cai assiste até a próxima.',
  },
  gincana: {
    icon: 'users',
    title: 'Gincana da Calindra',
    text: 'Times, uma vida por rodada. Vence a rodada o time que eliminar o outro, ou que tiver mais vivos quando o tempo acabar. Quem cai assiste até a próxima.',
  },
  zumbi: {
    icon: 'bug',
    title: 'Processo zumbi',
    text: 'Task Manager Force: sobreviva até o terminal abrir e segure a tecla de usar nele para reiniciar o sistema. Tsunami de zumbis: ataque com o martelo e infecte todos antes disso.',
  },
};

/** The match a brief belongs to: null outside a live match, so the next live match, even of the same mode, is explained again. */
export function briefKey(match: Pick<MatchInfo, 'phase' | 'mode' | 'map'>): string | null {
  return match.phase === 'live' ? `${match.mode}:${match.map}` : null;
}
