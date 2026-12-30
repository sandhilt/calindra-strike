import * as THREE from 'three';
import {
  DUCT_WARN_TICKS,
  LIGHTNING_BLAST_UNITS,
  LIGHTNING_GLOW_TICKS,
  ductPulsing,
  type BaseHazards,
  type DuctKind,
  type DuctSpot,
  type DuctState,
  type LightningState,
  type LightningTarget,
  type Vec3,
} from '@calindra-strike/shared';
import {
  ColoredBuilder,
  TAU,
  budgetedCount,
  clamp01,
  hash01,
  nearEyeFade,
  writeArcSegment,
  type HazardQuality,
} from './base-hazard-shared.ts';

const DUCT_PLUME_BASE = 36;
const DUCT_ARCS_BASE = 8;
const DUCT_ARC_SEGS = 5;
const DUCT_HALF_ALONG = 62;

const BOLT_TRUNK_SEGS = 14;
const BOLT_BRANCH_SEGS = 8;
const BOLT_MAX_SEGS = BOLT_TRUNK_SEGS + BOLT_BRANCH_SEGS;
const BOLT_FLASH_S = 0.36;
const BOLT_SKY_HEIGHT_UNITS = 1100;

const ROD_MAST_COLOR = 0x8b9490;
const ROD_COPPER_COLOR = 0xd8a24a;

const DUCT_COLORS: Readonly<Record<DuctKind, number>> = {
  fire: 0xff7a1f,
  steam: 0xe8f1f4,
  shock: 0x6fc4ff,
  cold: 0xbfeaff,
  rad: 0x8fe02c,
};

/** Adds static lightning rod masts and copper finials into the shared static fixtures builder. */
export function addLightningFixtures(b: ColoredBuilder, places: BaseHazards): void {
  for (const rod of places.rods) {
    const baseY = Math.abs(rod.x) > 1800 ? 0 : 330;
    const mastH = Math.max(40, rod.y - 24 - baseY);
    b.cylinder(2.2, 4.0, mastH, 8, ROD_MAST_COLOR, { x: rod.x, y: baseY + mastH * 0.5, z: rod.z });
    b.cylinder(0.6, 1.6, 24, 8, ROD_COPPER_COLOR, { x: rod.x, y: rod.y - 12, z: rod.z });
  }
}

function buildDuctFrameGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  const dark = 0x3a403d;
  const warn = 0xd8b21e;
  for (const sign of [-1, 1] as const) {
    const z = sign * DUCT_HALF_ALONG;
    const col = sign > 0 ? warn : dark;
    b.box(3.2, 44, 3.2, col, { x: -29, y: 23, z });
    b.box(3.2, 44, 3.2, col, { x: 29, y: 23, z });
    b.box(54.4, 2.6, 3.2, col, { x: 0, y: 44.2, z });
    b.box(54.4, 1.8, 3.2, col, { x: 0, y: 1.2, z });
  }
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 === 0 ? -1 : 1;
    const sz = i < 2 ? -1 : 1;
    b.cylinder(2.6, 3.6, 6.2, 10, dark, { x: sx * 26, y: 32, z: sz * 24, rz: sx * (Math.PI / 2) });
  }
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build duct frame geometry');
  return merged;
}

function buildLightningRingGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  const outer = new THREE.RingGeometry(0.88, 1.0, 40);
  outer.rotateX(-Math.PI / 2);
  b.add(outer, 0xb8d4ff, { x: 0, y: 0, z: 0 });
  const inner = new THREE.RingGeometry(0.42, 0.50, 32);
  inner.rotateX(-Math.PI / 2);
  b.add(inner, 0xe8f2ff, { x: 0, y: 0.2, z: 0 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build lightning ring geometry');
  return merged;
}

function ductPoint(spot: DuctSpot, along: number, across: number, height: number): [number, number, number] {
  const y = spot.y + spot.rise * along + height;
  return spot.along === 'x'
    ? [spot.x + along, y, spot.z + across]
    : [spot.x + across, y, spot.z + along];
}

/**
 * Crawl-duct hazards (warning pulse before hurting, steam/gas/fire/rad plume and shock arcs) and storm lightning
 * (warning ground/rod ring before impact and forked sky-to-target bolt).
 */
export class DuctLightningHazards {
  private readonly parent: THREE.Group;
  private readonly places: BaseHazards;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly vecA = new THREE.Vector3();
  private readonly vecB = new THREE.Vector3();
  private readonly vecDir = new THREE.Vector3();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  private quality: HazardQuality;
  private seconds = 0;

  private readonly ductFrameMesh: THREE.Mesh;
  private readonly ductFrameMat: THREE.MeshStandardMaterial;
  private ductPlume: THREE.Points;
  private ductPlumeGeo: THREE.BufferGeometry;
  private ductPlumePos: Float32Array;
  private readonly ductPlumeMat: THREE.PointsMaterial;
  private ductPlumeCap = 0;
  private readonly ductArcsMesh: THREE.Mesh;
  private readonly ductArcsGeo: THREE.BufferGeometry;
  private readonly ductArcsPos: Float32Array;
  private ductActive = false;

  private readonly ringMesh: THREE.Mesh;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly boltMesh: THREE.InstancedMesh;
  private readonly boltMat: THREE.MeshBasicMaterial;
  private lastGlowTarget: LightningTarget | null = null;
  private lastStrikes = 0;
  private boltRemainingS = 0;
  private boltSeed = 0;
  private boltTarget: LightningTarget | null = null;
  private lightningActive = false;

  constructor(parent: THREE.Group, places: BaseHazards, puffTex: THREE.DataTexture, quality: HazardQuality) {
    this.parent = parent;
    this.places = places;
    this.quality = quality;

    const ductFrameGeo = this.trackGeo(buildDuctFrameGeometry());
    this.ductFrameMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0.55,
      emissive: 0xff7a1f,
      emissiveIntensity: 0,
    }));
    this.ductFrameMesh = new THREE.Mesh(ductFrameGeo, this.ductFrameMat);
    this.ductFrameMesh.name = 'duct-frame';
    this.ductFrameMesh.visible = false;
    this.ductFrameMesh.frustumCulled = false;
    this.parent.add(this.ductFrameMesh);

    this.ductPlumeMat = this.trackMat(new THREE.PointsMaterial({
      size: 40,
      map: puffTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }));
    const builtPlume = this.buildPlume(budgetedCount(DUCT_PLUME_BASE, quality.particleScale));
    this.ductPlume = builtPlume.points;
    this.ductPlumeGeo = builtPlume.geo;
    this.ductPlumePos = builtPlume.pos;
    this.ductPlumeCap = builtPlume.cap;
    this.parent.add(this.ductPlume);

    this.ductArcsPos = new Float32Array(DUCT_ARCS_BASE * DUCT_ARC_SEGS * 18);
    this.ductArcsGeo = this.trackGeo(new THREE.BufferGeometry());
    this.ductArcsGeo.setAttribute('position', new THREE.BufferAttribute(this.ductArcsPos, 3).setUsage(THREE.DynamicDrawUsage));
    const arcMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0xcdeeff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.ductArcsMesh = new THREE.Mesh(this.ductArcsGeo, arcMat);
    this.ductArcsMesh.name = 'duct-arcs';
    this.ductArcsMesh.visible = false;
    this.ductArcsMesh.frustumCulled = false;
    this.parent.add(this.ductArcsMesh);

    const ringGeo = this.trackGeo(buildLightningRingGeometry());
    this.ringMat = this.trackMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
    this.ringMesh.name = 'lightning-ring';
    this.ringMesh.visible = false;
    this.ringMesh.frustumCulled = false;
    this.parent.add(this.ringMesh);

    const boltGeo = this.trackGeo(new THREE.CylinderGeometry(1, 1, 1, 5));
    this.boltMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0xeaf0ff,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    this.boltMesh = new THREE.InstancedMesh(boltGeo, this.boltMat, BOLT_MAX_SEGS);
    this.boltMesh.name = 'lightning-bolt';
    this.boltMesh.count = 0;
    this.boltMesh.visible = false;
    this.boltMesh.frustumCulled = false;
    this.boltMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parent.add(this.boltMesh);
  }

  setQuality(quality: HazardQuality): void {
    this.quality = quality;
    const nextPlume = budgetedCount(DUCT_PLUME_BASE, quality.particleScale);
    if (nextPlume !== this.ductPlumeCap) {
      const wasVisible = this.ductPlume.visible;
      this.ductPlume.removeFromParent();
      this.ductPlumeGeo.dispose();
      const built = this.buildPlume(nextPlume);
      this.ductPlume = built.points;
      this.ductPlumeGeo = built.geo;
      this.ductPlumePos = built.pos;
      this.ductPlumeCap = built.cap;
      this.ductPlume.visible = wasVisible;
      this.parent.add(this.ductPlume);
    }
  }

  update(
    duct: DuctState | undefined,
    lightning: LightningState | undefined,
    lightningStrike: LightningTarget | null | undefined,
    powered: boolean,
    dt: number,
    eye: Vec3,
  ): void {
    const ductOn = duct !== undefined && duct.phase === 'running';
    const lightOn = lightningStrike != null
      || (lightning !== undefined && (lightning.phase === 'glow' || lightning.strikes > this.lastStrikes))
      || this.boltRemainingS > 0;
    if (ductOn || lightOn) this.seconds += dt;

    this.updateDuct(ductOn ? duct : undefined, powered, eye);
    this.updateLightning(lightning, lightningStrike ?? null, dt);
  }

  dispose(): void {
    this.ductFrameMesh.removeFromParent();
    this.ductPlume.removeFromParent();
    this.ductPlumeGeo.dispose();
    this.ductArcsMesh.removeFromParent();
    this.ringMesh.removeFromParent();
    this.boltMesh.removeFromParent();
    this.boltMesh.dispose();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
  }

  private updateDuct(duct: Extract<DuctState, { phase: 'running' }> | undefined, powered: boolean, eye: Vec3): void {
    if (!duct || duct.spot < 0 || duct.spot >= this.places.ducts.length) {
      if (!this.ductActive) return;
      this.ductActive = false;
      this.ductFrameMesh.visible = false;
      this.ductPlume.visible = false;
      this.ductArcsMesh.visible = false;
      return;
    }

    this.ductActive = true;
    const spot = this.places.ducts[duct.spot];
    const kind = duct.kind;
    const warn = duct.age < DUCT_WARN_TICKS;
    const shockBlocked = kind === 'shock' && !powered;
    const pulsing = !shockBlocked && ductPulsing(duct);
    const colorHex = DUCT_COLORS[kind];

    const warnPulse = 0.35 + 0.35 * Math.sin(this.seconds * 16);
    const strength = pulsing ? 1 : warn ? warnPulse : 0.14;

    this.ductFrameMesh.visible = true;
    this.ductFrameMesh.position.set(spot.x, spot.y, spot.z);
    const pitch = Math.atan(spot.rise);
    this.ductFrameMesh.rotation.set(
      spot.along === 'z' ? -pitch : 0,
      spot.along === 'x' ? Math.PI / 2 : 0,
      spot.along === 'x' ? pitch : 0,
      'YXZ',
    );
    this.ductFrameMat.emissive.setHex(colorHex);
    this.ductFrameMat.emissiveIntensity = shockBlocked ? 0.08 : strength * 1.1;

    const showPlume = !shockBlocked && (kind !== 'shock' || warn || pulsing);
    this.ductPlume.visible = showPlume;
    if (showPlume) {
      this.ductPlumeMat.color.setHex(colorHex);
      this.ductPlumeMat.opacity = clamp01(strength * (kind === 'fire' ? 0.9 : 0.65));
      this.ductPlumeMat.size = kind === 'shock' ? 22 : 42;
      const speed = kind === 'rad' ? 0.45 : 1.35;
      for (let i = 0; i < this.ductPlumeCap; i++) {
        const life = (hash01(i, 263) + this.seconds * speed) % 1;
        const along = (hash01(i, 269) - 0.5) * 2 * DUCT_HALF_ALONG * 0.92;
        const across = (life - 0.5) * 52 * (i % 2 === 0 ? 1 : -1);
        const height = 10 + hash01(i, 271) * 28;
        const [x, y, z] = ductPoint(spot, along, across, height);
        const o = i * 3;
        this.ductPlumePos[o] = x;
        this.ductPlumePos[o + 1] = y + (1 - nearEyeFade(x, y, z, eye, 42)) * 2;
        this.ductPlumePos[o + 2] = z;
      }
      this.ductPlumeGeo.attributes.position.needsUpdate = true;
    }

    const stepIdx = Math.floor(this.seconds * 20);
    const showArcs = kind === 'shock' && powered && (pulsing || (warn && hash01(stepIdx, 277) < 0.55));
    this.ductArcsMesh.visible = showArcs;
    if (showArcs) {
      const arcs = budgetedCount(DUCT_ARCS_BASE, this.quality.particleScale);
      let offset = 0;
      for (let i = 0; i < arcs; i++) {
        let along = (hash01(stepIdx * 19 + i, 281) - 0.5) * DUCT_HALF_ALONG * 1.8;
        let ang = hash01(stepIdx * 23 + i, 283) * TAU;
        let [ax, ay, az] = ductPoint(spot, along, Math.cos(ang) * 26, 23 + Math.sin(ang) * 18);
        for (let s = 0; s < DUCT_ARC_SEGS; s++) {
          along += (hash01(stepIdx * 37 + i * 5 + s, 293) - 0.5) * 32;
          ang += 0.45 + hash01(stepIdx * 41 + i * 5 + s, 307) * 0.9;
          const [bx, by, bz] = ductPoint(spot, along, Math.cos(ang) * 26, 23 + Math.sin(ang) * 18);
          offset = writeArcSegment(this.ductArcsPos, offset, ax, ay, az, bx, by, bz, pulsing ? 1.2 : 0.8);
          ax = bx; ay = by; az = bz;
        }
      }
      this.ductArcsGeo.setDrawRange(0, offset / 3);
      this.ductArcsGeo.attributes.position.needsUpdate = true;
    }
  }

  private updateLightning(
    lightning: LightningState | undefined,
    explicitStrike: LightningTarget | null,
    dt: number,
  ): void {
    if (!lightning && !explicitStrike && this.boltRemainingS <= 0) {
      if (!this.lightningActive) return;
      this.lightningActive = false;
      this.ringMesh.visible = false;
      this.boltMesh.visible = false;
      this.boltMesh.count = 0;
      this.lastGlowTarget = null;
      this.lastStrikes = 0;
      return;
    }

    this.lightningActive = true;

    if (lightning && lightning.phase === 'glow') {
      this.lastGlowTarget = lightning.target;
      this.lastStrikes = lightning.strikes;
      const progress = clamp01(lightning.age / Math.max(1, LIGHTNING_GLOW_TICKS));
      const radius = lightning.target.kind === 'ground' ? LIGHTNING_BLAST_UNITS : 38;
      this.ringMesh.visible = true;
      this.ringMesh.position.set(lightning.target.at.x, lightning.target.at.y + 1.8, lightning.target.at.z);
      this.ringMesh.scale.set(radius, 1, radius);
      this.ringMat.opacity = clamp01(0.35 + 0.55 * progress + 0.15 * Math.sin(this.seconds * 28));
    } else {
      this.ringMesh.visible = false;
    }

    let struck: LightningTarget | null = explicitStrike;
    if (!struck && lightning && lightning.strikes > this.lastStrikes) {
      struck = this.lastGlowTarget ?? this.fallbackRodTarget(lightning.strikes - 1);
      this.lastStrikes = lightning.strikes;
      this.lastGlowTarget = null;
    } else if (lightning && lightning.phase === 'quiet') {
      this.lastStrikes = lightning.strikes;
    }

    if (struck) {
      this.boltTarget = struck;
      this.boltRemainingS = BOLT_FLASH_S;
      this.boltSeed = (this.boltSeed + 1) % 997;
      this.buildBoltInstances(struck, this.boltSeed);
    }

    if (this.boltRemainingS > 0 && this.boltTarget) {
      this.boltRemainingS = Math.max(0, this.boltRemainingS - dt);
      const life = clamp01(this.boltRemainingS / BOLT_FLASH_S);
      this.boltMesh.visible = life > 0.01;
      this.boltMat.opacity = life;
      if (!this.boltMesh.visible) {
        this.boltMesh.count = 0;
        this.boltTarget = null;
      }
    } else if (this.boltMesh.visible) {
      this.boltMesh.visible = false;
      this.boltMesh.count = 0;
      this.boltTarget = null;
    }
  }

  private fallbackRodTarget(strikeIndex: number): LightningTarget | null {
    if (this.places.rods.length === 0) return null;
    const rod = Math.abs(strikeIndex) % this.places.rods.length;
    return { kind: 'rod', rod, at: this.places.rods[rod] };
  }

  private buildBoltInstances(target: LightningTarget, seed: number): void {
    const end = target.at;
    const topX = end.x + (hash01(seed, 311) - 0.5) * 260;
    const topY = end.y + BOLT_SKY_HEIGHT_UNITS;
    const topZ = end.z + (hash01(seed, 313) - 0.5) * 260;
    const branchBudget = budgetedCount(BOLT_BRANCH_SEGS, this.quality.particleScale);
    let slot = 0;
    let branchesPlaced = 0;
    let ax = topX;
    let ay = topY;
    let az = topZ;

    for (let i = 1; i <= BOLT_TRUNK_SEGS; i++) {
      const u = i / BOLT_TRUNK_SEGS;
      const jitter = i < BOLT_TRUNK_SEGS ? 88 : 0;
      const bx = topX + (end.x - topX) * u + (hash01(seed * 29 + i, 317) - 0.5) * jitter;
      const by = topY + (end.y - topY) * u;
      const bz = topZ + (end.z - topZ) * u + (hash01(seed * 31 + i, 331) - 0.5) * jitter;
      this.placeBoltSegment(slot++, ax, ay, az, bx, by, bz, target.kind === 'ground' ? 4.2 : 3.2);

      if (i < BOLT_TRUNK_SEGS - 1 && branchesPlaced < branchBudget && i % 2 === 1) {
        const fx = bx + (hash01(seed * 37 + i, 337) - 0.5) * 220;
        const fy = by - (95 + hash01(seed * 41 + i, 347) * 90);
        const fz = bz + (hash01(seed * 43 + i, 349) - 0.5) * 220;
        this.placeBoltSegment(slot++, bx, by, bz, fx, fy, fz, 1.7);
        branchesPlaced++;
      }
      ax = bx; ay = by; az = bz;
    }
    this.boltMesh.count = slot;
    this.boltMesh.visible = slot > 0;
    this.boltMesh.instanceMatrix.needsUpdate = true;
  }

  private placeBoltSegment(
    slot: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    radius: number,
  ): void {
    if (slot >= BOLT_MAX_SEGS) return;
    this.vecA.set(ax, ay, az);
    this.vecB.set(bx, by, bz);
    this.vecDir.subVectors(this.vecB, this.vecA);
    const len = this.vecDir.length();
    if (len < 1e-4) return;
    this.dummy.position.addVectors(this.vecA, this.vecB).multiplyScalar(0.5);
    this.dummy.quaternion.setFromUnitVectors(this.upAxis, this.vecDir.normalize());
    this.dummy.scale.set(radius, len, radius);
    this.dummy.updateMatrix();
    this.boltMesh.setMatrixAt(slot, this.dummy.matrix);
  }

  private buildPlume(cap: number): { points: THREE.Points; geo: THREE.BufferGeometry; pos: Float32Array; cap: number } {
    const pos = new Float32Array(cap * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geo, this.ductPlumeMat);
    points.name = 'duct-plume';
    points.visible = false;
    points.frustumCulled = false;
    return { points, geo, pos, cap };
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.ownedGeometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.ownedMaterials.push(mat);
    return mat;
  }
}
