import * as THREE from 'three';
import {
  LAVA_HOLD_TICKS,
  LAVA_REACH_UNITS,
  LAVA_START_TICKS,
  LAVA_WARN_TICKS,
  lavaReach,
  type BaseHazards,
  type LavaState,
} from '@calindra-strike/shared';
import {
  ColoredBuilder,
  budgetedCount,
  clamp01,
  hash01,
  type HazardQuality,
} from './base-hazard-shared.ts';
import { LAVA_GLSL } from './volcano-lava.ts';

const LAVA_SPARKS_BASE = 36;
const DRAIN_COLLAR_COLOR = 0x7a756b;
const DRAIN_IRON_COLOR = 0x4b4e54;

const DRAIN_LAVA_VERTEX = `
attribute vec2 aDrain;
varying vec3 vWorld;
varying float vDist;
varying vec2 vDrain;
#include <fog_pars_vertex>
void main() {
  vDrain = aDrain;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  vDist = length(mvPosition.xyz);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const DRAIN_LAVA_FRAGMENT = `
uniform float uTime;
uniform float uAnimated;
uniform float uReach;
uniform float uCooled;
varying vec3 vWorld;
varying float vDist;
varying vec2 vDrain;
#include <fog_pars_fragment>
${LAVA_GLSL}
void main() {
  if (uReach <= 0.5) discard;
  float d = length(vWorld.xz - vDrain);
  float edge = uReach - d + 9.0 * ashNoise(vWorld.xz / 26.0) + 4.0 * ashNoise(vWorld.xz / 9.0);
  if (edge < 0.0) discard;
  float px = vDist * 0.002;
  vec3 toCam = cameraPosition - vWorld;
  vec3 viewDir = toCam / max(length(toCam), 0.001);
  vec3 col = lavaLit(vWorld.xz, uTime * uAnimated, 0.92, px, viewDir);
  col += vec3(0.90, 0.32, 0.05) * exp(-edge / 6.0) * (1.0 - uCooled);
  col = mix(col, vec3(0.06, 0.05, 0.05) + col * 0.14, uCooled);
  float alpha = smoothstep(0.0, 2.2, edge) * 0.94;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
  #include <fog_fragment>
}
`;

/** Adds static concrete storm-drain collars into the shared static fixtures builder. */
export function addLavaFixtures(b: ColoredBuilder, places: BaseHazards): void {
  const floorY = places.lava.floorY;
  for (const d of places.lava.drains) {
    const halfX = Math.abs(d.x) > 400 ? 55 : 45;
    const halfZ = 20;
    const rim = 5;
    b.box(halfX * 2 + rim * 2, 1.2, rim, DRAIN_COLLAR_COLOR, { x: d.x, y: floorY + 0.6, z: d.z - halfZ - rim * 0.5 });
    b.box(halfX * 2 + rim * 2, 1.2, rim, DRAIN_COLLAR_COLOR, { x: d.x, y: floorY + 0.6, z: d.z + halfZ + rim * 0.5 });
    b.box(rim, 1.2, halfZ * 2 - 0.4, DRAIN_COLLAR_COLOR, { x: d.x - halfX - rim * 0.5, y: floorY + 0.6, z: d.z });
    b.box(rim, 1.2, halfZ * 2 - 0.4, DRAIN_COLLAR_COLOR, { x: d.x + halfX + rim * 0.5, y: floorY + 0.6, z: d.z });
  }
}

function buildDrainGrateGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.box(1, 1.4, 0.08, DRAIN_IRON_COLOR, { x: 0, y: 0.7, z: -0.46 });
  b.box(1, 1.4, 0.08, DRAIN_IRON_COLOR, { x: 0, y: 0.7, z: 0.46 });
  b.box(0.06, 1.4, 0.82, DRAIN_IRON_COLOR, { x: -0.47, y: 0.7, z: 0 });
  b.box(0.06, 1.4, 0.82, DRAIN_IRON_COLOR, { x: 0.47, y: 0.7, z: 0 });
  for (let i = -3; i <= 3; i++) {
    b.box(0.045, 1.1, 0.82, DRAIN_IRON_COLOR, { x: i * 0.125, y: 0.65, z: 0 });
  }
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build storm drain grate geometry');
  return merged;
}

/**
 * Storm-drain lava eruption on S1: iron grates that heat up during the warning, glowing drain shafts, and molten
 * lava spreading across the floor using the Forja volcano shader (`LAVA_GLSL`), hardening to crust when cooled.
 */
export class LavaHazards {
  private readonly parent: THREE.Group;
  private readonly places: BaseHazards;
  private readonly puffTex: THREE.DataTexture;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly dummy = new THREE.Object3D();

  private quality: HazardQuality;
  private seconds = 0;

  private readonly grateMat: THREE.MeshStandardMaterial | null = null;
  private readonly grateMesh: THREE.InstancedMesh | null = null;
  private readonly wellGlowMat: THREE.MeshBasicMaterial | null = null;
  private readonly wellGlowMesh: THREE.InstancedMesh | null = null;
  private readonly lavaSheetMat: THREE.ShaderMaterial | null = null;
  private readonly lavaSheetMesh: THREE.InstancedMesh | null = null;
  private readonly lavaTime = { value: 0 };
  private readonly lavaAnimated = { value: 1 };
  private readonly lavaReachU = { value: 0 };
  private readonly lavaCooledU = { value: 0 };
  private lavaActive = false;

  private lavaSparks: THREE.Points | null = null;
  private lavaSparksGeo: THREE.BufferGeometry | null = null;
  private lavaSparksPos: Float32Array | null = null;
  private lavaSparksMat: THREE.PointsMaterial | null = null;
  private lavaSparksCap = 0;
  private lavaSparksActive = false;

  constructor(parent: THREE.Group, places: BaseHazards, puffTex: THREE.DataTexture, quality: HazardQuality) {
    this.parent = parent;
    this.places = places;
    this.puffTex = puffTex;
    this.quality = quality;
    this.lavaAnimated.value = quality.lavaAnimated ? 1 : 0;

    const drains = places.lava.drains;
    if (drains.length === 0) return;

    const floorY = places.lava.floorY;
    const grateGeo = this.trackGeo(buildDrainGrateGeometry());
    const grateMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.62,
      emissive: 0xff4a12,
      emissiveIntensity: 0,
    }));
    const grates = new THREE.InstancedMesh(grateGeo, grateMat, drains.length);
    grates.name = 'hazards-lava-grates';
    grates.frustumCulled = false;
    for (let i = 0; i < drains.length; i++) {
      const d = drains[i];
      const w = Math.abs(d.x) > 400 ? 110 : 90;
      this.dummy.position.set(d.x, floorY + 0.1, d.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(w, 1, 40);
      this.dummy.updateMatrix();
      grates.setMatrixAt(i, this.dummy.matrix);
    }
    grates.instanceMatrix.needsUpdate = true;
    this.grateMat = grateMat;
    this.grateMesh = grates;
    this.parent.add(grates);

    const wellGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
    wellGeo.rotateX(-Math.PI / 2);
    const wellMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0xff5a12,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }));
    const wells = new THREE.InstancedMesh(wellGeo, wellMat, drains.length);
    wells.name = 'lava-well-glow';
    wells.visible = false;
    wells.frustumCulled = false;
    for (let i = 0; i < drains.length; i++) {
      const d = drains[i];
      const w = Math.abs(d.x) > 400 ? 104 : 84;
      this.dummy.position.set(d.x, floorY + 0.35, d.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(w, 1, 36);
      this.dummy.updateMatrix();
      wells.setMatrixAt(i, this.dummy.matrix);
    }
    wells.instanceMatrix.needsUpdate = true;
    this.wellGlowMat = wellMat;
    this.wellGlowMesh = wells;
    this.parent.add(wells);

    const sheetGeo = this.trackGeo(new THREE.PlaneGeometry(2, 2));
    sheetGeo.rotateX(-Math.PI / 2);
    const drainCoords = new Float32Array(drains.length * 2);
    for (let i = 0; i < drains.length; i++) {
      drainCoords[i * 2] = drains[i].x;
      drainCoords[i * 2 + 1] = drains[i].z;
    }
    sheetGeo.setAttribute('aDrain', new THREE.InstancedBufferAttribute(drainCoords, 2));

    const sheetMat = this.trackMat(new THREE.ShaderMaterial({
      defines: { LAVA_DETAIL: quality.lavaDetail },
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: this.lavaTime,
          uAnimated: this.lavaAnimated,
          uReach: this.lavaReachU,
          uCooled: this.lavaCooledU,
        },
      ]),
      vertexShader: DRAIN_LAVA_VERTEX,
      fragmentShader: DRAIN_LAVA_FRAGMENT,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }));
    sheetMat.uniforms.uTime = this.lavaTime;
    sheetMat.uniforms.uAnimated = this.lavaAnimated;
    sheetMat.uniforms.uReach = this.lavaReachU;
    sheetMat.uniforms.uCooled = this.lavaCooledU;

    const sheets = new THREE.InstancedMesh(sheetGeo, sheetMat, drains.length);
    sheets.name = 'lava-sheets';
    sheets.visible = false;
    sheets.frustumCulled = false;
    sheets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lavaSheetMat = sheetMat;
    this.lavaSheetMesh = sheets;
    this.parent.add(sheets);

    if (quality.decorations) this.buildLavaSparks(budgetedCount(LAVA_SPARKS_BASE, quality.particleScale));
  }

  setQuality(quality: HazardQuality): void {
    const prevDetail = this.quality.lavaDetail;
    this.quality = quality;
    this.lavaAnimated.value = quality.lavaAnimated ? 1 : 0;

    if (this.lavaSheetMat && quality.lavaDetail !== prevDetail) {
      this.lavaSheetMat.defines = { LAVA_DETAIL: quality.lavaDetail };
      this.lavaSheetMat.needsUpdate = true;
    }

    if (!quality.decorations) {
      this.dropLavaSparks();
    } else if (this.places.lava.drains.length > 0) {
      const nextSparks = budgetedCount(LAVA_SPARKS_BASE, quality.particleScale);
      if (!this.lavaSparks || nextSparks !== this.lavaSparksCap) {
        this.dropLavaSparks();
        this.buildLavaSparks(nextSparks);
      }
    }
  }

  update(lava: LavaState | undefined, dt: number): void {
    const drains = this.places.lava.drains;
    if (drains.length === 0) return;

    if (!lava || lava.clock === null) {
      if (!this.lavaActive) return;
      this.lavaActive = false;
      if (this.grateMat) this.grateMat.emissiveIntensity = 0;
      if (this.wellGlowMesh) this.wellGlowMesh.visible = false;
      if (this.lavaSheetMesh) this.lavaSheetMesh.visible = false;
      if (this.lavaSparks && this.lavaSparksActive) {
        this.lavaSparksActive = false;
        this.lavaSparks.visible = false;
      }
      return;
    }

    this.lavaActive = true;
    this.seconds += dt;
    const clock = lava.clock;
    const reach = lavaReach(clock);
    const cooled = lava.cooled ? 1 : 0;
    const warnShare = clamp01((clock - LAVA_START_TICKS) / Math.max(1, LAVA_WARN_TICKS - LAVA_START_TICKS));
    const hotShare = clock < LAVA_HOLD_TICKS
      ? Math.max(warnShare, reach / LAVA_REACH_UNITS)
      : clamp01(reach / LAVA_REACH_UNITS);

    if (this.grateMat) this.grateMat.emissiveIntensity = hotShare * (1 - 0.78 * cooled) * 1.45;
    if (this.wellGlowMesh && this.wellGlowMat) {
      this.wellGlowMesh.visible = true;
      this.wellGlowMat.color.setHex(lava.cooled ? 0x3b2c28 : 0xff6218);
      this.wellGlowMat.opacity = clamp01(0.25 + 0.75 * hotShare);
    }

    if (this.lavaSheetMesh) {
      this.lavaTime.value = this.seconds;
      this.lavaReachU.value = reach;
      this.lavaCooledU.value = cooled;
      const show = reach > 0.5;
      this.lavaSheetMesh.visible = show;
      if (show) {
        const floorY = this.places.lava.floorY;
        const padReach = reach + 18;
        for (let i = 0; i < drains.length; i++) {
          const d = drains[i];
          this.dummy.position.set(d.x, floorY + 1.5, d.z);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.scale.set(padReach, 1, padReach);
          this.dummy.updateMatrix();
          this.lavaSheetMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.lavaSheetMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this.lavaSparks && this.lavaSparksPos && this.lavaSparksGeo && this.lavaSparksMat) {
      this.lavaSparksActive = true;
      this.lavaSparks.visible = true;
      this.lavaSparksMat.color.setHex(lava.cooled ? 0xdde5e8 : 0xff922e);
      this.lavaSparksMat.opacity = lava.cooled ? 0.45 : 0.75;
      const floorY = this.places.lava.floorY;
      for (let i = 0; i < this.lavaSparksCap; i++) {
        const drain = drains[i % drains.length];
        const life = (hash01(i, 103) + this.seconds * (lava.cooled ? 0.5 : 0.85)) % 1;
        const ang = hash01(i, 109) * Math.PI * 2 + life * 1.4;
        const spread = (12 + hash01(i, 113) * Math.max(24, reach * 0.6)) * (0.4 + 0.6 * life);
        const o = i * 3;
        this.lavaSparksPos[o] = drain.x + Math.cos(ang) * spread;
        this.lavaSparksPos[o + 1] = floorY + 6 + life * (lava.cooled ? 96 : 72);
        this.lavaSparksPos[o + 2] = drain.z + Math.sin(ang) * spread;
      }
      this.lavaSparksGeo.attributes.position.needsUpdate = true;
    }
  }

  dispose(): void {
    if (this.grateMesh) {
      this.grateMesh.removeFromParent();
      this.grateMesh.dispose();
    }
    if (this.wellGlowMesh) {
      this.wellGlowMesh.removeFromParent();
      this.wellGlowMesh.dispose();
    }
    if (this.lavaSheetMesh) {
      this.lavaSheetMesh.removeFromParent();
      this.lavaSheetMesh.dispose();
    }
    this.dropLavaSparks();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
  }

  private buildLavaSparks(cap: number): void {
    const pos = new Float32Array(cap * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      size: 24,
      map: this.puffTex,
      color: 0xff922e,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.name = 'lava-sparks';
    pts.visible = false;
    pts.frustumCulled = false;
    this.lavaSparks = pts;
    this.lavaSparksGeo = geo;
    this.lavaSparksPos = pos;
    this.lavaSparksMat = mat;
    this.lavaSparksCap = cap;
    this.lavaSparksActive = false;
    this.parent.add(pts);
  }

  private dropLavaSparks(): void {
    if (!this.lavaSparks) return;
    this.lavaSparks.removeFromParent();
    this.lavaSparksGeo?.dispose();
    this.lavaSparksMat?.dispose();
    this.lavaSparks = null;
    this.lavaSparksGeo = null;
    this.lavaSparksPos = null;
    this.lavaSparksMat = null;
    this.lavaSparksCap = 0;
    this.lavaSparksActive = false;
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
