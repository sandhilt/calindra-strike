/**
 * Yaw that turns an avatar to face a walk step (dx, dz). The avatar's forward is (-sin yaw, -cos yaw)
 * (`forward` in shared/src/sim.ts), so the yaw is the angle whose sine is -dx and cosine is -dz.
 */
export function walkYaw(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}
