import { type EscapeView } from '@calindra-strike/shared';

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

  /** A new snapshot at `now` (ms). */
  push(view: EscapeView, now: number): void {
    this.from = this.to ?? view;
    this.fromAt = this.to ? this.toAt : now;
    this.to = view;
    this.toAt = now;
  }

  /** The escape is off (no round, or a map without one): forget the snapshots. */
  clear(): void {
    this.from = null;
    this.to = null;
  }

  /** The newest snapshot as it is, or null when none is held. */
  get latest(): EscapeView | null {
    return this.to;
  }

  /** The view to draw at `now` (ms): between the last two snapshots, or the newest one. */
  sample(now: number): EscapeView | null {
    if (!this.to) return null;
    if (!this.from || this.toAt <= this.fromAt) return this.to;
    const t = Math.min(1, Math.max(0, (now - this.fromAt) / (this.toAt - this.fromAt)));
    return t >= 1 ? this.to : blendEscape(this.from, this.to, t);
  }
}
