import * as THREE from 'three';
import {
  MINE_REARM_TICKS,
  TICK_RATE,
  type BaseHazards,
  type MineState,
} from '@calindra-strike/shared';
import { FireSheets } from './base-flames.ts';
import {
  ColoredBuilder,
  GOLDEN_ANGLE,
  budgetedCount,
  clamp01,
  hash01,
  type HazardQuality,
  type ScorchPool,
} from './base-hazard-shared.ts';

const MINE_BLAST_MAX_ACTIVE = 4;
const MINE_FIRE_PER_BLAST = 5;
const MINE_SAND_BASE = 48;
const MINE_BLAST_FIRE_S = 0.6;
const MINE_BLAST_SAND_S = 3.2;

const MINE_BODY_COLOR = 0x555b42;
const MINE_PLATE_COLOR = 0x2a2d24;
const MINE_PRONG_COLOR = 0x7c8276;

function buildMineGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(12.2, 13.6, 6.2, 14, MINE_BODY_COLOR, { x: 0, y: 3.1, z: 0 });
  b.cylinder(7.6, 8.4, 2.2, 12, MINE_PLATE_COLOR, { x: 0, y: 7.4, z: 0 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    b.cylinder(0.8, 0.9, 2.2, 6, MINE_PRONG_COLOR, { x: Math.cos(a) * 5.2, y: 9.6, z: Math.sin(a) * 5.2 });
  }
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build mine geometry');
  return merged;
}

/**
 * Desert minefield: low anti-personnel discs half-buried in the sand, red blink LEDs on armed/fused mines, and
 * expanding blast fireballs with kicked-up desert sand plumes on detonation.
 */
export class MinefieldHazards {
  private readonly parent: THREE.Group;
  private readonly places: BaseHazards;
  private readonly scorches: ScorchPool;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly dummy = new THREE.Object3D();

  private quality: HazardQuality;
  private seconds = 0;

  private readonly minesMesh: THREE.InstancedMesh | null = null;
  private readonly mineLedsMesh: THREE.InstancedMesh | null = null;
  private readonly minePhases: Uint8Array;
  private readonly mineBlastFire: FireSheets;
  private mineBlastSand: THREE.Points;
  private mineBlastSandGeo: THREE.BufferGeometry;
  private mineBlastSandPos: Float32Array;
  private mineBlastSandCol: Float32Array;
  private readonly mineBlastSandMat: THREE.PointsMaterial;
  private mineBlastSandCap = 0;
  private minesActive = false;
  private lastLedKey = '';
  private mineBlastActive = false;

  constructor(
    parent: THREE.Group,
    places: BaseHazards,
    puffTex: THREE.DataTexture,
    scorches: ScorchPool,
    quality: HazardQuality,
  ) {
    this.parent = parent;
    this.places = places;
    this.scorches = scorches;
    this.quality = quality;
    this.minePhases = new Uint8Array(places.mines.length);

    if (places.mines.length > 0) {
      const mineGeo = this.trackGeo(buildMineGeometry());
      const mineMat = this.trackMat(new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.25,
      }));
      const mines = new THREE.InstancedMesh(mineGeo, mineMat, places.mines.length);
      mines.name = 'hazards-mines';
      mines.frustumCulled = false;
      for (let i = 0; i < places.mines.length; i++) this.placeMine(mines, i, true);
      mines.instanceMatrix.needsUpdate = true;
      this.minesMesh = mines;
      this.parent.add(mines);

