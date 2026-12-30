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
  type WallWreck,
  type WreckSpot,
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
/** A cooling unit hangs with its back this far out from the wall, and lands this far out on the ground. */
const WALL_UNIT_OUT_UNITS = 11;
const WALL_UNIT_LANDED_Y = 16;
const POLE_UNIT_LANDED_Y = 14;

const POLE_WOOD_COLOR = 0x5d4a33;
const POLE_INSULATOR_COLOR = 0x8b948f;
const WRECK_STEEL_COLOR = 0x4c544e;
const WRECK_FIN_COLOR = 0x343a36;
/** Painted steel, lighter than the transformers: a dark box is lost on a dark wall. */
const WALL_CASE_COLOR = 0xaab3ae;
const WALL_LOUVRE_COLOR = 0xc6cdc9;
const WALL_BRACKET_COLOR = 0x3b454a;
const TANK_STEEL_COLOR = 0xdbe3e6;
const TANK_BAND_COLOR = 0x1f6fb8;
const TANK_LEG_COLOR = 0x3b454a;
const TANK_VALVE_COLOR = 0xc22a1e;
const TANK_FROST_COLOR = 0xe8f8ff;

/** Adds the static fixtures of the wrecks: the utility poles of the transformers, the brackets of the cooling units. */
export function addAccidentFixtures(b: ColoredBuilder, places: BaseHazards): void {
  for (const wreck of places.wrecks) {
    if (wreck.kind === 'wall') {
      addWallBracket(b, wreck);
      continue;
    }
    const w = wreck.at;
    b.cylinder(4.8, 6.8, 196, 8, POLE_WOOD_COLOR, { x: w.x, y: w.y + 98, z: w.z });
    b.box(64, 5.6, 5.6, POLE_WOOD_COLOR, { x: w.x, y: w.y + 184, z: w.z });
    for (const dx of [-24, 0, 24] as const) {
      b.cylinder(1.8, 2.2, 6, 6, POLE_INSULATOR_COLOR, { x: w.x + dx, y: w.y + 190, z: w.z });
    }
  }
}

/**
 * The bracket of a cooling unit: two plates and a short pipe on the wall, left there when the unit falls. The plates
 * and the pipe start inside the wall, so no face lies on the wall's own face.
 */
