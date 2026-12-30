import { escapeNeed, type BaseEscape, type EscapeChoice, type EscapeNeed, type EscapeState, type EscapeView } from '@calindra-strike/shared';
import { PART_NAME, SIDE_NAME } from './escape-texts.ts';

/**
 * The escape's lines: what a press at the nearest place does, the one line that names what the survivors still lack, and
 * the choice between that place and the base's. Words are Portuguese; a key is the viewer's own binding.
 */

export interface EscapeLineInput {
  /** The viewer's USE key, as the label shows it. */
  readonly key: string;
  /** The viewer's id as the rules name it (`ruleId` of the game id). */
  readonly viewer: string;
}

/** What a press at the place does, in words. */
export function escapeAnswerLine(choice: EscapeChoice, table: BaseEscape, state: EscapeState, input: EscapeLineInput): string {
  const { key } = input;
  const { ref } = choice;
  switch (choice.answer) {
    case 'toggle-console': {
      const side = table.consoles[ref.kind === 'console' ? ref.index : 0].side;
      return `${key} ${state.turrets.consoles[side].wanted ? 'desliga' : 'liga'} as torretas ${SIDE_NAME[side]}`;
    }
    case 'restart-turret': {
      const side = table.turrets[ref.kind === 'turret' ? ref.index : 0].side;
      return `${key} reinicia a torreta ${SIDE_NAME[side]}`;
    }
    case 'activate-code-red':
      return `${key} aciona o CÓDIGO VERMELHO`;
    case 'align-satellite':
      return state.satellite.aligningBy === input.viewer
        ? `${key} trava o eixo ${state.satellite.axis}/2`
        : `${key} inicia o alinhamento da antena`;
    case 'take-part':
      if (ref.kind !== 'part') return `${key} pega a peça`;
      return choice.swap
        ? `${key} troca: ${PART_NAME[choice.swap]} por ${PART_NAME[ref.part]}`
        : `${key} pega: ${PART_NAME[ref.part]} do helicóptero`;
    case 'fill-can':
      return `${key} enche um galão`;
    case 'take-can':
      return `${key} pega o galão`;
    case 'repair':
      return `${key} conserta o helicóptero`;
    case 'pour':
      return `${key} abastece`;
    case 'last-call':
      return `${key} embarca no helicóptero`;
    case 'call-civilian':
      return `${key} chama o civil`;
  }
}

/** One place's line with the distance the choice was made at. `first` marks a press that beats every nearer place. */
export interface UseLine {
  readonly distance: number;
  readonly line: string | null;
  readonly first?: boolean;
}

/**
 * The line of the press that wins, in the order `Game.useBase` applies on the server: a needle game's press first, then
 * the nearest of the base, the escape, a hazard and the rewards. Each source's distance is its nearest place, and a
 * place only wins when strictly nearer than the ones before it, so a tie goes to the one applied first.
 */
export function pickUseLine(
  base: UseLine | null, escape: UseLine | null, hazard: UseLine | null = null, reward: UseLine | null = null,
): string | null {
  if (reward?.first) return reward.line;
  let nearest: UseLine | null = null;
  for (const line of [base, escape, hazard, reward]) {
    if (line && (!nearest || line.distance < nearest.distance)) nearest = line;
  }
  return nearest?.line ?? null;
}

/** The words of what is missing, for the survivor's line. */
export function missingWords(need: EscapeNeed, survivor: boolean): string | null {
  if (!survivor) return null;
  switch (need.kind) {
    case 'reboot':
      return 'Falta: reiniciar o sistema no terminal';
    case 'call':
      return need.satelliteDown
        ? 'Falta: chamar o helicóptero com o código vermelho (o satélite está fora do ar)'
        : 'Falta: chamar o helicóptero com o código vermelho';
    case 'en-route':
      return 'Resgate a caminho';
    case 'satellite':
      return 'Falta: alinhar a antena do satélite';
    case 'repairing':
      return `Consertando o helicóptero: ${need.secondsLeft} s`;
    case 'part':
      return `Falta: peça ${PART_NAME[need.part]} do helicóptero`;
    case 'explode':
      return 'O helicóptero vai explodir: saia do heliporto';
    case 'burning':
      return 'Helicóptero em chamas: chame outro com o código vermelho';
    case 'fuel':
      return `Falta abastecer: tanque em ${need.percent}%`;
    case 'civilians':
      return need.left === 1 ? 'Falta 1 civil' : `Faltam ${need.left} civis`;
    case 'last-call':
      return `Decolagem em ${need.secondsLeft} s: fiquem no heliporto`;
    case 'board':
      return 'Tudo pronto: embarque no heliporto para decolar';
  }
}

/**
 * The one line for a survivor: the first thing still missing, in the order the round needs them. Null for zombies and the
 * rest, and once the helicopter has left. `tick` is the server's clock, for the countdowns.
 */
export function missingLine(view: EscapeView, input: { readonly survivor: boolean; readonly tick: number }): string | null {
  const need = escapeNeed(view, input.tick);
  return need ? missingWords(need, input.survivor) : null;
}
