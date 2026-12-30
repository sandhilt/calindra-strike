import { DOG_FLOOR_UNITS, DOG_HUNT_UNITS, type Vec3 } from '@calindra-strike/shared';

/** The gap between two barks while the dog hunts is a random share of this span (seconds, tuning values). */
export const DOG_BARK_MIN_SECONDS = 0.7;
export const DOG_BARK_SPREAD_SECONDS = 0.6;

/** Whether the dog hunts: a zombie stands in its reach of the owner, on the owner's floor (the server's rule for a target). */
export function dogHunts(owner: Vec3, zombies: readonly Vec3[]): boolean {
  return zombies.some((z) => Math.abs(z.y - owner.y) < DOG_FLOOR_UNITS && Math.hypot(z.x - owner.x, z.z - owner.z) < DOG_HUNT_UNITS);
}

/**
 * Barks while the dog hunts. The first bark comes as the hunt starts, then one every gap, so a hunt sounds like a dog and
 * not a drone. `update` returns true on the frame a bark is due; `random` is injected so the gaps are testable.
 */
export class DogBarks {
  private due = 0;
  private readonly random: () => number;

  constructor(random: () => number) {
    this.random = random;
  }

  update(dt: number, hunting: boolean): boolean {
    if (!hunting) {
      this.due = 0;
      return false;
    }
    this.due -= dt;
    if (this.due > 0) return false;
    this.due = DOG_BARK_MIN_SECONDS + DOG_BARK_SPREAD_SECONDS * this.random();
    return true;
  }
}
