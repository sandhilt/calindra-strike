import * as THREE from 'three';
import {
  DRIP_PEAK,
  SPILL_PEAK,
  TICK_RATE,
  caskLevel,
  dripLevel,
  seepLevel,
  type AccidentState,
  type BaseHazards,
  type Drip,
  type HazardRoom,
  type RoomSeal,
  type Vec3,
} from '@calindra-strike/shared';
import {
  ColoredBuilder,
  GOLDEN_ANGLE,
  GOLDEN_CONJUGATE,
  budgetedCount,
  clamp01,
  hash01,
  nearEyeFade,
  smoothstep,
  type HazardQuality,
} from './base-hazard-shared.ts';
import { LAVA_GLSL } from './volcano-lava.ts';

/** Falling or landed radioactive ceiling droplet (`radiation.ts` `dripLevel`). */
export interface RadiationDrip {
  /** Floor landing spot, world units. */
  readonly at: Vec3;
  /** Ceiling height the drop falls from; defaults to `at.y + 150`. */
  readonly fromY?: number;
  /** Ticks since release: falls under gravity, then spreads as a 24 s floor puddle. */
  readonly age: number;
}

/** The drips the server sends (`drips.ts`) as the pictures this view draws: the same spot, release height and age. */
export function dripPictures(drips: readonly Drip[]): RadiationDrip[] {
  return drips.map((d): RadiationDrip => ({ at: { x: d.x, y: d.floor, z: d.z }, fromY: d.fromY, age: d.age }));
}

const RAD_MIST_BASE = 28;
const MAX_DRIPS = 16;
const SPILL_WALL_STREAMS = 6;
const MAX_TIP_PUDDLES = 4;

const SPILL_RAMP_S = 9;
const SPILL_FALL_S = 23;
const SPILL_END_S = 29;
const CASK_TIP_S = 0.7;
const CASK_UP_S = 32;
const CASK_STAND_S = 1.6;
const DRIP_GRAVITY_UNITS_S2 = 520;
const DRIP_DEFAULT_DROP_UNITS = 150;

const CASK_BODY_COLOR = 0xb8a328;
const CASK_RIB_COLOR = 0x262925;
const CASK_BAND_COLOR = 0x191b18;
const CASK_CAP_COLOR = 0x6f7670;

const SLIME_VERTEX = `
attribute vec4 aParam;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vParam;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vParam = aParam;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const SLIME_CORE_GLSL = `
${LAVA_GLSL}
uniform float uTime;
uniform float uAnimated;
varying vec2 vUv;
varying vec3 vWorld;
varying vec4 vParam;
#include <fog_pars_fragment>

float slimeHash(float n, float seed) {
  return fract(sin(n * 127.1 + seed * 31.7) * 43758.5453);
}

