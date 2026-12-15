import type { GunPlacement } from './weapon-placement.ts';

/** Centre of the glass in shield model units. */
export const SHIELD_WINDOW_CENTRE = [0, 8.7, -0.6] as const;

/** Square the pane to the camera and bring it over the view axis. */
export function raisedShieldPose(rest: GunPlacement): GunPlacement {
  return {
    position: [0, -SHIELD_WINDOW_CENTRE[1] * rest.scale, rest.position[2]],
    rotation: [0, 0, 0],
    scale: rest.scale,
  };
}
