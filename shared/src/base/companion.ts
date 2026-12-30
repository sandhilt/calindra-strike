import { TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';

export const DOG_TICKS = 75 * TICK_RATE;
export const DOG_HUNT_UNITS = 300;
export const DOG_FLOOR_UNITS = 60;
/** Tuning: return beside the owner beyond this distance. */
export const DOG_RETURN_UNITS = 500;
const DOG_SIDE_UNITS = 40;
const DOG_STOP_UNITS = 34;
/** Past the stopping distance, so rounding in the last step never leaves the dog a hair out of reach (tuning value). */
const DOG_BITE_UNITS = 38;
const DOG_FOLLOW_GAP_UNITS = 62;
const DOG_HUNT_UNITS_PER_SECOND = 430;
const DOG_FOLLOW_UNITS_PER_SECOND = 330;
const DOG_BITE_HP_PER_TICK = 420 / TICK_RATE;

export type DogSight = (from: Vec3, to: Vec3) => boolean;

export interface DogTarget extends Vec3 {
  readonly id: number;
}

export interface DogView {
  readonly owner: number;
  readonly at: Vec3;
  readonly left: number;
}

export interface Dog extends DogView {
  /** Destination of the last clear straight line, for a turn around a corner. */
  readonly trail: Vec3;
}

export type DogBite = { readonly target: number; readonly damage: number; readonly cause: 'dog' };

function beside(owner: DogTarget, clear: DogSight): Vec3 {
  for (const side of [DOG_SIDE_UNITS, -DOG_SIDE_UNITS]) {
    const at = { x: owner.x + side, y: owner.y, z: owner.z };
    if (clear(owner, at)) return at;
  }
  return { x: owner.x, y: owner.y, z: owner.z };
}

export function callDog(owner: DogTarget, clear: DogSight): Dog {
  const at = beside(owner, clear);
  return { owner: owner.id, at, trail: at, left: DOG_TICKS };
}

const flat = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const otherFloor = (a: Vec3, b: Vec3): boolean => Math.abs(a.y - b.y) >= DOG_FLOOR_UNITS;

export function stepDog(
  dog: Dog, owner: DogTarget, targets: readonly DogTarget[], clear: DogSight,
): { readonly dog: Dog | null; readonly bite: DogBite | null } {
  const left = dog.left - 1;
  if (left <= 0) return { dog: null, bite: null };
  if (otherFloor(dog.at, owner) || flat(dog.at, owner) > DOG_RETURN_UNITS) {
    const at = beside(owner, clear);
    return { dog: { ...dog, at, trail: at, left }, bite: null };
  }

  let target: DogTarget | undefined;
  let nearest = DOG_HUNT_UNITS;
  for (const zombie of targets) {
    if (otherFloor(owner, zombie)) continue;
    const distance = flat(owner, zombie);
    if (distance >= nearest || !clear(dog.at, zombie)) continue;
    target = zombie;
    nearest = distance;
  }

  const destination = target ?? owner;
  const visible = target !== undefined || clear(dog.at, owner);
  const trail = visible ? { x: destination.x, y: destination.y, z: destination.z } : dog.trail;
  const distance = Math.hypot(trail.x - dog.at.x, trail.y - dog.at.y, trail.z - dog.at.z);
  const gap = target ? DOG_STOP_UNITS : visible ? DOG_FOLLOW_GAP_UNITS : 0;
  const speed = target ? DOG_HUNT_UNITS_PER_SECOND : DOG_FOLLOW_UNITS_PER_SECOND;
  const bite = target && distance <= DOG_BITE_UNITS ? { target: target.id, damage: DOG_BITE_HP_PER_TICK, cause: 'dog' as const } : null;
  if (distance <= gap) return { dog: { ...dog, trail, left }, bite };

  const share = Math.min(distance - gap, speed / TICK_RATE) / distance;
  const next = {
    x: dog.at.x + (trail.x - dog.at.x) * share,
    y: dog.at.y + (trail.y - dog.at.y) * share,
    z: dog.at.z + (trail.z - dog.at.z) * share,
  };
  return { dog: { ...dog, at: visible || clear(dog.at, next) ? next : dog.at, trail, left }, bite };
}
