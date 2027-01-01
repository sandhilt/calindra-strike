import * as THREE from 'three';
import { SPECIMEN_NAMES, everyoneAlive, sandboxOccupants, sandboxThisRound, type BaseSandbox, type SandboxState, type SandboxTube, type Vec3 } from '@calindra-strike/shared';
import { disposeMeshes } from './dispose-meshes.ts';
import { NEON, neonLevel, scare } from './creatures/neon.ts';
import { CreatureHalo } from './creatures/neon-halo.ts';
import { SPECIMENS, type Specimen } from './creatures/index.ts';
import { Builder, LOOP, mix, type Built } from './creatures/rig.ts';
import { newNeonUniforms, setSpecimenSkin, specimenPaint, type NeonUniforms } from './creatures/specimen-paint.ts';
import { type QualityProfile } from './quality.ts';
import * as models from './sandbox-models.ts';
import type { Part, PartKey } from './sandbox-models.ts';
import {
  agitationOf, easeWake, eyesOpen, fitScale, inRange, lampOf, lungeRoom, motionSpeed, neonHot, pickToBuild, processLines, sleepersThisFrame, wakeOf,
} from './sandbox-motion.ts';

/** What the view draws each frame: the creature in the reactor (this room holds the others), the room's state and the scene time. */
export interface SandboxPicture {
  readonly specimen: number;
  readonly sandbox: SandboxState;
  readonly seconds: number;
}

/** A creature's wake below this share is asleep: it is animated round-robin, not every frame. */
const ASLEEP_BELOW = 0.02;
/** Seconds away before the built creatures are released; they are built again on the way back. */
const AWAY_RELEASE_SECONDS = 30;
/**
 * Seconds between two creatures built on arrival. Each costs one long frame, so a few a second read as a passing hitch where
 * one on every frame froze the game. All seventeen stand before a walker reaches the door from the edge of the range (tuning).
 */
const BUILD_GAP_SECONDS = 0.1;
/** How far under the middle of the liquid a body hangs asleep (units). It never touches the bottom: what lives, floats. */
const SLEEP_SINK = 1.5;
/** The moment of its loop a dead one is frozen in, in seconds. */
const DEAD_POSE_SECONDS = 1.7;
/** Inner side of a lying glass, where a dead body rests, a little sunk in so no limb hovers. */
const LYING_REST = 16.5;
const EYE_SHUT_Y = 0.08;
/** Bones that shut when a creature sleeps, by the names the modules use; a lid or a rig is no eye. */
const EYE_BONES = /^(eye(?!Lid|Rig|Blink)|iris|pupil|lens|mEye|mPupil|optic)/;
const BOB_UNITS = 1.2;
const SLEEP_SWAY_RAD = 0.07;
/** Mean radius of the puddle round a broken tube. */
const PUDDLE_UNITS = 44;
const LAMP_POOL = 'sandbox-lamp-glow';
const MIST_SPOTS = [{ x: -1560, z: -120 }, { x: -1420, z: 150 }, { x: -1640, z: 20 }, { x: -1500, z: 60 }] as const;

const COLOUR = {
  asleep: 0x1f6b3a,
  awake: 0xff3030,
  soothed: 0x39ff8a,
  lamp: 0xf2eaff,
  dead: 0x101414,
} as const;

/** Meshes a tier may have or not, with what they own. */
interface Layers {
  readonly meshes: readonly THREE.Mesh[];
  readonly owned: readonly { dispose(): void }[];
}

const BUBBLES = 'sandbox-bubbles';
const BUBBLES_PER_TUBE = 4;

/** Bubbles rise through the liquid of each standing tube, each at its own pace, and start again at the bottom. */
function placeBubbles(bubbles: THREE.InstancedMesh, tubes: readonly SandboxTube[], floorY: number, seconds: number): void {
  const matrix = new THREE.Matrix4();
  tubes.forEach((tube, i) => {
    const middle = floorY + models.tubeCentreHeight(tube);
    for (let k = 0; k < BUBBLES_PER_TUBE; k++) {
      const n = i * BUBBLES_PER_TUBE + k;
      const angle = models.hash01(n) * Math.PI * 2;
      const reach = 6 + 9 * models.hash01(n + 100);
      const risen = (seconds * (0.1 + 0.08 * models.hash01(n + 200)) + models.hash01(n + 300)) % 1;
      const size = 0.7 + 0.9 * models.hash01(n + 400);
      matrix.makeScale(size, size, size).setPosition(tube.x + Math.cos(angle) * reach, middle + (risen - 0.5) * (models.LIQUID_HEIGHT - 3), tube.z + Math.sin(angle) * reach);
      bubbles.setMatrixAt(n, matrix);
    }
  });
  bubbles.instanceMatrix.needsUpdate = true;
}

