import { AVATAR_HEAD_WIDTH, AVATAR_HEAD_Y, AVATAR_HIP_Y, AVATAR_LEG_OFFSET, AVATAR_PACK_DEPTH, AVATAR_PACK_Z, AVATAR_TORSO_DEPTH, AVATAR_TORSO_WIDTH } from './avatar-proportions.ts';
import { coughOffsetsTicks, INFECTION_COUGH_TICKS, NO_OUTFIT, type OutfitId, STANCE, STANCES, type Stance, TICK_MS, WEAPON, type WeaponId } from '@calindra-strike/shared';
import * as THREE from 'three';
import { smoothBlend, stepBlend } from './movement-pose.ts';
import { ADS_BLEND_SECONDS } from './ads-view.ts';
import { SwingPlayer } from './hammer-swing.ts';
import { disposeMeshes } from './dispose-meshes.ts';
import { firingPistol, type PistolHand } from './dual-pistols.ts';
import { buildWeapon, SHARED_WEAPON_RESOURCES, type WeaponModel, type WeaponSkin } from './weapons3d.ts';
import { festiveGeometry, festiveKitFor } from './festive-kits.ts';
import { outfitKitFor, outfitParts } from './outfit-kits.ts';
import { type CamoId, clothBox, clothMaterialParams, markTexture, UNIFORMS, uniformFor, uniformGear, type UniformId } from './uniforms.ts';
import { vestGeometry } from './vest.ts';
import { zombieName } from '../zombie.ts';
import { avatarHand } from '../shield-view.ts';

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const markGeo = new THREE.PlaneGeometry(1, 1);

function outfitMesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

