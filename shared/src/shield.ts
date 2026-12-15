import { ZONE_LEGS } from './hit-zone.ts';
import { WEAPON, weaponDef, type ShieldDef, type WeaponId } from './weapons.ts';

function shieldRules(): ShieldDef {
  const rules = weaponDef(WEAPON.SHIELD).shield;
  if (rules === undefined) throw new Error('the shield row has no shield rules');
  return rules;
}

export const SHIELD_RULES: ShieldDef = shieldRules();

/**
 * The shield works from the primary slot, whatever gun is in hand (the holder fights with the pistol). A dead player
 * carries nothing.
 */
export function holdsShield(s: { primary: number; health: number }): boolean {
  return s.primary === WEAPON.SHIELD && s.health > 0;
}

type ShieldState = Parameters<typeof holdsShield>[0] & { shieldUp: boolean };
type ShieldCoverage = Pick<ShieldDef, 'arcHalfRad' | 'blocksLegs'>;

export function canRaiseShieldWith(weapon: WeaponId): boolean {
  return weapon === WEAPON.SHIELD || (weapon !== WEAPON.CORVOS && weaponDef(weapon).category === 'pistol');
}

export function shieldRaised(s: ShieldState): boolean {
  return holdsShield(s) && s.shieldUp;
}

const RAISED_COVERAGE: ShieldCoverage = {
  arcHalfRad: SHIELD_RULES.raisedArcHalfRad,
  blocksLegs: SHIELD_RULES.raisedBlocksLegs,
};

export function shieldCoverage(raised: boolean): ShieldCoverage {
  return raised ? RAISED_COVERAGE : SHIELD_RULES;
}

/** The move speed multiplier the shield costs its holder (1 without one). */
export function shieldSpeedMult(s: ShieldState): number {
  if (!holdsShield(s)) return 1;
  return shieldRaised(s) ? SHIELD_RULES.raisedSpeedMult : SHIELD_RULES.speedMult;
}

/**
 * Whether the shield stops a hit. `towardShooterX` and `towardShooterZ` point from the holder's feet to the shot's
 * origin. The shot is frontal when that horizontal direction lies within `arcHalfRad` of the holder's facing, which
 * is (-sin yaw, -cos yaw) as in `wishDir` (sim.ts). Stance and lean do not move the arc. A shot from straight above
 * has no horizontal direction, so it is not stopped.
 */
export function shieldBlocks(holderYaw: number, towardShooterX: number, towardShooterZ: number, zone: number, shield: ShieldCoverage): boolean {
  if (zone === ZONE_LEGS && !shield.blocksLegs) return false;
  const len = Math.hypot(towardShooterX, towardShooterZ);
  if (len === 0) return false;
  const facingX = -Math.sin(holderYaw);
  const facingZ = -Math.cos(holderYaw);
  return (facingX * towardShooterX + facingZ * towardShooterZ) / len >= Math.cos(shield.arcHalfRad);
}
