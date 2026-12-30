import { WEAPONS, type RewardEvent } from '@calindra-strike/shared';
import { itemName } from './reward-prompts.ts';

export interface RewardNotice {
  readonly text: string;
  readonly tone: 'info' | 'good' | 'warn' | 'bad';
}

/** Portuguese notice for a reward event, or null when it belongs to another player. */
export function rewardNotice(event: RewardEvent, viewer: number): RewardNotice | null {
  switch (event.kind) {
    case 'armed':
      return event.target === viewer ? notice(`Arma: ${WEAPONS[event.weapon].name}`, 'good') : null;
    case 'cache': {
      if (event.target !== viewer) return null;
      switch (event.reward) {
        case 'ammo': return notice('Munição perfurante: dano dobrado', 'good');
        case 'serum': return notice('Soro experimental: imune à infecção', 'good');
        case 'kit': return notice('Equipado: fuzil e colete, metade do dano', 'good');
      }
    }
    case 'boon': {
      if (event.phase === 'appeared') return notice('Algo apareceu em um canto da base.', 'info');
      if (event.phase === 'expired') return notice('O achado desapareceu.', 'info');
      if (event.phase !== 'found') return null;
      if (event.target !== viewer) return null;
      switch (event.reward) {
        case 'ammo': return notice('Munição perfurante: dano dobrado', 'good');
        case 'serum': return notice('Soro experimental: imune à infecção', 'good');
        case 'spring': return notice('Nascente limpa: vida cheia e radiação lavada', 'good');
        case 'crystal': return notice('Cristal azul: você corre mais', 'good');
        case 'dog': return notice('O cachorro que come branch virou seu amigo', 'good');
      }
    }
    case 'dog-left':
      return event.target === viewer ? notice('O cachorro farejou outra branch e foi embora', 'warn') : null;
    case 'reactor':
      return event.phase === 'hot'
        ? notice('O reator está esquentando e o ser acordou! Pegue boro e reagente.', 'warn')
        : notice('O reator passou do limite! Blackout e vazamento radioativo.', 'bad');
    case 'reactor-item':
      return event.target === viewer ? notice(`Você pegou: ${itemName(event.item)}`, 'good') : null;
    case 'reactor-game':
      if (event.target !== viewer) return null;
      switch (event.phase) {
        case 'started': return notice(event.station === 'tank' ? 'Injete no ritmo do ser' : 'Desça as barras de controle', 'info');
        case 'hit': return notice('Acertou o ritmo do reator.', 'good');
        case 'miss': return notice('O ponteiro passou do verde. O reator esquentou.', 'warn');
        case 'sample': return notice('O ser se acalmou. Leve a amostra e o boro ao reator.', 'good');
        case 'stable': return notice('Reator estável! Torretas sem superaquecer por 120 s e você imune por 60 s.', 'good');
      }
    default:
      return assertNever(event);
  }
}

function notice(text: string, tone: RewardNotice['tone']): RewardNotice {
  return { text, tone };
}

function assertNever(value: never): never {
  throw new Error(`Unhandled reward event: ${JSON.stringify(value)}`);
}
