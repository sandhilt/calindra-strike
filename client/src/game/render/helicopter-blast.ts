import * as THREE from 'three';
import type { Vec3 } from '@calindra-strike/shared';

/**
 * The blast when the rescue helicopter blows up: a ring that runs out over the pad and a few dark pieces thrown off it.
 * Look only. The rules hold the damage; this shows where it happened. Tuning values in units and seconds.
 */

const RING_START_UNITS = 30;
const RING_END_UNITS = 260;
const RING_SECONDS = 0.9;
/** The ring sits just above the pad's top face, so the two never share a plane. */
const RING_HEIGHT_UNITS = 6;
const RING_COLOR = 0xffb060;

const DEBRIS_LIFE_SECONDS = 2.2;
const DEBRIS_SIZE_MIN_UNITS = 5;
const DEBRIS_SIZE_SPAN_UNITS = 9;
const DEBRIS_SPEED_MIN_UNITS = 160;
const DEBRIS_SPEED_SPAN_UNITS = 320;
const DEBRIS_RISE_UNITS = 240;
const DEBRIS_SPIN_RAD_PER_S = 9;
/** The game's own gravity (`shared/src/sim.ts`), so the pieces fall as a player does. */
const GRAVITY_UNITS_PER_S2 = 800;
const DEBRIS_COLORS: readonly number[] = [0x1b1a18, 0x3f4a2e, 0x596640, 0x696e68, 0x292825];

const RAD_PER_TURN = Math.PI * 2;
const HIDDEN_SCALE = 0;

/** A pile of pieces, one instanced mesh, moved on the CPU each frame with no allocation. */
class DebrisField {
  readonly mesh: THREE.InstancedMesh;
  private readonly count: number;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly pz: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly vz: Float32Array;
  private readonly spin: Float32Array;
  private readonly size: Float32Array;
  private readonly life: Float32Array;
  private readonly dummy = new THREE.Object3D();

  constructor(count: number) {
    this.count = count;
    const material = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.2 });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, count);
    this.mesh.name = 'helicopter-debris';
    this.mesh.frustumCulled = false;
    this.mesh.count = count;
    this.px = new Float32Array(count);
    this.py = new Float32Array(count);
    this.pz = new Float32Array(count);
    this.vx = new Float32Array(count);
    this.vy = new Float32Array(count);
    this.vz = new Float32Array(count);
    this.spin = new Float32Array(count);
    this.size = new Float32Array(count);
    this.life = new Float32Array(count);
    const colour = new THREE.Color();
    for (let i = 0; i < count; i++) {
      colour.setHex(DEBRIS_COLORS[i % DEBRIS_COLORS.length] ?? 0);
      this.mesh.setColorAt(i, colour);
      this.life[i] = 0;
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.hideAll();
  }

  launch(origin: Vec3): void {
    for (let i = 0; i < this.count; i++) {
      const angle = Math.random() * RAD_PER_TURN;
      const speed = DEBRIS_SPEED_MIN_UNITS + Math.random() * DEBRIS_SPEED_SPAN_UNITS;
      this.px[i] = origin.x;
      this.py[i] = origin.y + RING_HEIGHT_UNITS;
      this.pz[i] = origin.z;
      this.vx[i] = Math.cos(angle) * speed;
      this.vz[i] = Math.sin(angle) * speed;
      this.vy[i] = DEBRIS_RISE_UNITS * (0.5 + Math.random());
      this.spin[i] = DEBRIS_SPIN_RAD_PER_S * (0.5 + Math.random());
      this.size[i] = DEBRIS_SIZE_MIN_UNITS + Math.random() * DEBRIS_SIZE_SPAN_UNITS;
      this.life[i] = DEBRIS_LIFE_SECONDS * (0.6 + 0.4 * Math.random());
    }
  }

  step(dt: number): void {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i] = this.life[i]! - dt;
      this.vy[i] = this.vy[i]! - GRAVITY_UNITS_PER_S2 * dt;
      this.px[i] = this.px[i]! + this.vx[i]! * dt;
      this.py[i] = this.py[i]! + this.vy[i]! * dt;
      this.pz[i] = this.pz[i]! + this.vz[i]! * dt;
      this.dummy.position.set(this.px[i]!, this.py[i]!, this.pz[i]!);
      this.dummy.rotation.set(this.spin[i]! * this.life[i]!, this.spin[i]! * 0.7 * this.life[i]!, 0);
      this.dummy.scale.setScalar(this.life[i]! > 0 ? this.size[i]! : HIDDEN_SCALE);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private hideAll(): void {
    this.dummy.position.set(0, 0, 0);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.setScalar(HIDDEN_SCALE);
    this.dummy.updateMatrix();
    for (let i = 0; i < this.count; i++) this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

export class HelicopterBlast {
  readonly group = new THREE.Group();
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ring: THREE.Mesh;
  private debris: DebrisField | null = null;
  /** Seconds since the blast went off, or Infinity while there is none to show. */
  private age = Infinity;
  private disposed = false;

  constructor(debrisCount: number) {
    this.group.name = 'helicopter-blast';
    this.ringMat = new THREE.MeshBasicMaterial({
      color: RING_COLOR, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), this.ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.group.add(this.ring);
    this.setDebrisCount(debrisCount);
  }

  /** Builds the pieces when the tier has them, and takes them away when it does not. */
  setDebrisCount(count: number): void {
    if (this.disposed) return;
    this.debris?.dispose();
    this.debris = null;
    if (count <= 0) return;
    this.debris = new DebrisField(count);
    this.group.add(this.debris.mesh);
  }

  trigger(at: Vec3): void {
    if (this.disposed) return;
    this.age = 0;
    this.ring.position.set(at.x, at.y + RING_HEIGHT_UNITS, at.z);
    this.debris?.launch(at);
  }

  update(dt: number): void {
    if (this.disposed || this.age === Infinity) return;
    this.age += Math.max(0, dt);
    const share = Math.min(1, this.age / RING_SECONDS);
    if (share < 1) {
      this.ring.visible = true;
      const radius = RING_START_UNITS + (RING_END_UNITS - RING_START_UNITS) * Math.sqrt(share);
      this.ring.scale.setScalar(radius);
      this.ringMat.opacity = 0.9 * (1 - share);
    } else {
      this.ring.visible = false;
    }
    this.debris?.step(dt);
    if (this.age > DEBRIS_LIFE_SECONDS * 1.6) this.age = Infinity;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.debris?.dispose();
    this.debris = null;
    this.ring.geometry.dispose();
    this.ringMat.dispose();
  }
}
