import * as THREE from 'three';
import {
  SHOCK_END_TICKS,
  TICK_RATE,
  shockPulsing,
  shockRadius,
  surfaceAt,
  type BaseHazards,
  type FloodState,
  type ShockState,
} from '@calindra-strike/shared';
import {
  ColoredBuilder,
  TAU,
  budgetedCount,
  hash01,
  smoothstep,
  writeArcSegment,
  type HazardQuality,
} from './base-hazard-shared.ts';

const SHOCK_BOLTS_BASE = 12;
const SHOCK_SEGS = 6;
const SHOCK_SPARKS_BASE = 28;

const BREAKER_BOX_COLOR = 0x38403d;
const BREAKER_PIPE_COLOR = 0x565e5b;
const BREAKER_DOOR_COLOR = 0x4b5551;
const BREAKER_OK_COLOR = 0x58ff8a;
const BREAKER_ALERT_COLOR = 0xff3b24;
const BREAKER_CUT_COLOR = 0x495250;
const CABLE_RUBBER_COLOR = 0x1b1e20;
const CABLE_COPPER_COLOR = 0xd48a42;

/** Adds static breaker cabinets and vertical conduits into the shared static fixtures builder. */
export function addShockFixtures(b: ColoredBuilder, places: BaseHazards): void {
  for (const br of places.breakers) {
    const x = br.at.x;
    const y = br.at.y;
    const z = br.at.z;
    b.box(22, 32, 7.6, BREAKER_BOX_COLOR, { x, y: y + 44, z });
    b.cylinder(1.8, 1.8, 28, 6, BREAKER_PIPE_COLOR, { x, y: y + 14, z: z - 2.2 });
    b.cylinder(1.8, 1.8, 76, 6, BREAKER_PIPE_COLOR, { x, y: y + 98, z: z - 2.2 });
  }
}

function buildBreakerDoorGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.box(20.6, 30.2, 1.2, BREAKER_DOOR_COLOR, { x: 10.3, y: 0, z: 0.6 });
  b.box(1.8, 7.5, 1.0, 0x222625, { x: 18.2, y: 0, z: 1.8 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build breaker door geometry');
  return merged;
}

function buildHangingCableGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(0.012, 0.012, 0.94, 8, CABLE_RUBBER_COLOR, { x: 0, y: -0.47, z: 0 });
  b.cylinder(0.008, 0.015, 0.06, 6, CABLE_COPPER_COLOR, { x: 0, y: -0.97, z: 0 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build hanging cable geometry');
  return merged;
}

function buildShockPuddleGeometry(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  const disc = new THREE.CircleGeometry(0.92, 24);
  disc.rotateX(-Math.PI / 2);
  b.add(disc, 0x3b8ec4, { x: 0, y: 0, z: 0 });
  const rim = new THREE.RingGeometry(0.90, 1.0, 28);
  rim.rotateX(-Math.PI / 2);
  b.add(rim, 0xa8e8ff, { x: 0, y: 0.25, z: 0 });
  const merged = b.merge();
  if (!merged) throw new Error('Failed to build shock puddle geometry');
  return merged;
}

/**
 * Loose electrified ceiling cable: hanging swaying wire, electrified danger puddle (widens in standing flood water),
 * crackling arcs, spitting sparks, and the linked breaker box door swinging open with a warning indicator.
 */
export class ShockHazards {
  private readonly parent: THREE.Group;
  private readonly places: BaseHazards;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly colorScratch = new THREE.Color();

  private quality: HazardQuality;
  private seconds = 0;

  private readonly breakerDoors: THREE.InstancedMesh | null = null;
  private openBreakerIndex = -1;
  private readonly cableMesh: THREE.Mesh;
  private readonly puddleMesh: THREE.Mesh;
  private readonly puddleMat: THREE.MeshBasicMaterial;
  private readonly shockArcsMesh: THREE.Mesh;
  private readonly shockArcsGeo: THREE.BufferGeometry;
  private readonly shockArcsPos: Float32Array;
  private shockSparks: THREE.Points;
  private shockSparksGeo: THREE.BufferGeometry;
  private shockSparksPos: Float32Array;
  private readonly shockSparksMat: THREE.PointsMaterial;
  private shockSparksCap = 0;
  private shockActive = false;

  constructor(parent: THREE.Group, places: BaseHazards, puffTex: THREE.DataTexture, quality: HazardQuality) {
    this.parent = parent;
    this.places = places;
    this.quality = quality;

    if (places.breakers.length > 0) {
      const doorGeo = this.trackGeo(buildBreakerDoorGeometry());
      const doorMat = this.trackMat(new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.45,
        metalness: 0.5,
      }));
      const doors = new THREE.InstancedMesh(doorGeo, doorMat, places.breakers.length);
      doors.name = 'hazards-breaker-doors';
      doors.frustumCulled = false;
      for (let i = 0; i < places.breakers.length; i++) {
        this.placeBreakerDoor(doors, i, 0, BREAKER_OK_COLOR);
      }
      doors.instanceMatrix.needsUpdate = true;
      if (doors.instanceColor) doors.instanceColor.needsUpdate = true;
      this.breakerDoors = doors;
      this.parent.add(doors);
    }

    const cableGeo = this.trackGeo(buildHangingCableGeometry());
    const cableMat = this.trackMat(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.3,
    }));
    this.cableMesh = new THREE.Mesh(cableGeo, cableMat);
    this.cableMesh.name = 'shock-cable';
    this.cableMesh.visible = false;
    this.cableMesh.frustumCulled = false;
    this.parent.add(this.cableMesh);

    const puddleGeo = this.trackGeo(buildShockPuddleGeometry());
    this.puddleMat = this.trackMat(new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.puddleMesh = new THREE.Mesh(puddleGeo, this.puddleMat);
    this.puddleMesh.name = 'shock-puddle';
    this.puddleMesh.visible = false;
    this.puddleMesh.frustumCulled = false;
    this.parent.add(this.puddleMesh);

    this.shockArcsPos = new Float32Array(SHOCK_BOLTS_BASE * SHOCK_SEGS * 18);
    this.shockArcsGeo = this.trackGeo(new THREE.BufferGeometry());
    this.shockArcsGeo.setAttribute('position', new THREE.BufferAttribute(this.shockArcsPos, 3).setUsage(THREE.DynamicDrawUsage));
    const arcMat = this.trackMat(new THREE.MeshBasicMaterial({
      color: 0xcdeeff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.shockArcsMesh = new THREE.Mesh(this.shockArcsGeo, arcMat);
    this.shockArcsMesh.name = 'shock-arcs';
    this.shockArcsMesh.visible = false;
    this.shockArcsMesh.frustumCulled = false;
    this.parent.add(this.shockArcsMesh);

    this.shockSparksMat = this.trackMat(new THREE.PointsMaterial({
      size: 16,
      map: puffTex,
      color: 0xbfe8ff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    const builtSparks = this.buildSparks(budgetedCount(SHOCK_SPARKS_BASE, quality.particleScale));
    this.shockSparks = builtSparks.points;
    this.shockSparksGeo = builtSparks.geo;
    this.shockSparksPos = builtSparks.pos;
    this.shockSparksCap = builtSparks.cap;
    this.parent.add(this.shockSparks);
  }

  setQuality(quality: HazardQuality): void {
    this.quality = quality;
    const nextSparks = budgetedCount(SHOCK_SPARKS_BASE, quality.particleScale);
    if (nextSparks !== this.shockSparksCap) {
      const wasVisible = this.shockSparks.visible;
      this.shockSparks.removeFromParent();
      this.shockSparksGeo.dispose();
      const built = this.buildSparks(nextSparks);
      this.shockSparks = built.points;
      this.shockSparksGeo = built.geo;
      this.shockSparksPos = built.pos;
      this.shockSparksCap = built.cap;
      this.shockSparks.visible = wasVisible;
      this.parent.add(this.shockSparks);
    }
  }

  update(shock: ShockState | undefined, flood: FloodState | undefined, powered: boolean, dt: number): void {
    if (!shock || shock.phase !== 'loose' || shock.spot < 0 || shock.spot >= this.places.cables.length) {
      if (!this.shockActive) return;
      this.shockActive = false;
      this.cableMesh.visible = false;
      this.puddleMesh.visible = false;
      this.shockArcsMesh.visible = false;
      this.shockSparks.visible = false;
      this.closeActiveBreaker();
      return;
    }

    this.shockActive = true;
    this.seconds += dt;
    const cable = this.places.cables[shock.spot];
    const spot = cable.at;
    const room = cable.room !== null ? this.places.rooms[cable.room] : undefined;
    const ceilY = room ? room.maxY : spot.y + 148;
    const cableLen = Math.max(40, ceilY - spot.y - 4);
    const ageS = shock.age / TICK_RATE;
    const endS = SHOCK_END_TICKS / TICK_RATE;
    const drop = smoothstep(ageS / 0.55) * (1 - smoothstep((ageS - endS - 0.8) / 2));
    const pulsing = shockPulsing(shock, powered);
    const warning = ageS < 3 && !shock.cut && powered;

    if (this.breakerDoors && cable.breaker >= 0 && cable.breaker < this.places.breakers.length) {
      if (this.openBreakerIndex !== cable.breaker) this.closeActiveBreaker();
      this.openBreakerIndex = cable.breaker;
      const color = shock.cut || !powered
        ? BREAKER_CUT_COLOR
        : Math.floor(this.seconds * 8) % 2 === 0 ? BREAKER_ALERT_COLOR : 0xffaa22;
      this.placeBreakerDoor(this.breakerDoors, cable.breaker, -1.65, color);
      this.breakerDoors.instanceMatrix.needsUpdate = true;
      if (this.breakerDoors.instanceColor) this.breakerDoors.instanceColor.needsUpdate = true;
    }

    const sway = drop > 0.9
      ? Math.sin(ageS * 3.1) * 0.22 * Math.exp(-ageS * 0.3) + (pulsing ? Math.sin(this.seconds * 44) * 0.03 : 0)
      : 0;
    const tiltZ = (Math.PI / 2 - 0.04) * (1 - drop) + sway;
    const yaw = shock.spot * 0.9;
    this.cableMesh.visible = true;
    this.cableMesh.position.set(spot.x, ceilY, spot.z);
    this.cableMesh.rotation.set(0, yaw, tiltZ);
    this.cableMesh.scale.set(cableLen, cableLen, cableLen);

    const tipLocalX = Math.sin(tiltZ) * cableLen;
    const tipX = spot.x + tipLocalX * Math.cos(yaw);
    const tipY = ceilY - Math.cos(tiltZ) * cableLen;
    const tipZ = spot.z - tipLocalX * Math.sin(yaw);

    const waterSurface = flood ? surfaceAt(this.places.water, flood, { x: spot.x, y: spot.y + 1, z: spot.z }) : null;
    const wet = waterSurface !== null && waterSurface > spot.y + 3;
    const levelY = wet && waterSurface !== null ? waterSurface : spot.y;
    const radius = shockRadius(shock, wet);
    const fade = 1 - smoothstep((ageS - endS) / 2.6);
    this.puddleMesh.visible = radius > 1 && fade > 0.01;
    if (this.puddleMesh.visible) {
      this.puddleMesh.position.set(spot.x, levelY + 1.6, spot.z);
      this.puddleMesh.scale.set(radius, 1, radius);
      this.puddleMat.opacity = fade * (pulsing ? 0.72 : warning ? 0.36 + 0.16 * Math.sin(this.seconds * 18) : 0.16);
    }

    const stepIdx = Math.floor(this.seconds * 22);
    const showArcs = (pulsing || (warning && hash01(stepIdx, 211) < 0.45)) && radius > 2;
    this.shockArcsMesh.visible = showArcs;
    if (showArcs) {
      const bolts = budgetedCount(SHOCK_BOLTS_BASE, this.quality.particleScale);
      const reach = pulsing ? radius : radius * 0.55;
      let offset = 0;
      for (let i = 0; i < bolts; i++) {
        const ang = hash01(stepIdx * 31 + i, 223) * TAU;
        const dist = reach * (0.35 + 0.62 * hash01(stepIdx * 17 + i, 227));
        const endX = spot.x + Math.cos(ang) * dist;
        const endZ = spot.z + Math.sin(ang) * dist;
        let ax = tipX;
        let ay = tipY;
        let az = tipZ;
        for (let s = 1; s <= SHOCK_SEGS; s++) {
          const u = s / SHOCK_SEGS;
          const jitter = s < SHOCK_SEGS ? 14 : 0;
          const bx = tipX + (endX - tipX) * u + (hash01(stepIdx * 53 + i * 7 + s, 229) - 0.5) * jitter;
          const by = tipY + (levelY + 2 - tipY) * u + (hash01(stepIdx * 59 + i * 7 + s, 233) - 0.5) * jitter * 0.8;
          const bz = tipZ + (endZ - tipZ) * u + (hash01(stepIdx * 61 + i * 7 + s, 239) - 0.5) * jitter;
          offset = writeArcSegment(this.shockArcsPos, offset, ax, ay, az, bx, by, bz, pulsing ? 1.5 : 1.0);
          ax = bx; ay = by; az = bz;
        }
      }
      this.shockArcsGeo.setDrawRange(0, offset / 3);
      this.shockArcsGeo.attributes.position.needsUpdate = true;
    }

    const showSparks = (pulsing || warning) && !shock.cut && powered;
    this.shockSparks.visible = showSparks;
    if (showSparks) {
      const br = this.places.breakers[cable.breaker]?.at ?? spot;
      for (let i = 0; i < this.shockSparksCap; i++) {
        const atBreaker = i % 4 === 0;
        const life = (hash01(i, 241) + this.seconds * 2.8) % 1;
        const ang = hash01(i, 251) * TAU;
        const ox = atBreaker ? br.x : tipX;
        const oy = atBreaker ? br.y + 44 : tipY;
        const oz = atBreaker ? br.z : tipZ;
        const speed = (atBreaker ? 26 : 44) * (0.4 + 0.6 * hash01(i, 257));
        const o = i * 3;
        this.shockSparksPos[o] = ox + Math.cos(ang) * speed * life;
        this.shockSparksPos[o + 1] = oy + (22 * life - 38 * life * life);
        this.shockSparksPos[o + 2] = oz + Math.sin(ang) * speed * life;
      }
      this.shockSparksGeo.attributes.position.needsUpdate = true;
    }
  }

  dispose(): void {
    if (this.breakerDoors) {
      this.breakerDoors.removeFromParent();
      this.breakerDoors.dispose();
    }
    this.cableMesh.removeFromParent();
    this.puddleMesh.removeFromParent();
    this.shockArcsMesh.removeFromParent();
    this.shockSparks.removeFromParent();
    this.shockSparksGeo.dispose();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
  }

  private placeBreakerDoor(mesh: THREE.InstancedMesh, index: number, openAngle: number, colorHex: number): void {
    const br = this.places.breakers[index].at;
    this.dummy.position.set(br.x - 10.3, br.y + 44, br.z + 3.9);
    this.dummy.rotation.set(0, openAngle, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(index, this.dummy.matrix);
    this.colorScratch.setHex(colorHex);
    mesh.setColorAt(index, this.colorScratch);
  }

  private closeActiveBreaker(): void {
    if (!this.breakerDoors || this.openBreakerIndex < 0) return;
    this.placeBreakerDoor(this.breakerDoors, this.openBreakerIndex, 0, BREAKER_OK_COLOR);
    this.breakerDoors.instanceMatrix.needsUpdate = true;
    if (this.breakerDoors.instanceColor) this.breakerDoors.instanceColor.needsUpdate = true;
    this.openBreakerIndex = -1;
  }

  private buildSparks(cap: number): { points: THREE.Points; geo: THREE.BufferGeometry; pos: Float32Array; cap: number } {
    const pos = new Float32Array(cap * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const points = new THREE.Points(geo, this.shockSparksMat);
    points.name = 'shock-sparks';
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
