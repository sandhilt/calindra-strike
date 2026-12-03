import { ELIMINATION_JOIN_MS, ELIMINATION_LATE_JOIN_MS, ELIMINATION_ROUND_MS } from './constants.ts';

export type EliminationRound = { number: number } & (
  | { kind: 'waiting'; startsAt?: number }
  | { kind: 'playing'; endsAt: number }
  | { kind: 'pause'; nextAt: number; winner: number | null }
);

export type EliminationSnapshot = EliminationRound & {
  alive: number;
  teamsAlive: [number, number] | null;
};

// wait on: a join countdown before the round, then late entry for 20 s into it.
// wait off: no countdown, the round starts at two ready players, and entry stays open
// for the old 30 s countdown length, measured from the round's start.
export function eliminationEntryWindowMs(wait: boolean): number {
  return wait ? ELIMINATION_LATE_JOIN_MS : ELIMINATION_JOIN_MS;
}

export function eliminationWaitingRound(number: number, now: number, wait: boolean): EliminationRound {
  return wait
    ? { kind: 'waiting', number, startsAt: now + ELIMINATION_JOIN_MS }
    : { kind: 'waiting', number };
}

export function canStartEliminationRound(round: EliminationRound, readyCount: number, now: number): boolean {
  if (readyCount < 2 || round.kind === 'playing') return false;
  if (round.kind === 'pause') return now >= round.nextAt;
  return round.startsAt === undefined || now >= round.startsAt;
}

// Late arrivals can enter only before the round's entry deadline.
export function lateJoinOpen(startedAt: number, now: number, wait: boolean): boolean {
  return now - startedAt < eliminationEntryWindowMs(wait);
}

// A round cannot outlast the match, so the final round ends with the total clock.
export function eliminationRoundEnd(now: number, matchEndsAt: number): number {
  return Math.min(now + ELIMINATION_ROUND_MS, matchEndsAt);
}

/** Group by player in LMS and by team in Gincana. */
function countSurvivors(aliveGroups: readonly number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const group of aliveGroups) counts.set(group, (counts.get(group) ?? 0) + 1);
  return counts;
}

export function eliminationOutcome(aliveGroups: readonly number[]): number | null | undefined {
  const counts = countSurvivors(aliveGroups);
  if (counts.size > 1) return undefined;
  return counts.keys().next().value ?? null;
}

export function eliminationTimeoutOutcome(aliveGroups: readonly number[]): number | null {
  let winner: number | null = null;
  let most = 0;
  for (const [group, count] of countSurvivors(aliveGroups)) {
    if (count === most) winner = null;
    if (count > most) {
      winner = group;
      most = count;
    }
  }
  return winner;
}
