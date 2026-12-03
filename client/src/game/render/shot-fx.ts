import type { WeaponDef } from '@calindra-strike/shared';
import type { Vector3 } from 'three';
import { BURST_ROUND_GAP_MS } from './fx-tuning.ts';

/**
 * The muzzle of the gun a remote player fired, when that gun is still in their hand. A burst round can play after
 * the remote has switched, so otherwise `out`, already the shot's own origin, is the one to use.
 */
export function remoteShotOrigin(
  out: Vector3,
  weapon: number,
  avatar: { muzzleWorld(out: Vector3): Vector3; equippedWeapon: number } | undefined,
): Vector3 {
  return avatar?.equippedWeapon === weapon ? avatar.muzzleWorld(out) : out;
}

export class ShotFx {
  private pending: { at: number; play: () => void }[] = [];

  /** Each callback gets one round's range in the flat ray coordinates. */
  play(def: WeaponDef, coordinates: number, now: number, round: (start: number, end: number) => void): void {
    if (!def.burst) {
      round(0, coordinates);
      return;
    }
    const stride = def.pellets * 3;
    const rounds = Math.min(def.burst, Math.ceil(coordinates / stride));
    for (let i = 0; i < rounds; i++) {
      const start = i * stride;
      const end = Math.min(start + stride, coordinates);
      if (i === 0) round(start, end);
      else this.pending.push({ at: now + i * BURST_ROUND_GAP_MS, play: () => round(start, end) });
    }
  }

  update(now: number): void {
    if (this.pending.length === 0) return;
    this.pending.sort((a, b) => a.at - b.at);
    for (const event of this.pending) {
      if (event.at <= now) event.play();
    }
    this.pending = this.pending.filter((event) => event.at > now);
  }

  clear(): void {
    this.pending.length = 0;
  }
}
