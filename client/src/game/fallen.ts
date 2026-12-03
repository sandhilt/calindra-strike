import { isEliminationMode, type EliminationRound, type GameMode, type MatchPhase } from '@calindra-strike/shared';

/**
 * Whether a player's list row reads as eliminated. Only LMS and Gincana fade anyone, and only while a round plays
 * or its pause shows the result: a player who is not alive then is out, the pause included (survivors stay alive
 * through it). Before the first round, between matches and in every other mode, nobody fades. Bots follow the same rule.
 * Pure, so it runs under node:test; the HUD reads it through ClientGame.ranked().
 */
export function isFallen(mode: GameMode, phase: MatchPhase, round: EliminationRound | undefined, alive: boolean): boolean {
  if (alive || !isEliminationMode(mode) || phase !== 'live') return false;
  return round?.kind === 'playing' || round?.kind === 'pause';
}
