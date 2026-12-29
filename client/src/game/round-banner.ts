import { isEliminationMode, isTeamMode, type EliminationRound, type GameMode } from '@calindra-strike/shared';

/**
 * The round number that has just ended, when this snapshot is the first one that shows its pause; null otherwise.
 * The server repeats the pause until the next round, so a resent snapshot never announces the round twice.
 */
export function roundJustEnded(before: EliminationRound | undefined, after: EliminationRound | undefined): number | null {
  if (before?.kind !== 'playing' || after?.kind !== 'pause') return null;
  return after.number === before.number ? after.number : null;
}

/**
 * Whether the round that just ended also ends the match, so the podium follows and no banner shows. The round ends the
 * match by time when it was capped at the match end, or by score when its winner reaches the match's win limit.
 */
export function roundEndsMatch(roundEndsAt: number, matchEndsAt: number, winnerWins: number, winLimit: number): boolean {
  return roundEndsAt >= matchEndsAt || winnerWins >= winLimit;
}

export interface RoundMoment {
  mode: GameMode;
  /** The round that just ended. */
  number: number;
  /** The winner in the mode's own key space: a player id in LMS, a team index in Gincana; null for a draw. */
  winner: number | null;
  /** The viewer in the same key space: a player id in LMS, their team in Gincana (-1 for a spectator). */
  viewer: number;
  /** The winner's name and colour: the player's in LMS, the team's in Gincana. Unused on a draw. */
  winnerName: string;
  winnerColor: string;
  matchEnds: boolean;
}

export interface RoundBanner {
  /** The round that ended, e.g. "Rodada 3". */
  title: string;
  /** Who won it, from the viewer's side. */
  subtitle: string;
  /** A win for the viewer, a draw, or anyone else's win (which takes the winner's colour). */
  tone: 'gain' | 'draw' | 'other';
  /** The winner's colour for the subtitle, empty when the tone colours it. */
  color: string;
}

/**
 * The round-end banner's words. Returns null in other modes and when the round ends the match, since the podium
 * follows. It only describes the moment; the HUD decides when to show it.
 */
export function roundBanner(moment: RoundMoment): RoundBanner | null {
  if (!isEliminationMode(moment.mode) || moment.matchEnds) return null;
  const title = `Rodada ${moment.number}`;
  // Nobody won: the sides were tied in LMS and Gincana, and in processo zumbi the round had no zombie, so it counted for nobody.
  if (moment.winner === null) return { title, subtitle: moment.mode === 'zumbi' ? 'Rodada anulada' : 'Rodada empatada', tone: 'draw', color: '' };
  // A spectator (viewer -1) holds no side, so they only ever see the winner's name.
  const seated = moment.viewer >= 0;
  if (seated && moment.winner === moment.viewer) {
    return { title, subtitle: isTeamMode(moment.mode) ? 'Sua equipe venceu a rodada' : 'Você venceu a rodada', tone: 'gain', color: '' };
  }
  return { title, subtitle: `${moment.winnerName} venceu a rodada`, tone: 'other', color: moment.winnerColor };
}
