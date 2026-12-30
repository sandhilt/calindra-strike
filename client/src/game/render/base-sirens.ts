import type { MapProp } from '@calindra-strike/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { newPropMaterial, Parts } from './prop-parts.ts';
import type { PropGroup } from './props.ts';
import type { QualityProfile } from './quality.ts';

const DARK_STEEL = 0x29303c;
const STEEL = 0x76818b;
const ROTOR_RAD_PER_SECOND = 7;
const BEAM_LENGTH = 210;
const BEAM_HEIGHT = 12;
const ORIGIN = { x: 0, y: 0, z: 0 };

function sirenBody(): THREE.BufferGeometry | null {
  const body = new Parts();
  body.cylinder(11.5, 12.2, 2.2, 16, DARK_STEEL, { x: 0, y: 1.1, z: 0 })
    .box(4.8, 4.2, 4.8, DARK_STEEL, { x: 11.2, y: 3.2, z: 0 })
    .cylinder(1.1, 1.1, 3.5, 8, STEEL, { x: 14.5, y: 3, z: 0, rot: [0, 0, Math.PI / 2] })
    .cylinder(9.2, 10.6, 4.2, 16, DARK_STEEL, { x: 0, y: 4.2, z: 0 })
    .cylinder(9.8, 9.8, 1.4, 16, STEEL, { x: 0, y: 9.8, z: 0 })
    .cylinder(2.6, 3.2, 1.4, 12, STEEL, { x: 0, y: 26.1, z: 0 });

  for (let i = 0; i < 8; i++) {
    const band = new THREE.CylinderGeometry(9.5, 9.5, 3, 2, 1, true, i * Math.PI / 4, Math.PI / 4);
    body.add(band, i % 2 === 0 ? 0xe2b220 : 0x2d2618, { x: 0, y: 7.6, z: 0 });
  }

  for (let i = 0; i < 6; i++) {
    const yaw = i * Math.PI / 3;
    body.cylinder(0.75, 0.75, 1.2, 6, STEEL, { x: 10.2 * Math.cos(yaw), y: 2.4, z: 10.2 * Math.sin(yaw) });
  }

  const hornProfile = [[1.4, 0], [1.7, 2.5], [2.6, 5.2], [4.2, 7.2], [3.8, 7.2], [2.3, 5], [1.2, 1]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  for (const side of [-1, 1]) {
    body.add(new THREE.LatheGeometry(hornProfile, 12), DARK_STEEL,
      { x: side * 8.6, y: 6.2, z: -1.2, rot: [-Math.PI / 2, side * 0.25, 0] });
  }

  for (let i = 0; i < 4; i++) {
    const angle = (i + 0.5) * Math.PI / 2;
    const rib = [[9.5, 10], [9.6, 17], [7.8, 22.8], [3.5, 25.6], [0, 26.2]]
      .map(([r, y]) => new THREE.Vector3(r * Math.cos(angle), y, r * Math.sin(angle)));
    body.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rib), 10, 0.42, 5, false), STEEL, ORIGIN);
  }
  for (const [radius, y] of [[9.55, 14.8], [8.95, 20]]) {
    body.add(new THREE.TorusGeometry(radius, 0.38, 5, 20), STEEL, { x: 0, y, z: 0, rot: [Math.PI / 2, 0, 0] });
  }
  return body.merge();
}

function sirenRotor(): THREE.BufferGeometry | null {
  const rotor = new Parts()
    .cylinder(2.2, 2.2, 6.5, 10, 0xe76548, { x: 0, y: 15.5, z: 0 })
    .sphere(2.6, 0xffa25a, { x: 0, y: 18.8, z: 0 });
  for (const side of [-1, 1]) {
    const cup = new THREE.SphereGeometry(3.8, 10, 8, 0, Math.PI, 0.3, Math.PI - 0.6);
    rotor.add(cup, STEEL, { x: side * 1.4, y: 16.5, z: 0, rot: [0, side > 0 ? 0 : Math.PI, 0] });
  }
  return rotor.merge();
}