function part(parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeo, m);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** A part cut from cloth: the box keeps its real size, so the pattern is not stretched. */
function clothPart(parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = outfitMesh(clothBox(w, h, d), m);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** A name tag. A teammate's is a team-coloured pill with dark text and a chevron under it; an enemy's a dark box with a colour dot. */
function nameTexture(name: string, color: string, ally: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 112;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.font = '700 46px "Inter Variable", Inter, sans-serif';
  const w = Math.min(500, g.measureText(name).width + 70);
  const x0 = (512 - w) / 2;
  if (ally) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x0, 18, w, 76, 38);
    g.fill();
    g.beginPath();
    g.moveTo(256 - 14, 96);
    g.lineTo(256 + 14, 96);
    g.lineTo(256, 110);
    g.closePath();
    g.fill();
    g.fillStyle = '#131312';
    g.textBaseline = 'middle';
    g.fillText(name, x0 + 36, 58, w - 72);
  } else {
    g.fillStyle = 'rgba(19,19,18,0.78)';
    g.beginPath();
    g.roundRect(x0, 18, w, 76, 24);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x0 + 18, 46, 20, 20, 6);
    g.fill();
    g.fillStyle = '#f0f0f0';
    g.textBaseline = 'middle';
    g.fillText(name, x0 + 50, 58, w - 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function canopyTexture(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#f0f0f0' : color;
    g.fillRect(i * 32, 0, 32, 32);
  }
  g.fillStyle = '#a5fa00';
  g.fillRect(0, 26, 256, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Colours of the trim, trousers and boots, whether the figure carries a weapon, and whether it wears a Christmas kit. */
export interface AvatarLook {
  armed: boolean;
  /** A hat, beard, antlers or scarf picked from the name (`festiveKitFor`), drawn as one mesh. Absent counts as false. */
  festive?: boolean;
  /** The outfit the player chose, by its index in `OUTFITS`. Absent is the plain soldier. */
  outfit?: OutfitId;
  /** The colour of the head box and the cap when an outfit is worn (the costume is the head). Absent paints the head box in the player colour, as in a team mode. */
  helmet?: string;
  /** The colour of the outfit's shirt. Absent paints it the player colour (team modes, or no shirt). */
  shirt?: string;
  trim: string;
  pants: string;
  boots: string;
  /** A figure that sits down (the colleagues): its legs bend at the knee, with a thigh and a shin each. Absent counts as false, so a soldier keeps one-piece legs. */
  sits?: boolean;
  /** Unarmed arms point forward instead of hanging. Absent counts as false. */
  reaches?: boolean;
  /** Cloth and gear worn instead of the player colour (`UNIFORMS`): the zombie mode's teams and the base's staff. */
  uniform?: UniformId;
  /** The camouflage of a task-force soldier (`CAMOS`). Absent is the woodland of the base; other uniforms ignore it. */
  camo?: CamoId;
  /** A figure in a team mode: its trousers are a darker shade of the team colour, its lime strips take the team colour, and it draws no kit feet (the plain boots stay). Absent in free-for-all and for colleagues. */
  team?: boolean;
}
const SOLDIER_LOOK: AvatarLook = { armed: true, trim: '#232322', pants: '#30302e', boots: '#151515' };
/** Hora de almoçar colleagues: the same figure, white from head to toe and unarmed. */
export const COLLEAGUE_LOOK: AvatarLook = { armed: false, trim: '#dcdcd6', pants: '#ecece8', boots: '#d2d2cc', sits: true };
/** A figure in uniform. Zombies carry nothing and reach out with both arms. */
export function uniformLook(id: UniformId, camo?: CamoId): AvatarLook {
  const { trim, boots } = UNIFORMS[id];
  return { armed: id === 'task-force', trim, pants: trim, boots, uniform: id, camo, reaches: id === 'zombie' };
}
/** The soldier at Christmas: the same figure with a kit on, for maps flagged `festive`. */
export const FESTIVE_SOLDIER_LOOK: AvatarLook = { ...SOLDIER_LOOK, festive: true };
/** The colleague at Christmas, dressed the same way. */
export const FESTIVE_COLLEAGUE_LOOK: AvatarLook = { ...COLLEAGUE_LOOK, festive: true };

/** The trousers of a team-mode figure, as a share of the team colour (a tuning value). */
export const TEAM_TROUSER_SHADE = 0.45;

/** How a player looks: on a `festive` map the Christmas kit picked from the name wins over the chosen outfit. In a team mode the outfit keeps only its ornaments: the body and the team colour stay the soldier's. */
export function playerLook(outfit: OutfitId, festive: boolean, teams = false): AvatarLook {
  const team: Pick<AvatarLook, 'team'> = teams ? { team: true } : {};
  if (festive) return { ...FESTIVE_SOLDIER_LOOK, ...team };
  const kit = outfitKitFor(outfit);
  if (!kit) return teams ? { ...SOLDIER_LOOK, ...team } : SOLDIER_LOOK;
  if (teams) return { ...SOLDIER_LOOK, outfit, ...team };
  return { ...SOLDIER_LOOK, outfit, helmet: kit.helmet, shirt: kit.shirt?.color, trim: kit.trim, pants: kit.pants, boots: kit.boots };
}
/** Shoulder pivot of each arm, under the shoulder pad (the pad is centred on x = ±14, the torso edge is ±12). Model units, tuning. */
const SHOULDER_X = 13;
/** How far each arm turns in so the hand reaches the gun: the right hand is 6 units in from its shoulder over 14 forward, the left fist 13 over 19. */
const RIGHT_ARM_TOE_IN_RAD = Math.atan2(6, 14);
const LEFT_ARM_TOE_IN_RAD = Math.atan2(13, 19);
/** Where a remote shield sits across the body: on the left arm, the fist is at the centre of the chest. Model units, tuning. */
const SHIELD_HOLD_X_UNITS = -5;
/** Unarmed arms hang by the sides instead of pointing a gun forward (radians around the shoulders). */
const HANGING_ARMS_RAD = -1.35;
/** Length of a zombie's outstretched arm, and how much each arm sways up and down as it walks (model units and radians, tuning). */
const REACH_ARM_UNITS = 20;
const REACH_SWAY_RAD = 0.14;

export interface AvatarPose {
  speed: number;
  stance: Stance;
  sprinting: boolean;
  sliding: boolean;
  lean: number;
  dropping: boolean;
  onGround: boolean;
  pitch: number;
  protect: boolean;
  reloading: boolean;
  /** Holding the aim down sights: the gun comes up toward the eye. Absent counts as false. */
  aiming?: boolean;
  shieldUp?: boolean;
  /** Sitting on a seat (a food court chair or bench): hips on the seat, thighs forward, shins down, over `SEAT_BLEND_SECONDS`. Absent counts as false. */
  seated?: boolean;
  /** Zombie process: seconds since this player's cough began. The body hunches and jerks on the server's own cough timeline. Absent: not coughing. */
  coughFor?: number;
  /** Zombie process: down with the infection, limp on the floor until it rises as a zombie. Absent counts as false. */
  fallen?: boolean;
  /** Zombie process: seconds since this player got up as a zombie. Absent: they did not. */
  risingFor?: number;
}

/** The cough bends the whole body forward: a lean that grows until the fall, and a throw at each cough that lasts the jolt (radians, seconds, from the preview). */
const COUGH_LEAN_RAD = 0.12;
const COUGH_THROW_RAD = 0.28;
const COUGH_JOLT_SECONDS = 0.25;
const COUGH_SECONDS = (INFECTION_COUGH_TICKS * TICK_MS) / 1000;
/** A cough this hard shuts the eyes. */
const COUGH_BLINK_JOLT = 0.4;
/** The same timeline the server and the cough sounds run on, in seconds from the start of the cough. */
const COUGH_TIMES_SECONDS: readonly number[] = coughOffsetsTicks().map((ticks) => (ticks * TICK_MS) / 1000);

/** How hard the body is jerking, 1 at a cough and 0 once it has settled. */
export function coughJolt(seconds: number): number {
  let last = -Infinity;
  for (const at of COUGH_TIMES_SECONDS) if (at <= seconds) last = at;
  const since = seconds - last;
  return since >= COUGH_JOLT_SECONDS ? 0 : 1 - since / COUGH_JOLT_SECONDS;
}

/** The hip of a figure lying flat (model units). */
const LYING_HIP_UNITS = 12;
/** The fall and the rise, from the preview: the whole body tips over its heels onto its back, and tips up again as a zombie (seconds). */
const FALL_SECONDS = 1.6;
const RISE_SECONDS = 1.8;
/** What a body on its back is lifted by, so its pack rests on the floor (model units, measured on the figure). */
const LYING_LIFT_UNITS = 13;

/** How far over the body is: 0 on its feet, 1 on its back. The fall gathers speed, the rise is even. */
export function tippedOver(fallen: number, risingFor: number | undefined): number {
  const rising = risingFor === undefined ? 0 : Math.max(0, 1 - risingFor / RISE_SECONDS);
  return Math.max(fallen * fallen, rising);
}

/** Hip height of a figure sitting on a food court seat: the chair is 18 units high and the pelvis sits on it (model units, tuning). */
const SEAT_HIP_UNITS = 19;
/** How long a figure takes to sit down or stand up (seconds). */
const SEAT_BLEND_SECONDS = 0.5;
/** Length of a sitting figure's thigh and of its shin, from hip to knee and from knee to ankle (model units). */
const LEG_SEGMENT_UNITS = 14;
/** A thigh pointing forward, straight out from the hip. */
const SEATED_THIGH_RAD = Math.PI / 2;

/** At a full lean the torso only tilts a little while the arms and the gun reach out, so cover hides the body before the weapon. */
const LEAN_BODY_TILT_RAD = 0.1;
const LEAN_ARMS_UNITS = 12;
/** Moves the support fist clear of the lead pistol in a two-gun stance. */
const DUAL_SUPPORT_ARM_OFFSET_UNITS = -5;
/** Forward travel of the shield arm when raised, in avatar model units. */
const RAISED_SHIELD_REACH_UNITS = 5;
/** Radians the held weapon lifts toward the eye at full aim. */
const AIM_LIFT_RAD = 0.32;

const CORPSE_RIG_NAMES = {
  upper: 'avatar-upper',
  head: 'avatar-head',
  legL: 'avatar-leg-l',
  legR: 'avatar-leg-r',
  rightArm: 'avatar-arm-r',
  supportArm: 'avatar-arm-support',
  mount: 'avatar-arm-mount',
} as const;

type CorpseRig = Record<keyof typeof CORPSE_RIG_NAMES, THREE.Object3D>;

/** A detached death copy, and the release of the weapon geometry it still shares with its avatar. */
export interface AvatarCorpse {
  obj: THREE.Object3D;
  rig: CorpseRig;
  yaw: number;
  supportShoulderX: number;
  releaseWeapon(): void;
}

/** Stylized soldier sized to the hitboxes: legs 0-32, torso 32-58, head 58-72. */
export class Avatar {
  readonly root = new THREE.Group();
  /** The figure without its name tag and canopy: the infection tips it over the heels. */
  private readonly body = new THREE.Group();
  get backMount(): THREE.Object3D { return this.upper; }

  private readonly upper = new THREE.Group();
  private readonly legL = new THREE.Group();
  private readonly legR = new THREE.Group();
  private readonly head = new THREE.Group();
  /** The visor is the face: a fallen figure has its eyes shut, so the visor gives way to two closed-eye slits. */
  private readonly visor: THREE.Mesh;
  private readonly closedEyes = new THREE.Group();
  private readonly mount = new THREE.Group();
  private readonly supportArm = new THREE.Group();
  private readonly supportFist: THREE.Mesh;
  /** The right arm, pivoting at the shoulder, and the fist at its end that holds the weapon. */
  private readonly rightArm = new THREE.Group();
  private readonly wrist = new THREE.Group();
  private readonly swing = new SwingPlayer();
  private readonly canopy = new THREE.Group();
  private readonly tag: THREE.Sprite;
  private weapon: WeaponModel | null = null;
  /** Built the first time this figure wears armour; hidden when it runs out. */
  private vest: THREE.Mesh | null = null;
  /** Gives the outfit's torso meshes the shape they take over or without a vest. */
  private dressTorso: (vested: boolean) => void = () => {};
  private terminalCursor?: THREE.Mesh;
  private cursorSeconds = 0;
  private shieldT = 0;
  /** The shield on the left arm while another gun is in hand (a carrier whose weapon in hand is not the shield). */
  private shieldProp: WeaponModel | null = null;
  private readonly corpseWeaponRefs = new Map<WeaponModel, number>();
  private weaponId: WeaponId | -1 = -1;
  private weaponSkin: WeaponSkin = 'standard';
  private phase = 0;
  private recoil = 0;
  private coughT = 0;
  private fallT = 0;
  private pistolShots = 0;
  private lastPistol: PistolHand = 0;
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private crouchT = 0;
  private sprintT = 0;
  private slideT = 0;
  private proneT = 0;
  private aimT = 0;
  private seatT = 0;
  /** The knee of each leg of a sitting figure, left then right; none on a figure that cannot sit. */
  private readonly knees: THREE.Group[] = [];
  /** Whether this figure is on the viewer's team, which decides the shape of its tag (see `setAlly`). */
  private ally = false;
  private zombie = false;

  readonly name: string;
  readonly color: string;
  private readonly look: AvatarLook;

  constructor(name: string, color: string, look: AvatarLook = SOLDIER_LOOK) {
    this.name = name;
    this.color = color;
    this.look = look;
    const kit = look.outfit === undefined ? null : outfitKitFor(look.outfit);
    const parts = kit ? outfitParts(kit, look.shirt !== undefined) : null;
    const feet = look.team ? null : parts?.feet ?? null;
    const uniform = look.uniform === undefined ? null : uniformFor(look.uniform, look.camo);
    const cutPart = uniform ? clothPart : part;
    const body = this.mat(uniform ? clothMaterialParams(uniform.cloth) : { color, roughness: 0.6 });
    const headBody = uniform ? this.mat({ color: uniform.skin, roughness: 0.75 }) : look.helmet === undefined ? body : this.mat({ color: look.helmet, roughness: 0.6 });
    const dark = this.mat({ color: look.trim, roughness: 0.8 });
    const pants = this.mat(uniform ? clothMaterialParams(uniform.trousers) : { color: look.team ? new THREE.Color(color).multiplyScalar(TEAM_TROUSER_SHADE) : look.pants, roughness: 0.9 });
    const hands = uniform ? this.mat({ color: uniform.gloves, roughness: 0.9 }) : dark;
    const strip = look.team ? color : '#a5fa00';
    const lime = this.mat({ color: strip, emissive: strip, emissiveIntensity: 0.9 });
    const visor = this.mat({ color: uniform?.lens ?? '#0b0c0b', roughness: 0.1, metalness: 0.8, emissive: uniform?.glow ?? '#1d2f05', emissiveIntensity: 1 });
    const boots = this.mat({ color: look.boots, roughness: 0.9 });

    this.upper.name = CORPSE_RIG_NAMES.upper;
    this.head.name = CORPSE_RIG_NAMES.head;
    this.legL.name = CORPSE_RIG_NAMES.legL;
    this.legR.name = CORPSE_RIG_NAMES.legR;
    this.rightArm.name = CORPSE_RIG_NAMES.rightArm;
    this.supportArm.name = CORPSE_RIG_NAMES.supportArm;
    this.mount.name = CORPSE_RIG_NAMES.mount;

    // legs pivot at the hip
    for (const [leg, x] of [
      [this.legL, -AVATAR_LEG_OFFSET],
      [this.legR, AVATAR_LEG_OFFSET],
    ] as const) {
      leg.position.set(x, AVATAR_HIP_Y, 0);
      if (look.sits) {
        // The thigh is the leg down to the knee; the shin and the boots hang from it, so the leg can bend to sit.
        part(leg, 9, LEG_SEGMENT_UNITS, 10, pants, 0, -LEG_SEGMENT_UNITS / 2, 0);
        const knee = new THREE.Group();
        knee.position.set(0, -LEG_SEGMENT_UNITS, 0);
        part(knee, 9, LEG_SEGMENT_UNITS, 10, pants, 0, -LEG_SEGMENT_UNITS / 2, 0);
        part(knee, 10, 5, 13, boots, 0, -LEG_SEGMENT_UNITS - 1.5, -1.5);
        leg.add(knee);
        this.knees.push(knee);
      } else {
        cutPart(leg, 9, 28, 10, pants, 0, -14, 0);
        if (!feet) part(leg, 10, 5, 12.8, boots, 0, -29.5, -1.6);
      }
      if (!uniform) part(leg, 9.4, 4, 2, dark, 0, -12, -5.2);
      this.body.add(leg);
    }

    this.upper.position.y = AVATAR_HIP_Y;
    // The belt ends where the torso starts (y 3.5), so their faces do not share a plane over the waist.
    part(this.upper, 24, 6, 14, dark, 0, 0.5, 0);
    if (parts) this.upper.add(outfitMesh(parts.playerTorso, body));
    else cutPart(this.upper, AVATAR_TORSO_WIDTH, 21, AVATAR_TORSO_DEPTH, body, 0, 14, 0);
    // The uniform's gear takes the place of the plain chest plate and pack.
    if (!uniform) {
      part(this.upper, 19, 14, 2.4, dark, 0, 14, -8);
      part(this.upper, 19.2, 1.8, 2.4, lime, 0, 19, -8.2);
      part(this.upper, 17, 18, AVATAR_PACK_DEPTH, dark, 0, 14, AVATAR_PACK_Z);
    }
    cutPart(this.upper, 7, 7, 8, body, -14, 22, 0);
    cutPart(this.upper, 7, 7, 8, body, 14, 22, 0);
    this.body.name = 'avatar-body';
    this.body.add(this.upper);
    this.root.add(this.body);

    this.head.position.set(0, AVATAR_HEAD_Y - AVATAR_HIP_Y, 0);
    part(this.head, 7, 4, 7, dark, 0, 1, 0);
    if (parts) {
      this.head.add(outfitMesh(parts.helmet, headBody));
    } else {
      part(this.head, AVATAR_HEAD_WIDTH, 12, AVATAR_HEAD_WIDTH, headBody, 0, 8.5, 0);
      if (!uniform) part(this.head, 15, 3, 15, dark, 0, 13.5, 0);
    }
    this.visor = part(this.head, 12, 5, 2, visor, 0, 8, -7.4);
    this.closedEyes.name = 'avatar-eyes-closed';
    this.closedEyes.visible = false;
    const lid = this.mat({ color: '#1b1210', roughness: 0.8 });
    part(this.closedEyes, 3.6, 0.9, 0.8, lid, -3, 8, -8.6);
    part(this.closedEyes, 3.6, 0.9, 0.8, lid, 3, 8, -8.6);
    this.head.add(this.closedEyes);
    if (uniform && look.uniform) this.wear(look.uniform, look.camo);
    else part(this.head, 12.2, 0.8, 2.0, lime, 0, 5.4, -7.5);
    if (look.festive) {
      const kit = new THREE.Mesh(festiveGeometry(festiveKitFor(name)), this.mat({ vertexColors: true, roughness: 0.85 }));
      kit.castShadow = true;
      this.head.add(kit);
    }
    this.upper.add(this.head);
    if (parts) {
      const kitMaterial = this.mat({ vertexColors: true, roughness: 0.85 });
      this.head.add(outfitMesh(parts.head, kitMaterial));
      if (kit?.key === 'open-terminal') {
        this.terminalCursor = part(this.head, 2, 3, 0.5, this.mat({ color: 0x88ffac }), 4.5, 8, -8.7);
        this.terminalCursor.name = 'terminal-cursor';
      }
      const torso = parts.torso && outfitMesh(parts.torso, kitMaterial);
      const shirt = parts.shirt && outfitMesh(parts.shirt, this.mat({ color: look.shirt ?? color, roughness: 0.85 }));
      for (const mesh of [torso, shirt]) if (mesh) this.upper.add(mesh);
      if (kit) {
        const playerTorso = this.upper.children.find((child): child is THREE.Mesh => child instanceof THREE.Mesh && child.geometry === parts.playerTorso);
        this.dressTorso = (vested) => {
          const next = outfitParts(kit, look.shirt !== undefined, vested);
          if (playerTorso) playerTorso.geometry = next.playerTorso;
          for (const [mesh, geometry] of [[torso, next.torso], [shirt, next.shirt]] as const) {
            if (!mesh) continue;
            mesh.visible = geometry !== null;
            if (geometry) mesh.geometry = geometry;
          }
        };
      }
      if (feet) {
        const feetMaterial = this.mat({ vertexColors: true, roughness: 0.85 });
        for (const leg of [this.legL, this.legR]) leg.add(outfitMesh(feet, feetMaterial));
      }
    }

    // weapon + arms rotate with pitch around the shoulders
    this.mount.position.set(0, 22, 0);
    // Both arms start under the shoulder pads (x = ±SHOULDER_X) and angle in to the hands on the gun, instead of sprouting from the chest.
    this.rightArm.position.set(SHOULDER_X, 0, 0);
    const armR = cutPart(this.rightArm, 6, 6, 15, body, -3, -3, -7);
    armR.rotation.y = RIGHT_ARM_TOE_IN_RAD;
    this.wrist.position.set(-6, -5, -14);
    part(this.wrist, 5, 5, 5, hands, 0, 0, 0);
    this.rightArm.add(this.wrist);
    this.mount.add(this.rightArm);
    this.mount.add(this.supportArm);
    const armL = cutPart(this.supportArm, 6, 6, 23, body, -SHOULDER_X / 2, -3, -9.5);
    armL.rotation.y = -LEFT_ARM_TOE_IN_RAD;
    this.supportFist = part(this.supportArm, 5, 5, 5, hands, 0, -3, -19);
    this.upper.add(this.mount);

    // skydive canopy
    const cm = new THREE.MeshStandardMaterial({ map: canopyTexture(color), side: THREE.DoubleSide, roughness: 0.8 });
    this.materials.push(cm);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(62, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2.8), cm);
    shell.scale.set(1, 0.42, 0.75);
    shell.position.y = 120;
    this.canopy.add(shell);
    const lines = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-14, 62, 0),
      new THREE.Vector3(-52, 112, -20),
      new THREE.Vector3(14, 62, 0),
      new THREE.Vector3(52, 112, -20),
      new THREE.Vector3(-14, 62, 0),
      new THREE.Vector3(-52, 112, 20),
      new THREE.Vector3(14, 62, 0),
      new THREE.Vector3(52, 112, 20),
    ]);
    this.canopy.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: '#e8e8e8' })));
    this.canopy.visible = false;
    this.root.add(this.canopy);

    const tm = new THREE.SpriteMaterial({ map: nameTexture(name, color, false), depthWrite: false, sizeAttenuation: false, transparent: true });
    this.tag = new THREE.Sprite(tm);
    this.tag.scale.set(0.16, 0.035, 1);
    this.tag.position.y = 90;
    this.tag.renderOrder = 10;
    this.root.add(this.tag);

    if (look.armed) this.setWeapon(WEAPON.RIFLE);
    else if (!look.reaches) this.supportArm.visible = false;
    if (look.reaches) this.reachOut(armR, armL);
  }

  /** Dresses the joints in the uniform's gear and lays the Eitri mark on the chest and the back. */
  private wear(id: UniformId, camo: CamoId | undefined): void {
    const uniform = uniformFor(id, camo);
    const parts = uniformGear(id, camo);
    const material = this.mat({ vertexColors: true, roughness: 0.88 });
    this.head.add(outfitMesh(parts.head, material));
    this.upper.add(outfitMesh(parts.torso, material));
    if (parts.leftLeg) this.legL.add(outfitMesh(parts.leftLeg, material));
    if (parts.rightLeg) this.legR.add(outfitMesh(parts.rightLeg, material));
    const paint = new THREE.MeshStandardMaterial({
      map: markTexture(), color: uniform.mark, emissive: uniform.mark, emissiveIntensity: 0.18, roughness: 0.8,
      alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    this.materials.push(paint);
    for (const spot of uniform.marks) {
      const mark = new THREE.Mesh(markGeo, paint);
      mark.name = 'eitri-mark';
      mark.scale.set(spot.size, spot.size, 1);
      mark.position.set(spot.x, spot.y, spot.z);
      if (!spot.back) mark.rotation.y = Math.PI;
      this.upper.add(mark);
    }
  }

  /** Both arms straight ahead of the shoulders, the same length, with the fists at their ends. */
  private reachOut(armR: THREE.Mesh, armL: THREE.Mesh): void {
    for (const [arm, side, length] of [[armR, 1, 15], [armL, -1, 23]] as const) {
      arm.scale.z = REACH_ARM_UNITS / length;
      arm.rotation.y = 0;
      arm.position.set(side > 0 ? 0 : -SHOULDER_X, -3, -REACH_ARM_UNITS / 2);
    }
    this.wrist.position.set(0, -3, -REACH_ARM_UNITS - 1);
    this.supportFist.position.set(-SHOULDER_X, -3, -REACH_ARM_UNITS - 1);
  }

  private mat(p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial(p);
    this.materials.push(m);
    return m;
  }

  /** `shield` says the player carries the shield in the primary slot: it stays on the left arm while another one-handed gun is in hand. */
  setWeapon(id: WeaponId, skin: WeaponSkin = 'standard', shield = false): void {
    const shieldUp = shield && id !== WEAPON.SHIELD;
    if (id === this.weaponId && skin === this.weaponSkin && shieldUp === (this.shieldProp !== null)) return;
    if (id !== this.weaponId) {
      this.pistolShots = 0;
      this.lastPistol = 0;
    }
    this.releaseWeapon();
    this.swing.stop();
    this.weapon = buildWeapon(id, 0, skin);
    this.weaponId = id;
    this.weaponSkin = skin;
    const { group: g, family } = this.weapon;
    const melee = family === 'melee';
    if (avatarHand(id) === 'left') {
      this.holdOnLeftArm(g);
      return;
    }
    // Two guns need both hands, so they leave none for the shield.
    if (shieldUp && !this.weapon.pistols) {
      this.shieldProp = buildWeapon(WEAPON.SHIELD, 0, skin);
      this.holdOnLeftArm(this.shieldProp.group);
    } else {
      this.supportArm.rotation.x = melee ? -0.9 : 0;
      this.supportArm.position.x = melee ? -4 : this.weapon.pistols ? DUAL_SUPPORT_ARM_OFFSET_UNITS : 0;
    }
    if (melee) {
      g.rotation.set(0.15, -0.2, 0.2);
    } else {
      g.position.set(-2, 3, 0);
    }
    const left = this.weapon.pistols?.[1];
    if (left) {
      left.group.position.copy(this.supportFist.position);
      left.group.position.y = g.position.y;
      this.supportArm.add(left.group);
    }
    this.wrist.add(g);
  }

  /** The shield is held by the left hand, its grip at the fist, standing upright in front of the body. */
  private holdOnLeftArm(g: THREE.Group): void {
    this.supportArm.visible = true;
    this.supportArm.rotation.x = 0;
    this.supportArm.position.x = 0;
    g.position.copy(this.supportFist.position);
    g.position.x = SHIELD_HOLD_X_UNITS;
    this.supportArm.add(g);
  }

  /** Puts the vest on or takes it off: a player wears one while it has armour left. */
  setVest(worn: boolean): void {
    // A uniform already carries its plates, so the vest would only cut through them.
    if (this.look.uniform !== undefined) return;
    if (worn === (this.vest?.visible ?? false)) return;
    if (!this.vest) {
      this.vest = outfitMesh(vestGeometry(), this.mat({ vertexColors: true, roughness: 0.85 }));
      this.vest.name = 'vest';
      this.upper.add(this.vest);
    }
    this.vest.visible = worn;
    this.dressTorso(worn);
  }

  get equippedWeapon(): WeaponId | -1 {
    return this.weaponId;
  }

  muzzleWorld(out: THREE.Vector3): THREE.Vector3 {
    if (!this.weapon) return this.root.getWorldPosition(out);
    return (this.weapon.pistols?.[this.lastPistol].rig ?? this.weapon.rig).muzzle.getWorldPosition(out);
  }

  /** Where the held weapon's magazine is, or the middle of the torso for a weapon without one. `pistol` is the gun of a pair. */
  magazineWorld(out: THREE.Vector3, pistol: PistolHand = 0): THREE.Vector3 {
    const magazine = (this.weapon?.pistols?.[pistol].rig ?? this.weapon?.rig)?.magazine;
    if (!magazine) return this.root.getWorldPosition(out).setY(out.y + 40);
    return magazine.getWorldPosition(out);
  }

  kick(weapon: WeaponId): PistolHand | undefined {
    this.recoil = 1;
    if (this.weaponId !== weapon || !this.weapon?.pistols) return;
    this.lastPistol = firingPistol(this.pistolShots++);
    return this.lastPistol;
  }

  swingHammer(heavy: boolean): void {
    this.swing.start(heavy);
  }

  /** Fades the name tag by the fog (`fogVisibility`): 1 clear, 0 lost in the air. Writes the sprite's opacity only. */
  setTagFade(visibility: number): void {
    (this.tag.material as THREE.SpriteMaterial).opacity = visibility;
  }

  showTag(v: boolean): void {
    this.tag.visible = v;
  }

  /** Draws the tag as a teammate's (a pill in the team colour with a chevron) or an enemy's. Redraws only when the relation changes, and releases the texture it replaces. */
  setAlly(ally: boolean): void {
    if (ally === this.ally) return;
    this.ally = ally;
    this.redrawTag();
  }

  /** Adds `<defunct>` after the name of a zombie process zombie (`zombieName`). Redraws only when it changes. */
  setZombie(zombie: boolean): void {
    if (zombie === this.zombie) return;
    this.zombie = zombie;
    this.redrawTag();
  }

  private redrawTag(): void {
    const material = this.tag.material as THREE.SpriteMaterial;
    const replaced = material.map;
    material.map = nameTexture(zombieName(this.name, this.zombie), this.color, this.ally);
    material.needsUpdate = true;
    replaced?.dispose();
  }

  update(dt: number, p: AvatarPose): void {
    this.coughT = stepBlend(this.coughT, p.coughFor !== undefined, dt);
    this.fallT = stepBlend(this.fallT, p.fallen === true, dt, FALL_SECONDS);
    if (this.terminalCursor) {
      this.cursorSeconds = (this.cursorSeconds + dt) % 1;
      this.terminalCursor.visible = this.cursorSeconds < 0.5;
    }
    // The server holds a fallen player prone; the figure keeps its standing pose and tips over instead.
    const stance = p.fallen ? STANCE.STAND : p.stance;
    this.crouchT = stepBlend(this.crouchT, stance === STANCE.CROUCH, dt);
    this.sprintT = stepBlend(this.sprintT, p.sprinting, dt);
    this.slideT = stepBlend(this.slideT, p.sliding, dt);
    this.proneT = stepBlend(this.proneT, stance === STANCE.PRONE, dt);
    this.aimT = stepBlend(this.aimT, p.aiming === true, dt, ADS_BLEND_SECONDS);
    this.seatT = stepBlend(this.seatT, p.seated === true, dt, SEAT_BLEND_SECONDS);
    const c = smoothBlend(this.crouchT);
    const sprint = smoothBlend(this.sprintT);
    const slide = smoothBlend(this.slideT);
    const prone = smoothBlend(this.proneT);
    const seat = smoothBlend(this.seatT);
    const hip = THREE.MathUtils.lerp(THREE.MathUtils.lerp(32 - 24 * c, LYING_HIP_UNITS, prone), SEAT_HIP_UNITS, seat);
    this.upper.position.y = this.legL.position.y = this.legR.position.y = hip;
    this.upper.rotation.x = THREE.MathUtils.lerp(-0.35 * c - 0.28 * sprint + 0.85 * slide, -Math.PI / 2, prone);
    this.upper.rotation.z = -LEAN_BODY_TILT_RAD * p.lean;
    this.mount.position.x = LEAN_ARMS_UNITS * p.lean;
    this.legL.scale.y = this.legR.scale.y = THREE.MathUtils.lerp(1 - 0.7 * c, 1, prone);
    this.tag.position.y = STANCES[p.stance].height + 18 - (32 - SEAT_HIP_UNITS) * seat;

    const moving = p.onGround && p.speed > 20;
    if (moving) this.phase += dt * (p.speed / 26 + 4 * sprint);
    else this.phase *= 0.9;
    const stride = moving ? Math.sin(this.phase) * (Math.min(0.75, p.speed / 300) + 0.3 * sprint) : 0;
    const swingL = p.onGround ? stride : 0.5;
    const swingR = p.onGround ? -stride : -0.2;
    this.legL.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(THREE.MathUtils.lerp(swingL, 1.35, slide), -Math.PI / 2 + 0.12 * stride, prone), SEATED_THIGH_RAD, seat);
    this.legR.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(THREE.MathUtils.lerp(swingR, -0.55, slide), -Math.PI / 2 - 0.12 * stride, prone), SEATED_THIGH_RAD, seat);
    for (const knee of this.knees) knee.rotation.x = -SEATED_THIGH_RAD * seat;

    this.recoil = Math.max(0, this.recoil - dt * 10);
    this.mount.rotation.x = this.look.armed ? p.pitch * 0.85 + (this.weapon?.pistols ? 0 : this.recoil * 0.12) + (p.reloading ? -0.5 : 0) : this.look.reaches ? p.pitch * 0.5 + REACH_SWAY_RAD * stride : HANGING_ARMS_RAD;
    if (this.look.armed) this.mount.rotation.x += AIM_LIFT_RAD * smoothBlend(this.aimT) * (1 - sprint);
    this.mount.rotation.x += -0.65 * sprint - 0.25 * slide + 1.42 * prone;
    this.head.rotation.x = p.pitch * 0.5 + 1.35 * prone;
    this.shieldT = stepBlend(this.shieldT, p.shieldUp === true, dt, ADS_BLEND_SECONDS);
    const raised = smoothBlend(this.shieldT);
    this.supportArm.rotation.x = -0.34 * stride * sprint + AIM_LIFT_RAD * raised;
    this.supportArm.position.z = -RAISED_SHIELD_REACH_UNITS * raised;
    const blow = this.swing.step(dt);
    this.rightArm.rotation.set(...blow.arm);
    this.rightArm.rotation.x += 0.26 * stride * sprint;
    this.wrist.rotation.set(...blow.wrist);
    if (this.weapon?.pistols) {
      const arm = this.lastPistol === 0 ? this.rightArm : this.supportArm;
      arm.rotation.x += this.recoil * 0.12;
    }

    this.canopy.visible = p.dropping;
    if (p.dropping) {
      this.legL.rotation.x = 0.25;
      this.legR.rotation.x = 0.1;
      this.canopy.rotation.z = Math.sin(performance.now() / 400) * 0.06;
    }

    // The infection last: it tips the body the stances have already posed, forward at a cough and onto its back in the fall.
    const coughFor = p.coughFor ?? 0;
    const jolt = p.coughFor === undefined ? 0 : coughJolt(coughFor);
    const lean = smoothBlend(this.coughT) * (COUGH_LEAN_RAD * Math.min(1, coughFor / COUGH_SECONDS) + COUGH_THROW_RAD * jolt);
    const over = tippedOver(this.fallT, p.risingFor);
    this.body.rotation.x = THREE.MathUtils.lerp(-lean, Math.PI / 2, over);
    this.body.position.y = LYING_LIFT_UNITS * over;
    // Limp arms hang along the body, so a gun does not point at the sky.
    if (this.fallT > 0) this.mount.rotation.x = THREE.MathUtils.lerp(this.mount.rotation.x, HANGING_ARMS_RAD, smoothBlend(this.fallT));
    // The eyes shut at each cough and the moment the body goes down.
    const eyesShut = p.fallen === true || jolt > COUGH_BLINK_JOLT;
    this.visor.visible = !eyesShut;
    this.closedEyes.visible = eyesShut;

    const ghost = p.protect && Math.floor(performance.now() / 120) % 2 === 0;
    for (const m of this.materials) {
      if (m.transparent !== p.protect) {
        m.transparent = p.protect;
        m.needsUpdate = true;
      }
      m.opacity = ghost ? 0.35 : p.protect ? 0.7 : 1;
    }
  }

  /** Detached falling copy for death animations. */
  corpse(): AvatarCorpse {
    const c = this.root.clone();
    c.traverse((o) => {
      if ((o as THREE.Sprite).isSprite) o.visible = false;
    });
    // The death lays the copy down itself, from its feet.
    const body = c.getObjectByName(this.body.name);
    body?.rotation.set(0, 0, 0);
    body?.position.set(0, 0, 0);
    const canopy = c.children.find((ch) => ch.children.some((k) => (k as THREE.LineSegments).isLineSegments));
    if (canopy) canopy.visible = false;
    function joint(key: keyof CorpseRig): THREE.Object3D {
      const part = c.getObjectByName(CORPSE_RIG_NAMES[key]);
      if (!part) throw new Error('Missing corpse joint: ' + key);
      return part;
    }
    const rig: CorpseRig = {
      upper: joint('upper'), head: joint('head'), legL: joint('legL'), legR: joint('legR'),
      rightArm: joint('rightArm'), supportArm: joint('supportArm'), mount: joint('mount'),
    };
    // The live support arm aims around the gun. The loose arm swings from its shoulder.
    rig.supportArm.position.add(new THREE.Vector3(-SHOULDER_X, 0, 0).applyQuaternion(rig.supportArm.quaternion));
    for (const child of rig.supportArm.children) child.position.x += SHOULDER_X;
    c.visible = true;
    // Three.js clones the meshes but shares their resources.
    const carried = [this.weapon, this.shieldProp].filter((m): m is WeaponModel => m !== null);
    for (const model of carried) this.corpseWeaponRefs.set(model, (this.corpseWeaponRefs.get(model) ?? 0) + 1);
    let released = false;
    return {
      obj: c,
      rig,
      yaw: this.root.rotation.y,
      supportShoulderX: -SHOULDER_X,
      releaseWeapon: () => {
        // A second release would drop another corpse's reference to the same weapon.
        if (released) return;
        released = true;
        for (const model of carried) {
          const refs = this.corpseWeaponRefs.get(model) ?? 0;
          if (refs > 1) {
            this.corpseWeaponRefs.set(model, refs - 1);
          } else {
            this.corpseWeaponRefs.delete(model);
            if (model !== this.weapon && model !== this.shieldProp) this.disposeWeapon(model);
          }
        }
      },
    };
  }

  private disposeWeapon(weapon: WeaponModel): void {
    disposeMeshes([weapon.group, weapon.pistols?.[1].group ?? null], SHARED_WEAPON_RESOURCES);
  }

  private releaseWeapon(): void {
    const prop = this.shieldProp;
    if (prop) {
      prop.group.removeFromParent();
      this.shieldProp = null;
      if (!this.corpseWeaponRefs.has(prop)) this.disposeWeapon(prop);
    }
    const weapon = this.weapon;
    if (!weapon) return;
    weapon.group.removeFromParent();
    weapon.pistols?.[1].group.removeFromParent();
    this.weapon = null;
    this.weaponId = -1;
    if (!this.corpseWeaponRefs.has(weapon)) this.disposeWeapon(weapon);
  }

  dispose(): void {
    this.releaseWeapon();
    for (const m of this.materials) {
      m.map?.dispose();
      m.dispose();
    }
    (this.tag.material as THREE.SpriteMaterial).map?.dispose();
    this.tag.material.dispose();
  }
}
