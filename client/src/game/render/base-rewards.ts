import * as THREE from 'three';
import {
  BOON_KEEP_DISTANCE_UNITS, REACTOR_ITEMS, TICK_RATE,
  type BaseRewards, type BoonKind, type RewardState, type Vec3,
} from '@calindra-strike/shared';
import { createPuffTexture, smoothstep } from './base-hazard-shared.ts';
import { RewardDogs } from './base-reward-dogs.ts';
import * as models from './base-reward-models.ts';
import { disposeMeshes } from './dispose-meshes.ts';
import { glowMaterial } from './glow.ts';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';
import { SandboxView } from './sandbox-view.ts';
import { SpecimenView, agitation } from './creatures/specimen-view.ts';
import { TankBubbles } from './tank-bubbles.ts';

/** A decoded snapshot. An optional scene age in seconds also permits a paused first frame. */
export interface RewardPicture extends RewardState {
  readonly seconds?: number;
}

/** The tinted glass of the specimen tank, and how thin its tint gets when the creature lights up, so the neon shows through (tuning). */
const TANK_GLASS_OPACITY = 0.29;
const TANK_GLASS_LIT_OPACITY = 0.12;
const RANGE_UNITS = 1400;
const WARD_RANGE_UNITS = 1100;
/** The armoury is walled in, so its board and guns need not be drawn as far as the barracks' open bay. */
const ARMOURY_RANGE_UNITS = 1100;
const COLORS: Record<BoonKind, number> = {
  ammo: 0xffba44, serum: 0x52ffb5, spring: 0x62ffee, crystal: 0x449aff, dog: 0xffca72,
};
const distance = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const BLUE = new THREE.Color(0x88ecff);
const WARM = new THREE.Color(0xff8a1e);
const HOT = new THREE.Color(0xff2a12);
const CORE_IDLE_RAD_PER_SECOND = 1.6;
const CORE_HEAT_RAD_PER_SECOND = 9;
/** The board touches the armoury's wall, 10 units behind the guns' own places; the guns lie just before its face (units). */
const BOARD_BACK_UNITS = 7.6;
const BOARD_GUN_OUT_UNITS = 3;
const BOARD_GUN_SCALE = 1.3;
const ROD_LIFT_UNITS = 16;
const ROD_SWING_UNITS = 5;

function reactorGlass(name: string, radius: number, height: number, segments: number) {
  const glass = mesh(name, new THREE.CylinderGeometry(radius, radius, height, segments, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x78dbff, emissive: 0x145878, emissiveIntensity: 0.42, roughness: 0.16, metalness: 0.14,
      transparent: true, opacity: 0.34, depthWrite: false,
    }));
  glass.position.y = models.GLASS_MIDDLE;
  glass.visible = true;
  return glass;
}

function mesh<G extends THREE.BufferGeometry, M extends THREE.Material>(name: string, geo: G, mat: M) {
  const model = new THREE.Mesh(geo, mat);
  model.name = name;
  model.visible = false;
  return model;
}

function batch(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, count: number) {
  const model = new THREE.InstancedMesh(geo, mat, count);
  model.name = name;
  model.frustumCulled = false;
  model.visible = false;
  model.count = 0;
  return model;
}

function showBatch(model: THREE.InstancedMesh, count: number): void {
  model.visible = count > 0;
  model.count = count;
  if (count) model.instanceMatrix.needsUpdate = true;
}