/** Two opposite cones of light along x, the sweep of a turning reflector. */
export function beamPair(length = BEAM_LENGTH, spread = 34, height = BEAM_HEIGHT): THREE.BufferGeometry | null {
  const cones = [-1, 1].map((side) => new THREE.CylinderGeometry(3, spread, length, 20, 6, true)
    .rotateZ(side * Math.PI / 2).translate(side * length / 2, height, 0));
  const geometry = mergeGeometries(cones);
  for (const cone of cones) cone.dispose();
  if (!geometry) return null;
  // Additive light: a black end fades out in the air instead of stopping in a hard disc.
  const at = geometry.getAttribute('position');
  const glow = Array.from({ length: at.count }, (_, i) => Math.max(0, 1 - Math.abs(at.getX(i)) / length) ** 1.5).flatMap((k) => [k, k, k]);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(glow, 3));
  return geometry;
}

export function beamMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: 0xff2a1c, vertexColors: true, opacity: 0.26, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

export function buildRoofSirens(
  items: readonly Extract<MapProp, { kind: 'alarmSiren' }>[],
  profile: QualityProfile,
  nowMs: () => number = () => performance.now(),
): PropGroup | null {
  if (items.length === 0) return null;
  const object = new THREE.Group();
  const body = sirenBody();
  const reflector = sirenRotor();
  if (!body || !reflector) return null;
  const steel = newPropMaterial();
  const dome = new THREE.LatheGeometry([[8.5, 10.4], [8.5, 15], [8.3, 19.2], [7.2, 22.4], [4.8, 24.4], [2.2, 25.2], [0.1, 25.4]]
    .map(([r, y]) => new THREE.Vector2(r, y)), 20);
  const glass = new THREE.MeshStandardMaterial({
    color: 0xb80d27, emissive: 0x680016, emissiveIntensity: 0.45,
    roughness: 0.3, transparent: true, opacity: 0.68, depthWrite: false,
  });

  const rotors = items.map(({ x, y, z }) => {
    const siren = new THREE.Group();
    siren.name = 'roof-siren';
    siren.position.set(x, y, z);
    const rotor = new THREE.Group();
    rotor.name = 'siren-rotor';
    rotor.add(new THREE.Mesh(reflector, steel));
    siren.add(new THREE.Mesh(body, steel), rotor, new THREE.Mesh(dome, glass));
    object.add(siren);
    return rotor;
  });

  let beams: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  let alarm: { startMs: number; seconds: number; from: number } | null = null;
  let angle = 0;

  function setQuality(next: QualityProfile): void {
    if (next.fx.sirenBeams === (beams.length > 0)) return;
    if (!next.fx.sirenBeams) {
      beams[0]?.geometry.dispose();
      beams[0]?.material.dispose();
      for (const beam of beams) beam.removeFromParent();
      beams = [];
      return;
    }

    const geometry = beamPair();
    if (!geometry) return;
    const material = beamMaterial();
    beams = rotors.map((rotor) => {
      const beam = new THREE.Mesh(geometry, material);
      beam.name = 'siren-beams';
      beam.visible = alarm !== null;
      rotor.add(beam);
      return beam;
    });
  }

  setQuality(profile);
  return {
    object,
    setQuality,
    startAlarm(seconds) {
      alarm = { startMs: nowMs(), seconds, from: angle };
      for (const beam of beams) beam.visible = true;
    },
    update() {
      if (!alarm) return;
      const elapsed = Math.min(alarm.seconds, (nowMs() - alarm.startMs) / 1000);
      angle = (alarm.from + ROTOR_RAD_PER_SECOND * elapsed) % (Math.PI * 2);
      for (const rotor of rotors) rotor.rotation.y = angle;
      if (elapsed < alarm.seconds) return;
      alarm = null;
      for (const beam of beams) beam.visible = false;
    },
  };
}
