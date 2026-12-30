import { WEAPONS, rewardChoice, type BaseRewards, type RewardChoice, type RewardState, type RewardUser } from '@calindra-strike/shared';

export interface RewardUseLine {
  readonly distance: number;
  readonly line: string;
  readonly choice: RewardChoice;
}

/** The reward prompt that wins USE. An active needle game takes priority as it does in Game.useBase. */
export function rewardPrompt(
  places: BaseRewards, state: RewardState, user: RewardUser, key: string,
): RewardUseLine | null {
  const choice = rewardChoice(places, state, user);
  if (!choice) return null;
  const { answer } = choice;
  if (answer.kind === 'press') return { distance: choice.distance, line: `${key} para o ponteiro no verde`, choice };
  let line: string;
  switch (answer.kind) {
    case 'arm': line = `${key} pega: ${WEAPONS[answer.weapon].name}`; break;
    case 'cache': line = cachePrompt(answer.reward, key); break;
    case 'boon': line = boonPrompt(answer.reward, key); break;
    case 'take': line = `${key} pega: ${itemName(answer.item)}`; break;
    case 'start': line = answer.station === 'tank' ? `${key} injeta o reagente no tanque` : `${key} encaixa as barras no reator`;
  }
  return { distance: choice.distance, line, choice };
}

/** Resolves the special needle priority before comparing ordinary reward prompts. */
export function pickRewardPrompt(base: RewardUseLine | null, reward: RewardUseLine | null): string | null {
  if (reward?.choice.answer.kind === 'press') return reward.line;
  return reward && (!base || reward.distance < base.distance) ? reward.line : base?.line ?? null;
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