function dropLayers(layers: Layers): void {
  for (const mesh of layers.meshes) mesh.removeFromParent();
  for (const resource of layers.owned) resource.dispose();
}

/** One creature, built and kept for its tube while the round lasts. */
interface Sleeper {
  readonly wire: number;
  readonly specimen: Specimen;
  readonly built: Built;
  readonly body: THREE.Group;
  readonly paint: THREE.MeshStandardMaterial;
  readonly neon: NeonUniforms;
  readonly halo: CreatureHalo;
  readonly fit: number;
  readonly radius: number;
  readonly midY: number;
  readonly minX: number;
  /** In a tube on the floor: it lies on the glass and never moves again. */
  readonly dead: boolean;
  readonly eyes: readonly string[];
  /** Phase of the creature's own loop, in seconds of its motion. */
  phase: number;
  /** Seconds since it last moved: a creature skipped by the round-robin catches up in one step. */
  idle: number;
}

/**
 * The Sandbox, wrecked or clean as the round finds it. The two rooms share few pieces, so the one on show is built anew when
 * a round changes it, and only once somebody is near.
 */
export class SandboxView {
  readonly group = new THREE.Group();
  private readonly places: BaseSandbox;
  private profile: QualityProfile;
  private room: SandboxRoom;
  private clean = false;

  constructor(places: BaseSandbox, profile: QualityProfile) {
    this.places = places;
    this.profile = profile;
    this.group.name = 'sandbox';
    this.room = this.open(places);
  }

  setQuality(profile: QualityProfile): void {
    this.profile = profile;
    this.room.setQuality(profile);
  }

  update(picture: SandboxPicture, dt: number, eye: Vec3): void {
    const clean = everyoneAlive(picture.specimen);
    if (clean !== this.clean && this.room.near(eye)) {
      this.room.dispose();
      this.clean = clean;
      this.room = this.open(sandboxThisRound(this.places, picture.specimen));
    }
    this.room.update(picture, dt, eye);
    this.group.visible = this.room.group.visible;
  }

  dispose(): void {
    this.room.dispose();
    this.group.removeFromParent();
  }

  private open(places: BaseSandbox): SandboxRoom {
    const room = new SandboxRoom(places, this.profile);
    this.group.add(room.group);
    this.group.visible = room.group.visible;
    return room;
  }
}

/**
 * The room of one kind of round: the tubes with their glass, bases and name plates, the broken ones with their glass and slime, the
 * props and the console, and the creatures that sleep in the tubes. Creatures are built one at a time, nearest first, and
 * only while the eye is near the room on its floor. Nothing is built or animated while the eye is far.
 */
class SandboxRoom {
  readonly group = new THREE.Group();
  private readonly places: BaseSandbox;
  private profile: QualityProfile;
  private readonly anchor: Vec3;
  private readonly materials: Record<PartKey, THREE.Material>;
  private readonly owned: { dispose(): void }[] = [];
  private readonly anchors: THREE.Group[] = [];
  private readonly sleepers: (Sleeper | null)[];
  private readonly wake: number[];
  private readonly rings: THREE.Mesh[] = [];
  private readonly puddles: THREE.Mesh[] = [];
  private readonly dripOrigins: THREE.Vector3[] = [];
  private readonly lamps: THREE.InstancedMesh;
  private readonly drips: THREE.InstancedMesh;
  private readonly plateUv: THREE.BufferAttribute;
  private readonly screen: THREE.Mesh;
  private screenTexture: THREE.CanvasTexture | null = null;
  private screenKey = '';
  private readonly pendulum: THREE.Group;
  /** The transparent layers (glass, jars, the lamp's pool), only on the tiers with the neon wash. */
  private layers: Layers | null = null;
  private mist: Layers | null = null;
  private occupants: readonly number[] = [];
  private specimen = -1;
  private statusKey = '';
  private seconds = 0;
  private frame = 0;
  private away = 0;
  private sinceBuild = BUILD_GAP_SECONDS;
  private builtLastFrame = false;
  private disposed = false;

