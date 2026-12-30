import * as THREE from 'three';
import {
  TICK_RATE,
  fireHeat,
  type BaseHazards,
  type HazardRoom,
  type RoomSeal,
  type Vec3,
} from '@calindra-strike/shared';
import { FireSheets } from './base-flames.ts';
import {
  ColoredBuilder,
  GOLDEN_CONJUGATE,
  budgetedCount,
  clamp01,
  hash01,
  nearEyeFade,
  smoothstep,
  type HazardQuality,
} from './base-hazard-shared.ts';

const FIRE_FLAMES_BASE = 24;
const FIRE_STEAM_BASE = 48;
const RAIN_DROPS_BASE = 240;

const FIRE_SPRINKLER_START_S = 9;
const FIRE_SPRINKLER_END_S = 27;
const FIRE_END_S = 28;
const SPILL_WASH_START_S = 21;
const SPILL_WASH_END_S = 28.5;

const SPRINKLER_STEEL = 0x9a9ea3;
const SPRINKLER_BRASS = 0xb08a3c;

/** Adds static ceiling sprinklers (6 per room) into the shared static fixtures builder. */
export function addSprinklerFixtures(b: ColoredBuilder, rooms: readonly HazardRoom[]): void {
  for (const room of rooms) {
    const w = room.maxX - room.minX;
    const d = room.maxZ - room.minZ;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        const x = room.minX + (w * (i + 0.5)) / 3;
        const z = room.minZ + (d * (j + 0.5)) / 2;
        b.cylinder(2.6, 2.2, 5.2, 8, SPRINKLER_STEEL, { x, y: room.maxY - 2.8, z });
        b.cylinder(4.2, 4.2, 0.8, 8, SPRINKLER_BRASS, { x, y: room.maxY - 6.0, z });
      }
    }
  }
}

/**
 * Electric fire in a sealed room: flames strictly while `fireHeat > 0` (no standing bonfires), ceiling sprinkler
 * rain (shared with radiation decontamination wash), and rising smoke transitioning to white steam.
 */
export class FireHazards {
  private readonly parent: THREE.Group;
  private readonly places: BaseHazards;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  private quality: HazardQuality;
  private seconds = 0;

  private readonly fireFlames: FireSheets;
  private fireSteam: THREE.Points;
  private fireSteamGeo: THREE.BufferGeometry;
  private fireSteamPos: Float32Array;
  private fireSteamCol: Float32Array;
  private readonly fireSteamMat: THREE.PointsMaterial;
  private fireSteamCap = 0;
  private fireActive = false;

  private rainLines: THREE.LineSegments;
  private rainGeo: THREE.BufferGeometry;
  private rainPos: Float32Array;
  private readonly rainMat: THREE.LineBasicMaterial;
  private rainCap = 0;
  private rainActive = false;

  constructor(parent: THREE.Group, places: BaseHazards, puffTex: THREE.DataTexture, quality: HazardQuality) {
    this.parent = parent;
    this.places = places;
    this.quality = quality;

    this.fireFlames = new FireSheets('fire-flames', FIRE_FLAMES_BASE);
    this.parent.add(this.fireFlames.mesh);

    this.fireSteamMat = this.trackMat(new THREE.PointsMaterial({
      size: 62,
      map: puffTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    }));
    const builtSteam = this.buildSteamPoints(budgetedCount(FIRE_STEAM_BASE, quality.particleScale));
    this.fireSteam = builtSteam.points;
    this.fireSteamGeo = builtSteam.geo;
    this.fireSteamPos = builtSteam.pos;
    this.fireSteamCol = builtSteam.col;
    this.fireSteamCap = builtSteam.cap;
    this.parent.add(this.fireSteam);

    this.rainMat = this.trackMat(new THREE.LineBasicMaterial({
      color: 0xbfe6f2,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }));
    const builtRain = this.buildRainLines(budgetedCount(RAIN_DROPS_BASE, quality.particleScale));
    this.rainLines = builtRain.lines;
    this.rainGeo = builtRain.geo;
    this.rainPos = builtRain.pos;
    this.rainCap = builtRain.cap;
    this.parent.add(this.rainLines);
  }

