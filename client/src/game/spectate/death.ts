import { RF_ALIVE, waitsOutRound, type MatchInfo, type EliminationSnapshot } from '@calindra-strike/shared';
import type { SpectatorAction } from './controls.ts';

interface DeathSpectatePlayer {
  id: number;
  team: number | undefined;
  flags: number;
}

export function deathSpectateTargets(players: readonly DeathSpectatePlayer[], team: number): number[] {
  if (team < 0) return [];
  return players
    .filter(player => player.team === team && (player.flags & RF_ALIVE) !== 0)
    .map(player => player.id)
    .sort((a, b) => a - b);
}

/** A living player the death camera could turn to, by where they stand. */
export interface DeathLookCandidate {
  id: number;
  x: number;
  y: number;
  z: number;
}

/**
 * Who a dead player's camera turns to: the killer while they are in view, then whoever it already watches (so it does
 * not flip between two players as they move), then the nearest living player. Null when nobody is in view.
 */
export function deathLookTarget(
  killerId: number,
  currentId: number,
  candidates: readonly DeathLookCandidate[],
  from: { x: number; y: number; z: number },
): DeathLookCandidate | null {
  const killer = candidates.find(c => c.id === killerId);
  if (killer) return killer;
  const current = candidates.find(c => c.id === currentId);
  if (current) return current;
  let nearest: DeathLookCandidate | null = null;
  let best = Infinity;
  for (const c of candidates) {
    const distance = Math.hypot(c.x - from.x, c.y - from.y, c.z - from.z);
    if (distance < best) {
      best = distance;
      nearest = c;
    }
  }
  return nearest;
}

/** `team` is the viewer's side: a zombie of zombie process respawns inside the round, so it never watches one out. */
export function canWatchEliminationRound(match: Pick<MatchInfo, 'mode' | 'phase'>, round: EliminationSnapshot | undefined, alive: boolean, team = -1): boolean {
  return round !== undefined && waitsOutRound(match.mode, match.phase, alive, team);
}

export function canRunSpectatorAction(action: SpectatorAction, audience: 'spectator' | 'eliminated'): boolean {
  return audience === 'spectator' || action.kind !== 'join';
}

export function defaultWatchTeam(ownTeam: number, livingTeams: readonly (number | undefined)[]): 0 | 1 | -1 {
  if ((ownTeam === 0 || ownTeam === 1) && livingTeams.includes(ownTeam)) return ownTeam;
  return livingTeams.find(team => team === 0 || team === 1) ?? -1;
}
