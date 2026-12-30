import * as THREE from 'three';
import type { Vec3 } from '@calindra-strike/shared';
import { TAU, hash01 } from './base-hazard-shared.ts';
import { GLASS_RADIUS } from './base-reward-models.ts';

/** Pure description of rising bubbles in a vertical glass liquid column. */
export interface BubbleSpec {
  readonly count: number;
  readonly minRadius: number;
  readonly maxRadius: number;
  readonly radialMin: number;
  readonly radialMax: number;
  readonly bottomY: number;
  readonly topY: number;
  readonly speedMin: number;
  readonly speedMax: number;
  readonly wobble: number;
  readonly seedOffset: number;
}

/** Local position and radius of one bubble, reused to avoid per-frame allocations. */
export interface BubblePose {
  x: number;
  y: number;
  z: number;
  r: number;
}

/** Matches the preview specimen tank's 24 bubbles (`base3d.html:4891`), safely inside the vessel's inner water wall and flanges. */
export const TANK_BUBBLE_SPEC: BubbleSpec = {
  count: 24,
  minRadius: 0.8,
  maxRadius: 2.3,
  radialMin: 18,
  radialMax: Math.min(46, GLASS_RADIUS - 3.5),
  bottomY: 36,
  topY: 120,
  speedMin: 0.08,
  speedMax: 0.16,
  wobble: 0.04,
  seedOffset: 909,
};

/** Writes the deterministic position and radius of bubble `index` at `seconds` into `out`. */
export function bubblePose(index: number, seconds: number, spec: BubbleSpec, out: BubblePose): void {
  const s = spec.seedOffset;
  const angle = hash01(index, s) * TAU;
  const reach = spec.radialMin + (spec.radialMax - spec.radialMin) * hash01(index, s + 1);
  const speed = spec.speedMin + (spec.speedMax - spec.speedMin) * hash01(index, s + 2);
  const phase = hash01(index, s + 3);
  const raw = seconds * speed + phase;
  const risen = raw - Math.floor(raw);
  const drift = angle + Math.sin(seconds * 0.9 + index) * spec.wobble;
  out.x = Math.cos(drift) * reach;
  out.y = spec.bottomY + risen * (spec.topY - spec.bottomY);
  out.z = Math.sin(drift) * reach;
  out.r = spec.minRadius + (spec.maxRadius - spec.minRadius) * hash01(index, s + 4);
}

/**
 * Rising bubbles inside the specimen tank: one `InstancedMesh` draw call, animated purely from scene time with zero
 * per-frame allocations. Built only on tiers that build the tank's glass layer (`profile.neonWash`).
 */
export class TankBubbles {
  readonly mesh: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly spec: BubbleSpec;
  private readonly matrix = new THREE.Matrix4();
  private readonly pose: BubblePose = { x: 0, y: 0, z: 0, r: 1 };
  private disposed = false;

  constructor(tank: Vec3, spec: BubbleSpec = TANK_BUBBLE_SPEC) {
    this.spec = spec;
    const geometry = new THREE.SphereGeometry(1, 6, 5);
    const material = new THREE.MeshBasicMaterial({
      color: 0x9ff0dc,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, spec.count);
    this.mesh.name = 'reward-tank-bubbles';
    this.mesh.position.set(tank.x, tank.y, tank.z);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.update(0);
  }

  setVisible(visible: boolean): void {
    this.mesh.visible = visible;
  }

  update(seconds: number): void {
    if (this.disposed) return;
    const { spec, matrix, pose, mesh } = this;
    for (let i = 0; i < spec.count; i++) {
      bubblePose(i, seconds, spec, pose);
      matrix.makeScale(pose.r, pose.r, pose.r).setPosition(pose.x, pose.y, pose.z);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mesh.removeFromParent();
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
