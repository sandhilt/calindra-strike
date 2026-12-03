import { WEAPON, type WeaponId } from '@calindra-strike/shared';

/** The pistol the debug viewer draws in the other hand when it shows the shield (a viewer has no loadout). */
export const SHIELD_VIEWER_SIDEARM: WeaponId = WEAPON.PISTOL;

/** Height above the feet where a stopped round sparks on the holder (model units, about the chest). */
export const SHIELD_SPARK_HEIGHT_UNITS = 40;
/** How far in front of the holder's feet the shield face is, where the sparks start (model units). */
export const SHIELD_FACE_UNITS = 14;

/**
 * What a `block` event sounds like to this client. The holder hears a plain clang, since it is theirs. Everyone else, the shooter
 * included, hears it ring at the holder and sees sparks off the shield.
 */
export type BlockCue = 'own' | 'seen';

export function blockCue(viewer: number, holder: number): BlockCue {
  return viewer === holder ? 'own' : 'seen';
}

export interface ShieldSpark {
  readonly point: readonly [number, number, number];
  /** Unit vector from the shield face toward the shooter, horizontal. */
  readonly normal: readonly [number, number, number];
}

/** Where sparks fly off the shield facing the shooter, or null when the two stand on the same spot. */
export function shieldSpark(holder: { x: number; y: number; z: number }, shooter: { x: number; z: number }): ShieldSpark | null {
  const dx = shooter.x - holder.x;
  const dz = shooter.z - holder.z;
  const len = Math.hypot(dx, dz);
  if (len === 0) return null;
  const nx = dx / len;
  const nz = dz / len;
  return {
    point: [holder.x + nx * SHIELD_FACE_UNITS, holder.y + SHIELD_SPARK_HEIGHT_UNITS, holder.z + nz * SHIELD_FACE_UNITS],
    normal: [nx, 0, nz],
  };
}

/** The hand a remote avatar holds its gun in. The shield rides on the left arm, the gun on the right. */
export function avatarHand(weapon: WeaponId): 'left' | 'right' {
  return weapon === WEAPON.SHIELD ? 'left' : 'right';
}
