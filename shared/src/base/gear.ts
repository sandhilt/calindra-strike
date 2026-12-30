import { TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';
import type { WeaponId } from '../weapons.ts';

export const LOCKER_REACH_UNITS = 74;
export const CACHE_REACH_UNITS = 72;
/** Tuning: restock a locker instead of swapping the previous gun into it. */
export const LOCKER_RESTOCK_TICKS = 20 * TICK_RATE;

export type CacheKind = 'ammo' | 'serum' | 'kit';

export const CACHE_RESTOCK_TICKS: Readonly<Record<CacheKind, number>> = {
  ammo: 150 * TICK_RATE,
  serum: 150 * TICK_RATE,
  kit: 4 * TICK_RATE,
};

export interface GunLocker {
  readonly at: Vec3;
  readonly weapon: WeaponId;
  readonly barracks?: true;
}

export interface RewardCache {
  readonly at: Vec3;
  readonly kind: CacheKind;
}

/** One remaining cooldown per place. A zero means any survivor may use it. */
export function stepGear(clocks: readonly number[]): readonly number[] {
  return clocks.some((left) => left > 0) ? clocks.map((left) => Math.max(0, left - 1)) : clocks;
}

export function takeGear(clocks: readonly number[], index: number, restock: number): readonly number[] {
  if (clocks[index] !== 0) return clocks;
  return clocks.with(index, restock);
}
