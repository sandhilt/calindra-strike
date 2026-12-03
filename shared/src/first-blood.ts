/**
 * First blood: the first real kill of a round. The server keeps one flag per round, reset where a round
 * starts (a live match, each elimination round, each debug defusion and lunch round), and marks the kill.
 * A suicide or a fall is not a kill by anyone, and a teamkill is not a kill of an enemy, so neither claims the
 * flag: the first real enemy kill of the round is the one announced.
 */
export function isFirstBlood(unclaimed: boolean, live: boolean, killer: number, victim: number, teamkill: boolean): boolean {
  return unclaimed && live && killer !== victim && !teamkill;
}