/** All placements are world-space. Cull each place before adding it to a shared batch. */
export class RewardsView {
  readonly group = new THREE.Group();
  private readonly places: BaseRewards;
  private readonly paint = glowMaterial();
  private readonly marker = new THREE.MeshBasicMaterial({ toneMapped: false });
  private readonly lockers: THREE.InstancedMesh;
  private readonly board: THREE.Mesh;
  private readonly guns: THREE.Mesh[];
  private readonly caches: { open: THREE.Mesh; closed: THREE.Mesh }[];
  private readonly patients: THREE.InstancedMesh;
  private readonly finds: Record<Exclude<BoonKind, 'dog'>, THREE.Mesh>;
  private readonly ring = mesh('reward-find-ring', new THREE.TorusGeometry(24, 0.85, 6, 32), this.marker);
  private readonly supplies = REACTOR_ITEMS.map((item) => mesh('reward-' + item, models.supply(item), this.paint));
  private readonly tank = mesh('reward-tank', models.tank(), this.paint);
  private readonly core = mesh('reward-core', models.coreFrame(), this.paint);
  private readonly assembly = models.coreRods();
  private readonly rods = mesh('reward-rods', this.assembly.steel, this.paint);
  private readonly glow = mesh('reward-core-glow', this.assembly.fuel, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  private readonly dogs: RewardDogs;
  private readonly specimen: SpecimenView;
  private readonly sandbox: SandboxView;
  private readonly pose = new THREE.Object3D();
  private glass?: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private bubbles?: TankBubbles;
  private coreGlass?: ReturnType<typeof reactorGlass>;
  private coolant?: ReturnType<typeof reactorGlass>;
  private corePhase = 0;
  private halo?: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private seconds = 0;
  private animateAmbient = true;
  private disposed = false;

  constructor(places: BaseRewards, profile: QualityProfile = QUALITY[DEFAULT_QUALITY]) {
    this.places = places;
    this.group.name = 'base-rewards';
    this.paint.emissiveIntensity = 0.48;
    this.lockers = batch('reward-lockers', models.locker(), this.paint, places.lockers.filter((locker) => locker.barracks).length);
    const armoury = places.lockers.filter((locker) => !locker.barracks);
    this.board = mesh('reward-board', models.gunBoard(armoury.map(({ at }) => at.z)), this.paint);
    this.board.position.set(armoury[0].at.x - BOARD_BACK_UNITS, armoury[0].at.y, 0);
    this.group.add(this.board);
    this.patients = batch('reward-patients', models.patient(), this.paint, places.beds.length);
    this.guns = places.lockers.map(({ at, barracks, weapon }, i) => {
      const gun = mesh(`reward-gun-${i}-${weapon}`, models.rackGun(weapon), this.paint);
      // The existing barracks cupboard is 28 deep. Mount its open front just outside it.
      gun.position.copy(at);
      if (barracks) {
        gun.rotation.y = at.z < 0 ? 0 : Math.PI;
        gun.translateZ(26);
        gun.position.y += 42.5;
      } else {
        gun.rotation.set(0, Math.PI / 2, Math.PI / 2);
        gun.scale.setScalar(BOARD_GUN_SCALE);
        gun.position.x += BOARD_GUN_OUT_UNITS;
        gun.position.y += models.boardRow(armoury.indexOf(places.lockers[i]));
      }
      this.group.add(gun);
      return gun;
    });
    const ammo = models.cache('ammo');
    const serum = models.cache('serum');
    const kit = models.cache('kit');
    const shut = models.cache('closed');
    const cases = { ammo, serum, kit };
    this.caches = places.caches.map(({ at, kind }, i) => {
      const open = mesh(`reward-cache-${kind}-${i}`, cases[kind], this.paint);
      const closed = mesh(`reward-closed-${i}`, shut, this.paint);
      for (const model of [open, closed]) {
        model.position.copy(at);
        model.rotation.y = at.z > 0 ? Math.PI : 0;
        this.group.add(model);
      }
      return { open, closed };
    });
    this.finds = {
      ammo: mesh('reward-find-ammo', ammo, this.paint),
      serum: mesh('reward-find-serum', serum, this.paint),
      spring: mesh('reward-find-spring', models.spring(), this.paint),
      crystal: mesh('reward-find-crystal', models.crystal(), this.paint),
    };
    // Some nooks have just 16 units of clearance to one wall.
    this.finds.ammo.scale.setScalar(0.75);
    this.finds.serum.scale.setScalar(0.75);
    this.finds.crystal.scale.setScalar(0.85);
    this.finds.spring.scale.set(0.6, 1, 0.6);
    this.ring.rotation.x = Math.PI / 2;
    this.tank.position.copy(places.tank);
    this.core.position.copy(places.core);
    this.glow.visible = true;
    this.rods.add(this.glow);
    this.group.add(this.lockers, this.patients, ...Object.values(this.finds), this.ring, ...this.supplies,
      this.tank, this.core, this.rods);
    this.dogs = new RewardDogs(this.group, this.paint);
    this.specimen = new SpecimenView(places.tank);
    this.sandbox = new SandboxView(places.sandbox, profile);
    this.group.add(this.specimen.group, this.sandbox.group);
    this.setQuality(profile);
  }

  /** Share the scenery's neon wash budget. Performance uses the opaque inner walls and luminous fuel. */
  setQuality(profile: QualityProfile): void {
    this.animateAmbient = profile.ambientMotion;
    this.specimen.setSkin(profile.neonWash);
    this.specimen.setHalo(profile.tankHaloShells);
    this.sandbox.setQuality(profile);
    if (this.disposed || profile.neonWash === !!this.glass) return;
    if (!profile.neonWash) {
      this.dropLayers();
      return;
    }
    this.coolant = reactorGlass('reward-coolant', models.COOLANT_RADIUS, models.COOLANT_HEIGHT, 22);
    this.coreGlass = reactorGlass('reward-core-glass', models.GLASS_RADIUS, models.GLASS_HEIGHT, 28);
    this.coreGlass.renderOrder = 1;
    this.rods.add(this.coolant);
    this.core.add(this.coreGlass);
    const radius = models.GLASS_RADIUS;
    this.glass = mesh('reward-glass', new THREE.CylinderGeometry(radius, radius, models.GLASS_HEIGHT, 32, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x64cbae, roughness: 0.18, transparent: true, opacity: TANK_GLASS_OPACITY, depthWrite: false }));
    this.glass.position.copy(this.places.tank);
    this.glass.position.y += models.GLASS_MIDDLE;
    this.bubbles = new TankBubbles(this.places.tank);
    this.bubbles.update(this.seconds);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    this.halo = new THREE.Points(geo, new THREE.PointsMaterial({
      map: createPuffTexture(), size: 120, transparent: true, depthWrite: false,
      toneMapped: false, blending: THREE.AdditiveBlending, opacity: 0.46,
    }));
    this.halo.name = 'reward-find-glow';
    this.halo.visible = false;
    this.group.add(this.bubbles.mesh, this.glass, this.halo);
  }