      const ledGeo = this.trackGeo(new THREE.SphereGeometry(1.6, 6, 5));
      const ledMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
      const leds = new THREE.InstancedMesh(ledGeo, ledMat, places.mines.length);
      leds.name = 'hazards-mine-leds';
      leds.count = 0;
      leds.visible = false;
      leds.frustumCulled = false;
      leds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.mineLedsMesh = leds;
      this.parent.add(leds);
    }

    this.mineBlastFire = new FireSheets('mine-blast-fire', MINE_BLAST_MAX_ACTIVE * MINE_FIRE_PER_BLAST);
    this.parent.add(this.mineBlastFire.mesh);

    this.mineBlastSandMat = this.trackMat(new THREE.PointsMaterial({
      size: 74,
      map: puffTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }));
    const builtSand = this.buildSandPoints(budgetedCount(MINE_SAND_BASE, quality.particleScale));
    this.mineBlastSand = builtSand.points;
    this.mineBlastSandGeo = builtSand.geo;
    this.mineBlastSandPos = builtSand.pos;
    this.mineBlastSandCol = builtSand.col;
    this.mineBlastSandCap = builtSand.cap;
    this.parent.add(this.mineBlastSand);
  }

  setQuality(quality: HazardQuality): void {
    this.quality = quality;
    const nextSand = budgetedCount(MINE_SAND_BASE, quality.particleScale);
    if (nextSand !== this.mineBlastSandCap) {
      const wasVis = this.mineBlastSand.visible;
      this.mineBlastSand.removeFromParent();
      this.mineBlastSandGeo.dispose();
      const built = this.buildSandPoints(nextSand);
      this.mineBlastSand = built.points;
      this.mineBlastSandGeo = built.geo;
      this.mineBlastSandPos = built.pos;
      this.mineBlastSandCol = built.col;
      this.mineBlastSandCap = built.cap;
      this.mineBlastSand.visible = wasVis;
      this.parent.add(this.mineBlastSand);
    }
  }

  update(mines: readonly MineState[] | undefined, dt: number): void {
    const bodyMesh = this.minesMesh;
    const ledsMesh = this.mineLedsMesh;
    if (!bodyMesh || !ledsMesh) return;

    if (!mines) {
      if (!this.minesActive) return;
      this.minesActive = false;
      let restored = false;
      for (let i = 0; i < this.places.mines.length; i++) {
        if (this.minePhases[i] !== 0) {
          this.minePhases[i] = 0;
          this.placeMine(bodyMesh, i, true);
          restored = true;
        }
      }
      if (restored) bodyMesh.instanceMatrix.needsUpdate = true;
      ledsMesh.visible = false;
      ledsMesh.count = 0;
      this.lastLedKey = '';
      if (this.mineBlastActive) {
        this.mineBlastActive = false;
        this.mineBlastFire.hide();
        this.mineBlastSand.visible = false;
      }
      return;
    }

    this.minesActive = true;
    this.seconds += dt;
    const count = Math.min(this.places.mines.length, mines.length);
    const armedBlink = (this.seconds % 1.6) < 0.18;
    const fuseBlink = (this.seconds % 0.16) < 0.10;
    let bodyChanged = false;
    const blasting: { readonly index: number; readonly elapsedS: number }[] = [];
    let fuseBits = 0;

    for (let i = 0; i < count; i++) {
      const m = mines[i];
      const code = m.phase === 'armed' ? 0 : m.phase === 'fuse' ? 1 : 2;
      if (code === 1) fuseBits++;
      if (this.minePhases[i] !== code) {
        const wasHidden = this.minePhases[i] === 2;
        const isHidden = code === 2;
        this.minePhases[i] = code;
        if (wasHidden !== isHidden) {
          this.placeMine(bodyMesh, i, !isHidden);
          bodyChanged = true;
        }
      }
      if (m.phase === 'hidden') {
        const at = this.places.mines[i];
        this.scorches.add(at.x, at.y, at.z, 42, i * GOLDEN_ANGLE);
        const elapsedTicks = MINE_REARM_TICKS - m.left;
        const elapsedS = elapsedTicks / TICK_RATE;
        if (elapsedTicks >= 0 && elapsedS < MINE_BLAST_SAND_S && blasting.length < MINE_BLAST_MAX_ACTIVE) {
          blasting.push({ index: i, elapsedS });
        }
      }
    }
    if (bodyChanged) bodyMesh.instanceMatrix.needsUpdate = true;

    const ledKey = `${armedBlink ? 1 : 0}:${fuseBlink ? 1 : 0}:${fuseBits}:${bodyChanged ? this.seconds.toFixed(2) : ''}`;
    if (ledKey !== this.lastLedKey) {
      this.lastLedKey = ledKey;
      let ledCount = 0;
      for (let i = 0; i < count; i++) {
        const phase = this.minePhases[i];
        const showLed = (phase === 0 && armedBlink && i % 3 === 0) || (phase === 1 && fuseBlink);
        if (!showLed) continue;
        const at = this.places.mines[i];
        const dig = 1.5 + hash01(i, 401) * 2.5;
        this.dummy.position.set(at.x, at.y + 10.6 - dig, at.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(phase === 1 ? 1.45 : 1);
        this.dummy.updateMatrix();
        ledsMesh.setMatrixAt(ledCount++, this.dummy.matrix);
      }
      ledsMesh.count = ledCount;
      ledsMesh.visible = ledCount > 0;
      if (ledCount > 0) ledsMesh.instanceMatrix.needsUpdate = true;
    }

    if (blasting.length === 0) {
      if (this.mineBlastActive) {
        this.mineBlastActive = false;
        this.mineBlastFire.hide();
        this.mineBlastSand.visible = false;
      }
      return;
    }

    this.mineBlastActive = true;
    this.mineBlastFire.begin();
    for (const b of blasting) {
      if (b.elapsedS >= MINE_BLAST_FIRE_S) continue;
      const at = this.places.mines[b.index];
      const p = b.elapsedS / MINE_BLAST_FIRE_S;
      const fireBudget = budgetedCount(MINE_FIRE_PER_BLAST, this.quality.particleScale);
      for (let i = 0; i < fireBudget; i++) {
        const ang = i * GOLDEN_ANGLE + b.index;
        const spread = 46 * p;
        const size = (44 + 84 * p) * (1 - p * 0.65);
        this.mineBlastFire.add(at.x + Math.cos(ang) * spread, at.y + 6 + p * (44 + (i % 3) * 26), at.z + Math.sin(ang) * spread, size);
      }
    }
    this.mineBlastFire.end(this.seconds);

    this.mineBlastSand.visible = true;
    const perBlast = Math.max(1, Math.floor(this.mineBlastSandCap / blasting.length));
    let out = 0;
    for (let bi = 0; bi < blasting.length; bi++) {
      const b = blasting[bi];
      const at = this.places.mines[b.index];
      const limit = bi === blasting.length - 1 ? this.mineBlastSandCap - out : perBlast;
      for (let i = 0; i < limit; i++) {
        const p = clamp01(b.elapsedS / (2.4 + (i % 4) * 0.25));
        const ang = i * GOLDEN_ANGLE + b.index * 1.7;
        const isSand = i % 3 !== 0;
        const rad = (18 + 76 * Math.sqrt(p)) * (isSand ? 1.05 : 0.48);
        const height = isSand
          ? 12 + (115 + (i % 5) * 16) * (p - 0.55 * p * p)
          : 16 + 185 * Math.sqrt(p);
        const o = (out++) * 3;
        this.mineBlastSandPos[o] = at.x + Math.cos(ang) * rad;
        this.mineBlastSandPos[o + 1] = Math.max(at.y + 2, at.y + height);
        this.mineBlastSandPos[o + 2] = at.z + Math.sin(ang) * rad;

        const fade = 1 - p;
        if (isSand) {
          this.mineBlastSandCol[o] = 0.78 * (0.45 + 0.55 * fade);
          this.mineBlastSandCol[o + 1] = 0.63 * (0.45 + 0.55 * fade);
          this.mineBlastSandCol[o + 2] = 0.41 * (0.45 + 0.55 * fade);
        } else {
          const g = 0.14 + 0.48 * p;
          this.mineBlastSandCol[o] = g;
          this.mineBlastSandCol[o + 1] = g;
          this.mineBlastSandCol[o + 2] = g;
        }
      }
    }
    this.mineBlastSandGeo.attributes.position.needsUpdate = true;
    this.mineBlastSandGeo.attributes.color.needsUpdate = true;
  }

  dispose(): void {
    if (this.minesMesh) {
      this.minesMesh.removeFromParent();
      this.minesMesh.dispose();
    }
    if (this.mineLedsMesh) {
      this.mineLedsMesh.removeFromParent();
      this.mineLedsMesh.dispose();
    }
    this.mineBlastFire.dispose();
    this.mineBlastSand.removeFromParent();
    this.mineBlastSandGeo.dispose();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
  }

  private placeMine(mesh: THREE.InstancedMesh, index: number, shown: boolean): void {
    const at = this.places.mines[index];
    const dig = 1.5 + hash01(index, 401) * 2.5;
    this.dummy.position.set(at.x, at.y - dig, at.z);
    this.dummy.rotation.set(0, index * GOLDEN_ANGLE, 0);
    this.dummy.scale.setScalar(shown ? 1 : 0);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
  }

  private buildSandPoints(cap: number): {
    points: THREE.Points;
    geo: THREE.BufferGeometry;
    pos: Float32Array;
    col: Float32Array;
    cap: number;
  } {
    const pos = new Float32Array(cap * 3);
    const col = new Float32Array(cap * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geo, this.mineBlastSandMat);
    points.name = 'mine-blast-sand';
    points.visible = false;
    points.frustumCulled = false;
    return { points, geo, pos, col, cap };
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