function addWallBracket(b: ColoredBuilder, wreck: WallWreck): void {
  const alongX = wreck.out.x !== 0;
  const part = (outCentre: number, side: number, depth: number, across: number, height: number, color: number): void => {
    b.box(alongX ? depth : across, height, alongX ? across : depth, color, {
      x: wreck.wall.x + (alongX ? wreck.out.x * outCentre : side),
      y: wreck.wall.y,
      z: wreck.wall.z + (alongX ? side : wreck.out.z * outCentre),
    });
  };
  for (const side of [-18, 18]) part(0.25, side, 2.5, 4, 26, WALL_BRACKET_COLOR);
  part(0, 0, 3, 3.6, 3.6, POLE_INSULATOR_COLOR);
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

/** A cooling unit: a steel box with a round fan grille and louvres on its front, which faces +z. */
function buildWallUnitGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.box(44, 32, 20, WALL_CASE_COLOR, { x: 0, y: 0, z: 0 });
  b.cylinder(12, 12, 1.5, 20, WRECK_FIN_COLOR, { x: -6, y: 0, z: 10.4, rx: Math.PI / 2 });
  for (const y of [-5, 5]) b.box(23, 1.4, 1, WALL_LOUVRE_COLOR, { x: -6, y, z: 11.9 });
  for (let i = 0; i < 5; i++) b.box(10, 1.4, 1, WRECK_FIN_COLOR, { x: 14, y: -8 + i * 4, z: 10.6 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build wall unit geometry');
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

/** Where a wreck is, as a pose: its centre and the yaw it turns to. */
interface WreckPose extends Vec3 {
  readonly yaw: number;
}

/** Where a wreck hangs while it is up: a transformer high on its pole, a cooling unit off its wall with its fan out. */
function hungPose(wreck: WreckSpot, spot: number): WreckPose {
  if (wreck.kind === 'pole') {
    return { x: wreck.at.x, y: wreck.at.y + WRECK_MOUNT_Y, z: wreck.at.z, yaw: spot * GOLDEN_ANGLE };
  }
  return {
    x: wreck.wall.x + wreck.out.x * WALL_UNIT_OUT_UNITS,
    y: wreck.wall.y,
    z: wreck.wall.z + wreck.out.z * WALL_UNIT_OUT_UNITS,
    yaw: Math.atan2(wreck.out.x, wreck.out.z),
  };
}

/** Where a wreck comes down, its centre on the ground, and the yaw it falls with. */
function fallenPose(wreck: WreckSpot, spot: number): WreckPose {
  if (wreck.kind === 'wall') {
    return { x: wreck.at.x, y: WALL_UNIT_LANDED_Y, z: wreck.at.z, yaw: Math.atan2(wreck.out.x, wreck.out.z) };
  }
  const dir = spot * GOLDEN_ANGLE;
  return {
    x: wreck.at.x + Math.cos(dir) * 20,
    y: POLE_UNIT_LANDED_Y,
    z: wreck.at.z + Math.sin(dir) * 20,
    yaw: dir,
  };
}

/**
 * Liquid nitrogen cryo tanks with frost jackets and a low white floor cloud during leaks, plus the wrecks: transformers
 * on their poles and cooling units on outside walls that break, drop, burn with black-to-white smoke, and go back up.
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

  private readonly poleMesh: THREE.InstancedMesh | null = null;
  private readonly wallMesh: THREE.InstancedMesh | null = null;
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
      this.poleMesh = this.addWreckMesh('hazards-wrecks', buildWreckUnitGeometry(), 'pole');
      this.wallMesh = this.addWreckMesh('hazards-wall-units', buildWallUnitGeometry(), 'wall');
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
    for (const mesh of [this.poleMesh, this.wallMesh]) {
      if (!mesh) continue;
      mesh.removeFromParent();
      mesh.dispose();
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
    if (!this.poleMesh && !this.wallMesh) return;

    const runningWrecks = accidents
      ? accidents.running.filter((a) => a.kind === 'wreck' && a.spot >= 0 && a.spot < this.places.wrecks.length)
      : [];

    if (runningWrecks.length === 0) {
      if (!this.wrecksActive) return;
      this.wrecksActive = false;
      for (const spot of this.activeWrecks) this.hangWreck(spot);
      this.activeWrecks.clear();
      this.flagWreckMatrices();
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
      const wreck = this.places.wrecks[acc.spot];
      const hung = hungPose(wreck, acc.spot);
      const fallen = fallenPose(wreck, acc.spot);
      const ageS = acc.age / TICK_RATE;
      const down = ageS < WRECK_FALL_S
        ? (ageS / WRECK_FALL_S) ** 2
        : ageS < WRECK_RETURN_START_S
          ? 1
          : 1 - smoothstep((ageS - WRECK_RETURN_START_S) / WRECK_RETURN_SPAN_S);

      this.setWreckMatrix(acc.spot, {
        x: hung.x + (fallen.x - hung.x) * down,
        y: hung.y + (fallen.y - hung.y) * down,
        z: hung.z + (fallen.z - hung.z) * down,
      }, { x: down * 1.35, y: fallen.yaw, z: down * 0.35 });

      const gx = fallen.x;
      const gz = fallen.z;
      if (ageS >= 1 && ageS < WRECK_RETURN_START_S) {
        this.scorches.add(gx, wreck.at.y, gz, 56, fallen.yaw);
      }

      const flame = flameLevel(acc.age);
      if (flame > 0.01) {
        const flamesHere = budgetedCount(WRECK_FLAMES_PER, this.quality.particleScale);
        for (let i = 0; i < flamesHere; i++) {
          const ang = i * GOLDEN_ANGLE + acc.spot;
          const dist = i === 0 ? 0 : 12 + (i % 3) * 7;
          const size = (28 + (i % 3) * 8) * (0.45 + 0.55 * flame);
          this.wreckFlames.add(gx + Math.cos(ang) * dist, wreck.at.y + 8, gz + Math.sin(ang) * dist, size);
        }
      }

      const smoke = smokeLevel(acc.age);
      if (smoke > 0.01) {
        smokeList.push({ at: { x: gx, y: wreck.at.y, z: gz }, ageS, smoke, flame, spot: acc.spot });
      }
    }

    for (const spot of this.activeWrecks) {
      if (!currentSpots.has(spot)) this.hangWreck(spot);
    }
    this.activeWrecks.clear();
    for (const spot of currentSpots) this.activeWrecks.add(spot);
    this.flagWreckMatrices();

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

  /** The mesh that draws a wreck of this place's kind; the other kind's mesh holds it scaled to nothing. */
  private wreckMeshOf(spot: number): THREE.InstancedMesh | null {
    return this.places.wrecks[spot].kind === 'wall' ? this.wallMesh : this.poleMesh;
  }

  private setWreckMatrix(spot: number, at: Vec3, rotation: { readonly x: number; readonly y: number; readonly z: number }): void {
    const mesh = this.wreckMeshOf(spot);
    if (!mesh) return;
    this.dummy.position.set(at.x, at.y, at.z);
    this.dummy.rotation.set(rotation.x, rotation.y, rotation.z);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(spot, this.dummy.matrix);
  }

  private hangWreck(spot: number): void {
    const hung = hungPose(this.places.wrecks[spot], spot);
    this.setWreckMatrix(spot, hung, { x: 0, y: hung.yaw, z: 0 });
  }

  private flagWreckMatrices(): void {
    for (const mesh of [this.poleMesh, this.wallMesh]) {
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private addWreckMesh(name: string, geometry: THREE.BufferGeometry, kind: WreckSpot['kind']): THREE.InstancedMesh {
    const geo = this.trackGeo(geometry);
    const mat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.55,
      metalness: 0.5,
    }));
    const mesh = new THREE.InstancedMesh(geo, mat, this.places.wrecks.length);
    mesh.name = name;
    mesh.frustumCulled = false;
    this.places.wrecks.forEach((wreck, spot) => {
      const hung = hungPose(wreck, spot);
      const shown = wreck.kind === kind ? 1 : 0;
      this.dummy.position.set(hung.x, hung.y, hung.z);
      this.dummy.rotation.set(0, hung.yaw, 0);
      this.dummy.scale.set(shown, shown, shown);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(spot, this.dummy.matrix);
    });
    this.parent.add(mesh);
    return mesh;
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
