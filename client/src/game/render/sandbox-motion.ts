import { wakefulness, type SandboxState, type SandboxTube, type Vec3 } from '@calindra-strike/shared';

/**
 * The rules of the Sandbox view, without THREE: how a creature wakes, which ones animate this frame, which one is built,
 * how far the room is from the eye and how big a creature may be in its tube. The view reads these; it keeps no rule of its own.
 */

/** How fast a creature's wake eases toward its target, per second: eyes open within about half a second. */
const WAKE_PER_SECOND = 3;
/** Wake shares at which each stage starts: the eyes open first, then the neon, then the agitation. */
const EYES_FROM = 0;
const EYES_FULL = 0.35;
const NEON_FROM = 0.35;
const AGITATED_FROM = 0.7;
/** Asleep creatures breathe at this share of the speed (tuning). */
const SLEEP_SPEED = 0.25;
/** Creature size limits in its tube: the largest scale under FIT_SCALE and both limits (units). */
const TUBE_INNER_RADIUS = 18;
const FIT_SCALE = 0.72;
const FIT_HEIGHT = 40;
const FIT_RADIUS = 17;
/** A room within this distance of the eye, horizontally, on the same floor, is worth drawing (units). */
export const RANGE_UNITS = 900;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number): number => {
  const k = clamp01((value - from) / (to - from));
  return k * k * (3 - 2 * k);
};

/** Pure ease of one creature's wake toward its target: a frame of dt seconds moves a share of the gap. */
export function easeWake(current: number, target: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, dt) * WAKE_PER_SECOND));
}

/** How open the eyes are, 0 shut to 1 open: the first stage of waking. */
export function eyesOpen(wake: number): number {
  return smooth(EYES_FROM, EYES_FULL, wake);
}

/** Strength the neon catches at, 0 to 1 (fed to neonLevel): the second stage. */
export function neonHot(wake: number): number {
  return clamp01((wake - NEON_FROM) / (1 - NEON_FROM));
}

/** Agitation of the body, 0 to 1 (fed to the creature's animate and scare): the last stage, so a stirring creature stays calm. */
export function agitationOf(wake: number): number {
  return clamp01((wake - AGITATED_FROM) / (1 - AGITATED_FROM));
}

/** How fast a creature's motion runs: a quarter speed asleep, full speed awake. */
export function motionSpeed(wake: number): number {
  return SLEEP_SPEED + (1 - SLEEP_SPEED) * clamp01(wake);
}

/**
 * The asleep creatures that animate this frame: a window of `perFrame` of them that moves round the list, so every sleeper
 * is updated in turn and the room costs the same on every frame.
 */
export function sleepersThisFrame(frame: number, sleepers: readonly number[], perFrame: number): readonly number[] {
  if (sleepers.length === 0 || perFrame <= 0) return [];
  const count = Math.min(perFrame, sleepers.length);
  const start = (frame * count) % sleepers.length;
  return Array.from({ length: count }, (_, step) => sleepers[(start + step) % sleepers.length]);
}

/** Index of the nearest point that still needs building, or -1 when none does: at most one creature is built per frame. */
export function pickToBuild(points: readonly Vec3[], needs: readonly boolean[], eye: Vec3): number {
  let best = -1;
  let bestDistance = Infinity;
  points.forEach((point, index) => {
    if (!needs[index]) return;
    const distance = (point.x - eye.x) ** 2 + (point.z - eye.z) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}

/** Whether the eye is near enough to draw the room: within RANGE_UNITS horizontally, and on the room's floor. */
export function inRange(eye: Vec3, room: Vec3, height: number): boolean {
  if (Math.abs(eye.y - room.y) >= height) return false;
  const dx = eye.x - room.x;
  const dz = eye.z - room.z;
  return dx * dx + dz * dz <= RANGE_UNITS * RANGE_UNITS;
}

/** The scale of a creature in its tube: FIT_SCALE, or smaller when it is too tall or too wide for the glass. */
export function fitScale(height: number, radius: number): number {
  return Math.min(FIT_SCALE, FIT_HEIGHT / Math.max(height, 1), FIT_RADIUS / Math.max(radius, 1));
}

/** How far a lunge may push a creature toward the glass, in units: what is left of the inner radius past its own body. */
export function lungeRoom(radius: number, scale: number): number {
  return Math.max(0, TUBE_INNER_RADIUS - 2 - radius * scale);
}

/** The lamp of the game: the tube it is on, or -1 when no game is on. */
export function lampOf(state: SandboxState): number {
  return state.kind === 'game' ? state.lamp : -1;
}

/** How `ps` names a dead process nobody collected: a zombie. */
export const DEFUNCT = '<defunct>';

/** One line of the console's process list: the tube and what its creature does. */
export interface ProcessLine {
  readonly tube: number;
  readonly status: 'zzz' | 'RUNNING' | typeof DEFUNCT;
}

/** How awake the creature of a tube is to be: what lies on the floor is dead and never wakes. */
export const wakeOf = (state: SandboxState, tube: SandboxTube, index: number): number => (tube.lying ? 0 : wakefulness(state, index));

/** The lines the console lists, one per tube: a process runs once its creature is awake enough to be stirring or more, and the dead are defunct. */
export function processLines(state: SandboxState, tubes: readonly SandboxTube[]): readonly ProcessLine[] {
  return tubes.map((tube, index) => ({ tube: index, status: tube.lying ? DEFUNCT : wakeOf(state, tube, index) > 0.5 ? 'RUNNING' : 'zzz' }));
}
