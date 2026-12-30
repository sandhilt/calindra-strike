import { TICK_MS, type EscapeView } from '@calindra-strike/shared';

/**
 * The escape as the client holds it from the snapshots: the blend between the last two, so turret angles and walking
 * civilians move smoothly between them. Pure: `client.ts` pushes each snapshot and draws what `sample` gives.
 */

/** The shorter way round from one yaw to another, in radians. */
export function yawBetween(from: number, to: number, t: number): number {
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + turn * t;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** One view between two snapshots: turret angles and walking civilians move, everything else is the newer snapshot's. */
export function blendEscape(from: EscapeView, to: EscapeView, t: number): EscapeView {
  const turrets = to.turrets.map((next, index) => {
    const prev = from.turrets[index];
    return prev ? { ...next, yaw: yawBetween(prev.yaw, next.yaw, t), pitch: lerp(prev.pitch, next.pitch, t) } : next;
  });
  const civilians = to.civilians.map((next) => {
    const prev = from.civilians.find((c) => c.id === next.id);
    if (!prev || prev.status !== next.status || next.status === 'aboard' || next.status === 'lost') return next;
    return { ...next, at: { x: lerp(prev.at.x, next.at.x, t), y: lerp(prev.at.y, next.at.y, t), z: lerp(prev.at.z, next.at.z, t) } };
  });
  return { ...to, turrets, civilians };
}

/**
 * Keeps the last two snapshots of the escape and blends between them. A frame past the newest snapshot holds it, since
 * the next one has not come yet.
 */
export class EscapeSync {
  private from: EscapeView | null = null;
  private to: EscapeView | null = null;
  private fromAt = 0;
  private toAt = 0;
  /** The last view before a take-off. The server ends the round on that tick and sends no more of the escape, so the climb runs from here. */
  private flight: { readonly view: EscapeView; readonly at: number; readonly riding: boolean } | null = null;

  /** A new snapshot at `now` (ms). */
  push(view: EscapeView, now: number): void {
    this.flight = null;
    this.from = this.to ?? view;
    this.fromAt = this.to ? this.toAt : now;
    this.to = view;
    this.toAt = now;
  }

  /** The escape is off (no round, or a map without one): forget the snapshots. */
  clear(): void {
    this.flight = null;
    this.from = null;
    this.to = null;
  }

  /** The helicopter took off at `now` (ms). `riding` is true for a viewer who was aboard. */
  takeOff(now: number, riding: boolean): void {
    if (this.to) this.flight = { view: this.to, at: now, riding };
  }

  /** The helicopter is climbing away while the round's end shows. */
  get flying(): boolean {
    return this.flight !== null;
  }

  /** The viewer is on the helicopter that climbs away. */
  get riding(): boolean {
    return this.flight?.riding ?? false;
  }

  /** The newest snapshot as it is, or null when none is held or the helicopter has gone: nothing answers a press then. */
  get latest(): EscapeView | null {
    return this.flight ? null : this.to;
  }

  /** The view to draw at `now` (ms): between the last two snapshots, or the newest one; after a take-off, the climb. */
  sample(now: number): EscapeView | null {
    if (this.flight) {
      const { view, at } = this.flight;
      return { ...view, helicopter: { ...view.helicopter, phase: 'departed', sinceTick: Math.max(0, (now - at) / TICK_MS), untilTick: 0 } };
    }
    if (!this.to) return null;
    if (!this.from || this.toAt <= this.fromAt) return this.to;
    const t = Math.min(1, Math.max(0, (now - this.fromAt) / (this.toAt - this.fromAt)));
    return t >= 1 ? this.to : blendEscape(this.from, this.to, t);
  }
}
