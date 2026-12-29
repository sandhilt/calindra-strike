import { TICK_MS, coughOffsetsTicks } from '@calindra-strike/shared';

/** How far away another player's cough is still played (units, tuning value). */
export const COUGH_AUDIBLE_UNITS = 420;
/** At most this many other players cough out loud at once: beyond them the bodies cough in silence (tuning value). */
export const COUGH_VOICES_MAX = 2;
/** Least time between two coughs of other players, so a crowd never becomes a choir (ms, tuning value). */
export const COUGH_GAP_MS = 700;

/** One player coughing now, as the choir sees them. */
export interface Cougher {
  readonly id: number;
  /** The viewer themselves: their own cough always plays. */
  readonly own: boolean;
  readonly distanceUnits: number;
}

/** The ms after the start of a cough at which each one comes, closer and closer together until the fall. */
const COUGH_TIMES_MS: readonly number[] = coughOffsetsTicks().map((ticks) => ticks * TICK_MS);

/** The others this client lets be heard: the `COUGH_VOICES_MAX` nearest inside `COUGH_AUDIBLE_UNITS`. */
export function audibleCoughers(others: readonly Cougher[]): number[] {
  return others
    .filter((c) => c.distanceUnits <= COUGH_AUDIBLE_UNITS)
    .toSorted((a, b) => a.distanceUnits - b.distanceUnits)
    .slice(0, COUGH_VOICES_MAX)
    .map((c) => c.id);
}

/**
 * Who coughs out loud this frame. Each coughing player runs the same timeline the server does (`coughOffsetsTicks`),
 * started when the client first sees them cough; the viewer's own coughs all play, and the others follow the crowd rule.
 */
export class CoughChoir {
  /** Per coughing player: when their cough began here, how many of its coughs are past, and when they were last heard. */
  private readonly runs = new Map<number, { startedAt: number; played: number; heardAt: number }>();
  private lastOtherAt = -Infinity;

  /**
   * Answers the ids whose cough sounds now. Anybody missing from `coughing` has stopped and is forgotten. A body whose
   * cough is dropped still spends it, so the sound never drifts from the animation.
   */
  step(now: number, coughing: readonly Cougher[]): number[] {
    for (const id of [...this.runs.keys()]) if (!coughing.some((c) => c.id === id)) this.runs.delete(id);
    const heard = new Set(audibleCoughers(coughing.filter((c) => !c.own)));
    const out: number[] = [];
    const waiting: Cougher[] = [];
    for (const cougher of coughing) {
      const run = this.runs.get(cougher.id) ?? { startedAt: now, played: 0, heardAt: -Infinity };
      this.runs.set(cougher.id, run);
      const due = COUGH_TIMES_MS[run.played];
      if (due === undefined || now - run.startedAt < due) continue;
      run.played++;
      if (cougher.own) out.push(cougher.id);
      else if (heard.has(cougher.id)) waiting.push(cougher);
    }
    // One other voice a frame at most, and the gap between them: the one quiet longest goes, so a pair takes turns.
    if (waiting.length === 0 || now - this.lastOtherAt < COUGH_GAP_MS) return out;
    const next = waiting.toSorted((a, b) => (this.heardAt(a.id) - this.heardAt(b.id)) || (a.distanceUnits - b.distanceUnits))[0];
    (this.runs.get(next.id) as { heardAt: number }).heardAt = now;
    this.lastOtherAt = now;
    out.push(next.id);
    return out;
  }

  private heardAt(id: number): number {
    return this.runs.get(id)?.heardAt ?? -Infinity;
  }

  clear(): void {
    this.runs.clear();
    this.lastOtherAt = -Infinity;
  }
}
