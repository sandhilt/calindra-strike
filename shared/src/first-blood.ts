/**
 * First blood: the first real kill of a round in the elimination modes (LMS and Gincana, where each round is
 * its own contest) and of the match in every other mode. The server keeps one flag, reset where a match starts
 * and at each elimination round, so a debug defusion or lunch round that turns never announces it again.
 * A suicide or a fall is not a kill by anyone, and a teamkill is not a kill of an enemy, so neither claims the
 * flag: the first real enemy kill of the round is the one announced.
 */
export function isFirstBlood(unclaimed: boolean, live: boolean, killer: number, victim: number, teamkill: boolean): boolean {
  return unclaimed && live && killer !== victim && !teamkill;
}
