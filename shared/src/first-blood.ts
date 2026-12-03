/**
 * First blood: the first real kill of a round. The server keeps one flag per round, reset where a round
 * starts (a live match, each elimination round, each debug defusion and lunch round), and marks the kill.
 * A suicide or a fall is not a kill by anyone, so it never claims the flag.
 */
export function isFirstBlood(unclaimed: boolean, live: boolean, killer: number, victim: number): boolean {
  return unclaimed && live && killer !== victim;
}
