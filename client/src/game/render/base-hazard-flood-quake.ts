import * as THREE from 'three';
import {
  RUBBLE_DIGS,
  RUBBLE_SOLID_TICKS,
  TICK_RATE,
  type BarrierBox,
  type BaseHazards,
  type FloodState,
  type QuakeState,
  type Vec3,
  type WaterZone,
} from '@calindra-strike/shared';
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

const RUBBLE_BLOCKS = 28;
const QUAKE_DUST_BASE = 48;
const FLOOD_FALLS_COUNT = 6;
const PERMANENT_WATER_DEPTH_UNITS = 30;

const VALVE_PIPE_COLOR = 0x5c686e;
const VALVE_WHEEL_COLOR = 0xc3221a;
const RUBBLE_CONCRETE_A = 0x7c7e76;
const RUBBLE_CONCRETE_B = 0x626058;

const WATER_VERTEX = `
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const WATER_FRAGMENT = `
uniform float uTime;
uniform float uRipple;
varying vec3 vWorld;
#include <fog_pars_fragment>
void main() {
  vec3 base = vec3(0.11, 0.42, 0.47);
  if (uRipple > 0.5) {
    float w1 = sin(vWorld.x * 0.045 + uTime * 1.3 + sin(vWorld.z * 0.032) * 1.6);
    float w2 = sin(vWorld.z * 0.052 - uTime * 1.1 + sin(vWorld.x * 0.036) * 1.4);
    float crest = pow(max(0.0, w1 * w2), 4.0);
    float wave = 0.5 + 0.5 * (w1 * 0.5 + w2 * 0.5);
    base += vec3(0.05, 0.14, 0.15) * wave + vec3(0.16, 0.30, 0.32) * crest;
  }
  gl_FragColor = vec4(base, 0.72);
  #include <fog_fragment>
}
`;

/** Adds the static flood-valve pedestal into the shared static fixtures builder. */
export function addFloodFixtures(b: ColoredBuilder, places: BaseHazards): void {
  const v = places.valve.at;
  b.cylinder(12, 14, 10, 10, VALVE_PIPE_COLOR, { x: v.x, y: v.y + 5, z: v.z });
  b.cylinder(5.5, 6.2, 48, 10, VALVE_PIPE_COLOR, { x: v.x, y: v.y + 34, z: v.z });
}

function buildValveWheelGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  const ring = new THREE.TorusGeometry(16, 2.4, 8, 20);
  ring.rotateX(Math.PI / 2);
  b.add(ring, VALVE_WHEEL_COLOR);
  b.box(29, 2.0, 2.2, VALVE_WHEEL_COLOR, { x: 0, y: 0.1, z: 0 });
  b.box(2.2, 2.0, 29, VALVE_WHEEL_COLOR, { x: 0, y: -0.1, z: 0 });
  b.cylinder(4.2, 4.2, 4.4, 10, VALVE_PIPE_COLOR, { x: 0, y: 0, z: 0 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build valve wheel geometry');
  return merged;
}

function buildRubbleBlockGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.box(1.0, 0.72, 0.96, RUBBLE_CONCRETE_A, { x: 0, y: 0, z: 0 });
  b.box(0.76, 0.34, 0.72, RUBBLE_CONCRETE_B, { x: 0.06, y: 0.48, z: -0.05, ry: 0.18 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build rubble block geometry');
  return merged;
}

function isPermanentLake(zone: WaterZone): boolean {
  return zone.floor - zone.box.minY > PERMANENT_WATER_DEPTH_UNITS;
}

/**
 * Flood water rising and falling across every water zone with a flat ripple (plus valve handwheel and decorative
 * pouring streams), and earthquake rubble blocks blocking a passage with falling dust.
 */
export class FloodQuakeHazards {
  private readonly parent: THREE.Group;
  private readonly places: BaseHazards;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly dummy = new THREE.Object3D();

  private quality: HazardQuality;
  private seconds = 0;

  private readonly valveWheel: THREE.Mesh;
  private readonly waterMesh: THREE.InstancedMesh | null = null;
  private readonly waterZones: readonly WaterZone[];
  private readonly permanentIndices: number[];
  private readonly waterTime = { value: 0 };
  private readonly waterRipple = { value: 1 };
  private floodActive = false;

  private floodFalls: THREE.InstancedMesh | null = null;
  private floodFallsGeo: THREE.BufferGeometry | null = null;
  private floodFallsMat: THREE.MeshBasicMaterial | null = null;
  private floodFallsActive = false;

  private readonly rubbleMesh: THREE.InstancedMesh;
  private quakeDust: THREE.Points;
  private quakeDustGeo: THREE.BufferGeometry;
  private quakeDustPos: Float32Array;
  private readonly quakeDustMat: THREE.PointsMaterial;
  private quakeDustCap = 0;
  private quakeActive = false;
  private lastRubbleKey = '';

  constructor(parent: THREE.Group, places: BaseHazards, puffTex: THREE.DataTexture, quality: HazardQuality) {
    this.parent = parent;
    this.places = places;
    this.quality = quality;
    this.waterZones = places.water;
    this.permanentIndices = places.water
      .map((z, i) => (isPermanentLake(z) ? i : -1))
      .filter((i) => i >= 0);
    this.waterRipple.value = quality.waterRipples ? 1 : 0;

    const wheelGeo = this.trackGeo(buildValveWheelGeometry());
    const wheelMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.4,
    }));
    this.valveWheel = new THREE.Mesh(wheelGeo, wheelMat);
    this.valveWheel.name = 'hazards-valve-wheel';
    this.valveWheel.position.set(places.valve.at.x, places.valve.at.y + 62, places.valve.at.z);
    this.parent.add(this.valveWheel);

    if (places.water.length > 0) {
      const waterGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = this.trackMat(new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          { uTime: this.waterTime, uRipple: this.waterRipple },
        ]),
        vertexShader: WATER_VERTEX,
        fragmentShader: WATER_FRAGMENT,
        fog: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }));
      waterMat.uniforms.uTime = this.waterTime;
      waterMat.uniforms.uRipple = this.waterRipple;
      const mesh = new THREE.InstancedMesh(waterGeo, waterMat, places.water.length);
      mesh.name = 'hazards-water';
      mesh.frustumCulled = false;
      this.placeWaterAtRest(mesh);
      this.waterMesh = mesh;
      this.parent.add(mesh);
    }

    if (quality.decorations && places.water.length > 0) this.buildFloodFalls();

    const rubbleGeo = this.trackGeo(buildRubbleBlockGeometry());
    const rubbleMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.05,
    }));
    this.rubbleMesh = new THREE.InstancedMesh(rubbleGeo, rubbleMat, RUBBLE_BLOCKS);
    this.rubbleMesh.name = 'quake-rubble';
    this.rubbleMesh.count = 0;
    this.rubbleMesh.visible = false;
    this.rubbleMesh.frustumCulled = false;
    this.rubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parent.add(this.rubbleMesh);

    this.quakeDustMat = this.trackMat(new THREE.PointsMaterial({
      size: 64,
      map: puffTex,
      color: 0xc2b39c,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }));
    const builtDust = this.buildDustPoints(budgetedCount(QUAKE_DUST_BASE, quality.particleScale));
    this.quakeDust = builtDust.points;
    this.quakeDustGeo = builtDust.geo;
    this.quakeDustPos = builtDust.pos;
    this.quakeDustCap = builtDust.cap;
    this.parent.add(this.quakeDust);
  }

  setQuality(quality: HazardQuality): void {
    this.quality = quality;
    this.waterRipple.value = quality.waterRipples ? 1 : 0;

    if (!quality.decorations) this.dropFloodFalls();
    else if (this.waterZones.length > 0 && !this.floodFalls) this.buildFloodFalls();

    const nextDust = budgetedCount(QUAKE_DUST_BASE, quality.particleScale);
    if (nextDust !== this.quakeDustCap) {
      const wasVisible = this.quakeDust.visible;
      this.quakeDust.removeFromParent();
      this.quakeDustGeo.dispose();
      const built = this.buildDustPoints(nextDust);
      this.quakeDust = built.points;
      this.quakeDustGeo = built.geo;
      this.quakeDustPos = built.pos;
      this.quakeDustCap = built.cap;
      this.quakeDust.visible = wasVisible;
      this.parent.add(this.quakeDust);
    }
  }

  update(flood: FloodState | undefined, quake: QuakeState | undefined, dt: number, eye: Vec3): void {
    const floodOn = flood !== undefined && (flood.level > 0.004 || flood.filling);
    const quakeOn = quake !== undefined && (quake.shake !== null || quake.rubble !== null);
    if (floodOn || quakeOn) this.seconds += dt;

    this.updateFlood(floodOn ? flood : undefined, dt);
    this.updateQuake(quakeOn ? quake : undefined, eye);
  }

  dispose(): void {
    this.valveWheel.removeFromParent();
    if (this.waterMesh) {
      this.waterMesh.removeFromParent();
      this.waterMesh.dispose();
    }
    this.dropFloodFalls();
    this.rubbleMesh.removeFromParent();
    this.rubbleMesh.dispose();
    this.quakeDust.removeFromParent();
    this.quakeDustGeo.dispose();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
  }

  private updateFlood(flood: FloodState | undefined, dt: number): void {
    if (!flood) {
      if (!this.floodActive) return;
      this.floodActive = false;
      if (this.waterMesh) this.placeWaterAtRest(this.waterMesh);
      if (this.floodFalls && this.floodFallsActive) {
        this.floodFallsActive = false;
        this.floodFalls.visible = false;
      }
      return;
    }

    this.floodActive = true;
    this.waterTime.value = this.seconds;
    if (flood.filling || flood.level > 0.004) {
      this.valveWheel.rotation.y += dt * (flood.filling ? 2.8 : -2.2);
    }

    if (this.waterMesh) {
      const level = clamp01(flood.level);
      const bobAmp = this.quality.waterRipples ? 0.55 : 0;
      let used = 0;
      for (let i = 0; i < this.waterZones.length; i++) {
        const zone = this.waterZones[i];
        if (level <= 0.004 && !isPermanentLake(zone)) continue;
        const y = zone.floor + level * zone.rise + Math.sin(this.seconds * 1.7 + i * 1.3) * bobAmp;
        this.dummy.position.set((zone.box.minX + zone.box.maxX) * 0.5, y, (zone.box.minZ + zone.box.maxZ) * 0.5);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(zone.box.maxX - zone.box.minX - 0.8, 1, zone.box.maxZ - zone.box.minZ - 0.8);
        this.dummy.updateMatrix();
        this.waterMesh.setMatrixAt(used++, this.dummy.matrix);
      }
      this.waterMesh.count = used;
      this.waterMesh.visible = used > 0;
      this.waterMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.floodFalls) {
      const pouring = flood.filling && flood.level < 0.99;
      if (!pouring) {
        if (this.floodFallsActive) {
          this.floodFallsActive = false;
          this.floodFalls.visible = false;
        }
      } else {
        this.floodFallsActive = true;
        this.floodFalls.visible = true;
        const baseY = this.places.valve.at.y;
        const surfaceY = baseY + clamp01(flood.level) * 140;
        const span = Math.max(4, baseY + 144 - surfaceY);
        for (let i = 0; i < FLOOD_FALLS_COUNT; i++) {
          const sign = i < 3 ? 1 : -1;
          const idx = i % 3;
          const px = sign * (idx === 0 ? 220 : idx === 1 ? -190 : 580);
          const pz = sign * (idx === 0 ? 290 : idx === 1 ? -160 : 380);
          const pulse = 1 + 0.14 * Math.sin(this.seconds * 8 + i * 2.1);
          this.dummy.position.set(px, surfaceY + span * 0.5, pz);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(8 * pulse, span, 8 * pulse);
          this.dummy.updateMatrix();
          this.floodFalls.setMatrixAt(i, this.dummy.matrix);
        }
        this.floodFalls.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private placeWaterAtRest(mesh: THREE.InstancedMesh): void {
    let used = 0;
    for (const idx of this.permanentIndices) {
      const zone = this.waterZones[idx];
      this.dummy.position.set((zone.box.minX + zone.box.maxX) * 0.5, zone.floor, (zone.box.minZ + zone.box.maxZ) * 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(zone.box.maxX - zone.box.minX - 0.8, 1, zone.box.maxZ - zone.box.minZ - 0.8);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(used++, this.dummy.matrix);
    }
    mesh.count = used;
    mesh.visible = used > 0;
    mesh.instanceMatrix.needsUpdate = true;
  }

  private updateQuake(quake: QuakeState | undefined, eye: Vec3): void {
    if (!quake) {
      if (!this.quakeActive) return;
      this.quakeActive = false;
      this.rubbleMesh.visible = false;
      this.rubbleMesh.count = 0;
      this.quakeDust.visible = false;
      this.lastRubbleKey = '';
      return;
    }

    this.quakeActive = true;
    const rubble = quake.rubble;
    const sites = this.places.rubble;

    if (rubble !== null && rubble.site >= 0 && rubble.site < sites.length) {
      const box = sites[rubble.site];
      const remainingShare = clamp01((RUBBLE_DIGS - rubble.digs) / RUBBLE_DIGS);
      const visibleBlocks = Math.max(1, Math.ceil(RUBBLE_BLOCKS * remainingShare));
      const fallKey = `${rubble.site}:${rubble.solid ? 's' : rubble.fallAge}:${rubble.digs}`;
      if (fallKey !== this.lastRubbleKey) {
        this.lastRubbleKey = fallKey;
        const fallProgress = rubble.solid ? 1 : clamp01(rubble.fallAge / Math.max(1, RUBBLE_SOLID_TICKS));
        this.placeRubblePile(box, visibleBlocks, fallProgress);
      }
      this.rubbleMesh.visible = true;
    } else if (this.rubbleMesh.visible) {
      this.rubbleMesh.visible = false;
      this.rubbleMesh.count = 0;
      this.lastRubbleKey = '';
    }

    const dustSiteIndex = rubble !== null ? rubble.site : quake.side;
    const dustSite = dustSiteIndex !== null && dustSiteIndex >= 0 && dustSiteIndex < sites.length
      ? sites[dustSiteIndex]
      : sites[0];
    const fallingDust = rubble !== null && rubble.fallAge < RUBBLE_SOLID_TICKS * 4;
    if (!dustSite || (quake.shake === null && !fallingDust)) {
      this.quakeDust.visible = false;
      return;
    }

    this.quakeDust.visible = true;
    const cx = (dustSite.minX + dustSite.maxX) * 0.5;
    const cz = (dustSite.minZ + dustSite.maxZ) * 0.5;
    const spanX = dustSite.maxX - dustSite.minX;
    const spanZ = dustSite.maxZ - dustSite.minZ;
    const fallAgeS = rubble !== null ? rubble.fallAge / TICK_RATE : 0;
    const fade = fallingDust ? 1 - smoothstep((fallAgeS - 1.4) / 1.4) : 0.85;
    this.quakeDustMat.opacity = 0.58 * clamp01(fade);

    for (let i = 0; i < this.quakeDustCap; i++) {
      const life = (hash01(i, 131) + this.seconds * 0.72) % 1;
      const spread = 0.55 + 0.75 * life;
      const x = cx + (((i * GOLDEN_CONJUGATE) % 1) - 0.5) * spanX * spread;
      const z = cz + (hash01(i, 137) - 0.5) * spanZ * spread;
      const y = rubble !== null
        ? dustSite.minY + 14 + (1 - Math.abs(life * 2 - 1)) * 96
        : dustSite.maxY - life * (dustSite.maxY - dustSite.minY);
      const o = i * 3;
      this.quakeDustPos[o] = x;
      this.quakeDustPos[o + 1] = y + (1 - nearEyeFade(x, y, z, eye, 56)) * 3;
      this.quakeDustPos[o + 2] = z;
    }
    this.quakeDustGeo.attributes.position.needsUpdate = true;
  }

  private placeRubblePile(box: BarrierBox, count: number, fallProgress: number): void {
    const w = box.maxX - box.minX;
    const h = box.maxY - box.minY;
    const d = box.maxZ - box.minZ;
    for (let i = 0; i < count; i++) {
      const layer = i / RUBBLE_BLOCKS;
      const sx = 24 + hash01(i, 149) * 26;
      const sy = 18 + hash01(i, 151) * 22;
      const sz = 24 + hash01(i, 157) * 26;
      const rx = box.minX + sx * 0.5 + hash01(i, 163) * Math.max(4, w - sx);
      const rz = box.minZ + sz * 0.5 + hash01(i, 167) * Math.max(4, d - sz);
      const targetY = box.minY + sy * 0.5 + layer * Math.max(8, h - sy - 8);
      const delay = layer * 0.35;
      const u = clamp01((fallProgress - delay) / Math.max(0.15, 1 - delay));
      const y = targetY + (1 - u * u) * (box.maxY + 24 - targetY);

      this.dummy.position.set(rx, y, rz);
      this.dummy.rotation.set(
        (hash01(i, 173) - 0.5) * 0.45,
        hash01(i, 179) * Math.PI * 2,
        (hash01(i, 181) - 0.5) * 0.45,
      );
      this.dummy.scale.set(sx, sy, sz);
      this.dummy.updateMatrix();
      this.rubbleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rubbleMesh.count = count;
    this.rubbleMesh.instanceMatrix.needsUpdate = true;
  }

  private buildFloodFalls(): void {
    const geo = new THREE.CylinderGeometry(0.8, 1.15, 1, 10, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x9fd6e2,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, mat, FLOOD_FALLS_COUNT);
    mesh.name = 'flood-falls';
    mesh.visible = false;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.floodFalls = mesh;
    this.floodFallsGeo = geo;
    this.floodFallsMat = mat;
    this.floodFallsActive = false;
    this.parent.add(mesh);
  }

  private dropFloodFalls(): void {
    if (!this.floodFalls) return;
    this.floodFalls.removeFromParent();
    this.floodFalls.dispose();
    this.floodFallsGeo?.dispose();
    this.floodFallsMat?.dispose();
    this.floodFalls = null;
    this.floodFallsGeo = null;
    this.floodFallsMat = null;
    this.floodFallsActive = false;
  }

  private buildDustPoints(cap: number): {
    points: THREE.Points;
    geo: THREE.BufferGeometry;
    pos: Float32Array;
    cap: number;
  } {
    const pos = new Float32Array(cap * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geo, this.quakeDustMat);
    points.name = 'quake-dust';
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