  constructor(places: BaseSandbox, profile: QualityProfile) {
    this.places = places;
    this.profile = profile;
    const room = places.room;
    this.anchor = { x: (room.minX + room.maxX) / 2, y: room.y, z: (room.minZ + room.maxZ) / 2 };
    this.sleepers = places.tubes.map(() => null);
    this.wake = places.tubes.map(() => 0);
    this.group.name = 'sandbox-room';
    this.materials = this.createMaterials();
    this.buildStatic();
    this.plateUv = this.buildPlates();
    this.lamps = this.buildStatusLamps();
    this.drips = this.buildDrips();
    this.screen = this.buildScreen();
    this.pendulum = this.buildPendulum();
    this.setLayers(profile.neonWash);
    this.setMist(profile.sandboxMist);
    this.group.visible = false;
  }

  /** Changes the tier: the skin of the creatures, the mist and the sleepers per frame follow the profile. */
  setQuality(profile: QualityProfile): void {
    if (this.disposed) return;
    this.profile = profile;
    for (const sleeper of this.sleepers) {
      if (!sleeper) continue;
      setSpecimenSkin(sleeper.paint, profile.neonWash);
      sleeper.halo.setShells(sleeper.dead ? 0 : profile.sandboxHaloShells);
    }
    if (profile.neonWash !== (this.layers !== null)) this.setLayers(profile.neonWash);
    if (profile.sandboxMist !== (this.mist !== null)) this.setMist(profile.sandboxMist);
  }

  near(eye: Vec3): boolean {
    return inRange(eye, this.anchor, this.places.room.height);
  }

  /** Draws the room for the eye. Far away or on another floor, it skips all the work and releases its creatures after a while. */
  update(picture: SandboxPicture, dt: number, eye: Vec3): void {
    if (this.disposed) return;
    const near = this.near(eye);
    this.group.visible = near;
    if (!near) {
      this.away += dt;
      this.sinceBuild = BUILD_GAP_SECONDS;
      if (this.away >= AWAY_RELEASE_SECONDS) this.releaseAll();
      return;
    }
    this.away = 0;
    this.frame++;
    this.seconds = picture.seconds;
    this.syncOccupants(picture.specimen, picture.sandbox);
    this.easeWakes(dt, picture.sandbox);
    this.buildNearest(eye, dt);
    this.animate(dt);
    this.updateLamps(picture.sandbox);
    this.updateScreen(picture.sandbox);
    if (this.profile.ambientMotion) this.moveLiquids(picture.seconds);
  }

  dispose(): void {
    if (this.disposed) return;
    this.releaseAll();
    for (const layers of [this.layers, this.mist]) if (layers) dropLayers(layers);
    for (const resource of this.owned) resource.dispose();
    this.screenTexture?.dispose();
    this.disposed = true;
    this.group.removeFromParent();
  }

