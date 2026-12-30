import {
  INFECTION_CLAW_PERCENT, INFECTION_COUGH_FIRST_GAP_TICKS, INFECTION_COUGH_LAST_GAP_TICKS, INFECTION_COUGH_SPEED_MULT,
  INFECTION_COUGH_TICKS, INFECTION_ENABLED, INFECTION_FALLEN_TICKS,
} from './constants.ts';
import { STANCE, type Stance } from './stance.ts';

/**
 * A survivor's infection in processo zumbi: claws fill the meter, the full meter starts a cough, the cough ends in a fall
 * and the fallen rises on the zombie team. `by` is the zombie whose claw filled the meter, null for the first ill of the round.
 */
export type Infection =
  | { kind: 'meter'; percent: number }
  | { kind: 'cough'; by: number | null; endsAtTick: number; radiation?: true }
  | { kind: 'fallen'; by: number | null; risesAtTick: number };

/** `cough` when the meter fills, `fall` when the cough ends, `rise` when `id` stands up on the zombie team. */
export interface InfectionEvent { k: 'infection'; what: 'cough' | 'fall' | 'rise'; id: number; by: number | null }

export const HEALTHY: Infection = { kind: 'meter', percent: 0 };

/** The first illness of the round starts without a claw or a biter. */
export function firstIllness(tick: number): Infection {
  return { kind: 'cough', by: null, endsAtTick: tick + INFECTION_COUGH_TICKS };
}

/** Radiation makes a healthy survivor ill, with no biter. An illness under way is not changed. */
export function contaminate(infection: Infection, tick: number): Infection {
  return infection.kind === 'meter'
    ? { kind: 'cough', by: null, endsAtTick: tick + INFECTION_COUGH_TICKS, radiation: true }
    : infection;
}

/** One claw of zombie `by`. A cough or a fall under way is not changed by more claws. */
export function clawInfection(infection: Infection, by: number, tick: number, enabled = INFECTION_ENABLED): Infection {
  if (!enabled || infection.kind !== 'meter') return infection;
  const percent = infection.percent + INFECTION_CLAW_PERCENT;
  return percent >= 100 ? { kind: 'cough', by, endsAtTick: tick + INFECTION_COUGH_TICKS } : { kind: 'meter', percent };
}

/** Moves the timeline to `tick`. On `rise` the caller puts the player on the zombie team and forgets the infection. */
export function stepInfection(infection: Infection, tick: number): { infection: Infection; event?: 'fall' | 'rise' } {
  if (infection.kind === 'cough' && tick >= infection.endsAtTick) {
    return { infection: { kind: 'fallen', by: infection.by, risesAtTick: infection.endsAtTick + INFECTION_FALLEN_TICKS }, event: 'fall' };
  }
  if (infection.kind === 'fallen' && tick >= infection.risesAtTick) return { infection: HEALTHY, event: 'rise' };
  return { infection };
}

/** What the victim's own meter shows, 0 to 100. */
export const infectionPercent = (infection: Infection): number => (infection.kind === 'meter' ? infection.percent : 100);

/** The coughing drag their feet. Crouched and prone they already move slowly, so only standing is slowed. */
export function infectionSpeedMult(s: { coughing: boolean; stance: Stance }): number {
  return s.coughing && s.stance === STANCE.STAND ? INFECTION_COUGH_SPEED_MULT : 1;
}

/** Ticks after the start of the cough at which each cough comes, closer and closer together until the fall. */
export function coughOffsetsTicks(): number[] {
  const offsets: number[] = [];
  for (let at = 0; at < INFECTION_COUGH_TICKS;) {
    offsets.push(Math.round(at));
    at += INFECTION_COUGH_FIRST_GAP_TICKS + (INFECTION_COUGH_LAST_GAP_TICKS - INFECTION_COUGH_FIRST_GAP_TICKS) * (at / INFECTION_COUGH_TICKS);
  }
  return offsets;
}
