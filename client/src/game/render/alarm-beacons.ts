import type { MapProp } from '@calindra-strike/shared';
import * as THREE from 'three';
import { beamMaterial, beamPair } from './base-sirens.ts';
import { newPropMaterial, Parts } from './prop-parts.ts';
import type { PropGroup } from './props.ts';
import type { QualityProfile } from './quality.ts';

type Beacon = Extract<MapProp, { kind: 'alarmBeacon' }>;

const DARK_STEEL = 0x29303c;
const BRACKET = 0x47535c;
const REFLECTOR = 0xc9d2d8;
/** One turn in about 1.6 s: slower than the roof sirens, since these turn for the whole danger (tuning). */
const ROTOR_RAD_PER_SECOND = 4;
/** Each beacon starts this far ahead of the one before it, so a corridor never flashes in step. */
const PHASE_STEP_RAD = 1.1;
/** The lens stands this far out from the wall on its bracket. */
const LENS_OUT_UNITS = 18;
const BEAM_LENGTH_UNITS = 170;
const BEAM_SPREAD_UNITS = 30;
const LAMP_Y_UNITS = 13;
const DOME_CALM = 0.35;
const DOME_ALERT = 1.5;

/** The still parts: the wall bracket and the base of the lamp. */
function addMount(statics: Parts, { x, y, z, yaw }: Beacon): void {
  statics.at(x, y, z, yaw);
  const lensZ = yaw === undefined ? 0 : LENS_OUT_UNITS;
  if (yaw !== undefined) {
    statics.box(24, 20, 2, BRACKET, { x: 0, y: 5, z: 1 }).box(32, 3, 34, BRACKET, { x: 0, y: -1.5, z: 17 });
    for (const side of [-1, 1]) statics.box(3, 4, 16, BRACKET, { x: side * 10, y: -3, z: 9 });
  }
  statics.cylinder(13, 14, 5, 12, DARK_STEEL, { x: 0, y: 2.5, z: lensZ });
}

/** The lamp and the half mirror that turns round it, inside the red dome. */
function rotorGeometry(): THREE.BufferGeometry | null {
  const mirror = new THREE.CylinderGeometry(5.4, 5.4, 11, 8, 1, true, 0, Math.PI);
  return new Parts()
    .cylinder(1.8, 1.8, 9, 8, 0xffa25a, { x: 0, y: LAMP_Y_UNITS, z: 0 })
    .add(mirror, REFLECTOR, { x: 0, y: LAMP_Y_UNITS, z: 0 })
    .merge();
}

function domeGeometry(): THREE.BufferGeometry {
  return new THREE.LatheGeometry([[10, 5], [9.4, 14], [8, 20], [5, 23.2], [0.1, 24]].map(([r, y]) => new THREE.Vector2(r, y)), 16);
}

/**
 * The wall and door beacons. Still while the round is calm, then their reflectors turn and, on the tiers with siren
 * beams, sweep two red beams for as long as the alert lasts. Instanced: three draws for all of them, whatever the count.
 */
export function buildAlarmBeacons(items: readonly Beacon[], statics: Parts, profile: QualityProfile): PropGroup | null {
  const rotor = rotorGeometry();
  if (items.length === 0 || !rotor) return null;
  for (const item of items) addMount(statics, item);
  const steel = newPropMaterial();
  steel.side = THREE.DoubleSide;
  const glass = new THREE.MeshStandardMaterial({
    color: 0xd2122a, emissive: 0xff1626, emissiveIntensity: DOME_CALM, roughness: 0.3, transparent: true, opacity: 0.6, depthWrite: false,
  });
  const object = new THREE.Group();
  const rotors = new THREE.InstancedMesh(rotor, steel, items.length);
  rotors.name = 'beacon-rotors';
  const domes = new THREE.InstancedMesh(domeGeometry(), glass, items.length);
  domes.name = 'beacon-domes';
  object.add(rotors, domes);
  let beams: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  let alert = false;
  let angle = 0;

  const centres = items.map(({ x, y, z, yaw }) => {
    const out = yaw === undefined ? 0 : LENS_OUT_UNITS;
    return new THREE.Vector3(x + out * Math.sin(yaw ?? 0), y, z + out * Math.cos(yaw ?? 0));
  });
  const matrix = new THREE.Matrix4();
  function turn(): void {
    for (const [i, at] of centres.entries()) {
      matrix.makeRotationY(angle + i * PHASE_STEP_RAD).setPosition(at);
      rotors.setMatrixAt(i, matrix);
      beams?.setMatrixAt(i, matrix);
    }
    rotors.instanceMatrix.needsUpdate = true;
    if (beams) beams.instanceMatrix.needsUpdate = true;
  }
  for (const [i, at] of centres.entries()) domes.setMatrixAt(i, matrix.makeTranslation(at));

  function setQuality(next: QualityProfile): void {
    if (next.fx.sirenBeams === (beams !== null)) return;
    if (beams) {
      beams.removeFromParent();
      beams.geometry.dispose();
      beams.material.dispose();
      beams.dispose();
      beams = null;
      return;
    }
    const geometry = beamPair(BEAM_LENGTH_UNITS, BEAM_SPREAD_UNITS, LAMP_Y_UNITS);
    if (!geometry) return;
    beams = new THREE.InstancedMesh(geometry, beamMaterial(), items.length);
    beams.name = 'beacon-beams';
    beams.visible = alert;
    // The sweep reaches past the bounds of the first pose.
    beams.frustumCulled = false;
    object.add(beams);
    turn();
  }

  setQuality(profile);
  turn();
  return {
    object,
    setQuality,
    setAlert(on) {
      alert = on;
      glass.emissiveIntensity = on ? DOME_ALERT : DOME_CALM;
      if (beams) beams.visible = on;
    },
    update(dt) {
      if (!alert) return;
      angle = (angle + ROTOR_RAD_PER_SECOND * dt) % (Math.PI * 2);
      turn();
    },
  };
}
