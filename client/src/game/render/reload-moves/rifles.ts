import type { MovesTrack } from '../reload-track.ts';

/** rifles tracks, keyed by reload style. Add a track here: `reload-style.ts` already reads this table by style id. */
export const RIFLE_MOVES: Readonly<Record<string, MovesTrack>> = {};