vec3 greenSlimeColor(vec2 p, float edge, float t) {
  float px = length(vWorld - cameraPosition) * 0.002;
  vec3 melt = lavaColour(p, t * 0.85, 0.9, px);
  float lum = clamp(dot(melt, vec3(0.55, 0.4, 0.05)), 0.0, 1.0);
  vec3 col = mix(vec3(0.025, 0.11, 0.008), vec3(0.36, 0.90, 0.08), smoothstep(0.18, 1.04, lum));
  col = mix(col, vec3(0.62, 0.98, 0.22), smoothstep(0.82, 1.0, lum) * 0.42);
  float sheen = smoothstep(0.1, 0.9, edge) * (0.22 + 0.28 * lum);
  return col * (0.62 + 0.38 * smoothstep(0.0, 0.55, edge)) + vec3(0.34, 0.52, 0.24) * sheen;
}
`;

const WALL_SLIME_FRAGMENT = `
${SLIME_CORE_GLSL}
void main() {
  float opacity = vParam.x;
  if (opacity <= 0.01) discard;
  float seed = vParam.y;
  float width = vParam.z;
  float height = vParam.w;
  float t = uTime * uAnimated;
  float u = (vUv.x - 0.5) * width;
  float y = (1.0 - vUv.y) * height;
  float f = exp(-(length(vec2(u * 0.5, (y - 16.0) * 1.05)) - 8.0) * 0.34 * min(1.0, opacity * 4.0));
  for (int i = 0; i < 6; i++) {
    float a = float(i);
    float r = slimeHash(a + 1.0, seed);
    float x0 = (a - 2.5) * width * 0.13 + (slimeHash(a + 9.0, seed) - 0.5) * 5.0;
    float w = 2.2 + 2.5 * slimeHash(a + 17.0, seed);
    float len = 10.0 + (height + 8.0) * (0.48 + 0.6 * r) * clamp(opacity * 1.35 - 0.24 * slimeHash(a + 5.0, seed), 0.0, 1.0);
    float cx = x0 * (0.55 + 0.45 * smoothstep(10.0, 42.0, y)) + sin(y * 0.055 + a * 2.1 + seed) * 2.6;
    float swell = 1.0 + 0.30 * sin(y * 0.13 - t * (1.6 + r) + a * 3.0);
    float bead = exp(-pow((y - len) / 6.0, 2.0)) * 0.72;
    float d = y < 14.0 ? 9.0 : (y < len ? abs(u - cx) - w * (swell * 0.8 + bead) : length(vec2(u - cx, (y - len) * 0.8)) - w * (0.8 + bead));
    f += exp(-d * 0.60);
  }
  float edge = f - 1.0;
  if (edge < 0.0) discard;
  vec3 col = greenSlimeColor(vec2(u * 1.4, y * 0.6 - t * 13.0), edge, t);
  gl_FragColor = vec4(col, smoothstep(0.0, 0.24, edge) * min(1.0, opacity * 4.5));
  #include <fog_fragment>
}
`;

const PUDDLE_SLIME_FRAGMENT = `
${SLIME_CORE_GLSL}
void main() {
  float opacity = vParam.x;
  if (opacity <= 0.01) discard;
  float seed = vParam.y;
  float radius = vParam.z;
  float t = uTime * uAnimated;
  vec2 p = (vUv - 0.5) * 2.0 * radius;
  float ang = atan(p.y, p.x);
  float dist = length(p);
  float wobble = 0.74 + 0.10 * sin(ang * 3.0 + seed) + 0.07 * sin(ang * 5.0 + seed * 2.0 + 0.4 * sin(t * 0.6)) + 0.045 * sin(ang * 9.0 - seed);
  float edge = (radius * wobble - dist) / max(1.0, radius) * 4.2;
  if (edge < 0.0) discard;
  vec3 col = greenSlimeColor(p * 0.9 + vec2(seed * 9.0, seed * 5.0), edge, t);
  gl_FragColor = vec4(col, smoothstep(0.0, 0.30, edge) * opacity);
  #include <fog_fragment>
}
`;

function buildCaskGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(12.2, 12.2, 43.2, 14, CASK_BODY_COLOR, { x: 0, y: 21.8, z: 0 });
  b.cylinder(12.6, 12.6, 8.6, 14, CASK_BAND_COLOR, { x: 0, y: 22, z: 0 });
  for (const y of [1.4, 14.5, 29.5, 42.6] as const) {
    b.cylinder(13.1, 13.1, 1.8, 14, CASK_RIB_COLOR, { x: 0, y, z: 0 });
  }
  b.cylinder(2.1, 2.1, 1.4, 8, CASK_CAP_COLOR, { x: 5.2, y: 44.1, z: 0 });
  b.cylinder(1.3, 1.3, 1.4, 8, CASK_CAP_COLOR, { x: -4.8, y: 44.1, z: 3.2 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build cask geometry');
  return merged;
}

function seepYaw(at: Vec3): number {
  if (Math.abs(Math.abs(at.z) - 463.56) < 25) return at.z < 0 ? 0 : Math.PI;
  if (Math.abs(at.x) > 800) return at.x > 0 ? -Math.PI / 2 : Math.PI / 2;
  return at.x > 0 ? Math.PI / 2 : -Math.PI / 2;
}

function spillStrength(state: RoomSeal): number {
  if (state.phase === 'idle') return 0;
  const seconds = state.age / TICK_RATE;
  const ramp = Math.min(1, seconds / SPILL_RAMP_S);
  const fall = clamp01((SPILL_END_S - Math.max(seconds, SPILL_FALL_S)) / (SPILL_END_S - SPILL_FALL_S));
  return ramp * fall;
}

/**
 * Radiation hazards: tippable casks that leak and stand back upright, green liquid wall seeps, sealed-room green
 * spills, and falling/landed ceiling drips — shaded with the Forja volcano lava GLSL remapped to radioactive green.
 * Never places fire near radiation.
 */
export class RadiationHazards {
  private readonly parent: THREE.Group;
  private readonly places: BaseHazards;
  private readonly puffTex: THREE.DataTexture;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly quat = new THREE.Quaternion();
  private readonly axisVec = new THREE.Vector3();
  private readonly baseQuat = new THREE.Quaternion();

  private quality: HazardQuality;
  private seconds = 0;

  private readonly casksMesh: THREE.InstancedMesh | null = null;
  private casksActive = false;
  private readonly tippedSet = new Set<number>();

  private readonly slimeTime = { value: 0 };
  private readonly slimeAnimated = { value: 1 };
  private readonly wallSlimeMat: THREE.ShaderMaterial;
  private readonly puddleSlimeMat: THREE.ShaderMaterial;
  private readonly wallSeeps: THREE.InstancedMesh;
  private readonly wallParams: Float32Array;
  private readonly wallParamAttr: THREE.InstancedBufferAttribute;
  private readonly puddles: THREE.InstancedMesh;
  private readonly puddleParams: Float32Array;
  private readonly puddleParamAttr: THREE.InstancedBufferAttribute;
  private readonly dripsMesh: THREE.InstancedMesh;
  private wallActive = false;
  private puddleActive = false;
  private dripsActive = false;

  private radMist: THREE.Points | null = null;
  private radMistGeo: THREE.BufferGeometry | null = null;
  private radMistPos: Float32Array | null = null;
  private radMistMat: THREE.PointsMaterial | null = null;
  private radMistCap = 0;
  private radMistActive = false;

  constructor(parent: THREE.Group, places: BaseHazards, puffTex: THREE.DataTexture, quality: HazardQuality) {
    this.parent = parent;
    this.places = places;
    this.puffTex = puffTex;
    this.quality = quality;
    this.slimeAnimated.value = quality.lavaAnimated ? 1 : 0;

    if (places.casks.length > 0) {
      const caskGeo = this.trackGeo(buildCaskGeometry());
      const caskMat = this.trackMat(new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.52,
        metalness: 0.42,
      }));
      const mesh = new THREE.InstancedMesh(caskGeo, caskMat, places.casks.length);
      mesh.name = 'hazards-casks';
      mesh.frustumCulled = false;
      for (let i = 0; i < places.casks.length; i++) this.placeCaskUpright(mesh, i);
      mesh.instanceMatrix.needsUpdate = true;
      this.casksMesh = mesh;
      this.parent.add(mesh);
    }

    this.wallSlimeMat = this.trackMat(this.makeSlimeMaterial(WALL_SLIME_FRAGMENT, quality.lavaDetail));
    this.puddleSlimeMat = this.trackMat(this.makeSlimeMaterial(PUDDLE_SLIME_FRAGMENT, quality.lavaDetail));

    const wallCap = Math.max(1, places.seeps.length + SPILL_WALL_STREAMS);
    const wallGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
    this.wallParams = new Float32Array(wallCap * 4);
    this.wallParamAttr = new THREE.InstancedBufferAttribute(this.wallParams, 4);
    this.wallParamAttr.setUsage(THREE.DynamicDrawUsage);
    wallGeo.setAttribute('aParam', this.wallParamAttr);
    this.wallSeeps = new THREE.InstancedMesh(wallGeo, this.wallSlimeMat, wallCap);
    this.wallSeeps.name = 'rad-wall-seeps';
    this.wallSeeps.count = 0;
    this.wallSeeps.visible = false;
    this.wallSeeps.frustumCulled = false;
    this.wallSeeps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parent.add(this.wallSeeps);

    const puddleCap = Math.max(1, places.seeps.length + SPILL_WALL_STREAMS + MAX_TIP_PUDDLES + MAX_DRIPS);
    const puddleGeo = this.trackGeo(new THREE.PlaneGeometry(2, 2));
    puddleGeo.rotateX(-Math.PI / 2);
    this.puddleParams = new Float32Array(puddleCap * 4);
    this.puddleParamAttr = new THREE.InstancedBufferAttribute(this.puddleParams, 4);
    this.puddleParamAttr.setUsage(THREE.DynamicDrawUsage);
    puddleGeo.setAttribute('aParam', this.puddleParamAttr);
    this.puddles = new THREE.InstancedMesh(puddleGeo, this.puddleSlimeMat, puddleCap);
    this.puddles.name = 'rad-puddles';
    this.puddles.count = 0;
    this.puddles.visible = false;
    this.puddles.frustumCulled = false;
    this.puddles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parent.add(this.puddles);

    const dripGeo = this.trackGeo(new THREE.SphereGeometry(1.9, 8, 6));
    const dripMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xb7ff3c }));
    this.dripsMesh = new THREE.InstancedMesh(dripGeo, dripMat, MAX_DRIPS);
    this.dripsMesh.name = 'rad-drips';
    this.dripsMesh.count = 0;
    this.dripsMesh.visible = false;
    this.dripsMesh.frustumCulled = false;
    this.dripsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parent.add(this.dripsMesh);

    if (quality.decorations) this.buildRadMist(budgetedCount(RAD_MIST_BASE, quality.particleScale));
  }

  setQuality(quality: HazardQuality): void {
    const prevDetail = this.quality.lavaDetail;
    this.quality = quality;
    this.slimeAnimated.value = quality.lavaAnimated ? 1 : 0;
    if (quality.lavaDetail !== prevDetail) {
      this.wallSlimeMat.defines = { LAVA_DETAIL: quality.lavaDetail };
      this.wallSlimeMat.needsUpdate = true;
      this.puddleSlimeMat.defines = { LAVA_DETAIL: quality.lavaDetail };
      this.puddleSlimeMat.needsUpdate = true;
    }

    if (!quality.decorations) {
      this.dropRadMist();
    } else {
      const nextMist = budgetedCount(RAD_MIST_BASE, quality.particleScale);
      if (!this.radMist || nextMist !== this.radMistCap) {
        this.dropRadMist();
        this.buildRadMist(nextMist);
      }
    }
  }

  update(
    spill: RoomSeal | undefined,
    accidents: AccidentState | undefined,
    drips: readonly RadiationDrip[] | undefined,
    tick: number | undefined,
    dt: number,
    eye: Vec3,
  ): void {
    const spillRunning = spill !== undefined && spill.phase !== 'idle' && spill.room >= 0 && spill.room < this.places.rooms.length;
    const hasTips = accidents !== undefined && accidents.running.some((a) => a.kind === 'tip');
    const hasDrips = drips !== undefined && drips.length > 0;
    const hasSeeps = tick !== undefined && this.places.seeps.length > 0;
    if (spillRunning || hasTips || hasDrips || hasSeeps) this.seconds += dt;

    this.updateCasks(hasTips ? accidents : undefined);

    let wallCount = 0;
    let puddleCount = 0;
    let dripCount = 0;

    if (tick !== undefined) {
      for (let i = 0; i < this.places.seeps.length; i++) {
        const level = seepLevel(i, tick);
        if (level <= 0.01) continue;
        const seep = this.places.seeps[i];
        const yaw = seepYaw(seep.at);
        const nx = Math.sin(yaw);
        const nz = Math.cos(yaw);
        this.writeWallSlime(wallCount++, seep.at.x + nx * 1.4, seep.at.y + 72, seep.at.z + nz * 1.4, yaw, 74, 140, level, i * 17 + 3);
        const radius = 58 * (0.35 + 0.65 * level);
        this.writePuddleSlime(puddleCount++, seep.at.x + nx * 34, seep.at.y + 1.1, seep.at.z + nz * 34, radius, 0.9 * level, i * 29 + 7);
      }
    }

    if (spillRunning && spill) {
      const room = this.places.rooms[spill.room];
      const strength = spillStrength(spill);
      if (strength > 0.01) {
        const w = room.maxX - room.minX;
        const d = room.maxZ - room.minZ;
        const h = room.maxY - room.minY - 8;
        const ramp = Math.min(1, spill.age / TICK_RATE / SPILL_RAMP_S);
        for (let i = 0; i < SPILL_WALL_STREAMS; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const u = ((i * 0.37 + 0.2) % 1) * 0.7 + 0.15;
          const alongX = i < 3;
          const wx = alongX ? room.minX + w * u : side < 0 ? room.minX + 18 : room.maxX - 18;
          const wz = alongX ? (side < 0 ? room.minZ + 18 : room.maxZ - 18) : room.minZ + d * u;
          const yaw = alongX ? (side < 0 ? 0 : Math.PI) : (side < 0 ? Math.PI / 2 : -Math.PI / 2);
          this.writeWallSlime(wallCount++, wx, room.minY + h * 0.5 + 2, wz, yaw, 108, h, strength, 100 + i * 19);
          this.writePuddleSlime(
            puddleCount++,
            wx + Math.sin(yaw) * 44,
            room.minY + 1.2,
            wz + Math.cos(yaw) * 44,
            64 * (0.3 + 0.85 * ramp),
            0.92 * strength,
            130 + i * 13,
          );
        }
      }
      this.updateRadMist(room, strength * (SPILL_PEAK / 1.7), eye);
    } else if (this.radMistActive && this.radMist) {
      this.radMistActive = false;
      this.radMist.visible = false;
    }

    if (hasTips && accidents) {
      for (const acc of accidents.running) {
        if (acc.kind !== 'tip' || acc.spot < 0 || acc.spot >= this.places.casks.length) continue;
        const level = caskLevel(acc.age);
        if (level <= 0.01) continue;
        const cask = this.places.casks[acc.spot];
        const ang = acc.spot * GOLDEN_ANGLE;
        const grow = smoothstep((acc.age / TICK_RATE - CASK_TIP_S) / 7);
        this.writePuddleSlime(
          puddleCount++,
          cask.x + Math.cos(ang) * 24,
          cask.y + 1.15,
          cask.z + Math.sin(ang) * 24,
          64 * (0.28 + 0.72 * grow),
          0.92 * level,
          200 + acc.spot * 11,
        );
      }
    }

    if (hasDrips && drips) {
      for (let i = 0; i < drips.length && i < MAX_DRIPS; i++) {
        const drip = drips[i];
        const fromY = drip.fromY ?? drip.at.y + DRIP_DEFAULT_DROP_UNITS;
        const dropHeight = Math.max(8, fromY - drip.at.y);
        const fallSeconds = Math.sqrt((2 * dropHeight) / DRIP_GRAVITY_UNITS_S2);
        const ageSeconds = Math.max(0, drip.age) / TICK_RATE;
        if (ageSeconds < fallSeconds) {
          const y = fromY - 0.5 * DRIP_GRAVITY_UNITS_S2 * ageSeconds * ageSeconds;
          this.dummy.position.set(drip.at.x, Math.max(drip.at.y + 2, y), drip.at.z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(1, 2.0 + 1.4 * (ageSeconds / fallSeconds), 1);
          this.dummy.updateMatrix();
          this.dripsMesh.setMatrixAt(dripCount++, this.dummy.matrix);
        } else {
          const landedTicks = drip.age - Math.round(fallSeconds * TICK_RATE);
          const share = dripLevel(landedTicks) / DRIP_PEAK;
          if (share > 0.01) {
            const grow = Math.min(1, 0.35 + (ageSeconds - fallSeconds) * 1.6);
            this.writePuddleSlime(puddleCount++, drip.at.x, drip.at.y + 1.25, drip.at.z, 34 * grow, 0.9 * share, 300 + i * 23);
          }
        }
      }
    }

    if (wallCount > 0 || puddleCount > 0) this.slimeTime.value = this.seconds;
    this.commitInstanced(this.wallSeeps, wallCount, this.wallActive, (v) => { this.wallActive = v; }, this.wallParamAttr);
    this.commitInstanced(this.puddles, puddleCount, this.puddleActive, (v) => { this.puddleActive = v; }, this.puddleParamAttr);
    this.commitInstanced(this.dripsMesh, dripCount, this.dripsActive, (v) => { this.dripsActive = v; });
  }

  dispose(): void {
    if (this.casksMesh) {
      this.casksMesh.removeFromParent();
      this.casksMesh.dispose();
    }
    this.wallSeeps.removeFromParent();
    this.wallSeeps.dispose();
    this.puddles.removeFromParent();
    this.puddles.dispose();
    this.dripsMesh.removeFromParent();
    this.dripsMesh.dispose();
    this.dropRadMist();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
  }

  private commitInstanced(
    mesh: THREE.InstancedMesh,
    count: number,
    wasActive: boolean,
    setActive: (v: boolean) => void,
    extraAttr?: THREE.InstancedBufferAttribute,
  ): void {
    if (count > 0) {
      setActive(true);
      mesh.count = count;
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = true;
      if (extraAttr) extraAttr.needsUpdate = true;
    } else if (wasActive) {
      setActive(false);
      mesh.count = 0;
      mesh.visible = false;
    }
  }

  private updateCasks(accidents: AccidentState | undefined): void {
    const mesh = this.casksMesh;
    if (!mesh) return;
    if (!accidents) {
      if (!this.casksActive) return;
      for (const spot of this.tippedSet) this.placeCaskUpright(mesh, spot);
      this.tippedSet.clear();
      this.casksActive = false;
      mesh.instanceMatrix.needsUpdate = true;
      return;
    }

    const currentTips = new Set<number>();
    let changed = false;
    for (const acc of accidents.running) {
      if (acc.kind !== 'tip' || acc.spot < 0 || acc.spot >= this.places.casks.length) continue;
      currentTips.add(acc.spot);
      const seconds = acc.age / TICK_RATE;
      const tipFactor = seconds < CASK_TIP_S
        ? (seconds / CASK_TIP_S) ** 2
        : seconds < CASK_UP_S
          ? 1 - Math.max(0, Math.sin(Math.min(1, (seconds - CASK_TIP_S) / 0.35) * Math.PI)) * 0.07
          : 1 - smoothstep((seconds - CASK_UP_S) / CASK_STAND_S);
      this.placeCaskTipped(mesh, acc.spot, tipFactor);
      changed = true;
    }

    for (const spot of this.tippedSet) {
      if (!currentTips.has(spot)) {
        this.placeCaskUpright(mesh, spot);
        changed = true;
      }
    }
    this.tippedSet.clear();
    for (const spot of currentTips) this.tippedSet.add(spot);
    this.casksActive = currentTips.size > 0;
    if (changed) mesh.instanceMatrix.needsUpdate = true;
  }

  private placeCaskUpright(mesh: THREE.InstancedMesh, index: number): void {
    const at = this.places.casks[index];
    this.dummy.position.set(at.x, at.y, at.z);
    this.dummy.rotation.set(0, index * GOLDEN_ANGLE, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
  }

  private placeCaskTipped(mesh: THREE.InstancedMesh, index: number, tipFactor: number): void {
    const at = this.places.casks[index];
    const dirAngle = index * GOLDEN_ANGLE;
    this.axisVec.set(-Math.sin(dirAngle), 0, Math.cos(dirAngle));
    this.quat.setFromAxisAngle(this.axisVec, tipFactor * (Math.PI / 2));
    this.baseQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, dirAngle);
    this.quat.multiply(this.baseQuat);
    this.dummy.position.set(
      at.x + Math.cos(dirAngle) * 8 * tipFactor,
      at.y + 13 * Math.sin(tipFactor * (Math.PI / 2)),
      at.z + Math.sin(dirAngle) * 8 * tipFactor,
    );
    this.dummy.quaternion.copy(this.quat);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
  }

  private writeWallSlime(
    slot: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    width: number,
    height: number,
    opacity: number,
    seed: number,
  ): void {
    if (slot >= this.wallSeeps.instanceMatrix.count) return;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, yaw, 0);
    this.dummy.scale.set(width, height, 1);
    this.dummy.updateMatrix();
    this.wallSeeps.setMatrixAt(slot, this.dummy.matrix);
    const o = slot * 4;
    this.wallParams[o] = clamp01(opacity);
    this.wallParams[o + 1] = seed % 97;
    this.wallParams[o + 2] = width;
    this.wallParams[o + 3] = height;
  }

  private writePuddleSlime(slot: number, x: number, y: number, z: number, radius: number, opacity: number, seed: number): void {
    if (slot >= this.puddles.instanceMatrix.count) return;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(radius, 1, radius);
    this.dummy.updateMatrix();
    this.puddles.setMatrixAt(slot, this.dummy.matrix);
    const o = slot * 4;
    this.puddleParams[o] = clamp01(opacity);
    this.puddleParams[o + 1] = seed % 97;
    this.puddleParams[o + 2] = radius;
    this.puddleParams[o + 3] = 0;
  }

  private updateRadMist(room: HazardRoom, strength: number, eye: Vec3): void {
    if (!this.radMist || !this.radMistPos || !this.radMistGeo || !this.radMistMat) return;
    if (strength <= 0.01) {
      if (this.radMistActive) {
        this.radMistActive = false;
        this.radMist.visible = false;
      }
      return;
    }
    this.radMistActive = true;
    this.radMist.visible = true;
    this.radMistMat.opacity = 0.24 * clamp01(strength);
    const w = room.maxX - room.minX;
    const d = room.maxZ - room.minZ;
    for (let i = 0; i < this.radMistCap; i++) {
      const ang = i * 2.4 + this.seconds * 0.18;
      const x = room.minX + 18 + ((i * GOLDEN_CONJUGATE) % 1) * (w - 36) + Math.sin(ang) * 16;
      const z = room.minZ + 18 + hash01(i, 61) * (d - 36) + Math.cos(ang) * 16;
      const y = room.minY + 24 + (i % 4) * 24;
      const fade = nearEyeFade(x, y, z, eye, 60);
      const o = i * 3;
      this.radMistPos[o] = x;
      this.radMistPos[o + 1] = y + (1 - fade) * 4;
      this.radMistPos[o + 2] = z;
    }
    this.radMistGeo.attributes.position.needsUpdate = true;
  }

  private makeSlimeMaterial(fragmentShader: string, detail: number): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      defines: { LAVA_DETAIL: detail },
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { uTime: this.slimeTime, uAnimated: this.slimeAnimated },
      ]),
      vertexShader: SLIME_VERTEX,
      fragmentShader,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    mat.uniforms.uTime = this.slimeTime;
    mat.uniforms.uAnimated = this.slimeAnimated;
    return mat;
  }

  private buildRadMist(cap: number): void {
    const pos = new Float32Array(cap * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size: 112,
      map: this.puffTex,
      color: 0x76e82a,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'rad-mist';
    pts.visible = false;
    pts.frustumCulled = false;
    this.radMist = pts;
    this.radMistGeo = geo;
    this.radMistPos = pos;
    this.radMistMat = mat;
    this.radMistCap = cap;
    this.radMistActive = false;
    this.parent.add(pts);
  }

  private dropRadMist(): void {
    if (!this.radMist) return;
    this.radMist.removeFromParent();
    this.radMistGeo?.dispose();
    this.radMistMat?.dispose();
    this.radMist = null;
    this.radMistGeo = null;
    this.radMistPos = null;
    this.radMistMat = null;
    this.radMistCap = 0;
    this.radMistActive = false;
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
