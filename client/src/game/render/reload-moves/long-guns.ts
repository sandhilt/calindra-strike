import type { MovesTrack } from '../reload-track.ts';

/** long-guns tracks, keyed by reload style. Add a track here: `reload-style.ts` already reads this table by style id. */
export const LONG_GUN_MOVES: Readonly<Record<string, MovesTrack>> = {};
