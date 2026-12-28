import {
  CAMERA_ARM_UNITS,
  CAMERA_LIGHT_HOLD_SECONDS,
  CAMERA_TARGET_HEIGHT_UNITS,
  CAMERA_TILT_RADIANS,
  TICK_RATE,
  cameraHeading,
  cameraSees,
  type MapProp,
} from '@calindra-strike/shared';
import * as THREE from 'three';
import type { PropContext, PropGroup } from './props.ts';
import { newPropMaterial, Parts } from './prop-parts.ts';
import type { QualityProfile } from './quality.ts';

type CameraProp = Extract<MapProp, { kind: 'securityCamera' }>;

/** Someone a camera can see: their feet, and the height of the body above them the camera aims at (a standing chest if omitted). */
export interface Watched {
  x: number;
  y: number;
  z: number;
  aim?: number;
}

/** True when nothing solid stands between the two points, as the map's collision sees it. */
export type SightLine = (fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number) => boolean;

const HOUSING = 0xd9d4c4;
const VISOR = 0xece7d8;
const BRACKET = 0x8e9399;
const LENS_BODY = 0x14181e;
const LENS_GLASS = 0x2c3d57;
const LIGHT_OFF = 0x3a0c0c;
const LIGHT_ON = 0xff2b1f;
const LIGHT_SIZE_UNITS = 2;
/** The light sits on the housing's underside, near the lens: cameras hang above head height, so that is the face a player sees (units, in the camera's frame). */
const LIGHT_AT = { x: 1.8, y: -3.4, z: -15.5 };

/** The part of a camera that turns: pan head, housing, sun visor and lens, looking along -z from the pivot. */
function movingParts(): THREE.BufferGeometry | null {
  const parts = new Parts();
  // The pan head's foot starts 0.1 above the visor's underside: flush, the two bottoms fought from below.
  parts.cylinder(3, 3, 3, 12, BRACKET, { x: 0, y: 4.6, z: 0 });
  parts.box(6, 6, 23, HOUSING, { x: 0, y: 0, z: -7.5 });
  parts.box(7.4, 0.8, 24, VISOR, { x: 0, y: 3.4, z: -8 });
  parts.box(7.4, 3, 0.8, VISOR, { x: 0, y: 1.9, z: -19.5 });
  parts.box(4.6, 4.6, 0.8, LENS_BODY, { x: 0, y: 0, z: -18.4 });
  parts.cylinder(1.7, 1.7, 0.6, 12, LENS_GLASS, { x: 0, y: 0, z: -18.9, rot: [Math.PI / 2, 0, 0] });
  return parts.merge();
}

/** The fixed bracket: an arm from the pan head back to a plate flat on the wall. Static, so it joins the shared mesh. */
function addBracket(statics: Parts, c: CameraProp): void {
  statics.at(c.x, c.y, c.z, c.yaw)
    .box(2.4, 2.4, CAMERA_ARM_UNITS, BRACKET, { x: 0, y: 4.5, z: CAMERA_ARM_UNITS / 2 })
    // The plate stands 0.3 proud of the wall and sinks 0.9 into it: its face is never flush with the wall it hangs on.
    .box(10, 12, 1.2, BRACKET, { x: 0, y: 4.5, z: CAMERA_ARM_UNITS + 0.3 });
}

/**
 * Security cameras. The housings and their red lights are two instanced meshes. Each housing sweeps with the server
 * clock (`cameraHeading`), so every screen shows the same pose, and its light turns bright red while a person stands in
 * its view with no wall between (`watch`, fed each frame by the client after `update`, so it tests the heading drawn that frame). Sweeping and watching follow
 * `QualityProfile.ambientMotion`; the performance tier keeps each camera still at its resting heading, light dark.
 */
export function buildSecurityCameras(cameras: readonly CameraProp[], ctx: PropContext): PropGroup | null {
  if (cameras.length === 0) return null;
  const geometry = movingParts();
  if (!geometry) return null;
  for (const c of cameras) addBracket(ctx.statics, c);
  const bodies = new THREE.InstancedMesh(geometry, newPropMaterial(), cameras.length);
  const lightGeometry = new THREE.BoxGeometry(LIGHT_SIZE_UNITS, LIGHT_SIZE_UNITS, LIGHT_SIZE_UNITS);
  lightGeometry.translate(LIGHT_AT.x, LIGHT_AT.y, LIGHT_AT.z);
  const lights = new THREE.InstancedMesh(lightGeometry, new THREE.MeshBasicMaterial({ toneMapped: false }), cameras.length);
  for (const mesh of [bodies, lights]) mesh.frustumCulled = false;

  let animated = ctx.profile.ambientMotion;
  const headings = cameras.map((c) => c.yaw);
  const litFor = cameras.map(() => 0);
  const shown = cameras.map(() => false);
  const color = new THREE.Color();
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  const turn = new THREE.Quaternion();
  const tilt = new THREE.Quaternion();
  const yawAxis = new THREE.Vector3(0, 1, 0);
  const sideAxis = new THREE.Vector3(1, 0, 0);
  tilt.setFromAxisAngle(sideAxis, -CAMERA_TILT_RADIANS);

  function pose(i: number): void {
    const c = cameras[i];
    turn.setFromAxisAngle(yawAxis, headings[i]).multiply(tilt);
    matrix.compose(position.set(c.x, c.y, c.z), turn, scale);
    bodies.setMatrixAt(i, matrix);
    lights.setMatrixAt(i, matrix);
  }

  function paintLight(i: number, on: boolean): void {
    shown[i] = on;
    lights.setColorAt(i, color.setHex(on ? LIGHT_ON : LIGHT_OFF));
    if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
  }

  function poseAll(): void {
    cameras.forEach((_, i) => pose(i));
    bodies.instanceMatrix.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;
  }

  cameras.forEach((_, i) => paintLight(i, false));
  poseAll();

  function setQuality(profile: QualityProfile): void {
    animated = profile.ambientMotion;
    if (animated) return;
    cameras.forEach((c, i) => {
      headings[i] = c.yaw;
      litFor[i] = 0;
      if (shown[i]) paintLight(i, false);
    });
    poseAll();
  }

  return {
    object: new THREE.Group().add(bodies, lights),
    update(dt, serverTick) {
      if (!animated) return;
      const seconds = serverTick / TICK_RATE;
      cameras.forEach((c, i) => {
        headings[i] = cameraHeading(c, seconds);
        litFor[i] = Math.max(0, litFor[i] - dt);
        const on = litFor[i] > 0;
        if (on !== shown[i]) paintLight(i, on);
      });
      poseAll();
    },
    watching: () => animated,
    watch(people, clear) {
      if (!animated) return;
      cameras.forEach((c, i) => {
        for (const p of people) {
          if (!cameraSees(c.x, c.y, c.z, headings[i], p)) continue;
          if (!clear(c.x, c.y, c.z, p.x, p.y + (p.aim ?? CAMERA_TARGET_HEIGHT_UNITS), p.z)) continue;
          litFor[i] = CAMERA_LIGHT_HOLD_SECONDS;
          if (!shown[i]) paintLight(i, true);
          break;
        }
      });
    },
    setQuality,
  };
}
