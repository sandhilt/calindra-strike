import { STANCE, type Stance, TICK_MS, WEAPON, type WeaponId, reloadCursor, weaponDef } from '@calindra-strike/shared';
import * as THREE from 'three';
import { FIRST_PERSON_ARMS, FOREARM_UNITS, OUTSIDE_ARMS, armShare, handDrop, lowerEdgeY, reloadTurn, sleevePose, type SleeveRest } from './sleeve-anchor.ts';
import { LONG_GUN } from './weapon-render-spec.ts';
import { runPoseHeld, smoothBlend, stepBlend } from './movement-pose.ts';
import { raisedShieldPose } from './shield-pose.ts';
import { ADS_BLEND_SECONDS, aimOffset, bobKeep } from './ads-view.ts';
import { DrumView, type DrumRounds } from './drum-view.ts';
import { RESTING_RELOAD_POSE, type ReloadPose, boltCyclePose, reloadPose, shellPickupOf } from './reload-anim.ts';
import { MAG_FALL_UNITS, poseClip, poseShellPair, poseMagazines, supportHandAt } from './reload-hands.ts';
import { buildSingleWeapon, buildWeapon, poseFeed, PAIR_ROUNDS, SHARED_WEAPON_RESOURCES, showAmmoPips, type ReloadRig, type WeaponModel, type WeaponPart, type WeaponSkin } from './weapons3d.ts';
import { firingPistol, pairCursor, type PistolHand } from './dual-pistols.ts';
import { disposeMeshes } from './dispose-meshes.ts';
import { QUALITY, type Quality } from './quality.ts';
import { ScopeLens } from './scope-lens.ts';
import { type GunPlacement, placementFor } from './weapon-placement.ts';
import { BELT_BURST_S, type BeltFlow, stepBeltFlow } from './belt-anim.ts';
import { restingJumpPose, stepJumpPose } from './jump-pose.ts';
import { SwingPlayer } from './hammer-swing.ts';
import { type KickFeel, type KickState, fireKick, kickFeelFor, kickTotal, pistolShotPose, stepKick, usesKickFeel } from './kick-anim.ts';
import { JAM_DROOP_SECONDS, JAM_DROOP_UNITS, JAM_INSPECT_BACK_UNITS, JAM_INSPECT_SIDE_UNITS, JAM_RACK_BACK_UNITS, JAM_RACK_PITCH_RAD, JAM_RECOVER_SECONDS, JAM_TILT_PITCH_RAD, JAM_TILT_ROLL_RAD, jamCatchBack, jamCatchLift, jamCatchShake, jamRack, jamRapPose, jamRecover, jamSettle, jamWobbleLift, jamWobbleSide } from './jam-anim.ts';

/** Sky light on the gun at full day; the day cycle scales it. */
const VIEWMODEL_HEMI_INTENSITY = 1.4;
/** Strength of the studio reflections on the gun at full day, scaled the same way. */
const VIEWMODEL_ENV_INTENSITY = 0.55;
/** Roll and pitch of the gun at full tilt while reloading, in radians. */
const RELOAD_ROLL = 0.5;
const RELOAD_PITCH = 0.12;
/** Viewmodel units the gun lowers at full dip, and kick when a magazine or shell seats. */
const RELOAD_DIP_UNITS = 6;
const SEAT_KICK_UNITS = 1.2;
/** Where the spent AWP cartridge goes in weapon units: out to the right of the port, over a short arc, then down. */
const CASING_THROW = { rightUnits: 7, riseUnits: 6, fallUnits: 11, backUnits: 3, spinRad: 9 } as const;
const PISTOL_KICK = { riseUnits: 0.85, backUnits: 3.6, pitchRad: 0.26 };
const FULL_RELOAD_FRAMING = { roll: 1, dip: 1 } as const;
/** Where a Corvo's loading hand starts and ends, below and toward the middle of the view, in the gun's own units (tuning values). */
const LOADER_REST = new THREE.Vector3(-5, -16, 3);
/**
 * The Corvos have two hands between them. While one is loaded the other pistol is stowed: it drops by STOW_DOWN_UNITS (model units),
 * out of the view, over the first STOW_TILT of the loaded gun's tilt, and only then does its hand come back up with the magazine
 * (tuning values).
 */
const STOW_DOWN_UNITS = 40;
const STOW_OUT_UNITS = 4;
const STOW_TILT = 0.5;
const LOADER_IN_TILT = 0.4;
/** A forearm box's width and height, a little inside its glove's so it does not poke out of it (model units, tuning values). */
const SLEEVE_UNITS = 3.4;
const LOADER_SLEEVE_UNITS = 3.2;
/** How far back from the glove's centre an anchored forearm starts, in model units, so its box does not poke through the glove (tuning value). */
const WRIST_INSET_UNITS = 2;
/**
 * No glove or magazine comes nearer the eye than this during a reload: the gun and everything on it move away instead (view units).
 */
export const MIN_EYE_UNITS = 11.5;
/** The hand on the gun stays this far inside the lower edge of the view during a reload, as a share of the half height. */
const GRIP_HAND_IN_VIEW = 0.85;
/** Share of a reload's tilt by which the two rules above stand in full, so they come in without a jump. */
const FRAMING_TILT = 0.08;
/** Where the hand holds the speedloader, from its knob, in the gun's own units (tuning values). */
const LOADER_HOLD = new THREE.Vector3(-0.4, 1.6, 2);
const KNOB = new THREE.Vector3();
/** Where the shooting hand's glove sits on the grip, in weapon units. */
const GRIP_HAND = new THREE.Vector3(0.2, -2, 0.6);
const HAND_OFFSET = new THREE.Vector3();
const LOADER_AT = new THREE.Vector3();
/** How fast a gun lowered for a high hand comes back once the hand is down (tuning value). */
const HAND_DROP_RELEASE_UNITS_PER_S = 18;
/** How far a bolt-action gun is brought toward the centre while its bolt is worked, so the hand on the handle is in view. */
const BOLT_PRESENT = { leftUnits: 3.5, upUnits: 3 } as const;
/** The right shoulder, in hammer units from the fist, out along the forearm: the hammer arm swings about it. */
const HAMMER_SHOULDER = new THREE.Vector3(2.2, -4.3, 5).setLength(36);

function magazineAnimation(part: WeaponPart) {
  const magazine = part.rig.magazine;
  if (!magazine) return null;
  magazine.userData.magazine = true;
  const spare = magazine.clone();
  spare.visible = false;
  // A clamped pair comes back flipped: the rounds move from the hanging magazine to the one going into the well.
  const restRounds = spare.getObjectByName(PAIR_ROUNDS.rest);
  const flippedRounds = spare.getObjectByName(PAIR_ROUNDS.flipped);
  if (restRounds && flippedRounds) {
    restRounds.visible = false;
    flippedRounds.visible = true;
  }
  part.group.add(spare);
  return { magazine, spare, rest: magazine.position.clone(), pitch: magazine.rotation.x, down: part.rig.magDown };
}


/**
 * A Corvo: its own part, the rest of its group, its magazines, and the other hand that brings it a magazine while it reloads
 * (`loader`, drawn only then). `loaderRig` is the gun's rig with that hand's rest as its supporting grip.
 */
function pistolAnimation(part: WeaponPart, loader: THREE.Group | null) {
  return {
    ...part, rest: part.group.position.clone(), magazine: magazineAnimation(part), shotSeconds: Infinity, loader,
    loaderRig: { ...part.rig, supportGrip: LOADER_REST },
  };
}

