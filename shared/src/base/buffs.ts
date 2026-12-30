import { TICK_RATE } from '../constants.ts';

export const BUFF_KINDS = ['ammo', 'immune', 'vest', 'pace'] as const;
export type BuffKind = typeof BUFF_KINDS[number];
/** Remaining ticks for one player. */
export type Buffs = Readonly<Record<BuffKind, number>>;

export const NO_BUFFS: Buffs = { ammo: 0, immune: 0, vest: 0, pace: 0 };

export const BUFF_TICKS: Buffs = {
  ammo: 60 * TICK_RATE,
  immune: 90 * TICK_RATE,
  vest: 240 * TICK_RATE,
  pace: 60 * TICK_RATE,
};

export function grantBuff(buffs: Buffs, kind: BuffKind, ticks = BUFF_TICKS[kind]): Buffs {
  return { ...buffs, [kind]: Math.max(buffs[kind], ticks) };
}

export function stepBuffs({ ammo, immune, vest, pace }: Buffs): Buffs {
  return { ammo: Math.max(0, ammo - 1), immune: Math.max(0, immune - 1), vest: Math.max(0, vest - 1), pace: Math.max(0, pace - 1) };
}

export const hasBuffs = (buffs: Buffs): boolean => BUFF_KINDS.some((kind) => buffs[kind] > 0);
export const rewardDamageShare = (buffs: Buffs): number => buffs.ammo > 0 ? 2 : 1;
export const rewardTakenShare = (buffs: Buffs): number => buffs.vest > 0 ? 0.5 : 1;
export const rewardPaceShare = (buffs: Buffs): number => buffs.pace > 0 ? 1.3 : 1;
