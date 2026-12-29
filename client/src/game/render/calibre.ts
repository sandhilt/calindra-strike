/**
 * The size of a loose round against the gun that fires it. Pure, so the models and `client/test/reload-sight.test.ts` agree on one rule
 * for every shell, rifle cartridge and clip: a round is as thick as its gun's bore, never a prop scaled up to be seen.
 */

/** A drawn round's radius as a share of the bore's radius: a little over, so it still reads at arm's length (tuning value). */
const ROUND_BORE_SHARE = 1.1;

/** Radius of a loose round for a gun whose barrel is `barrelWidthUnits` across. */
export function roundRadius(barrelWidthUnits: number): number {
  return (barrelWidthUnits / 2) * ROUND_BORE_SHARE;
}

/** Length of a shotgun shell and of a rifle cartridge's case, in radii (tuning values, after real rounds). */
export const SHELL_LENGTH_RADII = 6;
export const RIFLE_CASE_LENGTH_RADII = 5.3;