  setQuality(quality: HazardQuality): void {
    this.quality = quality;

    const nextSteam = budgetedCount(FIRE_STEAM_BASE, quality.particleScale);
    if (nextSteam !== this.fireSteamCap) {
      const wasVisible = this.fireSteam.visible;
      this.fireSteam.removeFromParent();
      this.fireSteamGeo.dispose();
      const built = this.buildSteamPoints(nextSteam);
      this.fireSteam = built.points;
      this.fireSteamGeo = built.geo;
      this.fireSteamPos = built.pos;
      this.fireSteamCol = built.col;
      this.fireSteamCap = built.cap;
      this.fireSteam.visible = wasVisible;
      this.parent.add(this.fireSteam);
    }

    const nextRain = budgetedCount(RAIN_DROPS_BASE, quality.particleScale);
    if (nextRain !== this.rainCap) {
      const wasVisible = this.rainLines.visible;
      this.rainLines.removeFromParent();
      this.rainGeo.dispose();
      const built = this.buildRainLines(nextRain);
      this.rainLines = built.lines;
      this.rainGeo = built.geo;
      this.rainPos = built.pos;
      this.rainCap = built.cap;
      this.rainLines.visible = wasVisible;
      this.parent.add(this.rainLines);
    }
  }

  update(fire: RoomSeal | undefined, spill: RoomSeal | undefined, dt: number, eye: Vec3): void {
    const fireRunning = fire !== undefined && fire.phase !== 'idle' && fire.room >= 0 && fire.room < this.places.rooms.length;
    const spillRunning = spill !== undefined && spill.phase !== 'idle' && spill.room >= 0 && spill.room < this.places.rooms.length;
    // Never draw fire inside a room that is actively suffering a radiation spill.
    const activeFire = fireRunning && (!spillRunning || fire.room !== spill.room) ? fire : undefined;
    const activeSpill = spillRunning ? spill : undefined;

    if (activeFire || activeSpill) this.seconds += dt;
    this.updateFire(activeFire, eye);
    this.updateSprinklerRain(activeFire, activeSpill);
  }

  dispose(): void {
    this.fireFlames.dispose();
    this.fireSteam.removeFromParent();
    this.fireSteamGeo.dispose();
    this.rainLines.removeFromParent();
    this.rainGeo.dispose();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
  }

  private updateFire(fire: RoomSeal | undefined, eye: Vec3): void {
    if (!fire || fire.phase === 'idle') {
      if (!this.fireActive) return;
      this.fireActive = false;
      this.fireFlames.hide();
      this.fireSteam.visible = false;
      return;
    }

    this.fireActive = true;
    const room = this.places.rooms[fire.room];
    const breaker = this.places.breakers.find((b) => b.room === fire.room);
    const originX = breaker ? breaker.at.x : (room.minX + room.maxX) * 0.5;
    const originZ = breaker ? breaker.at.z : (room.minZ + room.maxZ) * 0.5;
    const seconds = fire.age / TICK_RATE;
    const heat = fireHeat(fire.age);
    const spread = clamp01(seconds / 11);

    const flameBudget = budgetedCount(FIRE_FLAMES_BASE, this.quality.particleScale);
    this.fireFlames.begin();
    if (heat > 0.01) {
      for (let i = 0; i < flameBudget; i++) {
        const threshold = (i / flameBudget) * 0.72;
        if (heat <= threshold) continue;
        const fx = room.minX + 18 + hash01(i, 11) * (room.maxX - room.minX - 36);
        const fz = room.minZ + 18 + hash01(i, 23) * (room.maxZ - room.minZ - 36);
        const x = originX + (fx - originX) * spread;
        const z = originZ + (fz - originZ) * spread;
        const size = (28 + hash01(i, 37) * 26) * (0.45 + 0.55 * heat);
        this.fireFlames.add(x, room.minY, z, size);
      }
    }
    this.fireFlames.end(this.seconds);

    const steamPhase = smoothstep((seconds - FIRE_SPRINKLER_START_S) / 3.2);
    const fadeOut = 1 - smoothstep((seconds - (FIRE_END_S - 2.5)) / 2.5);
    const showSteam = seconds < FIRE_END_S && (seconds < 2 ? 0.55 : Math.max(heat * 0.75, steamPhase * 0.95) * fadeOut) > 0.02;
    this.fireSteam.visible = showSteam;
    if (!showSteam) return;

    const roomH = room.maxY - room.minY;
    for (let i = 0; i < this.fireSteamCap; i++) {
      const life = (hash01(i, 41) + this.seconds * (0.28 + 0.14 * steamPhase)) % 1;
      const fx = room.minX + 20 + ((i * GOLDEN_CONJUGATE) % 1) * (room.maxX - room.minX - 40);
      const fz = room.minZ + 20 + hash01(i, 53) * (room.maxZ - room.minZ - 40);
      const pull = seconds < 2 ? 0.15 : Math.max(spread, steamPhase);
      const x = originX + (fx - originX) * pull + Math.sin(this.seconds * 1.4 + i * 2.1) * 14 * life;
      const z = originZ + (fz - originZ) * pull + Math.cos(this.seconds * 1.2 + i * 1.7) * 14 * life;
      const y = room.minY + 12 + life * (roomH - 22);
      const p3 = i * 3;
      this.fireSteamPos[p3] = x;
      this.fireSteamPos[p3 + 1] = y;
      this.fireSteamPos[p3 + 2] = z;

      const fade = nearEyeFade(x, y, z, eye, 64) * Math.sin(Math.PI * life) * fadeOut;
      const shade = (0.22 + 0.68 * steamPhase) * (0.55 + 0.45 * fade);
      this.fireSteamCol[p3] = shade * (1 - 0.04 * steamPhase);
      this.fireSteamCol[p3 + 1] = shade;
      this.fireSteamCol[p3 + 2] = shade * (1 + 0.06 * steamPhase);
    }
    this.fireSteamGeo.attributes.position.needsUpdate = true;
    this.fireSteamGeo.attributes.color.needsUpdate = true;
  }

