import type { QualityProfile } from '../game/render/quality.ts';
import { lookDirection } from './scenario-walk.ts';

/**
 * The explorer's aura row: no aura, the Carrapeta holder's gold, or Batata Quente's red layer on top of it.
 * The explorer has no real holder (the local player has no avatar in the match), so the aura puts a stand-in holder in view.
 */
export type AuraMode = 'none' | 'gold' | 'frenzy';

export const AURA_CHOICES: readonly { v: AuraMode; label: string }[] = [
  { v: 'none', label: 'nenhuma' },
  { v: 'gold', label: 'dourada' },
  { v: 'frenzy', label: 'Batata Quente' },
];

/** How far in front of the view the stand-in holder stands, in units (tuning value, about two player heights). */
export const STAND_IN_DISTANCE_UNITS = 160;

/** Whether a stand-in holder is in view, and whether it wears the Batata Quente red layer. */
export interface AuraLook {
  readonly wearing: boolean;
  readonly frenzy: boolean;
}

export function auraLook(mode: AuraMode): AuraLook {
  return { wearing: mode !== 'none', frenzy: mode === 'frenzy' };
}

/** The screen-edge glow the first-person view shows: off, gold, or gold with the red edge. */
export type EdgeLook = 'off' | 'gold' | 'frenzy';

/** The edge glow follows the aura, and only a tier with carrapetaAura draws it, as the match does. */
export function edgeLook(mode: AuraMode, tier: Pick<QualityProfile, 'carrapetaAura'>): EdgeLook {
  if (mode === 'none' || !tier.carrapetaAura) return 'off';
  return mode === 'frenzy' ? 'frenzy' : 'gold';
}

export interface StandSpot {
  readonly x: number;
  readonly z: number;
  /** Turned to face the view: an avatar faces its yaw, as a remote player does. */
  readonly yaw: number;
}

/** Where the stand-in holder stands: ahead of the view along its look, on the ground, facing back at the view. */
export function standInSpot(view: { readonly x: number; readonly z: number; readonly yaw: number }, distance = STAND_IN_DISTANCE_UNITS): StandSpot {
  const ahead = lookDirection(view.yaw, 0);
  return { x: view.x + ahead.x * distance, z: view.z + ahead.z * distance, yaw: view.yaw + Math.PI };
}
