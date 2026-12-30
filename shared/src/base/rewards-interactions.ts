import type { BaseRewards } from '../maps/base/rewards.ts';
import type { Vec3 } from '../math.ts';
import { BOON_REACH_UNITS, type BoonFind, type BoonKind } from './boons.ts';
import { CACHE_REACH_UNITS, LOCKER_REACH_UNITS, type CacheKind } from './gear.ts';
import { USE_HEIGHT_UNITS } from './interactions.ts';
import {
  carries, REACTOR_ITEMS, REACTOR_ITEM_REACH_UNITS, REACTOR_REACH_UNITS,
  type ReactorItem, type ReactorStation, type ReactorView,
} from './reactor.ts';
import { SANDBOX_LEAVE_UNITS, SANDBOX_REACH_UNITS, type SandboxState } from './sandbox.ts';
import type { WeaponId } from '../weapons.ts';

export interface RewardUser extends Vec3 {
  readonly id: number;
  readonly alive: boolean;
  readonly zombie: boolean;
  /** Walking phase, including jumps. False once the player goes down or leaves play. */
  readonly onFoot: boolean;
  /** Coughing or falling from infection. */
  readonly ill: boolean;
}

export interface RewardWorld {
  /** The first zombie is up. */
  readonly active: boolean;
  readonly lockers: readonly number[];
  readonly caches: readonly number[];
  readonly boon: BoonFind | null;
  readonly reactor: ReactorView;
  readonly sandbox: SandboxState;
  /** The sample and boron carriers are both beside the core. */
  readonly coreReady: boolean;
}

export type RewardRef =
  | { readonly kind: 'locker' | 'cache' | 'nook'; readonly index: number }
  | { readonly kind: 'item'; readonly item: ReactorItem }
  | { readonly kind: 'station'; readonly station: ReactorStation }
  | { readonly kind: 'sandbox' };

export type RewardAnswer =
  | { readonly kind: 'arm'; readonly index: number; readonly weapon: WeaponId }
  | { readonly kind: 'cache'; readonly index: number; readonly reward: CacheKind }
  | { readonly kind: 'boon'; readonly reward: BoonKind }
  | { readonly kind: 'take'; readonly item: ReactorItem }
  | { readonly kind: 'start' | 'press'; readonly station: ReactorStation }
  | { readonly kind: 'sandbox-start' | 'sandbox-press' };

export interface RewardChoice {
  readonly ref: RewardRef;
  readonly answer: RewardAnswer;
  readonly distance: number;
}

export const canUseRewards = (user: RewardUser): boolean => user.alive && !user.zombie && user.onFoot;

/** Whether the press belongs to a game this player is in: nothing nearer takes it. */
export const isGamePress = (answer: RewardAnswer): boolean => answer.kind === 'press' || answer.kind === 'sandbox-press';

/** The press of whoever plays the Escalonador, from anywhere they may still play from. */
function sandboxPress(places: BaseRewards, world: RewardWorld, user: RewardUser): RewardChoice | null {
  const { sandbox } = world;
  if (!world.active || sandbox.kind !== 'game' || sandbox.player !== user.id || user.ill) return null;
  const desk = places.sandbox.console;
  const distance = Math.hypot(user.x - desk.x, user.z - desk.z);
  if (Math.abs(user.y - desk.y) >= USE_HEIGHT_UNITS || distance >= SANDBOX_LEAVE_UNITS) return null;
  return { ref: { kind: 'sandbox' }, answer: { kind: 'sandbox-press' }, distance };
}

/** Resolves a fresh USE press. The earlier place wins ties within rewards and a rival action wins ties between systems. */
export function rewardChoice(places: BaseRewards, world: RewardWorld, user: RewardUser, rival = Infinity): RewardChoice | null {
  if (!canUseRewards(user)) return null;
  const playing = sandboxPress(places, world, user);
  if (playing) return playing;
  let nearest = rival;
  let choice: RewardChoice | null = null;
  function offer(at: Vec3, reach: number, ref: RewardRef, answer: RewardAnswer): void {
    if (Math.abs(user.y - at.y) >= USE_HEIGHT_UNITS) return;
    const distance = Math.hypot(user.x - at.x, user.z - at.z);
    if (distance >= reach || distance >= nearest) return;
    nearest = distance;
    choice = { ref, answer, distance };
  }
  for (const [index, locker] of places.lockers.entries()) {
    if (world.lockers[index] !== 0 || (!world.active && !locker.barracks)) continue;
    offer(locker.at, LOCKER_REACH_UNITS, { kind: 'locker', index }, { kind: 'arm', index, weapon: locker.weapon });
  }
  for (const [index, cache] of places.caches.entries()) {
    if (world.caches[index] !== 0 || (!world.active && cache.kind !== 'kit')) continue;
    offer(cache.at, CACHE_REACH_UNITS, { kind: 'cache', index }, { kind: 'cache', index, reward: cache.kind });
  }
  if (!world.active) return choice;
  const { boon, reactor } = world;
  if (boon) offer(places.nooks[boon.nook], BOON_REACH_UNITS,
    { kind: 'nook', index: boon.nook }, { kind: 'boon', reward: boon.kind });
  if (world.sandbox.kind === 'asleep' && !user.ill) {
    offer(places.sandbox.console, SANDBOX_REACH_UNITS, { kind: 'sandbox' }, { kind: 'sandbox-start' });
  }
  if (reactor.kind !== 'hot') return choice;
  for (const item of REACTOR_ITEMS) {
    const holding = reactor.items[item];
    if (holding?.kind === 'floor') offer(holding.at, REACTOR_ITEM_REACH_UNITS, { kind: 'item', item }, { kind: 'take', item });
  }
  const { game, items } = reactor;
  if (game) {
    if (game.player === user.id) {
      const { station } = game;
      offer(places[station], REACTOR_REACH_UNITS, { kind: 'station', station }, { kind: 'press', station });
    }
  } else if (!items.sample && carries(items.reagent, user.id)) {
    offer(places.tank, REACTOR_REACH_UNITS, { kind: 'station', station: 'tank' }, { kind: 'start', station: 'tank' });
  } else if (world.coreReady) {
    offer(places.core, REACTOR_REACH_UNITS, { kind: 'station', station: 'core' }, { kind: 'start', station: 'core' });
  }
  return choice;
}
