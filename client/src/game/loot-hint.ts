import { inLootReach, lootDistance, lootRule, weaponDef, type GameMode, type LootSpot, type WeaponId } from '@calindra-strike/shared';
import { actionBindingLabel, type Bindings } from './bindings.ts';

export interface LootHintInput {
  readonly mode: GameMode;
  /** The match is in its live phase (bags exist only while a round plays, or in a live economy match). */
  readonly live: boolean;
  /** The match runs the ZupoCoin economy (`MatchInfo.economy` is set): its modes leave bags too. */
  readonly economy: boolean;
  /** The local player is alive and not spectating: the dead and spectators cannot take. */
  readonly alive: boolean;
  /** Gliding down from the spawn: the server refuses takes until the player lands. */
  readonly dropping: boolean;
  /** In a lift cab or shaft: the server refuses takes there, so the hint must not promise one. */
  readonly inCab: boolean;
  readonly me: { readonly x: number; readonly y: number; readonly z: number; readonly primary: WeaponId };
  readonly bags: readonly LootSpot[];
}

/** The nearest bag the player can reach from where they stand, or null. */
export function nearestLootInReach(me: LootHintInput['me'], bags: readonly LootSpot[]): LootSpot | null {
  let best: LootSpot | null = null;
  for (const bag of bags) {
    if (!inLootReach(me, bag)) continue;
    if (best === null || lootDistance(me, bag) < lootDistance(me, best)) best = bag;
  }
  return best;
}

/**
 * The line above the ammo telling the player what USE does with the nearest bag in reach: the rounds when the bag's gun
 * is the primary they hold, a swap otherwise. Null when there is nothing to take. The key is the bound USE key, so a
 * rebind shows here too. The client cannot see a bag's rounds, so a same-gun bag with nothing left for the player still
 * shows the rounds line; the server then takes nothing.
 */
export function lootHint(bindings: Bindings, input: LootHintInput): string | null {
  if (lootRule({ mode: input.mode, live: input.live, roundPlaying: true, economyOn: input.economy }) === 'off' || !input.alive || input.dropping || input.inCab) return null;
  const bag = nearestLootInReach(input.me, input.bags);
  if (bag === null) return null;
  const key = actionBindingLabel(bindings, 'use');
  return bag.w === input.me.primary ? `${key} · pegar munição` : `${key} · trocar por ${weaponDef(bag.w).name}`;
}
