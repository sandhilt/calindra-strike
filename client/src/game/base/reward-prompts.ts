import { WEAPONS, isGamePress, rewardChoice, type BaseRewards, type RewardChoice, type RewardState, type RewardUser } from '@calindra-strike/shared';
import type { UseLine } from './escape-prompts.ts';

export interface RewardUseLine extends UseLine {
  readonly line: string;
  readonly choice: RewardChoice;
}

/** The reward prompt for the viewer's press, with the choice behind it. A game's press is marked `first`, as Game.useBase applies it first. */
export function rewardPrompt(
  places: BaseRewards, state: RewardState, user: RewardUser, key: string,
): RewardUseLine | null {
  const choice = rewardChoice(places, state, user);
  if (!choice) return null;
  const { answer } = choice;
  let line: string;
  switch (answer.kind) {
    case 'press': line = `${key} para o ponteiro no verde`; break;
    case 'sandbox-start': line = `${key} inicia o Escalonador`; break;
    case 'sandbox-press': line = `${key} põe o processo para dormir`; break;
    case 'arm': line = `${key} pega: ${WEAPONS[answer.weapon].name}`; break;
    case 'cache': line = cachePrompt(answer.reward, key); break;
    case 'boon': line = boonPrompt(answer.reward, key); break;
    case 'take': line = `${key} pega: ${itemName(answer.item)}`; break;
    case 'start': line = answer.station === 'tank' ? `${key} injeta o reagente no tanque` : `${key} encaixa as barras no reator`;
  }
  return { distance: choice.distance, line, choice, first: isGamePress(answer) };
}

export function itemName(item: 'boron' | 'reagent' | 'sample'): string {
  switch (item) {
    case 'boron': return 'barras de boro';
    case 'reagent': return 'reagente azul';
    case 'sample': return 'amostra do ser';
  }
}

function cachePrompt(reward: 'ammo' | 'serum' | 'kit', key: string): string {
  switch (reward) {
    case 'ammo': return `${key} pega munição`;
    case 'serum': return `${key} pega o soro experimental`;
    case 'kit': return `${key} pega fuzil e colete`;
  }
}

function boonPrompt(reward: 'ammo' | 'serum' | 'spring' | 'crystal' | 'dog', key: string): string {
  switch (reward) {
    case 'ammo': return `${key} pega munição perfurante`;
    case 'serum': return `${key} pega o soro experimental`;
    case 'spring': return `${key} encontra a nascente limpa`;
    case 'crystal': return `${key} pega o cristal azul`;
    case 'dog': return `${key} chama o cachorro`;
  }
}
