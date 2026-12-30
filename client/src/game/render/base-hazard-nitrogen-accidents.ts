import * as THREE from 'three';
import {
  TICK_RATE,
  cloudLevel,
  flameLevel,
  smokeLevel,
  type AccidentState,
  type BaseHazards,
  type NitrogenState,
  type Vec3,
} from '@calindra-strike/shared';
import { FireSheets } from './base-flames.ts';
import {
  ColoredBuilder,
  GOLDEN_ANGLE,
  GOLDEN_CONJUGATE,
  TAU,
  budgetedCount,
  hash01,
  nearEyeFade,
  smoothstep,
  type HazardQuality,
  type ScorchPool,
} from './base-hazard-shared.ts';

const NITRO_CLOUD_BASE = 56;
const WRECK_MAX_ACTIVE = 4;
const WRECK_FLAMES_PER = 6;
const WRECK_SMOKE_BASE = 64;
const WRECK_MOUNT_Y = 152;
const WRECK_FALL_S = 0.65;
const WRECK_RETURN_START_S = 30;
const WRECK_RETURN_SPAN_S = 2.2;

const POLE_WOOD_COLOR = 0x5d4a33;
const POLE_INSULATOR_COLOR = 0x8b948f;
const WRECK_STEEL_COLOR = 0x4c544e;
const WRECK_FIN_COLOR = 0x343a36;
const TANK_STEEL_COLOR = 0xdbe3e6;
const TANK_BAND_COLOR = 0x1f6fb8;
const TANK_LEG_COLOR = 0x3b454a;
const TANK_VALVE_COLOR = 0xc22a1e;
const TANK_FROST_COLOR = 0xe8f8ff;

/** Adds static utility poles for breakable transformers into the shared static fixtures builder. */
export function addAccidentFixtures(b: ColoredBuilder, places: BaseHazards): void {
  for (const w of places.wrecks) {
    b.cylinder(4.8, 6.8, 196, 8, POLE_WOOD_COLOR, { x: w.x, y: w.y + 98, z: w.z });
    b.box(64, 5.6, 5.6, POLE_WOOD_COLOR, { x: w.x, y: w.y + 184, z: w.z });
    for (const dx of [-24, 0, 24] as const) {
      b.cylinder(1.8, 2.2, 6, 6, POLE_INSULATOR_COLOR, { x: w.x + dx, y: w.y + 190, z: w.z });
    }
  }
}

function buildNitrogenTankGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(31.5, 31.5, 86, 16, TANK_STEEL_COLOR, { x: 0, y: 63, z: 0 });
  b.add(new THREE.SphereGeometry(31.5, 16, 8, 0, TAU, 0, Math.PI / 2), TANK_STEEL_COLOR, { x: 0, y: 106, z: 0, sy: 0.56 });
  b.add(new THREE.SphereGeometry(31.5, 16, 8, 0, TAU, Math.PI / 2, Math.PI / 2), TANK_STEEL_COLOR, { x: 0, y: 20, z: 0, sy: 0.38 });
  b.cylinder(32.1, 32.1, 9, 16, TANK_BAND_COLOR, { x: 0, y: 88, z: 0 });
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + Math.PI / 6;
    b.cylinder(2.6, 2.6, 20, 6, TANK_LEG_COLOR, { x: Math.cos(a) * 23, y: 10, z: Math.sin(a) * 23 });
  }
  b.cylinder(4.2, 4.2, 18, 8, TANK_STEEL_COLOR, { x: 0, y: 129, z: 0 });
  b.cylinder(2.2, 2.2, 16, 8, TANK_LEG_COLOR, { x: 0, y: 28, z: 36, rx: Math.PI / 2 });
  b.cylinder(4.4, 4.4, 1.8, 10, TANK_VALVE_COLOR, { x: 0, y: 28, z: 45, rx: Math.PI / 2 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build nitrogen tank geometry');
  return merged;
}

function buildNitrogenFrostGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(33.4, 34.8, 34, 14, TANK_FROST_COLOR, { x: 0, y: 27, z: 0 });
  b.cylinder(34.2, 32.8, 10, 14, 0xd4f0ff, { x: 0, y: 49, z: 0 });
  b.cylinder(6.6, 7.8, 11, 10, TANK_FROST_COLOR, { x: 0, y: 126, z: 0 });
  b.cylinder(5.2, 5.2, 8, 8, 0xd4f0ff, { x: 0, y: 28, z: 34, rx: Math.PI / 2 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build nitrogen frost geometry');
  return merged;
}

function buildWreckUnitGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.box(24, 32, 22, WRECK_STEEL_COLOR, { x: 0, y: 0, z: 0 });
  for (const s of [-1, 1] as const) {
    for (let i = -1; i <= 1; i++) {
      b.box(2.2, 26, 3.0, WRECK_FIN_COLOR, { x: s * 13.4, y: 0, z: i * 6.5 });
    }
  }
  for (const dx of [-6, 6] as const) {
    b.cylinder(1.8, 2.4, 10, 8, POLE_INSULATOR_COLOR, { x: dx, y: 21.2, z: 0 });
  }
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build wreck unit geometry');
  return merged;
}

/**
 * Liquid nitrogen cryo tanks with frost jackets and a low white floor cloud during leaks, plus pole-mounted
 * transformers that break, drop, burn with black-to-white smoke, and return to their place.
 */
export class NitrogenAccidentHazards {
  private readonly parent: THREE.Group;
  private readonly places: BaseHazards;
  private readonly scorches: ScorchPool;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly dummy = new THREE.Object3D();

  private quality: HazardQuality;
  private seconds = 0;

  private readonly tanksMesh: THREE.InstancedMesh | null = null;
  private readonly frostMesh: THREE.InstancedMesh | null = null;
  private readonly frostMat: THREE.MeshStandardMaterial | null = null;
  private readonly nitroSheetMesh: THREE.Mesh;
  private readonly nitroSheetMat: THREE.MeshBasicMaterial;
  private nitroCloud: THREE.Points;
  private nitroCloudGeo: THREE.BufferGeometry;
  private nitroCloudPos: Float32Array;
  private readonly nitroCloudMat: THREE.PointsMaterial;
  private nitroCloudCap = 0;
  private nitroActive = false;
  private lastFrostRoom = -1;

  private readonly wrecksMesh: THREE.InstancedMesh | null = null;
  private readonly activeWrecks = new Set<number>();
  private readonly wreckFlames: FireSheets;
  private wreckSmoke: THREE.Points;
  private wreckSmokeGeo: THREE.BufferGeometry;
  private wreckSmokePos: Float32Array;
  private wreckSmokeCol: Float32Array;
  private readonly wreckSmokeMat: THREE.PointsMaterial;
  private wreckSmokeCap = 0;
  private wrecksActive = false;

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

    if (places.nitrogenTanks.length > 0) {
      const tankGeo = this.trackGeo(buildNitrogenTankGeometry());
      const tankMat = this.trackMat(new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.36,
        metalness: 0.54,
      }));
      const tanks = new THREE.InstancedMesh(tankGeo, tankMat, places.nitrogenTanks.length);
      tanks.name = 'hazards-nitrogen-tanks';
      tanks.frustumCulled = false;

      const frostGeo = this.trackGeo(buildNitrogenFrostGeometry());
      const frostMat = this.trackMat(new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.08,
        emissive: 0x86c8e8,
        emissiveIntensity: 0.14,
      }));
      const frost = new THREE.InstancedMesh(frostGeo, frostMat, places.nitrogenTanks.length);
      frost.name = 'hazards-nitrogen-frost';
      frost.frustumCulled = false;

      for (let i = 0; i < places.nitrogenTanks.length; i++) {
        this.placeTankInstance(tanks, i, 1);
        this.placeTankInstance(frost, i, 1);
      }
      tanks.instanceMatrix.needsUpdate = true;
      frost.instanceMatrix.needsUpdate = true;
      this.tanksMesh = tanks;
      this.frostMesh = frost;
      this.frostMat = frostMat;
      this.parent.add(tanks, frost);
    }

    const sheetGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
    sheetGeo.rotateX(-Math.PI / 2);
    this.nitroSheetMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0xeaf8ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.nitroSheetMesh = new THREE.Mesh(sheetGeo, this.nitroSheetMat);
    this.nitroSheetMesh.name = 'nitrogen-sheet';
    this.nitroSheetMesh.visible = false;
    this.nitroSheetMesh.frustumCulled = false;
    this.parent.add(this.nitroSheetMesh);

    this.nitroCloudMat = this.trackMat(new THREE.PointsMaterial({
      size: 118,
      map: puffTex,
      color: 0xf0fbff,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }));
    const builtNitro = this.buildPlainPoints('nitrogen-cloud', budgetedCount(NITRO_CLOUD_BASE, quality.particleScale), this.nitroCloudMat);
    this.nitroCloud = builtNitro.points;
    this.nitroCloudGeo = builtNitro.geo;
    this.nitroCloudPos = builtNitro.pos;
    this.nitroCloudCap = builtNitro.cap;
    this.parent.add(this.nitroCloud);

    if (places.wrecks.length > 0) {
      const wreckGeo = this.trackGeo(buildWreckUnitGeometry());
      const wreckMat = this.trackMat(new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.55,
        metalness: 0.5,
      }));
      const wrecks = new THREE.InstancedMesh(wreckGeo, wreckMat, places.wrecks.length);
      wrecks.name = 'hazards-wrecks';
      wrecks.frustumCulled = false;
      for (let i = 0; i < places.wrecks.length; i++) this.placeWreckMounted(wrecks, i);
      wrecks.instanceMatrix.needsUpdate = true;
      this.wrecksMesh = wrecks;
      this.parent.add(wrecks);
    }

    this.wreckFlames = new FireSheets('wreck-flames', WRECK_MAX_ACTIVE * WRECK_FLAMES_PER);
    this.parent.add(this.wreckFlames.mesh);

    this.wreckSmokeMat = this.trackMat(new THREE.PointsMaterial({
      size: 76,
      map: puffTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }));
    const builtSmoke = this.buildColoredPoints('wreck-smoke', budgetedCount(WRECK_SMOKE_BASE, quality.particleScale), this.wreckSmokeMat);
    this.wreckSmoke = builtSmoke.points;
    this.wreckSmokeGeo = builtSmoke.geo;
    this.wreckSmokePos = builtSmoke.pos;
    this.wreckSmokeCol = builtSmoke.col;
    this.wreckSmokeCap = builtSmoke.cap;
    this.parent.add(this.wreckSmoke);
  }

  setQuality(quality: HazardQuality): void {
    this.quality = quality;

    const nextNitro = budgetedCount(NITRO_CLOUD_BASE, quality.particleScale);
    if (nextNitro !== this.nitroCloudCap) {
      const wasVis = this.nitroCloud.visible;
      this.nitroCloud.removeFromParent();
      this.nitroCloudGeo.dispose();
      const built = this.buildPlainPoints('nitrogen-cloud', nextNitro, this.nitroCloudMat);
      this.nitroCloud = built.points;
      this.nitroCloudGeo = built.geo;
      this.nitroCloudPos = built.pos;
      this.nitroCloudCap = built.cap;
      this.nitroCloud.visible = wasVis;
      this.parent.add(this.nitroCloud);
    }

    const nextSmoke = budgetedCount(WRECK_SMOKE_BASE, quality.particleScale);
    if (nextSmoke !== this.wreckSmokeCap) {
      const wasVis = this.wreckSmoke.visible;
      this.wreckSmoke.removeFromParent();
      this.wreckSmokeGeo.dispose();
      const built = this.buildColoredPoints('wreck-smoke', nextSmoke, this.wreckSmokeMat);
      this.wreckSmoke = built.points;
      this.wreckSmokeGeo = built.geo;
      this.wreckSmokePos = built.pos;
      this.wreckSmokeCol = built.col;
      this.wreckSmokeCap = built.cap;
      this.wreckSmoke.visible = wasVis;
      this.parent.add(this.wreckSmoke);
    }
  }

  update(nitrogen: NitrogenState | undefined, accidents: AccidentState | undefined, dt: number, eye: Vec3): void {
    const nitroOn = nitrogen !== undefined && nitrogen.leak !== null;
    const wrecksOn = accidents !== undefined && accidents.running.some((a) => a.kind === 'wreck');
    if (nitroOn || wrecksOn) this.seconds += dt;

    this.updateNitrogen(nitroOn ? nitrogen : undefined, eye);
    this.updateWrecks(wrecksOn ? accidents : undefined, eye);
  }

  dispose(): void {
    if (this.tanksMesh) {
      this.tanksMesh.removeFromParent();
      this.tanksMesh.dispose();
    }
    if (this.frostMesh) {
      this.frostMesh.removeFromParent();
      this.frostMesh.dispose();
    }
    this.nitroSheetMesh.removeFromParent();
    this.nitroCloud.removeFromParent();
    this.nitroCloudGeo.dispose();
    if (this.wrecksMesh) {
      this.wrecksMesh.removeFromParent();
      this.wrecksMesh.dispose();
    }
    this.wreckFlames.dispose();
    this.wreckSmoke.removeFromParent();
    this.wreckSmokeGeo.dispose();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
  }

  private updateNitrogen(nitrogen: NitrogenState | undefined, eye: Vec3): void {
    const leak = nitrogen?.leak ?? null;
    if (!leak || leak.room < 0 || leak.room >= this.places.nitrogenRooms.length) {
      if (!this.nitroActive) return;
      this.nitroActive = false;
      this.nitroSheetMesh.visible = false;
      this.nitroCloud.visible = false;
      if (this.frostMesh && this.frostMat && this.lastFrostRoom >= 0) {
        this.setRoomFrostScale(this.lastFrostRoom, 1);
        this.frostMat.emissiveIntensity = 0.14;
        this.lastFrostRoom = -1;
      }
      return;
    }

    this.nitroActive = true;
    const room = this.places.nitrogenRooms[leak.room];
    const level = cloudLevel(leak.age);
    const earlyHiss = leak.age / TICK_RATE < 1.5 ? 0.18 * smoothstep(leak.age / TICK_RATE / 1.2) : 0;
    const strength = Math.max(level, earlyHiss);

    if (this.frostMesh && this.frostMat) {
      if (this.lastFrostRoom >= 0 && this.lastFrostRoom !== leak.room) {
        this.setRoomFrostScale(this.lastFrostRoom, 1);
      }
      this.lastFrostRoom = leak.room;
      this.setRoomFrostScale(leak.room, 1 + 0.08 * strength);
      this.frostMat.emissiveIntensity = 0.14 + 0.34 * strength;
    }

    const w = room.maxX - room.minX;
    const d = room.maxZ - room.minZ;
    this.nitroSheetMesh.visible = strength > 0.01;
    if (this.nitroSheetMesh.visible) {
      this.nitroSheetMesh.position.set(
        (room.minX + room.maxX) * 0.5,
        room.minY + 12 + 12 * strength,
        (room.minZ + room.maxZ) * 0.5,
      );
      this.nitroSheetMesh.scale.set(w - 12, 1, d - 12);
      this.nitroSheetMat.opacity = 0.34 * strength;
    }

    this.nitroCloud.visible = strength > 0.01;
    if (!this.nitroCloud.visible) return;
    this.nitroCloudMat.opacity = 0.56 * strength;
    for (let i = 0; i < this.nitroCloudCap; i++) {
      const drift = (hash01(i, 419) + this.seconds * 0.09) % 1;
      const x = room.minX + 24 + drift * (w - 48);
      const z = room.minZ + 24 + ((i * GOLDEN_CONJUGATE) % 1) * (d - 48) + Math.sin(this.seconds * 0.7 + i) * 16;
      const y = room.minY + 10 + hash01(i, 421) * (20 + 26 * strength);
      const o = i * 3;
      this.nitroCloudPos[o] = x;
      this.nitroCloudPos[o + 1] = y + (1 - nearEyeFade(x, y, z, eye, 64)) * 4;
      this.nitroCloudPos[o + 2] = z;
    }
    this.nitroCloudGeo.attributes.position.needsUpdate = true;
  }

  private updateWrecks(accidents: AccidentState | undefined, eye: Vec3): void {
    const mesh = this.wrecksMesh;
    if (!mesh) return;

    const runningWrecks = accidents
      ? accidents.running.filter((a) => a.kind === 'wreck' && a.spot >= 0 && a.spot < this.places.wrecks.length)
      : [];

    if (runningWrecks.length === 0) {
      if (!this.wrecksActive) return;
      this.wrecksActive = false;
      for (const spot of this.activeWrecks) this.placeWreckMounted(mesh, spot);
      this.activeWrecks.clear();
      mesh.instanceMatrix.needsUpdate = true;
      this.wreckFlames.hide();
      this.wreckSmoke.visible = false;
      return;
    }

    this.wrecksActive = true;
    const currentSpots = new Set<number>();
    this.wreckFlames.begin();
    const smokeList: { readonly at: Vec3; readonly ageS: number; readonly smoke: number; readonly flame: number; readonly spot: number }[] = [];

    for (const acc of runningWrecks) {
      currentSpots.add(acc.spot);
      const at = this.places.wrecks[acc.spot];
      const ageS = acc.age / TICK_RATE;
      const down = ageS < WRECK_FALL_S
        ? (ageS / WRECK_FALL_S) ** 2
        : ageS < WRECK_RETURN_START_S
          ? 1
          : 1 - smoothstep((ageS - WRECK_RETURN_START_S) / WRECK_RETURN_SPAN_S);

      const dir = acc.spot * GOLDEN_ANGLE;
      const gx = at.x + Math.cos(dir) * 20;
      const gz = at.z + Math.sin(dir) * 20;
      this.dummy.position.set(
        at.x + (gx - at.x) * down,
        at.y + WRECK_MOUNT_Y + (14 - WRECK_MOUNT_Y) * down,
        at.z + (gz - at.z) * down,
      );
      this.dummy.rotation.set(down * 1.35, dir, down * 0.35);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(acc.spot, this.dummy.matrix);

      if (ageS >= 1 && ageS < WRECK_RETURN_START_S) {
        this.scorches.add(gx, at.y, gz, 56, dir);
      }

      const flame = flameLevel(acc.age);
      if (flame > 0.01) {
        const flamesHere = budgetedCount(WRECK_FLAMES_PER, this.quality.particleScale);
        for (let i = 0; i < flamesHere; i++) {
          const ang = i * GOLDEN_ANGLE + acc.spot;
          const dist = i === 0 ? 0 : 12 + (i % 3) * 7;
          const size = (28 + (i % 3) * 8) * (0.45 + 0.55 * flame);
          this.wreckFlames.add(gx + Math.cos(ang) * dist, at.y + 8, gz + Math.sin(ang) * dist, size);
        }
      }

      const smoke = smokeLevel(acc.age);
      if (smoke > 0.01) {
        smokeList.push({ at: { x: gx, y: at.y, z: gz }, ageS, smoke, flame, spot: acc.spot });
      }
    }

    for (const spot of this.activeWrecks) {
      if (!currentSpots.has(spot)) this.placeWreckMounted(mesh, spot);
    }
    this.activeWrecks.clear();
    for (const spot of currentSpots) this.activeWrecks.add(spot);
    mesh.instanceMatrix.needsUpdate = true;

    this.wreckFlames.end(this.seconds);

    if (smokeList.length === 0) {
      this.wreckSmoke.visible = false;
      return;
    }
    this.wreckSmoke.visible = true;
    const perWreck = Math.max(1, Math.floor(this.wreckSmokeCap / smokeList.length));
    let out = 0;
    for (let wi = 0; wi < smokeList.length; wi++) {
      const w = smokeList[wi];
      const limit = wi === smokeList.length - 1 ? this.wreckSmokeCap - out : perWreck;
      const whiteMix = smoothstep((w.ageS - 15) / 8);
      for (let i = 0; i < limit; i++) {
        const life = (hash01(i, 431) + this.seconds * 0.24) % 1;
        const ang = i * GOLDEN_ANGLE + life * 1.1 + w.spot;
        const spread = (14 + 46 * life) * (0.5 + 0.5 * w.smoke);
        const x = w.at.x + Math.cos(ang) * spread + life * 24;
        const y = w.at.y + 20 + life * 220;
        const z = w.at.z + Math.sin(ang) * spread;
        const o = (out++) * 3;
        this.wreckSmokePos[o] = x;
        this.wreckSmokePos[o + 1] = y;
        this.wreckSmokePos[o + 2] = z;

        const fade = nearEyeFade(x, y, z, eye, 72) * Math.sin(Math.PI * life) * w.smoke;
        const soot = 0.08 + 0.08 * life;
        const pale = 0.78 + 0.14 * (1 - life);
        const baseShade = (soot * (1 - whiteMix) + pale * whiteMix) * (0.65 + 0.35 * fade);
        const fireFoot = w.flame * (1 - smoothstep(life / 0.22)) * (1 - whiteMix);
        this.wreckSmokeCol[o] = baseShade * (1 - fireFoot) + 0.85 * fireFoot;
        this.wreckSmokeCol[o + 1] = baseShade * (1 - fireFoot) + 0.32 * fireFoot;
        this.wreckSmokeCol[o + 2] = baseShade * (1 - fireFoot) + 0.08 * fireFoot;
      }
    }
    this.wreckSmokeGeo.attributes.position.needsUpdate = true;
    this.wreckSmokeGeo.attributes.color.needsUpdate = true;
  }

  private placeTankInstance(mesh: THREE.InstancedMesh, index: number, scale: number): void {
    const tank = this.places.nitrogenTanks[index];
    const room = this.places.nitrogenRooms[tank.room];
    const yaw = room
      ? Math.atan2((room.minX + room.maxX) * 0.5 - tank.at.x, (room.minZ + room.maxZ) * 0.5 - tank.at.z)
      : 0;
    this.dummy.position.set(tank.at.x, tank.at.y, tank.at.z);
    this.dummy.rotation.set(0, yaw, 0);
    this.dummy.scale.set(scale, 1, scale);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
  }

  private setRoomFrostScale(roomIndex: number, scale: number): void {
    if (!this.frostMesh) return;
    for (let i = 0; i < this.places.nitrogenTanks.length; i++) {
      if (this.places.nitrogenTanks[i].room === roomIndex) {
        this.placeTankInstance(this.frostMesh, i, scale);
      }
    }
    this.frostMesh.instanceMatrix.needsUpdate = true;
  }

  private placeWreckMounted(mesh: THREE.InstancedMesh, index: number): void {
    const at = this.places.wrecks[index];
    this.dummy.position.set(at.x, at.y + WRECK_MOUNT_Y, at.z);
    this.dummy.rotation.set(0, index * GOLDEN_ANGLE, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
  }

  private buildPlainPoints(
    name: string,
    cap: number,
    mat: THREE.PointsMaterial,
  ): { points: THREE.Points; geo: THREE.BufferGeometry; pos: Float32Array; cap: number } {
    const pos = new Float32Array(cap * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geo, mat);
    points.name = name;
    points.visible = false;
    points.frustumCulled = false;
    return { points, geo, pos, cap };
  }

  private buildColoredPoints(
    name: string,
    cap: number,
    mat: THREE.PointsMaterial,
  ): { points: THREE.Points; geo: THREE.BufferGeometry; pos: Float32Array; col: Float32Array; cap: number } {
    const pos = new Float32Array(cap * 3);
    const col = new Float32Array(cap * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geo, mat);
    points.name = name;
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
