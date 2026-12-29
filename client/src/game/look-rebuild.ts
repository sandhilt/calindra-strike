import { isTeamMode, type GameMode } from '@calindra-strike/shared';

/** What a remote avatar's look depends on: the mode and the realms (the team shirt), and the map (the Christmas kit). */
export interface LookScope {
  readonly mode: GameMode;
  readonly festive: boolean;
  /** The `REALMS` id of each side, absent on an older server. */
  readonly realms?: readonly number[];
}

/** Whether a match change gives the sides other colours: a new mode, or a new pair of realms in a team mode. */
export function sidesRepainted(before: Omit<LookScope, 'festive'>, after: Omit<LookScope, 'festive'>): boolean {
  if (before.mode !== after.mode) return true;
  return isTeamMode(after.mode) && (before.realms?.[0] !== after.realms?.[0] || before.realms?.[1] !== after.realms?.[1]);
}

/** Whether a match change makes the remote avatars stale, so they are dropped and rebuilt with the new look. */
export function avatarsNeedRebuild(before: LookScope, after: LookScope): boolean {
  return sidesRepainted(before, after) || before.festive !== after.festive;
}
