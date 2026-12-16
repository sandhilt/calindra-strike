import { actionBindingLabel, type Bindings } from './bindings.ts';

export interface JamNoticeInput {
  /** WEAPON_JAM is on in this match. Off, no gun can jam, so the notice never shows. */
  readonly weaponJam: boolean;
  /** The local player is alive and playing (not dead, not spectating). */
  readonly alive: boolean;
  /** Raps still needed to clear the gun in hand (`PlayerState.jam` of the held weapon); 0 when it works. */
  readonly raps: number;
}

/** What the player shouts when the gun in hand jams: shown centred and said by the announcer voice. */
export const JAM_TAUNT = 'quero dar um soco na sua cara!';

/**
 * The line above the ammo while the gun in hand is jammed: how many raps clear it, and the bound fire key to rap with.
 * Null when there is nothing to say. The key follows the binding, so a rebind shows here too.
 */
export function jamNotice(bindings: Bindings, input: JamNoticeInput): string | null {
  if (!input.weaponJam || !input.alive || input.raps <= 0) return null;
  return `arma enguiçada · bata nela (${actionBindingLabel(bindings, 'fire')}) x${input.raps}`;
}
