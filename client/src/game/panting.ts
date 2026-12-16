/** Seconds per breath (in and out) while winded, tuning value. */
const WINDED_BREATH_S = 0.9;
/** After the meter recovers the breathing slows to this and fades out over RECOVERY_S, tuning values. */
const RECOVERY_BREATH_S = 1.5;
const RECOVERY_S = 3;
/** Share of a breath cycle spent breathing in: a winded player gulps air and pushes it out longer (tuning value). */
const IN_SHARE = 0.4;

export type Breath = 'in' | 'out';

/** Deep, quick breaths while the sprint meter is spent, slowing down for a few seconds once it recovers. */
export class Panting {
  private phase = 0;
  /** A breath has started since the last reset. Kept apart from `phase`, which lands on exactly 0 at a slot boundary. */
  private started = false;
  private sinceWinded = Infinity;
  private next: Breath = 'in';

  /** Advances by `dt` seconds and returns the breath that starts now, with its loudness (0 to 1) and how long it has until the next one, or null. */
  step(dt: number, winded: boolean, alive: boolean): { breath: Breath; loud: number; seconds: number } | null {
    if (!alive) {
      this.reset();
      return null;
    }
    this.sinceWinded = winded ? 0 : this.sinceWinded + dt;
    if (this.sinceWinded >= RECOVERY_S) {
      this.reset(this.sinceWinded);
      return null;
    }
    const loud = winded ? 1 : 1 - this.sinceWinded / RECOVERY_S;
    const cycle = winded ? WINDED_BREATH_S : RECOVERY_BREATH_S;
    const slot = (breath: Breath) => cycle * (breath === 'in' ? IN_SHARE : 1 - IN_SHARE);
    const fresh = !this.started;
    this.started = true;
    this.phase += dt;
    // The breath that just ended is the other one: the next breath starts once that one's slot has run.
    if (!fresh && this.phase < slot(this.next === 'in' ? 'out' : 'in')) return null;
    this.phase = fresh ? dt : this.phase - slot(this.next === 'in' ? 'out' : 'in');
    const breath = this.next;
    this.next = breath === 'in' ? 'out' : 'in';
    return { breath, loud, seconds: slot(breath) };
  }

  private reset(since = Infinity): void {
    this.phase = 0;
    this.started = false;
    this.sinceWinded = since;
    this.next = 'in';
  }
}
