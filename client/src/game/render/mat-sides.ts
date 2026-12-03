import type { Mat } from '@calindra-strike/shared';

/**
 * Materials a player can walk into: a bush is a non-solid block, so the camera ends up inside it. Drawn from one side only,
 * the block would vanish from within and show the room through its leaves. Both sides draw the leaves around the eye.
 */
const WALK_IN: ReadonlySet<Mat> = new Set<Mat>(['plant']);

export function isWalkIn(mat: Mat): boolean {
  return WALK_IN.has(mat);
}
