import type { MatchInfo } from '@calindra-strike/shared';

export const FRIENDLY_FIRE_LABEL = 'fogo amigo';
export const FRIENDLY_FIRE_HINT = 'Seus tiros ferem o seu time';

export function friendlyFireMarker(match: Pick<MatchInfo, 'phase' | 'friendlyFire'>, spectator: boolean): boolean {
  return match.friendlyFire === true && !spectator && match.phase !== 'podium';
}