export function flashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.translate(64, 64);
  const grd = g.createRadialGradient(0, 0, 0, 0, 0, 60);
  grd.addColorStop(0, 'rgba(255,255,240,1)');
  grd.addColorStop(0.25, 'rgba(255,220,120,0.9)');
  grd.addColorStop(0.6, 'rgba(255,140,40,0.35)');
  grd.addColorStop(1, 'rgba(255,100,0,0)');
  g.fillStyle = grd;
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath();
    g.moveTo(-7, 0);
    g.lineTo(0, -62);
    g.lineTo(7, 0);
    g.fill();
  }
  g.beginPath();
  g.arc(0, 0, 26, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SPRINT_FIRE_RECOVERY_SECONDS = 0.15;
/** Sideways push of the held gun at a full lean (view units), on top of the eye moving: the weapon peeks out first. */
const LEAN_GUN_UNITS = 2.6;

export interface ViewPose {
  speed: number;
  stance: Stance;
  sprinting: boolean;
  sliding: boolean;
  firing: boolean;
  onGround: boolean;
  dt: number;
  lookDX: number;
  lookDY: number;
  reloadElapsed: number; // ticks since the reload began, -1 when not reloading
  reloadShells: number; // rounds the reload loads (shotgun), ignored by magazine weapons
  deployFrac: number; // 0..1 while deploying, -1 otherwise
  /** Linear 0..1 blend of the aim down sights (see `stepBlend`); the gun's own easing is applied here. 0 for a weapon with no aim. */
  aim: number;
  shieldUp?: boolean;
  hidden: boolean;
  /** -1 (left) to 1 (right): the gun is pushed out to that side, past where the eye goes. */
  lean?: number;
  /** Rounds left in the equipped magazine and what it holds, for a rotating drum. */
  rounds?: DrumRounds;
  /** The gun in hand is jammed (WEAPON_JAM): it hangs a little lower until the raps clear it. Default false. */
  jammed?: boolean;
  /** Seconds since the last rap on the jammed gun, -1 when none is playing (see `jamRapPose`). Default -1. */
  jamRap?: number;
}

/** How far the pistol lowers below the screen with the shield fully raised. */
const SHIELD_SIDEARM_DROP_UNITS = 30;

/** First-person weapon rendered in its own scene on top of the world. */
/** A forearm of the gun in hand: its box, the glove it hangs from, the group both live in, and its rest pose. */
interface Sleeve {
  readonly mesh: THREE.Mesh;
  readonly glove: THREE.Object3D;
  readonly into: THREE.Object3D;
  /** Which side of the view the arm comes from, before the handedness setting. */
  readonly side: 1 | -1;
  /** True for an arm that runs to its view elbow whatever the gun has turned (a Corvo's loading arm). */
  readonly anchored: boolean;
  /** The Corvo lane whose reload turns this arm, -1 for a gun with one lane. */
  readonly lane: number;
  /** True for the hand that holds the gun: the first one built for it. */
  readonly gunHand: boolean;
  readonly rest: SleeveRest;
}

const WRIST_LOCAL = new THREE.Vector3();
const ELBOW_LOCAL = new THREE.Vector3();
const FRAMED = new THREE.Vector3();
const FRAMED_SCALE = new THREE.Vector3();
const FRAMED_BOX = new THREE.Box3();

const isDrawn = (object: THREE.Object3D): boolean => object.visible && (object.parent === null || isDrawn(object.parent));
const PLAYER_WRIST = new THREE.Vector3();
const TO_PLAYER = new THREE.Matrix4();

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.5, 400);
  private readonly holder = new THREE.Group();
  /** Flips everything the weapon draws about the vertical axis for a left-handed player; the kick and the reload roll sit inside it, so they flip too. */
  private readonly mirror = new THREE.Group();
  private readonly kickGroup = new THREE.Group();
  private side: 1 | -1 = 1;
  private model: WeaponModel | null = null;
  private magazine: ReturnType<typeof magazineAnimation> = null;
  private pistols: readonly [ReturnType<typeof pistolAnimation>, ReturnType<typeof pistolAnimation>] | null = null;
  /** While the shield is in hand, the pistol the right hand keeps (look only, it never moves). -1 otherwise. */
  private sidearmId: WeaponId | -1 = -1;
  private sidearmGroup: THREE.Group | null = null;
  /** Every glove and sleeve box of the hands, so the model inspector can show the gun without them (see `setHandsVisible`). */
  private handMeshes: THREE.Mesh[] = [];
  /** Every forearm of the gun in hand, so a reload can swing its elbow to the view (see `poseSleeves`). */
  private sleeves: Sleeve[] = [];
  /** How far each gun's reload has turned it from rest, 0..1, per lane (lane 1 is the second Corvo). */
  private readonly armShare = [0, 0];
  /**
   * How far the two forearms have traded sides, 0..1. A revolver's speedloader comes to the cylinder from the far side of the gun, so
   * the gun passes to the other hand, as it is loaded in life; without the trade the forearms cross in front of it.
   */
  private armSwap = 0;
  /** First person in the view, from outside while mounted under another camera. */
  private stance = FIRST_PERSON_ARMS;
  private handsVisible = true;
  private pistolShots = 0;
  private lastPistol: PistolHand = 0;
  private leftHand: THREE.Group | null = null;
  /** The hammer's left hand: it hangs in the view on its own, so the swing of the right arm never drags it along. */
  private looseHand: THREE.Group | null = null;
  private rightHand: THREE.Group | null = null;
  /** The Corvos' loading hands, one per gun, filled by `arms`. */
  private loaders: THREE.Group[] = [];
  private readonly handRest = new THREE.Vector3();
  private readonly supportTarget = new THREE.Vector3();
  private readonly shellRest = new THREE.Vector3();
  /** Offset from the loading port to where the hand picks a round up, from the gun's reload style. */
  private readonly shellPickup = new THREE.Vector3();
  private readonly casingRest = new THREE.Vector3();
  private weaponId: WeaponId | -1 = -1;
  private weaponSkin: WeaponSkin = 'standard';
  private readonly flash: THREE.Sprite;
  private flashT = 0;
  private bobPhase = 0;
  private sprintT = 0;
  private shieldT = 0;
  private slideT = 0;
  private proneT = 0;
  private fireRecovery = 0;
  private swayX = 0;
  private swayY = 0;
  private readonly kick: KickState = { thump: 0, push: 0 };
  private kickFeel: KickFeel = kickFeelFor(-1);
  /** 0..1 blend of the jammed droop, so the gun sinks as the jam starts (see `stepJam`). */
  private jamT = 0;
  /** Seconds since the gun jammed, which times the catch and the settle; -1 while it works. */
  private jamStart = -1;
  /** Seconds since the rap that cleared the gun, which times the recover; -1 when no release is playing. */
  private jamRelease = -1;
  /** The droop and the settle when the gun was cleared: where the recover starts from. */
  private jamHang = 0;
  private jamSettled = 0;
  /** Free-running seconds for the hand wobble, so it keeps moving through a clear. */
  private jamClock = 0;

  /**
   * Advances the jam. A jam starts the catch and the hang (`jamStart` counts from 0, `jamT` blends the droop in). The
   * rap that clears it starts the release (`jamRelease`), which lets the hang back up from where it was.
   */
  private stepJam(jammed: boolean, dt: number): void {
    this.jamClock += dt;
    if (jammed) {
      this.jamStart = this.jamStart < 0 ? 0 : this.jamStart + dt;
      this.jamRelease = -1;
      this.jamT = stepBlend(this.jamT, true, dt, JAM_DROOP_SECONDS);
      return;
    }
    if (this.jamStart >= 0) {
      this.jamHang = smoothBlend(this.jamT);
      this.jamSettled = jamSettle(this.jamStart);
      this.jamStart = -1;
      this.jamRelease = 0;
    } else if (this.jamRelease >= 0) {
      this.jamRelease += dt;
      if (this.jamRelease >= JAM_RECOVER_SECONDS) this.jamRelease = -1;
    }
    this.jamT = 0;
  }

  /** How far the gun hangs now, as a share of JAM_DROOP_UNITS: the blend while jammed, then the recover after the clearing rap. */
  private jamDroop(): number {
    return this.jamRelease < 0 ? smoothBlend(this.jamT) : this.jamHang * jamRecover(this.jamRelease);
  }

  /** The share of the tilt and the wobble now: the settle while jammed, then the recover after the clearing rap. */
  private jamTilt(): number {
    return this.jamRelease < 0 ? jamSettle(this.jamStart) : this.jamSettled * jamRecover(this.jamRelease);
  }
  private readonly jump = restingJumpPose();
  /** Seconds since the last AWP shot while its bolt is being worked, -1 when idle. */
  private boltCycle = -1;
  private pistolShotSeconds = Infinity;
  private readonly swing = new SwingPlayer();
  /** Holds the hammer and the fist, so the wrist turns them without the forearm. */
  private hammerWrist: THREE.Group | null = null;
  private readonly shoulder = new THREE.Vector3();
  private readonly armTurn = new THREE.Quaternion();
  private readonly armEuler = new THREE.Euler();
  private readonly belt: BeltFlow = { feed: 0, speed: 0, burst: 0 };
  private placementNow: GunPlacement = LONG_GUN;
  /** Where the gun goes at full aim (view units); recomputed when the weapon, its placement or the handedness changes. */
  private aimShift: readonly [number, number, number] = [0, 0, 0];
  private beltLinks: number;
  private readonly baseRot = new THREE.Euler();
  private readonly drumView = new DrumView();
  private rounds: DrumRounds = { mag: 6, capacity: 6 };
  private frameDt = 0;
  private readonly basePos = new THREE.Vector3();
  private readonly sleeve: THREE.MeshStandardMaterial;
  private readonly sharedResources: Set<THREE.BufferGeometry | THREE.Material | THREE.Texture>;
  /** What the scope sees, drawn into the sniper's rear lens; null on a tier with no lens target (performance). */
  private scopeLens: ScopeLens | null = null;
  private scopeLensPixels = 0;
  /** The glass the gun in hand had before the lens took its place, put back if the lens is dropped under it. */
  private lensGlass: THREE.Material | null = null;
  private readonly hemi: THREE.HemisphereLight;
  private readonly sun: THREE.DirectionalLight;

  constructor(color: string, quality: Quality) {
    this.beltLinks = QUALITY[quality].fx.beltLinks;
    this.sleeve = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.55), roughness: 0.85 });
    this.sharedResources = new Set([...SHARED_WEAPON_RESOURCES, this.sleeve]);
    this.scopeLens = this.buildScopeLens(quality);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#444444', VIEWMODEL_HEMI_INTENSITY);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.2);
    this.sun.position.set(-0.4, 1, 0.3);
    this.scene.add(this.hemi, this.sun, this.camera);
    this.camera.add(this.holder);
    this.holder.add(this.mirror);
    this.mirror.add(this.kickGroup);
    this.flash = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    );
    this.flash.visible = false;
  }

  /** Puts the gun and its hands on the left of the view (true) or the right (false). */
  setLeftHanded(on: boolean): void {
    this.side = on ? -1 : 1;
    this.mirror.scale.x = this.side;
    this.updateAimShift();
  }

  /** Sleeves follow the player's identity colour (team colour in TDM). */
  setSleeveColor(color: string): void {
    this.sleeve.color.set(color).multiplyScalar(0.55);
  }

  /** A tier with another belt length rebuilds the machine gun the next time it is set. */
  setQuality(quality: Quality): void {
    const links = QUALITY[quality].fx.beltLinks;
    if (links !== this.beltLinks) {
      this.beltLinks = links;
      if (this.model?.family === 'lmg') this.weaponId = -1;
    }
    const pixels = QUALITY[quality].scopeLens.pixels;
    if (pixels === this.scopeLensPixels) return;
    this.dropScopeLens();
    this.scopeLens = this.buildScopeLens(quality);
    // A scoped gun already in hand is built again, so its lens takes the new picture (or goes back to glass).
    if (this.model?.rig.scopeLens) this.weaponId = -1;
  }

  private buildScopeLens(quality: Quality): ScopeLens | null {
    const profile = QUALITY[quality].scopeLens;
    this.scopeLensPixels = profile.pixels;
    if (profile.pixels === 0) return null;
    const lens = new ScopeLens(profile);
    this.sharedResources.add(lens.material);
    return lens;
  }

  private dropScopeLens(): void {
    if (!this.scopeLens) return;
    const lensMesh = this.model?.rig.scopeLens;
    if (lensMesh && this.lensGlass && lensMesh.material === this.scopeLens.material) lensMesh.material = this.lensGlass;
    this.lensGlass = null;
    this.sharedResources.delete(this.scopeLens.material);
    this.scopeLens.dispose();
    this.scopeLens = null;
  }

  /** Draws what the scope sees into its lens, from the player's eye. Does nothing without a scope lens in hand or on a tier with none. */
  renderScopeLens(renderer: THREE.WebGLRenderer, world: THREE.Scene, eye: THREE.PerspectiveCamera): void {
    const zoom = weaponDef(this.weaponId).zoomFov[0];
    if (!this.scopeLens || !this.model?.rig.scopeLens || zoom === undefined) return;
    this.scopeLens.render(renderer, world, eye, zoom);
  }

  /** Lights the gun like the world. `hemiScale` is the world's sky light relative to full day, and Colors are copied, so this can run every frame. */
  setLighting(sky: THREE.ColorRepresentation, ground: THREE.ColorRepresentation, sun: THREE.ColorRepresentation, sunIntensity: number, hemiScale = 1): void {
    this.hemi.color.set(sky);
    this.hemi.groundColor.set(ground);
    this.hemi.intensity = VIEWMODEL_HEMI_INTENSITY * hemiScale;
    this.scene.environmentIntensity = VIEWMODEL_ENV_INTENSITY * hemiScale;
    this.sun.color.set(sun);
    this.sun.intensity = Math.min(2.6, sunIntensity * 0.8);
  }

  /**
   * Adds the hands to the weapon; returns the supporting hand when it can move on its own. `oneHanded` leaves out the supporting hand
   * (the sidearm of a shield holder). The shield has no right hand: its sidearm holds the pistol.
   */
  private arms(model: WeaponModel, part: WeaponPart = model, oneHanded = false): THREE.Group | null {
    const { family } = model;
    const { group: g, rig } = part;
    const glove = new THREE.MeshStandardMaterial({ color: '#1c1c1b', roughness: 0.9 });
    const geo = new THREE.BoxGeometry(1, 1, 1);
    let into: THREE.Group = g;
    const add = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0, rx = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, 0);
      into.add(mesh);
      this.handMeshes.push(mesh);
      return mesh;
    };
    this.rightHand = null;
    this.hammerWrist = null;
    // The second Corvo is the mirrored gun: its right hand is on the left of the view.
    const lane = model.pistols ? model.pistols.indexOf(part) : -1;
    const dualSide: 1 | -1 = lane === 1 ? -1 : 1;
    if (family === 'melee') {
      const wrist = new THREE.Group();
      wrist.add(...g.children);
      g.add(wrist);
      into = wrist;
      const hand = add(4.1, 4.6, 4.2, glove, 0, 0, 0);
      into = g;
      this.trackSleeve(add(4, 4, 14, this.sleeve, 2.2, -4.3, 5, 0.3, 0.62), hand, g, 1, -1, model.id);
      this.hammerWrist = wrist;
      this.looseHand = oneHanded ? null : this.freeHand(glove);
      return null;
    }
    // right hand on the grip; forearm leaves the screen toward the bottom-right
    if (model.id !== WEAPON.SHIELD) {
      const shooting = new THREE.Group();
      g.add(shooting);
      into = shooting;
      const hand = add(4.2, 4.2, 4.2, glove, GRIP_HAND.x, GRIP_HAND.y, GRIP_HAND.z);
      this.trackSleeve(add(SLEEVE_UNITS, SLEEVE_UNITS, 17, this.sleeve, 2.6, -7, 7.5, 0.3, 0.62), hand, shooting, dualSide, lane, model.id);
      this.rightHand = shooting;
    }
    into = g;
    if (lane >= 0) {
      const loader = new THREE.Group();
      loader.visible = false;
      g.add(loader);
      into = loader;
      const { x, y, z } = LOADER_REST;
      const hand = add(4, 4, 4, glove, x, y, z);
      this.trackSleeve(add(LOADER_SLEEVE_UNITS, LOADER_SLEEVE_UNITS, 17, this.sleeve, x - 4, y - 6, z + 6), hand, loader, dualSide === 1 ? -1 : 1, lane, model.id, true);
      this.loaders[lane] = loader;
      return null;
    }
    if (oneHanded) return null;
    if (family === 'pistol' || family === 'revolver') {
      const support = new THREE.Group();
      g.add(support);
      into = support;
      this.handRest.copy(rig.supportGrip);
      const hand = add(4, 4, 4, glove, this.handRest.x, this.handRest.y, this.handRest.z);
      this.trackSleeve(add(SLEEVE_UNITS, SLEEVE_UNITS, 17, this.sleeve, -4.8, -7.4, 7.2, -0.32, 0.6), hand, support, -1, -1, model.id);
      return support;
    }
    // left hand under the handguard; forearm goes down-left and back toward the camera
    const { x, y, z } = rig.supportGrip;
    const support = new THREE.Group();
    g.add(support);
    into = support;
    const hand = add(4, 3.6, 4.6, glove, x, y, z);
    this.trackSleeve(add(SLEEVE_UNITS, SLEEVE_UNITS, 19, this.sleeve, -3.6, -8.2, z + 6.4, -0.3, 0.84), hand, support, -1, -1, model.id);
    this.handRest.copy(rig.supportGrip);
    return support;
  }

  /** An idle left hand and forearm, in view units, low on the left of the view where nothing reaches it. */
  private freeHand(glove: THREE.Material): THREE.Group {
    const free = new THREE.Group();
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const part = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0, rx = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, 0);
      free.add(mesh);
      this.handMeshes.push(mesh);
    };
    part(2.1, 2.2, 2.2, glove, 0, 0, 0);
    part(2, 2, 7, this.sleeve, -1.1, -2.15, 2.5, -0.3, 0.62);
    free.position.set(-8.5, -7.5, -17);
    free.rotation.set(0.2, 0.25, 0.1);
    this.kickGroup.add(free);
    return free;
  }

  /** The next `setWeapon` builds the gun again, even the same one, so no flash, kick or bolt cycle crosses to another player's hands. */
  forgetWeapon(): void {
    this.weaponId = -1;
  }

  /**
   * `sidearm` is the pistol a shield holder carries in the other hand, drawn while the shield is the gun in hand. `shield` says the player
   * carries the shield in the primary slot: with any other one-handed gun in hand it stays up in the left hand, as in CS 1.6.
   */
  setWeapon(id: WeaponId, skin: WeaponSkin = 'standard', sidearm: WeaponId | -1 = -1, shield = false): void {
    const side = id === WEAPON.SHIELD ? sidearm : shield ? WEAPON.SHIELD : -1;
    if (id === this.weaponId && skin === this.weaponSkin && side === this.sidearmId) return;
    if (id !== this.weaponId) {
      this.pistolShots = 0;
      this.lastPistol = 0;
      this.kick.thump = 0;
      this.kick.push = 0;
      this.jamT = 0;
      this.jamStart = -1;
      this.jamRelease = -1;
      this.jamHang = 0;
      this.jamSettled = 0;
      this.jamClock = 0;
    }
    this.releaseWeapon();
    const m = buildWeapon(id, this.beltLinks, skin);
    m.group.traverse((o) => {
      o.castShadow = false;
    });
    // Two guns need both hands, so they leave no hand for the shield.
    const other = m.pistols ? -1 : side;
    this.sidearmId = other;
    // The other hand's prop is set up before the weapon's own, which then clears the right-hand reference it set.
    if (other !== -1) this.sidearmGroup = this.buildSidearm(other);
    const handBusy = other === WEAPON.SHIELD && id !== WEAPON.SHIELD;
    if (m.pistols) {
      const [right, left] = m.pistols;
      this.arms(m, right);
      this.arms(m, left);
      this.pistols = [pistolAnimation(right, this.loaders[0] ?? null), pistolAnimation(left, this.loaders[1] ?? null)];
    } else {
      this.leftHand = this.arms(m, m, handBusy);
      this.magazine = magazineAnimation(m);
    }
    if (m.rig.shell) this.shellRest.copy(m.rig.shell.position);
    this.shellPickup.set(...(shellPickupOf(id) ?? [0, 0, 0]));
    if (m.rig.casing) this.casingRest.copy(m.rig.casing.position);
    this.model = m;
    this.weaponId = id;
    this.weaponSkin = skin;
    this.kickFeel = kickFeelFor(id);
    this.swing.stop();
    this.drumView.reset();
    this.rounds = { mag: weaponDef(id).mag, capacity: weaponDef(id).mag };
    this.boltCycle = -1;
    this.pistolShotSeconds = Infinity;
    this.flashT = 0;
    this.flash.visible = false;
    this.applyPlacement(m.group, placementFor(id));
    m.rig.muzzle.add(this.flash);
    if (this.scopeLens && m.rig.scopeLens) {
      this.lensGlass = m.rig.scopeLens.material as THREE.Material;
      m.rig.scopeLens.material = this.scopeLens.material;
      this.scopeLens.material.color.set(m.rig.scopeTint);
    }
    this.kickGroup.add(m.group);
    this.setHandsVisible(this.handsVisible);
  }

  /** Shows or hides the gloves and sleeves, which stay hidden across weapon changes until shown again. Look only: the poses do not change. */
  setHandsVisible(on: boolean): void {
    this.handsVisible = on;
    for (const mesh of this.handMeshes) mesh.visible = on;
  }

  /**
   * Moves the gun's whole rig (holder, kick, hands) under `parent`, so a scene with its own camera can draw it, seen from outside:
   * `parent`'s frame stands for the player's (+z toward the player). `unmount` gives it back to first person.
   */
  mount(parent: THREE.Object3D): void {
    parent.add(this.holder);
    this.stance = OUTSIDE_ARMS;
  }

  unmount(): void {
    this.camera.add(this.holder);
    this.stance = FIRST_PERSON_ARMS;
  }

  /**
   * What the other hand holds beside the weapon in hand: the shield holder's pistol in the right hand, or the shield in the left while a
   * gun is in hand. It is placed like it would be in hand and never animates.
   */
  private buildSidearm(id: WeaponId): THREE.Group {
    const gun = buildSingleWeapon(id);
    gun.group.traverse((o) => {
      o.castShadow = false;
    });
    this.arms(gun, gun, id !== WEAPON.SHIELD);
    const p = placementFor(id);
    gun.group.scale.setScalar(p.scale);
    gun.group.position.set(...p.position);
    gun.group.rotation.set(...p.rotation);
    this.kickGroup.add(gun.group);
    return gun.group;
  }

  private releaseWeapon(): void {
    this.flash.removeFromParent();
    this.model?.group.removeFromParent();
    this.looseHand?.removeFromParent();
    this.sidearmGroup?.removeFromParent();
    this.handMeshes = [];
    this.sleeves = [];
    this.armSwap = 0;
    this.loaders = [];
    disposeMeshes([this.model?.group ?? null, this.looseHand, this.sidearmGroup], this.sharedResources);
    this.sidearmGroup = null;
    this.sidearmId = -1;
    this.model = null;
    this.looseHand = null;
    this.leftHand = null;
    this.rightHand = null;
    this.hammerWrist = null;
    this.magazine = null;
    this.pistols = null;
    this.weaponId = -1;
  }

  dispose(): void {
    this.releaseWeapon();
    this.dropScopeLens();
    this.sleeve.dispose();
    this.flash.material.map?.dispose();
    this.flash.material.dispose();
    this.scene.environment = null;
  }

  /** True when the weapon on show has an aim down sights. */
  private aimedWeapon(): boolean {
    return this.weaponId !== -1 && weaponDef(this.weaponId).ads !== undefined;
  }

  private updateAimShift(): void {
    const ads = this.weaponId === -1 ? undefined : weaponDef(this.weaponId).ads;
    const p = this.placementNow;
    const offset = this.model?.spec.dual?.leftOffset;
    if (ads && this.weaponId !== -1) {
      const [x, y, z] = aimOffset(this.weaponId, p, ads.kind, this.side, this.model?.rig.sightTop);
      const centre = offset && new THREE.Vector3(...offset).multiplyScalar(p.scale / 2).applyEuler(new THREE.Euler(...p.rotation));
      this.aimShift = centre ? [x - this.side * centre.x, y - centre.y, z] : [x, y, z];
    } else {
      this.aimShift = [0, 0, 0];
    }
  }

  private applyPlacement(group: THREE.Group, p: GunPlacement): void {
    this.placementNow = p;
    this.updateAimShift();
    group.scale.setScalar(p.scale);
    group.position.set(...p.position);
    group.rotation.set(...p.rotation);
    this.baseRot.copy(group.rotation);
    this.basePos.copy(group.position);
  }

  /** Where the weapon on show sits in the view. */
  placement(): GunPlacement {
    return this.placementNow;
  }

  /** Moves the weapon on show; the next `setWeapon` puts a weapon back at its own placement. Used by the debug viewer. */
  setPlacement(p: GunPlacement): void {
    if (this.model) this.applyPlacement(this.model.group, p);
  }

  muzzleWorld(out: THREE.Vector3): THREE.Vector3 {
    if (!this.model) return out.set(0, 0, 0);
    const muzzle = this.pistols?.[this.lastPistol].rig.muzzle ?? this.model.rig.muzzle;
    return muzzle.getWorldPosition(out);
  }

  /**
   * `point` (in this viewmodel's own scene) moved `distance` units in front of `world`, along the same line of sight, so an
   * effect drawn in the world lands where the gun is drawn on screen, hip or aimed.
   */
  pointInWorld(point: THREE.Vector3, world: THREE.Camera, distance: number): THREE.Vector3 {
    point.project(this.camera);
    point.set(point.x, point.y, 0.5).unproject(world).sub(world.position).normalize();
    return point.multiplyScalar(distance).add(world.position);
  }

  /** Magazine position in this viewmodel's own scene, or false when the weapon has none. `pistol` is the gun of a pair. */
  magazineWorld(out: THREE.Vector3, pistol: PistolHand = 0): boolean {
    const magazine = (this.model?.pistols?.[pistol].rig ?? this.model?.rig)?.magazine;
    if (!magazine) return false;
    magazine.getWorldPosition(out);
    return true;
  }

  fire(heavy: boolean, expected = this.weaponId, pistol?: PistolHand): void {
    if (expected !== this.weaponId) return;
    this.fireRecovery = SPRINT_FIRE_RECOVERY_SECONDS;
    if (this.model?.family === 'melee') {
      this.swing.start(heavy);
      return;
    }
    if (this.model?.spec.shotMotion === 'bolt') this.boltCycle = 0;
    if (this.model?.family === 'lmg') this.belt.burst = BELT_BURST_S;
    if (this.model?.rig.drum?.ejectOnFire) this.drumView.eject();
    if (this.pistols) {
      this.lastPistol = pistol ?? firingPistol(this.pistolShots++);
      const fired = this.pistols[this.lastPistol];
      fired.shotSeconds = 0;
      fired.rig.muzzle.add(this.flash);
    } else {
      if (this.model?.spec.shotMotion === 'slide') this.pistolShotSeconds = 0;
      if (!this.model || usesKickFeel(this.model.spec)) fireKick(this.kick, this.kickFeel);
    }
    this.flashT = 0.045;
    this.flash.visible = true;
    this.flash.material.rotation = Math.random() * Math.PI;
    const s = this.model?.spec.flashSize ?? 14;
    this.flash.scale.set(s, s, 1);
  }

  /** Casing ejection mirrors with the active pistol and the handedness setting. */
  ejectionSide(): number {
    return this.pistols ? (this.secondPistolFired() ? -this.side : this.side) : 1;
  }

  secondPistolFired(): boolean {
    return this.pistols !== null && this.lastPistol === 1;
  }

  update(p: ViewPose): void {
    const dt = p.dt;
    this.frameDt = dt;
    if (p.rounds) this.rounds = p.rounds;
    this.holder.visible = !p.hidden;
    this.fireRecovery = Math.max(0, this.fireRecovery - dt);
    const aim = this.aimedWeapon() ? smoothBlend(p.aim) : 0;
    const shieldInHand = this.weaponId === WEAPON.SHIELD;
    const shield = shieldInHand ? this.model?.group : this.sidearmId === WEAPON.SHIELD ? this.sidearmGroup : null;
    this.shieldT = shield ? stepBlend(this.shieldT, p.shieldUp === true, dt, ADS_BLEND_SECONDS) : 0;
    const shieldAim = smoothBlend(this.shieldT);
    const sprinting = runPoseHeld({ sprinting: p.sprinting, firing: p.firing, fireRecovery: this.fireRecovery, aim, reloading: p.reloadElapsed >= 0 });
    this.sprintT = p.hidden ? 0 : stepBlend(this.sprintT, sprinting, dt);
    this.slideT = stepBlend(this.slideT, p.sliding, dt);
    this.proneT = stepBlend(this.proneT, p.stance === STANCE.PRONE, dt);
    const sprint = smoothBlend(this.sprintT) * (1 - aim);
    const slide = smoothBlend(this.slideT);
    const prone = smoothBlend(this.proneT);

    // bob
    const moving = p.onGround && p.speed > 30;
    if (moving) this.bobPhase += dt * (p.speed / 30 + 7 * sprint);
    const amp = moving ? Math.min(1, p.speed / 250) : 0;
    const steady = bobKeep(aim);
    const bobX = Math.sin(this.bobPhase) * (0.55 * amp + 0.8 * sprint) * steady;
    const bobY = -Math.abs(Math.cos(this.bobPhase)) * (0.5 * amp + 0.9 * sprint) * steady;
    // sway: lags behind mouse motion
    this.swayX += (-p.lookDX * 0.02 * steady - this.swayX) * Math.min(1, dt * 10);
    this.swayY += (p.lookDY * 0.02 * steady - this.swayY) * Math.min(1, dt * 10);
    this.swayX = THREE.MathUtils.clamp(this.swayX, -2.5, 2.5);
    this.swayY = THREE.MathUtils.clamp(this.swayY, -2.5, 2.5);
    // recoil spring
    stepKick(this.kick, this.kickFeel, dt);
    const useKick = !this.model || usesKickFeel(this.model.spec);
    const kick = useKick ? kickTotal(this.kick) : 0;
    stepBeltFlow(this.belt, dt);
    // reload / deploy dips
    const reload = this.currentReloadPose(p);
    this.pistolShotSeconds += dt;
    const pistolShot = pistolShotPose(this.pistolShotSeconds);
    const pistolRecoil = useKick ? 0 : pistolShot.recoil;
    const framing = this.model?.spec.reloadFraming ?? FULL_RELOAD_FRAMING;
    const framingReload = this.pistols ? RESTING_RELOAD_POSE : reload;
    let dip = framingReload.dip * RELOAD_DIP_UNITS * framing.dip;
    const lanePoses = this.pistols ? this.pairPoses(p, reload) : null;
    const riseTilt = lanePoses ? Math.max(lanePoses[0].tilt, lanePoses[1].tilt) : reload.tilt;
    dip -= riseTilt * (this.model?.spec.reloadRiseUnits ?? 0);
    if (p.deployFrac >= 0) dip = Math.max(dip, (1 - p.deployFrac) * 14);
    const air = stepJumpPose(this.jump, p.onGround, dt);

    const present = this.model?.rig.boltGrip ? reload.boltHand : 0;
    const exchange = this.pistols ? undefined : this.model?.spec.exchangeFraming;
    const toEye = this.aimShift;
    this.stepJam(p.jammed ?? false, dt);
    this.holder.position.set(
      bobX + this.swayX + (p.lean ?? 0) * LEAN_GUN_UNITS * (1 - aim) - this.side * (3 * sprint + present * BOLT_PRESENT.leftUnits + reload.tilt * (exchange?.left ?? 0)) + toEye[0] * aim,
      bobY - dip - 2.8 * sprint - 2 * slide - 2.5 * prone * (1 - aim) - this.swayY + air + present * BOLT_PRESENT.upUnits + reload.tilt * (exchange?.up ?? 0) + toEye[1] * aim - this.jamDroop() * JAM_DROOP_UNITS,
      toEye[2] * aim,
    );
    this.holder.position.multiplyScalar(1 - shieldAim);
    const seat = this.pistols ? 0 : reload.seatKick * SEAT_KICK_UNITS;
    const rap = jamRapPose(p.jamRap ?? -1);
    const tilt = this.jamTilt();
    const rack = this.jamRelease < 0 ? 0 : jamRack(this.jamRelease);
    this.kickGroup.position.set(
      // kickGroup sits under the mirror group, which already flips x for the left hand, so no side factor here.
      -(rap.side + jamCatchShake(this.jamStart) + jamWobbleSide(this.jamClock) * tilt + JAM_INSPECT_SIDE_UNITS * tilt),
      kick * 0.4 + pistolRecoil * PISTOL_KICK.riseUnits - seat * 0.5 + rap.lift + jamCatchLift(this.jamStart) + jamWobbleLift(this.jamClock) * tilt,
      kick * 2.4 + pistolRecoil * PISTOL_KICK.backUnits + seat + jamCatchBack(this.jamStart) + JAM_INSPECT_BACK_UNITS * tilt + JAM_RACK_BACK_UNITS * rack,
    );
    this.kickGroup.rotation.set(
      kick * 0.09 + pistolRecoil * PISTOL_KICK.pitchRad + framingReload.tilt * RELOAD_PITCH - 0.14 * sprint + JAM_TILT_PITCH_RAD * tilt + JAM_RACK_PITCH_RAD * rack + rap.pitch,
      0.38 * sprint - rap.yaw,
      0.3 * sprint - 0.21 * slide - framingReload.tilt * (exchange?.roll ?? RELOAD_ROLL * framing.roll) - rap.roll + JAM_TILT_ROLL_RAD * tilt,
    );

    if (this.model) {
      const g = this.model.group;
      g.rotation.copy(this.baseRot);
      g.rotation.y += reload.tilt * (exchange?.yaw ?? 0);
      g.position.copy(this.basePos);
      if (shield) {
        const rest = shieldInHand ? this.placementNow : placementFor(WEAPON.SHIELD);
        const raised = raisedShieldPose(rest);
        shield.position.set(
          THREE.MathUtils.lerp(rest.position[0], raised.position[0], shieldAim),
          THREE.MathUtils.lerp(rest.position[1], raised.position[1], shieldAim),
          THREE.MathUtils.lerp(rest.position[2], raised.position[2], shieldAim),
        );
        shield.rotation.set(rest.rotation[0] * (1 - shieldAim), rest.rotation[1] * (1 - shieldAim), rest.rotation[2] * (1 - shieldAim));
        if (!shieldInHand) g.position.y -= SHIELD_SIDEARM_DROP_UNITS * shieldAim;
        this.kickGroup.position.multiplyScalar(1 - shieldAim);
        const rotation = this.kickGroup.rotation;
        rotation.set(rotation.x * (1 - shieldAim), rotation.y * (1 - shieldAim), rotation.z * (1 - shieldAim));
      }
      if (this.sidearmGroup && this.weaponId === WEAPON.SHIELD && this.sidearmId !== -1) {
        this.sidearmGroup.position.y = placementFor(this.sidearmId).position[1] - SHIELD_SIDEARM_DROP_UNITS * shieldAim;
      }
      if (this.hammerWrist) this.poseHammerSwing(g, this.hammerWrist, dt);
      if (lanePoses) this.posePistols(p, lanePoses, this.model.spec.magazineDropRoll ?? 0.7);
      else this.applyReloadPose(reload, pistolShot.slide);
      // Both guns of a pair show their own magazine, so each indicator follows the same rounds.
      if (this.model.pistols) for (const gun of this.model.pistols) this.lightAmmo(gun.rig);
      else this.lightAmmo(this.model.rig);
      if (p.reloadElapsed >= 0 && this.stance.framesView) this.keepInFrame(Math.max(reload.tilt, riseTilt), dt);
      else this.handDropNow = 0;
      this.poseSleeves();
    }

    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) this.flash.visible = false;
    }
  }

  /** How far the gun is lowered for a high hand in this reload, in view units. */
  private handDropNow = 0;

  /**
   * Keeps a hand on the gun inside the view and every glove and magazine at least `MIN_EYE_UNITS` from the eye, by moving the
   * whole weapon: up for the first, away along its line of sight for the second. A hand that climbs too high brings the weapon down
   * with it (`handDrop`), as far as the gun hand stays in the view. The first two grow from nothing with the reload's tilt.
   */
  private keepInFrame(tilt: number, dt: number): void {
    const weight = THREE.MathUtils.clamp(tilt / FRAMING_TILT, 0, 1);
    if (!this.model || this.model.family === 'melee') return;
    this.camera.updateMatrixWorld(true);
    let lift = Infinity;
    let drop = 0;
    let nearest = Infinity;
    for (const s of this.sleeves) {
      s.glove.updateWorldMatrix(true, false);
      FRAMED.setFromMatrixPosition(s.glove.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse);
      // Half the glove box's diagonal, so a turned glove's near corner counts too.
      const half = s.glove.getWorldScale(FRAMED_SCALE).length() / 2;
      if (isDrawn(s.glove)) {
        nearest = Math.min(nearest, -FRAMED.z - half);
        drop = Math.max(drop, handDrop(FRAMED.y, -FRAMED.z));
      }
      // The gun hand is the first of each gun; the loading hand may leave the view to fetch.
      if (s.gunHand && isDrawn(s.glove)) lift = Math.min(lift, lowerEdgeY(-FRAMED.z) * GRIP_HAND_IN_VIEW - FRAMED.y);
    }
    for (const magazine of this.magazines()) {
      if (!isDrawn(magazine)) continue;
      FRAMED_BOX.setFromObject(magazine).applyMatrix4(this.camera.matrixWorldInverse);
      // Only what is in the view: a magazine far out to the side or below is not seen, however near.
      if (FRAMED_BOX.max.y > lowerEdgeY(-FRAMED_BOX.min.z)) nearest = Math.min(nearest, -FRAMED_BOX.max.z);
    }
    // A hand that falls away at once would let the gun bounce back up, so the drop wears off at its own pace.
    this.handDropNow = Math.max(drop, this.handDropNow - HAND_DROP_RELEASE_UNITS_PER_S * dt);
    // The drop is zero until a hand climbs, so it needs no easing in; the lift does.
    if (Number.isFinite(lift)) this.holder.position.y += lift > 0 ? lift * weight : Math.max(lift, -this.handDropNow);
    if (nearest < MIN_EYE_UNITS) this.holder.position.z -= (MIN_EYE_UNITS - nearest) * weight;
  }

  private magazines(): THREE.Object3D[] {
    const pairs = this.pistols ? this.pistols.map((pistol) => pistol.magazine) : [this.magazine];
    return pairs.flatMap((pair) => (pair ? [pair.magazine, pair.spare] : []));
  }

  /** Registers a forearm built as `mesh`, so a reload can swing its elbow to the view. `glove` is the hand it hangs from. */
  private trackSleeve(mesh: THREE.Mesh, glove: THREE.Object3D, into: THREE.Object3D, side: 1 | -1, lane: number, gun: WeaponId, anchored = false): void {
    mesh.name = 'sleeve';
    // The hammer's arm is swung whole about a shoulder and never reloads, so it keeps the length it was built with.
    if (gun !== WEAPON.HAMMER) {
      // Longer toward the elbow only: the wrist end stays where it was built.
      const length = FOREARM_UNITS / placementFor(gun).scale;
      mesh.translateZ((length - mesh.scale.z) / 2);
      mesh.scale.z = length;
    }
    mesh.userData.glove = glove;
    this.sleeves.push({
      mesh, glove, into, side, lane, anchored,
      gunHand: !this.sleeves.some((s) => s.lane === lane),
      rest: { position: mesh.position.clone(), quaternion: mesh.quaternion.clone(), depth: mesh.scale.z, width: mesh.scale.x, height: mesh.scale.y },
    });
  }

  /**
   * Swings each forearm's elbow to its stance's anchor (`ArmStance`) as the reload turns the gun (`sleevePose`). The wrist is the glove's own centre,
   * so the glove stays on the grip. With no reload turn every sleeve is back on its rest pose exactly, so nothing moves outside a reload.
   */
  private poseSleeves(): void {
    if (this.sleeves.length === 0) return;
    // The holder's parent is the player's frame: the camera in first person, the mount otherwise.
    const player = this.holder.parent ?? this.camera;
    player.updateWorldMatrix(true, true);
    TO_PLAYER.copy(player.matrixWorld).invert();
    for (const s of this.sleeves) {
      const share = s.anchored ? 1 : this.armShare[Math.max(0, s.lane)];
      if (share > 0) {
        s.glove.getWorldPosition(WRIST_LOCAL);
        s.into.worldToLocal(WRIST_LOCAL);
        PLAYER_WRIST.copy(WRIST_LOCAL).applyMatrix4(s.into.matrixWorld).applyMatrix4(TO_PLAYER);
        this.stance.elbow((s.side === this.side ? 1 : -1) * (1 - 2 * this.armSwap), ELBOW_LOCAL, PLAYER_WRIST);
        ELBOW_LOCAL.applyMatrix4(player.matrixWorld);
        s.into.worldToLocal(ELBOW_LOCAL);
        WRIST_LOCAL.addScaledVector(KNOB.subVectors(ELBOW_LOCAL, WRIST_LOCAL).normalize(), WRIST_INSET_UNITS * share);
      }
      sleevePose(WRIST_LOCAL, ELBOW_LOCAL, share, s.rest, s.mesh);
    }
  }

  /** Lights the gun's ammo indicator for the rounds in hand. */
  private lightAmmo(rig: WeaponPart['rig']): void {
    if (rig.ammo) showAmmoPips(rig.ammo, this.rounds);
  }

  /** Each Corvo's own moment of the reload (`pairCursor`), or the shared pose outside a reload. */
  private pairPoses(p: ViewPose, shared: ReloadPose): readonly [ReloadPose, ReloadPose] {
    const weapon = this.weaponId;
    const timing = weapon === -1 ? null : weaponDef(weapon).reloadTiming;
    if (weapon === -1 || !timing || p.reloadElapsed < 0 || timing.kind !== 'magazine') return [shared, shared];
    const at = (lane: 0 | 1) => reloadPose(pairCursor(timing, p.reloadElapsed, lane), weapon, p.reloadShells, lane);
    return [at(0), at(1)];
  }

  private posePistols(p: ViewPose, poses: readonly [ReloadPose, ReloadPose], dropRoll: number): void {
    if (!this.pistols || this.weaponId === -1) return;
    const reloading = p.reloadElapsed >= 0 && weaponDef(this.weaponId).reloadTiming?.kind === 'magazine';

    for (const [index, pistol] of this.pistols.entries()) {
      const pose = poses[index];
      const other = poses[1 - index].tilt;
      const outward = index === 0 ? 1 : -1;
      this.armShare[index] = armShare(reloadTurn(pose, RELOAD_ROLL));
      pistol.shotSeconds = reloading ? Infinity : pistol.shotSeconds + p.dt;
      const shot = pistolShotPose(pistol.shotSeconds);
      const seat = pose.seatKick * SEAT_KICK_UNITS;
      pistol.group.position.copy(pistol.rest);
      const stow = smoothBlend(Math.min(1, other / STOW_TILT));
      pistol.group.visible = stow < 1;
      pistol.group.position.x += outward * stow * STOW_OUT_UNITS;
      pistol.group.position.y += shot.recoil * PISTOL_KICK.riseUnits - seat * 0.5 - pose.dip * RELOAD_DIP_UNITS / this.placementNow.scale - stow * STOW_DOWN_UNITS;
      pistol.group.position.z += shot.recoil * PISTOL_KICK.backUnits + seat;
      pistol.group.rotation.set(shot.recoil * PISTOL_KICK.pitchRad + pose.tilt * RELOAD_PITCH, 0, -outward * pose.tilt * RELOAD_ROLL);
      this.moveGun(pistol.group, pose, -outward);
      poseMagazines(pistol.magazine, pose, dropRoll);
      const locked = !reloading && p.rounds?.mag === 0;
      pistol.rig.bolt?.position.copy(pistol.rig.boltPull).multiplyScalar(locked ? 1 : Math.max(pose.boltPull, shot.slide));
      this.poseLoader(pistol, pose);
    }
  }

  /**
   * The other hand of a Corvo's exchange: it comes from below with the fresh magazine held by its base, seats it, goes to the slide
   * and leaves (`supportHandAt`, with the gun's rig resting that hand out of view). Each gun keeps its own grip hand.
   */
  private poseLoader(pistol: ReturnType<typeof pistolAnimation>, pose: ReloadPose): void {
    const { loader } = pistol;
    if (!loader) return;
    // This hand is the one that was holding the other pistol, so it waits until that one is out of the view.
    const hand = pose.hand * THREE.MathUtils.clamp((pose.tilt - STOW_TILT) / LOADER_IN_TILT, 0, 1);
    loader.visible = this.handsVisible && hand > 0;
    if (!loader.visible) return;
    supportHandAt(pistol.loaderRig, { ...pose, hand }, pistol.magazine, this.shellPickup, LOADER_AT);
    loader.position.copy(LOADER_AT).sub(LOADER_REST);
  }

  /**
   * Adds the track's whole-gun offsets to a gun's group. Model units, so they scale with the placement as the magazines do; the roll
   * takes the sign of the gun's own tilt roll, so a track reads the same on both Corvos.
   */
  private moveGun(group: THREE.Object3D, pose: ReloadPose, rollSign = 1): void {
    const k = this.placementNow.scale;
    group.position.x -= pose.gunSide * k;
    group.position.y += pose.gunUp * k;
    group.position.z += pose.gunToward * k;
    group.rotation.x += pose.gunPitch;
    group.rotation.y += pose.gunYaw;
    group.rotation.z += rollSign * pose.gunRoll;
  }

  private poseHammerSwing(g: THREE.Group, wrist: THREE.Group, dt: number): void {
    const pose = this.swing.step(dt);
    this.shoulder.copy(HAMMER_SHOULDER).multiplyScalar(g.scale.x).applyEuler(this.baseRot).add(this.basePos);
    this.armTurn.setFromEuler(this.armEuler.set(...pose.arm));
    g.position.sub(this.shoulder).applyQuaternion(this.armTurn).add(this.shoulder);
    g.quaternion.premultiply(this.armTurn);
    wrist.rotation.set(...pose.wrist);
  }

  private currentReloadPose(p: ViewPose): ReloadPose {
    const weapon = this.weaponId;
    const timing = weapon === -1 ? null : weaponDef(weapon).reloadTiming;
    if (weapon !== -1 && timing && p.reloadElapsed >= 0) {
      this.boltCycle = -1;
      this.pistolShotSeconds = Infinity;
      return reloadPose(reloadCursor(timing, p.reloadElapsed, p.reloadShells), weapon, p.reloadShells);
    }
    return this.boltCyclePose(p.dt);
  }

  /** Work the bolt on screen during the weapon’s firing cooldown. */
  private boltCyclePose(dt: number): ReloadPose {
    if (this.boltCycle < 0 || this.weaponId === -1) return RESTING_RELOAD_POSE;
    this.boltCycle += dt;
    const pose = boltCyclePose(this.boltCycle / (weaponDef(this.weaponId).fireTicks * TICK_MS / 1000));
    if (!pose) this.boltCycle = -1;
    return pose ?? RESTING_RELOAD_POSE;
  }

  /** The spent cartridge leaves the port, rises a little, and falls away on a spin, so it crosses the view beside the receiver. */
  private poseCasing(casing: THREE.Object3D, flight: number): void {
    casing.visible = flight >= 0;
    if (flight < 0) return;
    const c = CASING_THROW;
    casing.position.set(
      this.casingRest.x + c.rightUnits * flight,
      this.casingRest.y + c.riseUnits * flight - c.fallUnits * flight * flight,
      this.casingRest.z + c.backUnits * flight,
    );
    casing.rotation.set(c.spinRad * flight, 0.4 * flight, c.spinRad * 0.5 * flight);
  }

  /** Sets every moving part of the weapon each frame, so nothing stays displaced once the reload ends. */
  private applyReloadPose(pose: ReloadPose, shotSlide: number): void {
    const rig = this.model?.rig;
    if (!rig || !this.model) return;
    this.armShare[0] = armShare(reloadTurn(pose, RELOAD_ROLL));
    this.armSwap = rig.drum?.loader ? pose.supportFeed : 0;
    this.moveGun(this.model.group, pose);
    poseMagazines(this.magazine, pose, this.model?.spec.magazineDropRoll ?? 0.7);
    poseClip(rig, pose);
    if (rig.bolt) {
      rig.bolt.position.copy(rig.boltPull).multiplyScalar(Math.max(pose.boltPull, shotSlide));
      rig.bolt.position.y += rig.boltLift * pose.boltLift;
      if (rig.boltGrip) {
        this.rightHand?.position.copy(rig.boltGrip).sub(GRIP_HAND).add(rig.bolt.position).multiplyScalar(pose.boltHand);
      }
    }
    poseFeed(rig, pose, this.belt.feed, MAG_FALL_UNITS);
    if (rig.drum) this.drumView.update(rig.drum, pose, this.rounds, this.frameDt);
    if (rig.casing) this.poseCasing(rig.casing, pose.casing);
    if (rig.shell) {
      rig.shell.visible = pose.shellVisible;
      rig.shell.position.copy(this.shellRest).addScaledVector(this.shellPickup, pose.shellLift);
      if (rig.shellPair) poseShellPair(rig, pose);
    }
    if (this.leftHand) {
      supportHandAt(rig, pose, this.magazine, this.shellPickup, this.supportTarget);
      this.holdSpeedloader(rig, pose);
      this.leftHand.position.copy(this.supportTarget).sub(this.handRest);
    }
  }

  /** Takes the supporting hand onto the speedloader's knob while it carries one to the open cylinder. */
  private holdSpeedloader(rig: ReloadRig, pose: ReloadPose): void {
    const knob = rig.drum?.loader?.knob;
    const parent = this.leftHand?.parent;
    if (!knob || !parent || pose.supportFeed <= 0) return;
    knob.updateWorldMatrix(true, false);
    parent.worldToLocal(knob.getWorldPosition(KNOB));
    this.supportTarget.lerp(KNOB.add(LOADER_HOLD), pose.supportFeed);
  }

  render(renderer: THREE.WebGLRenderer): void {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
  }

  /** Soft studio reflections so metal parts don't render black. */
  setEnvironment(env: THREE.Texture): void {
    this.scene.environment = env;
    this.scene.environmentIntensity = VIEWMODEL_ENV_INTENSITY;
  }
}
