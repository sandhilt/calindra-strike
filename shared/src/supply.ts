import {
  MAX_ARMOR, MAX_HEALTH, SUPPLY_BLACK_FRIDAY_ARMOR, SUPPLY_BLACK_FRIDAY_CHANCE, SUPPLY_BLACK_FRIDAY_HEALTH, SUPPLY_BLACK_FRIDAY_SLOT_MS, TICK_RATE,
} from './constants.ts';
import { cycleRoll } from './day-cycle.ts';
import { magCapacity, reserveCapacity, weaponDef, type WeaponId } from './weapons.ts';
import type { PlayerState } from './sim.ts';

/**
 * Supply stands: a fixed place on a map where a player who needs it restocks, then the stand refills on its own.
 * Shopping Valhalla puts one on each Mirante (the top floor), a reason to climb and a place worth guarding.
 */
export interface SupplyPoint {
  x: number;
  y: number;
  z: number;
}

/** Which gift box a stand holds now: the usual one, or the black and gold Black Friday box. */
export type SupplyKind = 'standard' | 'blackFriday';

/** The health and armour each kind raises a player to. A stand never lowers either: a player above the line keeps it. */
export const SUPPLY_KINDS: Readonly<Record<SupplyKind, { readonly health: number; readonly armor: number }>> = {
  standard: { health: MAX_HEALTH, armor: MAX_ARMOR },
  blackFriday: { health: SUPPLY_BLACK_FRIDAY_HEALTH, armor: SUPPLY_BLACK_FRIDAY_ARMOR },
};

/**
 * The box a stand holds at this server time (ms on the match clock). Each stand rolls once per slot from its own seed,
 * so the boxes do not all turn black together. The first slot is always the usual box, so a fresh server starts calm.
 */
export function supplyKindAt(serverMs: number, standIndex: number): SupplyKind {
  const slot = Math.floor(serverMs / SUPPLY_BLACK_FRIDAY_SLOT_MS);
  if (slot <= 0) return 'standard';
  const seed = Math.imul(standIndex + 1, 0x9e3779b1);
  return cycleRoll(slot ^ seed) < SUPPLY_BLACK_FRIDAY_CHANCE ? 'blackFriday' : 'standard';
}

/** Time a stand stays empty after somebody restocks (tuning value). */
export const SUPPLY_COOLDOWN_SECONDS = 40;
export const SUPPLY_COOLDOWN_TICKS = SUPPLY_COOLDOWN_SECONDS * TICK_RATE;
/** Horizontal reach of a stand, from its centre: a little more than a bot that walks to it stops short by (units). */
export const SUPPLY_RADIUS_UNITS = 64;
/** A player this much above or below the stand's floor is on another floor and cannot take it (units). */
export const SUPPLY_FLOOR_TOLERANCE_UNITS = 40;

const stocked = (s: PlayerState): WeaponId[] => [s.primary, s.secondary];

/** True when a restock of this kind would give something: a player below its health or armour, or a gun short of ammunition. */
export function needsSupply(s: PlayerState, kind: SupplyKind = 'standard'): boolean {
  const give = SUPPLY_KINDS[kind];
  if (s.health < give.health || s.armor < give.armor) return true;
  return stocked(s).some((id) => {
    const def = weaponDef(id);
    return def.mag > 0 && (s.mag[id] < magCapacity(def, s.halvedAmmo) || s.reserve[id] < reserveCapacity(def, s.halvedAmmo));
  });
}

export function inSupplyReach(s: { x: number; y: number; z: number }, p: SupplyPoint): boolean {
  return Math.hypot(s.x - p.x, s.z - p.z) < SUPPLY_RADIUS_UNITS && Math.abs(s.y - p.y) <= SUPPLY_FLOOR_TOLERANCE_UNITS;
}

/** Raises health and armour to the kind's line (never lowers them), and fills the magazines and reserves of the primary and the pistol; a reload in progress ends, the magazine being full. */
export function resupply(s: PlayerState, kind: SupplyKind = 'standard'): void {
  const give = SUPPLY_KINDS[kind];
  s.reload = 0;
  s.health = Math.max(s.health, give.health);
  s.armor = Math.max(s.armor, give.armor);
  for (const id of stocked(s)) {
    const def = weaponDef(id);
    s.mag[id] = magCapacity(def, s.halvedAmmo);
    s.reserve[id] = reserveCapacity(def, s.halvedAmmo);
  }
}
