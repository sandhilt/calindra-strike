import type { GameMode } from '@calindra-strike/shared';

/** What a remote avatar's look depends on: the mode (the team shirt) and the map (the Christmas kit). */
export interface LookScope {
  readonly mode: GameMode;
  readonly festive: boolean;
}

/** Whether a match change makes the remote avatars stale, so they are dropped and rebuilt with the new look. */
export function avatarsNeedRebuild(before: LookScope, after: LookScope): boolean {
  return before.mode !== after.mode || before.festive !== after.festive;
}
