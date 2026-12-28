/**
 * The explorer's fire row: a stand-in on fire at a moment of a burn (running, crouched, lying, a corpse, leaving the lava),
 * and the first-person edge when the player is the one burning. The stand-in is the same `Avatar` as the aura row's, and
 * the fire is the match's own `BurnView`, so the moments are stills of what a match draws. Pure: no three import.
 */
import { STANCE, type Stance } from '@calindra-strike/shared';
import { BURN_CORPSE_STATURE, burnLean, burnStature, type BurnLean } from '../game/render/burning-look.ts';

export const BURN_MOMENTS = ['none', 'catch', 'run', 'crouch', 'prone', 'corpse', 'leave', 'self'] as const;
export type BurnMoment = (typeof BURN_MOMENTS)[number];

export const BURN_CHOICES: readonly { v: BurnMoment; label: string }[] = [
  { v: 'none', label: 'nenhum' },
  { v: 'catch', label: 'pegando fogo' },
  { v: 'run', label: 'correndo' },
  { v: 'crouch', label: 'agachado' },
  { v: 'prone', label: 'deitado' },
  { v: 'corpse', label: 'cadáver' },
  { v: 'leave', label: 'saindo' },
  { v: 'self', label: 'eu, em chamas' },
];

/** The fire at a moment: its level (0 to 1), the stance it stands in, its tilt, and the first-person edge's level. */
export interface BurnScene {
  readonly level: number;
  readonly stature: number;
  readonly stance: Stance;
  readonly tilt: BurnLean;
  readonly screen: number;
}

/** A body running to the right, so its flames stream back (tuning value, units per second). */
const RUN_SPEED_UNITS = 300;
const STILL: BurnLean = { x: 0, z: 0 };

/** How far in front of the view the burning stand-in stands, in units (tuning value, close enough to read the fire). */
export const BURN_STAND_IN_DISTANCE_UNITS = 90;

/** The stand-in at a moment. Between the moments the fire is at its full height, as the match holds it. */
export function burnScene(moment: BurnMoment): BurnScene {
  switch (moment) {
    case 'none':
      return { level: 0, stature: 1, stance: STANCE.STAND, tilt: STILL, screen: 0 };
    case 'catch':
      return { level: 0.7, stature: burnStature(STANCE.STAND, false), stance: STANCE.STAND, tilt: STILL, screen: 0 };
    case 'run':
      return { level: 1, stature: 1, stance: STANCE.STAND, tilt: burnLean(RUN_SPEED_UNITS, 0, 0), screen: 0 };
    case 'crouch':
      return { level: 1, stature: burnStature(STANCE.CROUCH, false), stance: STANCE.CROUCH, tilt: STILL, screen: 0 };
    case 'prone':
      return { level: 1, stature: burnStature(STANCE.PRONE, false), stance: STANCE.PRONE, tilt: STILL, screen: 0 };
    case 'corpse':
      return { level: 1, stature: BURN_CORPSE_STATURE, stance: STANCE.PRONE, tilt: STILL, screen: 0 };
    case 'leave':
      return { level: 0.5, stature: 1, stance: STANCE.STAND, tilt: STILL, screen: 0.5 };
    case 'self':
      return { level: 1, stature: 1, stance: STANCE.STAND, tilt: STILL, screen: 1 };
  }
}

/** The `fogo` URL value, or null when it is absent or unknown. */
export function parseBurn(tag: string | null): BurnMoment | null {
  return BURN_MOMENTS.find((moment) => moment === tag) ?? null;
}
