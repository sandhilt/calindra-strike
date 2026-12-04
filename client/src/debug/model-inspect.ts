/** Where the camera orbits a gun model: around `target`, at `distance`, turned `yaw` about the up axis and raised `pitch` (radians). */
export interface Orbit {
  yaw: number;
  pitch: number;
  distance: number;
  target: readonly [number, number, number];
}

/** The fixed views of the **vista** row. Guns point down -z with +x on their right, so the left view looks from -x. */
export type InspectView = 'perspective' | 'left' | 'right' | 'top' | 'bottom' | 'front' | 'back';

/** Pitch stops short of straight up or down, so the camera's up vector never lines up with its view (tuning value, radians). */
export const MAX_ORBIT_PITCH = Math.PI / 2 - 0.01;

export const INSPECT_VIEWS: Readonly<Record<InspectView, { label: string; yaw: number; pitch: number }>> = {
  perspective: { label: '3/4', yaw: -2.3, pitch: 0.35 },
  left: { label: 'esquerda', yaw: -Math.PI / 2, pitch: 0 },
  right: { label: 'direita', yaw: Math.PI / 2, pitch: 0 },
  top: { label: 'cima', yaw: -Math.PI / 2, pitch: MAX_ORBIT_PITCH },
  bottom: { label: 'baixo', yaw: -Math.PI / 2, pitch: -MAX_ORBIT_PITCH },
  front: { label: 'frente (cano)', yaw: Math.PI, pitch: 0 },
  back: { label: 'trás', yaw: 0, pitch: 0 },
};

/** Room left around the model when the camera frames it (1 fits the bounding sphere exactly; tuning value). */
const FIT_MARGIN = 1.15;
/** Zoom limits as a share of the framing distance (tuning values). */
export const MIN_ZOOM_SHARE = 0.08;
export const MAX_ZOOM_SHARE = 4;
/** Radians turned per pixel dragged, and the zoom factor per wheel unit (tuning values). */
export const ORBIT_RADIANS_PER_PIXEL = 0.008;
const ZOOM_PER_WHEEL_UNIT = 0.0015;

/** The camera position of an orbit. */
export function orbitPosition({ yaw, pitch, distance, target }: Orbit): [number, number, number] {
  const flat = Math.cos(pitch) * distance;
  return [target[0] + Math.sin(yaw) * flat, target[1] + Math.sin(pitch) * distance, target[2] + Math.cos(yaw) * flat];
}

/** The distance at which a sphere of `radius` fills the narrower side of a view of `verticalFovDeg` and `aspect`. */
export function fitDistance(radius: number, verticalFovDeg: number, aspect: number): number {
  const vertical = (verticalFovDeg * Math.PI) / 180;
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * aspect);
  return (radius * FIT_MARGIN) / Math.sin(Math.min(vertical, horizontal) / 2);
}

/** Turns the orbit by a mouse drag of (dx, dy) pixels: right turns the model to the right, down tilts the view up. */
export function dragOrbit(orbit: Orbit, dx: number, dy: number): Orbit {
  const pitch = Math.max(-MAX_ORBIT_PITCH, Math.min(MAX_ORBIT_PITCH, orbit.pitch + dy * ORBIT_RADIANS_PER_PIXEL));
  return { ...orbit, yaw: orbit.yaw - dx * ORBIT_RADIANS_PER_PIXEL, pitch };
}

/** Zooms by a wheel delta, exponentially, kept between the limits around the framing distance `fit`. */
export function zoomOrbit(orbit: Orbit, wheel: number, fit: number): Orbit {
  const distance = orbit.distance * Math.exp(wheel * ZOOM_PER_WHEEL_UNIT);
  return { ...orbit, distance: Math.max(fit * MIN_ZOOM_SHARE, Math.min(fit * MAX_ZOOM_SHARE, distance)) };
}

/** Slides the orbit's target across the view by (dx, dy) pixels, scaled by the distance so a pan follows the mouse at any zoom. */
export function panOrbit(orbit: Orbit, dx: number, dy: number, pixelsPerUnitAtOne: number): Orbit {
  const scale = orbit.distance / pixelsPerUnitAtOne;
  const right: [number, number, number] = [Math.cos(orbit.yaw), 0, -Math.sin(orbit.yaw)];
  const up: [number, number, number] = [-Math.sin(orbit.pitch) * Math.sin(orbit.yaw), Math.cos(orbit.pitch), -Math.sin(orbit.pitch) * Math.cos(orbit.yaw)];
  const [tx, ty, tz] = orbit.target;
  return {
    ...orbit,
    target: [tx - (right[0] * dx - up[0] * dy) * scale, ty - (right[1] * dx - up[1] * dy) * scale, tz - (right[2] * dx - up[2] * dy) * scale],
  };
}
