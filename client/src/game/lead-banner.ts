import { isTeamMode, type GameMode } from '@calindra-strike/shared';

/** The deathmatch modes get the big lead banner; every other mode keeps the small centred line. */
export function hasLeadBanner(mode: GameMode): boolean {
  return mode === 'ffa' || mode === 'tdm';
}

export interface LeadMoment {
  mode: GameMode;
  what: 'takes' | 'continues';
  /** The leader in the mode's own key space: a team index in team modes, a player id otherwise. */
  leader: number;
  /** The leader's score when the server announced it, in the same event. */
  score: number;
  /** The leader before this announcement, in the same key space, or null. */
  previous: number | null;
  /** The viewer in the same key space: their team in team modes, their player id otherwise (-1 for none). */
  viewer: number;
  leaderName: string;
  leaderColor: string;
  unit: string;
}

export interface LeadBanner {
  /** The name the banner leads with. */
  big: string;
  /** What happened, in plain Portuguese. */
  verb: string;
  /** What it means for the viewer's side, empty when there is nothing to add. */
  detail: string;
  /** The score line under the headline. */
  score: string;
  /** Picks the banner's colour treatment: a gain, a keep or a loss for the viewer. */
  tone: 'gain' | 'keep' | 'loss' | 'other';
  /** The leader's colour for the headline, or empty when the banner speaks for the viewer and takes the tone colour. */
  color: string;
}

/**
 * The lead banner's words for one lead announcement. Returns null outside deathmatch, which keeps the old line.
 * It only describes the moment: whether to show it and when stays with the server's cooldown.
 */
export function leadBanner(moment: LeadMoment): LeadBanner | null {
  if (!hasLeadBanner(moment.mode)) return null;
  const team = isTeamMode(moment.mode);
  const score = `${moment.score} ${moment.unit}`;
  // A spectator (viewer -1) holds no side, so only the leader's name is ever shown to them.
  const seated = moment.viewer >= 0;
  const mine = seated && moment.leader === moment.viewer;
  const lost = seated && moment.previous === moment.viewer && !mine;
  const you = team ? 'SEU TIME' : 'VOCÊ';
  if (lost) {
    return { big: you, verb: 'perdeu a liderança', detail: `para ${moment.leaderName}`, score, tone: 'loss', color: '' };
  }
  if (mine) {
    return moment.what === 'takes'
      ? { big: you, verb: 'assumiu a liderança', detail: '', score, tone: 'gain', color: '' }
      : { big: you, verb: 'segura a liderança', detail: '', score, tone: 'keep', color: '' };
  }
  return {
    big: moment.leaderName,
    verb: moment.what === 'takes' ? 'assumiu a liderança' : 'segue na liderança',
    detail: '',
    score,
    tone: 'other',
    color: moment.leaderColor,
  };
}
