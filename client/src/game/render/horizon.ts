import type { MapDef } from '@calindra-strike/shared';
import * as THREE from 'three';
import { buildBaseHorizon } from './base-horizon.ts';

/** How much steeper than a flat silhouette a sunlit painted one darkens, so pale rock never outshines the night ground. */
const PAINTED_DIM_POWER = 2.2;
const MOONLIGHT = new THREE.Color(0.7, 0.85, 1.25);
const DAYLIGHT = new THREE.Color(1, 1, 1);
const tint = new THREE.Color();

/** Darkens a silhouette with the day cycle: `share` is `look.scenery`, 1 in full daylight. Painted rock also turns to moonlight. */
export function dimHorizon(mat: THREE.MeshBasicMaterial, base: THREE.Color, share: number): void {
  mat.color.copy(base);
  if (!mat.vertexColors) mat.color.multiplyScalar(share);
  else mat.color.multiply(tint.lerpColors(MOONLIGHT, DAYLIGHT, share)).multiplyScalar(share ** PAINTED_DIM_POWER);
}

/** Distant silhouettes: desert mesas for Base Militar, a skyline for the office, mountains for the rest. */
export function horizon(map: MapDef): THREE.Object3D {
  if (map.id === 'base') return buildBaseHorizon();
  const g = new THREE.Group();
  const seedRand = (s: number) => () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const r = seedRand(map.id.length * 7919 + 13);
  if (map.id === 'escritorio') {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#8a9bb3', roughness: 1 });
    const count = 140;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.05;
      const rad = 3400 + r() * 2200;
      const w = 160 + r() * 380;
      const h = 300 + r() ** 2 * 2200;
      m4.compose(
        new THREE.Vector3(Math.cos(a) * rad, -40, Math.sin(a) * rad),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * Math.PI, 0)),
        new THREE.Vector3(w, h, 160 + r() * 300),
      );
      inst.setMatrixAt(i, m4);
    }
    g.add(inst);
    return g;
  }
  for (const [rad, col, amp] of [
    [5600, '#5a4560', 1300],
    [4300, '#3a2f3d', 800],
  ] as const) {
    const n = 160;
    const pos: number[] = [];
    const idx: number[] = [];
    let hPrev = 0.5;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      hPrev = Math.max(0.15, Math.min(1, hPrev + (r() - 0.5) * 0.5));
      const h = i === n ? pos[1 + 3 * 1] : hPrev * amp + 150;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      pos.push(x, -60, z, x, h, z);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    g.add(mesh);
  }
  return g;
}