  private updateSprinklerRain(fire: RoomSeal | undefined, spill: RoomSeal | undefined): void {
    const fireSeconds = fire && fire.phase !== 'idle' ? fire.age / TICK_RATE : -1;
    const fireWet = fire !== undefined && fire.phase !== 'idle' && fireSeconds >= FIRE_SPRINKLER_START_S && fireSeconds < FIRE_SPRINKLER_END_S;
    const spillSeconds = spill && spill.phase !== 'idle' ? spill.age / TICK_RATE : -1;
    const spillWet = spill !== undefined && spill.phase !== 'idle' && spillSeconds >= SPILL_WASH_START_S && spillSeconds < SPILL_WASH_END_S;

    if (!fireWet && !spillWet) {
      if (!this.rainActive) return;
      this.rainActive = false;
      this.rainLines.visible = false;
      return;
    }
    this.rainActive = true;
    this.rainLines.visible = true;
    this.rainMat.color.setHex(spillWet && !fireWet ? 0xeafff0 : 0xbfe6f2);

    const split = fireWet && spillWet ? Math.floor(this.rainCap / 2) : this.rainCap;
    let out = 0;
    const fillRoom = (room: HazardRoom, start: number, end: number): void => {
      const h = room.maxY - room.minY;
      for (let i = start; i < end; i++) {
        const u = hash01(i, 71);
        const v = hash01(i, 83);
        const phase = (hash01(i, 97) + this.seconds * 2.6) % 1;
        const x = room.minX + 16 + u * (room.maxX - room.minX - 32);
        const z = room.minZ + 16 + v * (room.maxZ - room.minZ - 32);
        const y = room.minY + h * (1 - phase);
        this.rainPos[out++] = x;
        this.rainPos[out++] = y;
        this.rainPos[out++] = z;
        this.rainPos[out++] = x;
        this.rainPos[out++] = Math.max(room.minY + 1, y - 10);
        this.rainPos[out++] = z;
      }
    };
    if (fireWet && fire) fillRoom(this.places.rooms[fire.room], 0, split);
    if (spillWet && spill) fillRoom(this.places.rooms[spill.room], fireWet ? split : 0, this.rainCap);
    this.rainGeo.attributes.position.needsUpdate = true;
  }

  private buildSteamPoints(cap: number): {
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
    const points = new THREE.Points(geo, this.fireSteamMat);
    points.name = 'fire-steam';
    points.visible = false;
    points.frustumCulled = false;
    return { points, geo, pos, col, cap };
  }

  private buildRainLines(cap: number): {
    lines: THREE.LineSegments;
    geo: THREE.BufferGeometry;
    pos: Float32Array;
    cap: number;
  } {
    const pos = new Float32Array(cap * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const lines = new THREE.LineSegments(geo, this.rainMat);
    lines.name = 'fire-sprinkler-rain';
    lines.visible = false;
    lines.frustumCulled = false;
    return { lines, geo, pos, cap };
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