  update(picture: RewardPicture, dt: number, eye: Vec3): void {
    if (this.disposed) return;
    const step = Math.max(0, dt);
    const seconds = picture.seconds ?? this.seconds + step;
    const heat = picture.reactor.kind === 'hot' ? picture.reactor.heat / 100 : 0;
    this.corePhase += (seconds - this.seconds) * (CORE_IDLE_RAD_PER_SECOND + CORE_HEAT_RAD_PER_SECOND * heat);
    this.seconds = seconds;
    this.gear(picture, eye);
    this.wards(picture.patients, eye);
    this.machines(picture.reactor, heat, eye);
    this.creature(picture, step, heat, eye);
    this.sandbox.update({ specimen: picture.specimen, sandbox: picture.sandbox, seconds: this.seconds }, step, eye);
    const waiting = this.find(picture.boon, eye);
    this.dogs.update(picture.dogs, waiting, step, this.seconds, eye, RANGE_UNITS);
  }

  private gear(picture: RewardPicture, eye: Vec3): void {
    let count = 0;
    const pose = this.pose;
    pose.scale.setScalar(1);
    let boardNear = false;
    for (let i = 0; i < this.guns.length; i++) {
      const { at, barracks } = this.places.lockers[i];
      const gun = this.guns[i];
      const near = distance(at, eye) <= (barracks ? RANGE_UNITS : ARMOURY_RANGE_UNITS);
      gun.visible = near && (picture.active || !!barracks) && picture.lockers[i] === 0;
      if (!barracks && near) boardNear = true;
      if (!near || !barracks) continue;
      pose.rotation.y = gun.rotation.y;
      pose.position.copy(at);
      pose.translateZ(15.5);
      pose.updateMatrix();
      this.lockers.setMatrixAt(count++, pose.matrix);
    }
    showBatch(this.lockers, count);
    this.board.visible = boardNear;
    for (let i = 0; i < this.caches.length; i++) {
      const { open, closed } = this.caches[i];
      const { at, kind } = this.places.caches[i];
      const near = distance(at, eye) <= RANGE_UNITS;
      open.visible = near && (picture.active || kind === 'kit') && picture.caches[i] === 0;
      closed.visible = near && !open.visible;
    }
  }

  private wards(mask: number, eye: Vec3): void {
    let count = 0;
    const pose = this.pose;
    for (let i = 0; i < this.places.beds.length; i++) {
      const { at, ward } = this.places.beds[i];
      if (!(mask & (1 << i)) || eye.y <= -30 || distance(at, eye) > WARD_RANGE_UNITS) continue;
      const sick = ward === 'infirmary';
      pose.position.copy(at);
      // The wire retains the preview's heights. The drawn desks in base/rooms.ts end at 26 and 34.
      pose.position.y = sick ? 26 : 34;
      pose.rotation.y = sick ? 0 : Math.PI;
      pose.scale.y = sick ? 1 + 0.045 * Math.sin(this.seconds * 2.4 + i) : 1;
      pose.updateMatrix();
      this.patients.setMatrixAt(count++, pose.matrix);
    }
    showBatch(this.patients, count);
  }

