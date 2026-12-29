import * as THREE from 'three';
import type { SmokeLook } from './prop-motion.ts';
import {
  DENSE_CRATER_LIT,
  DENSE_PUFFS,
  DENSE_SOOT_TINT,
  densePuffPose,
  denseNearFade,
  denseSizeUnits,
  type DenseEye,
  type DensePuffPose,
  type DenseSource,
} from './dense-smoke.ts';

const CLOUD_PIXELS = 64;

/** One billow of smoke: a full body with a ragged edge, darker in its folds. Four rings of lobes make it, with no file and no randomness. */
function cloudTexture(): THREE.DataTexture {
  const pixels = new Uint8Array(CLOUD_PIXELS * CLOUD_PIXELS * 4);
  for (let y = 0; y < CLOUD_PIXELS; y++) {
    for (let x = 0; x < CLOUD_PIXELS; x++) {
      const u = ((x + 0.5) / CLOUD_PIXELS) * 2 - 1;
      const v = ((y + 0.5) / CLOUD_PIXELS) * 2 - 1;
      const turn = Math.atan2(v, u);
      const folds = 0.5 * Math.sin(5.1 * u + 2.3 * Math.sin(4.3 * v + 1)) + 0.5 * Math.sin(6.7 * v + 2.1 * Math.sin(5.9 * u + 2));
      const edge = Math.hypot(u, v) + 0.07 * Math.sin(5 * turn + 1.3) + 0.05 * Math.sin(9 * turn) + 0.06 * folds;
      const body = THREE.MathUtils.smoothstep(0.92 - edge, 0, 0.55);
      const light = 0.78 + 0.22 * folds;
      const i = (y * CLOUD_PIXELS + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(255 * light);
      pixels[i + 3] = Math.round(255 * body);
    }
  }
  const texture = new THREE.DataTexture(pixels, CLOUD_PIXELS, CLOUD_PIXELS, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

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
  private readonly sizes: Float32Array;
  private readonly sizeAttr: THREE.BufferAttribute;
  /** 1 over the crater, whose lava lights the column's foot; 0 over a smokestack. */
  private readonly craterLight: number;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly puff: DensePuffPose = { x: 0, y: 0, z: 0, alpha: 0, shade: 0, size: 1, lit: 0 };
  private readonly sources: readonly DenseSource[];
  private readonly look: SmokeLook;
  private readonly baseSize: number;
  private seconds = 0;

  constructor(sources: readonly DenseSource[], baseSize: number, look: SmokeLook, craterLight: number) {
    this.craterLight = craterLight;
    this.sources = sources;
    this.look = look;
    this.baseSize = baseSize;
    const count = sources.length * DENSE_PUFFS;
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 4);
    this.posAttr = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.colors, 4).setUsage(THREE.DynamicDrawUsage);
    this.sizes = new Float32Array(count);
    this.sizeAttr = new THREE.BufferAttribute(this.sizes, 1).setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('puffSize', this.sizeAttr);
    geometry.setAttribute('position', this.posAttr);
    geometry.setAttribute('color', this.colAttr);
    // Not fogged, as the wisp: the haze would lift the soot to the sky's grey.
    this.material = new THREE.PointsMaterial({
      size: baseSize,
      map: cloudTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('uniform float size;', 'uniform float size;\nattribute float puffSize;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * puffSize;')
        .replace('void main() {', 'varying float vTurn;\nvoid main() {\n  vTurn = float(gl_VertexID) * 2.4;');
      // Each puff turns the one cloud picture by its own angle, so the column never reads as a stamp repeated.
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying float vTurn;\nvoid main() {')
        .replace('#include <map_particle_fragment>', 'vec2 turned = mat2(cos(vTurn), sin(vTurn), -sin(vTurn), cos(vTurn)) * (gl_PointCoord - 0.5) + 0.5;\ndiffuseColor *= texture2D(map, turned);');
    };
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
    // Drawn over the wisp, which is at 7.
    this.points.renderOrder = 8;
  }

  /** Advances the puffs and poses them at density `share` (0..1), fading any that are near `eye`. */
  update(dt: number, share: number, eye: DenseEye): void {
    this.seconds += dt;
    this.material.size = denseSizeUnits(this.baseSize, share);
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
        this.sizes[k] = this.puff.size;
        const lit = this.puff.lit * this.craterLight;
        for (let c = 0; c < 3; c++) this.colors[k * 4 + c] = this.puff.shade * DENSE_SOOT_TINT[c] * (1 - lit) + DENSE_CRATER_LIT[c] * lit;
      }
    }
    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
  }
}