  private createMaterials(): Record<PartKey, THREE.Material> {
    const make = <M extends THREE.Material>(material: M): M => {
      this.owned.push(material);
      return material;
    };
    return {
      desk: make(new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.75 })),
      dark: make(new THREE.MeshStandardMaterial({ color: 0x22272b, roughness: 0.6, metalness: 0.3 })),
      metal: make(new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.5, metalness: 0.45 })),
      paper: make(new THREE.MeshStandardMaterial({ color: 0xd9d3bd, roughness: 0.9 })),
      jar: make(new THREE.MeshStandardMaterial({ color: 0x9fe8c0, roughness: 0.1, transparent: true, opacity: 0.28, depthWrite: false })),
      liquid: make(new THREE.MeshStandardMaterial({ color: 0x2a6a24, emissive: 0x2c5a10, emissiveIntensity: 0.4, roughness: 0.15 })),
      slime: make(new THREE.MeshStandardMaterial({ color: 0x1d4a1c, emissive: 0x2c5a10, emissiveIntensity: 0.28, roughness: 0.12, metalness: 0.15, side: THREE.DoubleSide })),
      cable: make(new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.7 })),
      strap: make(new THREE.MeshStandardMaterial({ color: 0x4a2a1c, roughness: 0.8 })),
      grille: make(new THREE.MeshStandardMaterial({ color: 0x5a6269, metalness: 0.6, roughness: 0.5 })),
      scratch: make(new THREE.MeshStandardMaterial({ color: 0x0b0909 })),
      tubeGlass: make(new THREE.MeshStandardMaterial({ color: 0xa8ecff, roughness: 0.08, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })),
      plate: make(new THREE.MeshBasicMaterial({ map: this.own(models.nameAtlas(SPECIMEN_NAMES)), toneMapped: false })),
    };
  }

  /** Static pieces, merged into one mesh per material: the bases and caps, the props, the glass, the grille. */
  private buildStatic(): void {
    const { room, tubes, broken, spare, trailEnd } = this.places;
    const floorY = room.y;
    const byKey = new Map<PartKey, Part[]>();
    const add = (parts: readonly Part[]) => {
      for (const part of parts) byKey.set(part.key, [...(byKey.get(part.key) ?? []), part]);
    };
    for (const tube of [...tubes, ...spare]) add([...models.tubeMetal(tube, floorY, false), ...models.crateParts(tube, floorY)]);
    broken.forEach((tube, index) => {
      add(models.tubeMetal(tube, floorY, true));
      add([models.tornCable(tube, floorY)]);
      add(models.slimeRuns(tube, floorY, index));
      const frame = models.tubeFrame(tube, floorY);
      this.dripOrigins.push(new THREE.Vector3(0, 14, 19.5).applyMatrix4(frame), new THREE.Vector3(0, 14, 19.5).applyMatrix4(frame));
      this.buildPuddle(tube, floorY, index);
      this.buildTrail(tube, trailEnd, floorY, index);
    });
    add(tubes.filter(({ lying }) => lying).flatMap((tube, index) => [models.spilled(tube, floorY, index), models.floorPlateBack(tube, floorY)]));
    add(models.propParts(floorY));
    add(broken.length > 0 ? models.wreckedParts(floorY) : models.tidyParts(floorY));
    add(models.ductGrille(trailEnd, floorY));
    for (const [key, parts] of byKey) {
      if (key === 'tubeGlass' || key === 'jar') continue;
      const mesh = new THREE.Mesh(this.own(models.union(parts)), this.materials[key]);
      mesh.name = `sandbox-${key}`;
      this.group.add(mesh);
    }
    this.buildAnchors();
  }

  /** A frame per tube, where its creature and the ring of the game's lamp stand. */
  private buildAnchors(): void {
    this.places.tubes.forEach((tube, i) => {
      const anchor = new THREE.Group();
      anchor.matrixAutoUpdate = false;
      anchor.matrix.copy(models.tubeFrame(tube, this.places.room.y));
      anchor.name = `sandbox-tube-${i}`;
      this.anchors.push(anchor);
      const ring = new THREE.Mesh(this.own(new THREE.CylinderGeometry(20.5, 20.5, 2.4, 24, 1, true)), this.own(new THREE.MeshBasicMaterial({ color: COLOUR.lamp, toneMapped: false, side: THREE.DoubleSide })));
      ring.visible = false;
      ring.name = 'sandbox-lamp-ring';
      anchor.add(ring);
      this.rings.push(ring);
      this.group.add(anchor);
    });
  }

  private buildPlates(): THREE.BufferAttribute {
    const floorY = this.places.room.y;
    const parts = this.places.tubes.map((tube) => ({ key: 'plate' as const, geometry: models.plateGeometry(), matrix: models.plateMatrix(tube, floorY) }));
    const geometry = this.own(models.union(parts));
    const uv = geometry.getAttribute('uv');
    if (!(uv instanceof THREE.BufferAttribute)) throw new Error('plates need a plain uv attribute');
    const plates = new THREE.Mesh(geometry, this.materials.plate);
    plates.name = 'sandbox-plates';
    this.group.add(plates);
    this.places.tubes.forEach((_, slot) => models.setPlateName(uv, slot, 0));
    return uv;
  }

  private buildStatusLamps(): THREE.InstancedMesh {
    const material = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.owned.push(material);
    const lamps = this.own(new THREE.InstancedMesh(this.own(new THREE.SphereGeometry(2.6, 8, 6)), material, this.places.tubes.length));
    lamps.name = 'sandbox-status-lamps';
    const lift = new THREE.Matrix4().makeTranslation(0, models.STATUS_LAMP_Y, 0);
    this.places.tubes.forEach((tube, i) => lamps.setMatrixAt(i, models.tubeFrame(tube, this.places.room.y).multiply(lift)));
    this.group.add(lamps);
    return lamps;
  }

  private buildDrips(): THREE.InstancedMesh {
    const material = this.materials.liquid;
    const drips = this.own(new THREE.InstancedMesh(this.own(new THREE.SphereGeometry(1.6, 6, 4)), material, this.dripOrigins.length));
    drips.name = 'sandbox-drips';
    this.group.add(drips);
    return drips;
  }

  private buildPuddle(tube: Vec3, floorY: number, index: number): void {
    const puddle = new THREE.Mesh(this.own(models.puddleGeometry(PUDDLE_UNITS, index)), this.materials.slime);
    puddle.position.set(tube.x, floorY + 1.2, tube.z);
    puddle.name = 'sandbox-puddle';
    this.puddles.push(puddle);
    this.group.add(puddle);
  }

  private buildTrail(from: Vec3, to: Vec3, floorY: number, index: number): void {
    const trail = new THREE.Mesh(this.own(models.slimeTrail(from, to, floorY, index)), this.materials.slime);
    trail.name = 'sandbox-slime-trail';
    this.group.add(trail);
  }

  /** Builds or drops the transparent layers: the glass of the tubes, whole and broken, the jars and the pool of the lamp. */
  private setLayers(on: boolean): void {
    if (this.layers) dropLayers(this.layers);
    this.layers = null;
    if (!on) return;
    const { tubes, broken, spare, room } = this.places;
    const whole = [...tubes, ...spare];
    const glass = new THREE.InstancedMesh(models.glassGeometry(), this.materials.tubeGlass, whole.length);
    glass.name = 'sandbox-glass';
    whole.forEach((tube, i) => glass.setMatrixAt(i, models.tubeFrame(tube, room.y)));
    const standing = tubes.filter(({ lying }) => !lying);
    const liquid = new THREE.InstancedMesh(models.liquidGeometry(), new THREE.MeshStandardMaterial({ color: 0x1fa88a, emissive: 0x0d5a48, emissiveIntensity: 0.4, roughness: 0.2, transparent: true, opacity: 0.17, depthWrite: false }), standing.length);
    liquid.name = 'sandbox-tank-liquid';
    standing.forEach((tube, i) => liquid.setMatrixAt(i, models.tubeFrame(tube, room.y)));
    const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.55, 6, 4), new THREE.MeshBasicMaterial({ color: 0x9ff0dc, transparent: true, opacity: 0.55, depthWrite: false }), standing.length * BUBBLES_PER_TUBE);
    bubbles.name = BUBBLES;
    bubbles.frustumCulled = false;
    placeBubbles(bubbles, standing, room.y, 0);
    const shards = broken.length > 0 ? [new THREE.Mesh(models.union(broken.flatMap((tube, index) => models.shardParts(tube, room.y, index))), this.materials.tubeGlass)] : [];
    for (const mesh of shards) mesh.name = 'sandbox-broken-glass';
    const jars = new THREE.Mesh(models.union(models.propParts(room.y).filter(({ key }) => key === 'jar')), this.materials.jar);
    jars.name = 'sandbox-jar';
    const pool = new THREE.Mesh(new THREE.CircleGeometry(46, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: COLOUR.lamp, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    pool.visible = false;
    pool.name = LAMP_POOL;
    const meshes = [liquid, bubbles, glass, ...shards, jars, pool];
    this.layers = { meshes, owned: [glass, liquid, bubbles, liquid.material, bubbles.material, pool.material, ...meshes.map(({ geometry }) => geometry)] };
    this.group.add(...meshes);
  }

  private buildScreen(): THREE.Mesh {
    const screen = new THREE.Mesh(this.own(new THREE.PlaneGeometry(models.SCREEN.width, models.SCREEN.height)), this.own(new THREE.MeshBasicMaterial({ toneMapped: false })));
    screen.rotation.y = Math.PI / 2;
    screen.position.set(models.SCREEN_X, this.places.room.y + models.SCREEN.y, 0);
    screen.name = 'sandbox-console-screen';
    this.group.add(screen);
    const sign = new THREE.Mesh(this.own(new THREE.PlaneGeometry(120, 30)), this.own(new THREE.MeshBasicMaterial({ map: this.own(models.warningSign()), toneMapped: false })));
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(models.SIGN_X, this.places.room.y + models.SIGN_Y, 0);
    sign.name = 'sandbox-sign';
    this.group.add(sign);
    return screen;
  }

  /** The autopsy lamp hangs from the ceiling over the gurney and swings a little when the profile moves things. */
  private buildPendulum(): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(models.LAMP_PIVOT.x, this.places.room.y + models.LAMP_PIVOT.y, models.LAMP_PIVOT.z);
    const cable = new THREE.Mesh(this.own(new THREE.BoxGeometry(1, 36, 1)), this.materials.dark);
    cable.position.y = -18;
    const shade = new THREE.Mesh(this.own(new THREE.CylinderGeometry(14, 5, 12, 16, 1, true)), this.materials.metal);
    shade.position.y = -42;
    const bulb = new THREE.Mesh(this.own(new THREE.SphereGeometry(4, 8, 6)), this.own(new THREE.MeshBasicMaterial({ color: 0xfff1c0, toneMapped: false })));
    bulb.position.y = -44;
    pivot.add(cable, shade, bulb);
    pivot.name = 'sandbox-autopsy-lamp';
    this.group.add(pivot);
    return pivot;
  }

  private setMist(on: boolean): void {
    if (this.mist) dropLayers(this.mist);
    this.mist = null;
    if (!on) return;
    const texture = models.mistTexture();
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const geometry = new THREE.PlaneGeometry(260, 120).rotateX(-Math.PI / 2);
    const meshes = MIST_SPOTS.map(({ x, z }, k) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, this.places.room.y + 7.3 + k * 0.5, z);
      mesh.name = 'sandbox-mist';
      return mesh;
    });
    this.mist = { meshes, owned: [texture, material, geometry] };
    this.group.add(...meshes);
  }

  private own<T extends { dispose(): void }>(resource: T): T {
    this.owned.push(resource);
    return resource;
  }

  /** Re-reads which creature lies in each tube: a new reactor specimen moves the others along, so the plates and the screen follow. */
  private syncOccupants(specimen: number, state: SandboxState): void {
    if (specimen === this.specimen) return;
    this.specimen = specimen;
    this.occupants = sandboxOccupants(specimen);
    this.wake.forEach((_, tube) => { this.wake[tube] = wakeOf(state, this.places.tubes[tube], tube); });
    this.sleepers.forEach((sleeper, tube) => {
      if (sleeper && sleeper.wire !== this.occupants[tube]) this.release(tube);
    });
    this.occupants.forEach((wire, tube) => models.setPlateName(this.plateUv, tube, wire));
  }

  private easeWakes(dt: number, state: SandboxState): void {
    this.wake.forEach((wake, tube) => {
      this.wake[tube] = easeWake(wake, wakeOf(state, this.places.tubes[tube], tube), dt);
    });
  }

  /** Builds the nearest creature that still needs its body, one every `BUILD_GAP_SECONDS`. The long frame a build makes is no rest, so it does not count. */
  private buildNearest(eye: Vec3, dt: number): void {
    if (!this.builtLastFrame) this.sinceBuild += dt;
    this.builtLastFrame = false;
    if (this.sinceBuild < BUILD_GAP_SECONDS) return;
    const needs = this.places.tubes.map((_, tube) => this.occupants[tube] !== undefined && this.sleepers[tube] === null);
    const tube = pickToBuild(this.places.tubes, needs, eye);
    if (tube < 0) return;
    const wire = this.occupants[tube];
    if (wire === undefined) return;
    this.build(tube, wire);
    this.sinceBuild = 0;
    this.builtLastFrame = true;
  }

  private build(tube: number, wire: number): void {
    const specimen = SPECIMENS[wire];
    if (!specimen) return;
    const builder = new Builder();
    specimen.build(builder);
    const dead = this.places.tubes[tube]?.lying ?? false;
    const neon = newNeonUniforms();
    neon.uLife.value = dead ? 0 : 1;
    const paint = specimenPaint(neon);
    setSpecimenSkin(paint, this.profile.neonWash);
    const built = builder.finish(paint, NEON[specimen.name]);
    built.mesh.name = 'sandbox-creature';
    const { geometry } = built.mesh;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox ?? new THREE.Box3();
    const height = box.max.y - box.min.y;
    const radius = Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.z, box.max.z));
    const fit = fitScale(height, radius);
    const body = new THREE.Group();
    body.name = 'sandbox-creature-body';
    body.scale.setScalar(fit);
    body.add(built.mesh);
    this.anchors[tube]?.add(body);
    const halo = new CreatureHalo(built.mesh);
    halo.setShells(dead ? 0 : this.profile.sandboxHaloShells);
    const sleeper: Sleeper = {
      wire, specimen, built, body, paint, neon, halo, fit, radius,
      midY: (box.min.y + box.max.y) / 2,
      minX: box.min.x,
      dead,
      eyes: built.pose.names().filter((name) => EYE_BONES.test(name)),
      phase: 0,
      idle: 0,
    };
    this.sleepers[tube] = sleeper;
    if (dead) this.layDead(sleeper);
  }

  private animate(dt: number): void {
    const asleep: number[] = [];
    this.sleepers.forEach((sleeper, tube) => {
      if (!sleeper || sleeper.dead) return;
      sleeper.idle += dt;
      if (this.wake[tube] > ASLEEP_BELOW) this.pose(tube, dt);
      else asleep.push(tube);
    });
    for (const tube of sleepersThisFrame(this.frame, asleep, this.profile.sandboxSleepersPerFrame)) this.pose(tube, dt);
  }

  /** Moves one creature: its body, its loop, its eyes and its neon for the wake share of its tube. */
  private pose(tube: number, dt: number): void {
    const sleeper = this.sleepers[tube];
    if (!sleeper) return;
    const wake = this.wake[tube] ?? 0;
    sleeper.phase += sleeper.idle * motionSpeed(wake);
    sleeper.idle = 0;
    const hot = agitationOf(wake);
    const jolt = scare(sleeper.phase, hot);
    const room = lungeRoom(sleeper.radius, sleeper.fit);
    const push = (value: number) => Math.min(room, Math.max(-room, value * sleeper.fit));
    const bob = Math.sin((2 * Math.PI * sleeper.phase) / LOOP) * BOB_UNITS;
    const sway = Math.sin((2 * Math.PI * sleeper.phase) / LOOP + tube) * SLEEP_SWAY_RAD * (1 - wake);
    sleeper.body.position.set(push(jolt.x), -SLEEP_SINK * (1 - wake) - sleeper.midY * sleeper.fit + bob, push(jolt.z));
    sleeper.body.rotation.set(jolt.pitch + 0.12 * (1 - wake), jolt.yaw + 2 * sway, jolt.roll + sway);
    const pose = sleeper.built.pose;
    pose.reset();
    sleeper.specimen.animate(pose, sleeper.phase, hot);
    const open = eyesOpen(wake);
    for (const name of sleeper.eyes) pose.size(name, 1, mix(EYE_SHUT_Y, 1, open), 1);
    sleeper.neon.uNeon.value = neonLevel(neonHot(wake), this.seconds);
    sleeper.neon.uBeat.value = 2 * Math.PI * (this.seconds % LOOP);
    sleeper.halo.update(sleeper.neon.uNeon.value, sleeper.neon.uBeat.value);
  }

  /** Lays a dead creature on the low side of its glass, once: eyes shut, lights out, still. */
  private layDead(sleeper: Sleeper): void {
    const { body, built, specimen, fit, minX, midY, eyes } = sleeper;
    // The tube lies along its own y, so its -x side is the floor.
    body.position.set(-LYING_REST - minX * fit, -midY * fit, 0);
    built.pose.reset();
    specimen.animate(built.pose, DEAD_POSE_SECONDS, 0);
    for (const name of eyes) built.pose.size(name, 1, EYE_SHUT_Y, 1);
  }

  private release(tube: number): void {
    const sleeper = this.sleepers[tube];
    if (!sleeper) return;
    sleeper.halo.setShells(0);
    sleeper.body.removeFromParent();
    disposeMeshes([sleeper.body], new Set());
    sleeper.built.mesh.skeleton.dispose();
    this.sleepers[tube] = null;
  }

  private releaseAll(): void {
    this.sleepers.forEach((_, tube) => this.release(tube));
  }

  private statusColour(state: SandboxState, tube: number): THREE.Color {
    if (this.places.tubes[tube]?.lying) return new THREE.Color(COLOUR.dead);
    if (lampOf(state) === tube) return new THREE.Color(COLOUR.lamp);
    switch (state.kind) {
      case 'awake': return new THREE.Color(COLOUR.awake);
      case 'soothed': return new THREE.Color(COLOUR.soothed);
      case 'asleep':
      case 'game': return new THREE.Color(COLOUR.asleep);
    }
  }

  private updateLamps(state: SandboxState): void {
    const colours = this.places.tubes.map((_, tube) => this.statusColour(state, tube));
    const key = colours.map((colour) => colour.getHex()).join(',');
    if (key !== this.statusKey) {
      this.statusKey = key;
      colours.forEach((colour, tube) => this.lamps.setColorAt(tube, colour));
      if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
    }
    const lamp = lampOf(state);
    this.rings.forEach((ring, tube) => {
      ring.visible = tube === lamp;
    });
    const at = this.places.tubes[lamp];
    const pool = this.layers?.meshes.find(({ name }) => name === LAMP_POOL);
    if (!pool) return;
    pool.visible = at !== undefined;
    if (at) pool.position.set(at.x, this.places.room.y + 1.6, at.z);
  }

  private updateScreen(state: SandboxState): void {
    const rows = processLines(state, this.places.tubes).map(({ tube, status }) => ({ name: SPECIMEN_NAMES[this.occupants[tube] ?? 0] ?? '', status }));
    const key = rows.map((row) => `${row.name} ${row.status}`).join('|');
    if (key === this.screenKey) return;
    this.screenKey = key;
    const next = models.consoleTexture(rows);
    const material = this.screen.material;
    if (material instanceof THREE.MeshBasicMaterial) {
      material.map = next;
      material.needsUpdate = true;
    }
    this.screenTexture?.dispose();
    this.screenTexture = next;
  }

  /** The liquid of the broken tubes moves only where the profile moves scenery: drips fall, puddles breathe, the lamp swings, the mist drifts. */
  private moveLiquids(seconds: number): void {
    const floor = this.places.room.y + 2;
    this.dripOrigins.forEach((origin, k) => {
      const t = (seconds * 0.45 + k * 0.31) % 1;
      const y = origin.y - t * (origin.y - floor);
      const matrix = new THREE.Matrix4().compose(new THREE.Vector3(origin.x, y, origin.z), new THREE.Quaternion(), new THREE.Vector3(1, 1.8, 1));
      this.drips.setMatrixAt(k, matrix);
    });
    this.drips.instanceMatrix.needsUpdate = true;
    this.puddles.forEach((puddle, k) => {
      const breath = 1 + 0.035 * Math.sin(seconds * 1.1 + k);
      puddle.scale.set(breath, 1, breath);
    });
    this.pendulum.rotation.z = 0.05 * Math.sin(seconds * 0.9);
    const bubbles = this.layers?.meshes.find(({ name }) => name === BUBBLES);
    if (bubbles instanceof THREE.InstancedMesh) placeBubbles(bubbles, this.places.tubes.filter(({ lying }) => !lying), this.places.room.y, seconds);
    this.mist?.meshes.forEach((mesh, k) => {
      mesh.position.x = MIST_SPOTS[k].x + Math.sin(seconds * 0.07 + k) * 14;
    });
  }
}
