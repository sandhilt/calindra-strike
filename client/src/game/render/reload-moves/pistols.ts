import type { MovesTrack } from '../reload-track.ts';

/** pistols tracks, keyed by reload style. Add a track here: `reload-style.ts` already reads this table by style id. */
export const PISTOL_MOVES: Readonly<Record<string, MovesTrack>> = {};
