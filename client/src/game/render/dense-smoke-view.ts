import * as THREE from 'three';
import { plumeLitShare, type SmokeLook } from './prop-motion.ts';
import {
  DENSE_CRATER_LIT,
  DENSE_PUFFS,
  DENSE_SOOT_TINT,
  densePuffPose,
  denseNearFade,
  denseRiseUnits,
  denseSizeUnits,
  type DenseEye,
  type DensePuffPose,
  type DenseSource,
} from './dense-smoke.ts';

/**
 * The eruption's dense soot for one set of sources (the crater, or the smokestacks): `DENSE_PUFFS` points per source, posed
 * each frame by the pure rules. The props build it only while an eruption raises the density above zero, and dispose it when
 * the density is back at zero, so quiet costs nothing.
 */
export class DenseSmoke {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly material: THREE.PointsMaterial;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly puff: DensePuffPose = { x: 0, y: 0, z: 0, alpha: 0, shade: 0 };
  private readonly sources: readonly DenseSource[];
  private readonly look: SmokeLook;
  private readonly baseSize: number;
  private seconds = 0;

  constructor(sources: readonly DenseSource[], baseSize: number, look: SmokeLook, texture: () => THREE.Texture) {
    this.sources = sources;
    this.look = look;
    this.baseSize = baseSize;
    const count = sources.length * DENSE_PUFFS;
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 4);
    this.posAttr = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.colors, 4).setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.posAttr);
    geometry.setAttribute('color', this.colAttr);
    // Not fogged, as the wisp: the haze would lift the soot to the sky's grey.
    this.material = new THREE.PointsMaterial({
      size: baseSize,
      map: texture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    // Drawn over the wisp, which is at 7.
    this.points.renderOrder = 8;
  }

  /** Advances the puffs and poses them at density `share` (0..1), fading any that are near `eye`. */
  update(dt: number, share: number, eye: DenseEye): void {
    this.seconds += dt;
    this.material.size = denseSizeUnits(this.baseSize, share);
    const rise = denseRiseUnits(this.look, share);
    for (let n = 0; n < this.sources.length; n++) {
      const v = this.sources[n];
      for (let i = 0; i < DENSE_PUFFS; i++) {
        densePuffPose(this.puff, i, this.seconds, v.radius, this.look, share);
        const x = v.x + this.puff.x;
        const y = v.y + this.puff.y;
        const z = v.z + this.puff.z;
        const k = n * DENSE_PUFFS + i;
        this.positions[k * 3] = x;
        this.positions[k * 3 + 1] = y;
        this.positions[k * 3 + 2] = z;
        this.colors[k * 4 + 3] = this.puff.alpha * denseNearFade(Math.hypot(x - eye.x, y - eye.y, z - eye.z));
        const lit = plumeLitShare(this.puff.y / rise);
        for (let c = 0; c < 3; c++) this.colors[k * 4 + c] = this.puff.shade * DENSE_SOOT_TINT[c] * (1 - lit) + DENSE_CRATER_LIT[c] * lit;
      }
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
  }
}
