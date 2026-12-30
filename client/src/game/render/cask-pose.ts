import * as THREE from 'three';
import { DRUM_SOLID, type FurniturePlace } from '../../../../shared/src/maps/base/furniture.ts';

const UP = new THREE.Vector3(0, 1, 0);

export interface CaskPose {
  readonly position: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
}

/**
 * Pose of a drum model (origin at its base centre, as `furnitureModel` builds it) while a cask tips.
 * `tip` 0 stands it on its spot, 1 lies it on the floor. It turns about a horizontal axis through the
 * base centre, and the body's centre is moved so it stays over its own spot: a fallen cask covers the
 * spot its static solid stands on, so no box is left standing empty.
 */
export function caskPose(drum: FurniturePlace, fallAngle: number, tip: number): CaskPose {
  const [radius, height] = DRUM_SOLID;
  const yaw = new THREE.Quaternion().setFromAxisAngle(UP, drum.yaw);
  const axis = new THREE.Vector3(-Math.sin(fallAngle), 0, Math.cos(fallAngle));
  const quaternion = new THREE.Quaternion().setFromAxisAngle(axis, tip * (Math.PI / 2)).multiply(yaw);
  const centre = new THREE.Vector3(0, height / 2, 0).applyQuaternion(quaternion);
  // The centre rises from half the height to the radius, where a cylinder lying on its side rests on the floor.
  const lift = height / 2 + (radius - height / 2) * tip;
  return {
    position: new THREE.Vector3(drum.x - centre.x, drum.y + lift - centre.y, drum.z - centre.z),
    quaternion,
  };
}