  private find(boon: RewardState['boon'], eye: Vec3): Vec3 | undefined {
    for (const model of Object.values(this.finds)) model.visible = false;
    if (this.halo) this.halo.visible = false;
    this.ring.visible = false;
    if (!boon) return;
    const at = this.places.nooks[boon.nook];
    const reach = distance(at, eye);
    if (reach > RANGE_UNITS) return;
    if (boon.kind !== 'dog') {
      const model = this.finds[boon.kind];
      model.visible = true;
      model.position.copy(at);
      model.rotation.y = at.z > 0 ? Math.PI : 0;
    }
    const fade = smoothstep((BOON_KEEP_DISTANCE_UNITS + 35 - reach) / 75);
    const pulse = 0.84 + 0.16 * Math.sin(boon.age / TICK_RATE * 3);
    this.marker.color.setHex(COLORS[boon.kind]).multiplyScalar(fade * pulse);
    this.ring.visible = fade > 0;
    this.ring.position.copy(at);
    this.ring.position.y += 1.1;
    this.ring.scale.setScalar((boon.kind === 'dog' ? 1.1 : 0.74) + pulse * 0.09);
    if (this.halo) {
      this.halo.visible = fade > 0;
      this.halo.position.copy(at);
      this.halo.position.y += 27;
      this.halo.material.color.copy(this.marker.color);
    }
    return boon.kind === 'dog' ? at : undefined;
  }

  private machines(reactor: RewardState['reactor'], heat: number, eye: Vec3): void {
    const { core } = this.places;
    const hot = reactor.kind === 'hot';
    this.core.visible = this.rods.visible = distance(core, eye) <= RANGE_UNITS;
    if (this.core.visible) {
      this.rods.position.copy(core);
      const wave = Math.sin(this.corePhase);
      this.rods.position.y += heat * (ROD_LIFT_UNITS + ROD_SWING_UNITS * wave);
      const color = this.glow.material.color;
      if (heat < 0.5) color.copy(BLUE).lerp(WARM, heat * 2);
      else color.copy(WARM).lerp(HOT, heat * 2 - 1);
      if (hot) color.multiplyScalar(1 + heat * (1 + wave));
      if (this.coolant) this.coolant.material.emissive.copy(color);
    }
    this.tank.visible = distance(this.places.tank, eye) <= RANGE_UNITS;
    if (this.glass) this.glass.visible = this.tank.visible;
    if (this.bubbles) {
      this.bubbles.setVisible(this.tank.visible);
      if (this.tank.visible && this.animateAmbient) this.bubbles.update(this.seconds);
    }
    for (let i = 0; i < REACTOR_ITEMS.length; i++) {
      const model = this.supplies[i];
      const item = hot ? reactor.items[REACTOR_ITEMS[i]] : null;
      model.visible = false;
      if (item?.kind !== 'floor' || distance(item.at, eye) > RANGE_UNITS) continue;
      model.visible = true;
      model.position.copy(item.at);
      // Two items dropped by one carrier share the very same floor point.
      for (let j = 0; j < i; j++) {
        const other = this.supplies[j];
        if (other.visible && distance(other.position, model.position) < 20) model.position.z = other.position.z + 21;
      }
    }
  }

  /** The creature of the round lives in the tank, so it is built and animated only while the tank is in range. */
  private creature(picture: RewardPicture, dt: number, heat: number, eye: Vec3): void {
    const near = distance(this.places.tank, eye) <= RANGE_UNITS;
    this.specimen.group.visible = near;
    if (!near) return;
    this.specimen.show(picture.specimen);
    this.specimen.update(this.seconds, dt, agitation(picture.reactor.kind === 'hot', heat));
    if (this.glass) this.glass.material.opacity = TANK_GLASS_OPACITY + (TANK_GLASS_LIT_OPACITY - TANK_GLASS_OPACITY) * this.specimen.glow;
  }

  private dropLayers(): void {
    for (const layer of [this.glass, this.coreGlass, this.coolant]) {
      layer?.removeFromParent();
      layer?.geometry.dispose();
      layer?.material.dispose();
    }
    this.glass = this.coreGlass = this.coolant = undefined;
    this.bubbles?.dispose();
    this.bubbles = undefined;
    this.halo?.removeFromParent();
    this.halo?.geometry.dispose();
    this.halo?.material.map?.dispose();
    this.halo?.material.dispose();
    this.halo = undefined;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.specimen.dispose();
    this.sandbox.dispose();
    this.group.removeFromParent();
    this.dropLayers();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
    });
    disposeMeshes([this.group], new Set());
    this.group.clear();
  }
}
