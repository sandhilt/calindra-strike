import { SHIELD_WINDOW_CENTRE } from './shield-pose.ts';
import { WEAPON, weaponDef, type GameMode, type WeaponId } from '@calindra-strike/shared';
import * as THREE from 'three';
import { defaultMagazineGrip } from './reload-hands.ts';
import { RIFLE_CASE_LENGTH_RADII, SHELL_LENGTH_RADII, roundRadius } from './calibre.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AMMO_PIP_DEPTH_UNITS, AMMO_PIP_FILL_SHARE, AMMO_PIP_WIDTH_UNITS, ammoPipCount, ammoPipSpan, litAmmoPips } from './ammo-pips.ts';
import { isTracer, linkPlacement, reachedPath } from './belt-anim.ts';
import { pistolPlacement } from './dual-pistols.ts';
import { chamberStep } from './drum-anim.ts';
import { RUNES, strokeBox, type RuneId } from './runes.ts';
import type { ReloadPose } from './reload-anim.ts';
import { REFLEX_RISE_UNITS, RUNE_DEPTH_UNITS, ammoPipsOf, renderSpec, type AmmoPipsMount, type Block, type Finish, type FlatTop, type GeometryByFamily, type PistolPart, type ScopeGlass, type PistolPlace, type ReflexMount, type RenderFamily, type RenderSpec } from './weapon-render-spec.ts';

export { RIFLE_DOT_HEIGHT_UNITS } from './weapon-render-spec.ts';

const mats = {
  gun: new THREE.MeshStandardMaterial({ color: '#2f3338', roughness: 0.45, metalness: 0.45 }),
  gun2: new THREE.MeshStandardMaterial({ color: '#474d55', roughness: 0.55, metalness: 0.3 }),
  poly: new THREE.MeshStandardMaterial({ color: '#242427', roughness: 0.8 }),
  steel: new THREE.MeshStandardMaterial({ color: '#a2abb3', roughness: 0.3, metalness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ color: '#7b4a22', roughness: 0.65 }),
  lime: new THREE.MeshStandardMaterial({ color: '#a5fa00', emissive: '#a5fa00', emissiveIntensity: 1.1, roughness: 0.4 }),
  // Engraved runes: the lime and gold finishes pulled toward the eye in depth, so a rune flush on a face draws over it instead of flickering.
  rune: new THREE.MeshStandardMaterial({ color: '#a5fa00', emissive: '#a5fa00', emissiveIntensity: 1.1, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  // On the gilded finish a rune is a dark engraving, or gold on gold would hide it.
  runeGold: new THREE.MeshStandardMaterial({ color: '#4a3000', emissive: '#2a1a00', emissiveIntensity: 0.2, roughness: 0.6, metalness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  limeDim: new THREE.MeshStandardMaterial({ color: '#7fbf12', roughness: 0.5, metalness: 0.2 }),
  // Coated scope glass: a dark blue-green see-through lens with a faint lime coating glint.
  lens: new THREE.MeshPhysicalMaterial({ color: '#1d3a46', emissive: '#a5fa00', emissiveIntensity: 0.12, roughness: 0.02, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0, transparent: true, opacity: 0.7 }),
  // Green scope glass for the open tubes: see-through tints (the scene shows through), no depth write so the two lenses never hide each other.
  scopeGlassDeep: new THREE.MeshPhysicalMaterial({ color: '#1f7a40', emissive: '#a5fa00', emissiveIntensity: 0.05, roughness: 0.02, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0, transparent: true, opacity: 0.6, depthWrite: false }),
  scopeGlassRinged: new THREE.MeshPhysicalMaterial({ color: '#2f9a55', emissive: '#a5fa00', emissiveIntensity: 0.1, roughness: 0.02, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0, transparent: true, opacity: 0.45, depthWrite: false }),
  // The open scope tube and its collars: the finish of `gun`, with the bore wall lit like the rest.
  scopeShell: new THREE.MeshStandardMaterial({ color: '#2f3338', roughness: 0.45, metalness: 0.45 }),
  // The rune reticle of the ring sights: unlit, so it stays bright in shade.
  reticle: new THREE.MeshBasicMaterial({ color: '#a5fa00' }),
  hull: new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.55 }),
  brass: new THREE.MeshStandardMaterial({ color: '#c9a227', roughness: 0.3, metalness: 0.7 }),
  // A loose rifle round on its clip glows a little, so five of them read against a dark receiver.
  glove: new THREE.MeshStandardMaterial({ color: '#1c1c1b', roughness: 0.9 }),
  cartridge: new THREE.MeshStandardMaterial({ color: '#ffcc3d', emissive: '#7a5200', emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.6 }),
  // Gold and walnut are reserved for the Carrapeta Dourada skin.
  gold: new THREE.MeshStandardMaterial({ color: '#d9a520', emissive: '#6b4a00', emissiveIntensity: 0.3, roughness: 0.28, metalness: 0.85 }),
  goldDark: new THREE.MeshStandardMaterial({ color: '#8a6a1a', roughness: 0.4, metalness: 0.75 }),
  walnut: new THREE.MeshStandardMaterial({ color: '#4a2a14', roughness: 0.7 }),
  // Glossy toy plastic of the squeaky hammer the Carrapeta Dourada skin swings.
  toyRed: new THREE.MeshStandardMaterial({ color: '#e0261b', roughness: 0.35 }),
  toyYellow: new THREE.MeshStandardMaterial({ color: '#ffd21f', roughness: 0.35 }),
  // The inside of a slot cut in a receiver: near black, so it reads as a hole on the gunmetal and on the gold.
  slot: new THREE.MeshStandardMaterial({ color: '#07080a', roughness: 0.9 }),
  pipOff: new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.6 }),
  // The ammo indicator: a dark track with lit pips on its top face. The pips and the track share that plane with the receiver, so they
  // pull toward the eye the way the rune engravings do.
  ammoTrack: new THREE.MeshStandardMaterial({ color: '#17191c', roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
  ammoLime: new THREE.MeshStandardMaterial({ color: '#a5fa00', emissive: '#a5fa00', emissiveIntensity: 1.1, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  ammoGold: new THREE.MeshStandardMaterial({ color: '#d9a520', emissive: '#6b4a00', emissiveIntensity: 0.3, roughness: 0.28, metalness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
  // Nordic finishes of the newer guns: worked bronze fittings, bone and pale ash grips, and the blue-black of a raven's wing.
  bronze: new THREE.MeshStandardMaterial({ color: '#9a6a32', roughness: 0.38, metalness: 0.75 }),
  bone: new THREE.MeshStandardMaterial({ color: '#d9cfb4', roughness: 0.7 }),
  ash: new THREE.MeshStandardMaterial({ color: '#b48a5a', roughness: 0.6 }),
  raven: new THREE.MeshStandardMaterial({ color: '#1b2130', roughness: 0.35, metalness: 0.55 }),
  // The shield's viewport: a pale pane you see the world through. It writes no depth, so the pistol behind it never vanishes.
  shieldGlass: new THREE.MeshStandardMaterial({ color: '#a9d4e2', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false }),
};

/** The lit rune reticle of a reflex sight. It sits inside its window on purpose, clear of the frame, so the connectivity test skips it. */
export const RETICLE_MATERIAL: THREE.Material = mats.reticle;


/** The material of each part finish a gun model names in its render spec. */
const FINISH: Record<Finish, THREE.Material> = {
  gun: mats.gun, gun2: mats.gun2, poly: mats.poly, steel: mats.steel, wood: mats.wood,
  bronze: mats.bronze, bone: mats.bone, ash: mats.ash, raven: mats.raven, lime: mats.lime,
};

/** `carrapeta` is the gilded finish; `toy` is everyone else in a Carrapeta Dourada match, whose only change is the toy hammer. */
export type WeaponSkin = 'standard' | 'carrapeta' | 'toy';

export function weaponSkin(mode: GameMode, holdsCarrapeta: boolean, gold = false): WeaponSkin {
  if (mode !== 'carrapeta') return gold ? 'carrapeta' : 'standard';
  return holdsCarrapeta ? 'carrapeta' : 'toy';
}

/** The shield's finish. Standard and the toy skin share one; the gilded finish turns the rim and the grip gold and walnut. */
const SHIELD_SKINS: Record<WeaponSkin, { rim: THREE.MeshStandardMaterial; grip: THREE.MeshStandardMaterial; trim: THREE.MeshStandardMaterial }> = {
  standard: { rim: mats.gun2, grip: mats.poly, trim: mats.lime },
  toy: { rim: mats.gun2, grip: mats.poly, trim: mats.lime },
  carrapeta: { rim: mats.goldDark, grip: mats.walnut, trim: mats.gold },
};

/**
 * The tactical shield, one connected slab a gun long: the grip hub at the origin on its back, two grip bars across the back, a steel rim
 * round the front and a window cut through the upper half, closed by a clear pane. The slab is built round the window, so the pane is the
 * only thing between the eye and the world. Every part overlaps its neighbours, so the piece stays whole.
 */
/** The slab under the window: its height and centre, in model units (the window spans y 5.2 to 12.2). */
const SHIELD_SOLID_BOTTOM_UNITS = 19.2;
const SHIELD_SOLID_BOTTOM_Y = -4.4;

function buildShield(g: THREE.Group, skin: WeaponSkin): void {
  const finish = SHIELD_SKINS[skin];
  bx(g, 17, SHIELD_SOLID_BOTTOM_UNITS, 2.6, mats.gun, 0, SHIELD_SOLID_BOTTOM_Y, -0.6);
  bx(g, 17, 1.8, 2.6, mats.gun, 0, 13.1, -0.6);
  for (const x of [-7.1, 7.1]) bx(g, 2.8, 7.4, 2.6, mats.gun, x, 8.7, -0.6);
  bx(g, 17.6, 1.2, 3, finish.rim, 0, 14.1, -1.1);
  bx(g, 17.6, 1.2, 3, finish.rim, 0, -14.1, -1.1);
  for (const x of [-8.5, 8.5]) bx(g, 1.2, 27.8, 3, finish.rim, x, 0, -1.1);
  bx(g, 11.6, 7.6, 0.5, mats.shieldGlass, ...SHIELD_WINDOW_CENTRE);
  for (const x of [-6.5, 6.5]) for (const y of [-9, 9]) bx(g, 1, 1, 0.6, finish.trim, x, y, 0.9);
  bx(g, 3, 5.6, 2.4, finish.grip, 0, 0, 1.6);
  for (const y of [-2.2, 2.2]) bx(g, 7, 0.9, 1.4, finish.grip, 0, y, 3);
}

/** The gilded finish remaps the gun materials: dark metal turns to gold, polymer to walnut, the lime accents to bright gold. */
const GILDED = new Map<THREE.Material, THREE.Material>([
  [mats.gun, mats.gold], [mats.scopeShell, mats.gold], [mats.gun2, mats.goldDark], [mats.steel, mats.gold], [mats.poly, mats.walnut],
  [mats.lime, mats.gold], [mats.limeDim, mats.goldDark], [mats.rune, mats.runeGold], [mats.ammoLime, mats.ammoGold],
  [mats.bronze, mats.gold], [mats.raven, mats.goldDark], [mats.ash, mats.walnut], [mats.bone, mats.walnut],
]);

function gild(g: THREE.Object3D): void {
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const gold = GILDED.get(mesh.material as THREE.Material);
    if (gold) mesh.material = gold;
  });
}

/** A squeaky toy hammer: a red bellows head with yellow faces on a yellow handle, grip at the origin like the steel one. */
function toyHammer(g: THREE.Group): void {
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 22, 12), mats.toyYellow);
  handle.position.set(0, 3, 0);
  g.add(handle);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 11, 16), mats.toyRed);
  head.rotation.z = Math.PI / 2;
  head.position.set(0, 16, 0);
  g.add(head);
  for (const x of [-6.2, 6.2]) {
    const face = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 1.6, 16), mats.toyYellow);
    face.rotation.z = Math.PI / 2;
    face.position.set(x, 16, 0);
    g.add(face);
  }
  for (const x of [-2.6, 0, 2.6]) {
    const pleat = new THREE.Mesh(new THREE.CylinderGeometry(4.85, 4.85, 0.6, 16), mats.toyYellow);
    pleat.rotation.z = Math.PI / 2;
    pleat.position.set(x, 16, 0);
    g.add(pleat);
  }
}

const LAUNCHER_SKINS: Record<WeaponSkin, {
  furniture: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  rings: THREE.MeshStandardMaterial;
  darkTrim: THREE.MeshStandardMaterial;
  shells: THREE.MeshStandardMaterial;
  emblem: boolean;
}> = {
  standard: { furniture: mats.poly, trim: mats.lime, rings: mats.limeDim, darkTrim: mats.gun2, shells: mats.limeDim, emblem: false },
  toy: { furniture: mats.poly, trim: mats.lime, rings: mats.limeDim, darkTrim: mats.gun2, shells: mats.limeDim, emblem: false },
  carrapeta: { furniture: mats.walnut, trim: mats.gold, rings: mats.gold, darkTrim: mats.goldDark, shells: mats.brass, emblem: true },
};

/** The smallest the centre dot of a reflex sight's reticle is drawn (model units), so it still reads on a small sight. Tuning value. */
const DOT_MIN_UNITS = 0.4;
/** The rune is drawn this tall at scale 1, inside the frame's window (2.4 clear). */
const RUNE_HEIGHT_UNITS = 1.3;
/** The reticle's stroke width (scale 1, model units). */
const RETICLE_STROKE_UNITS = 0.1;
/** How far behind the frame's centre the lit rune is laid, so the eye sees it clear of the tinted glass (scale 1, model units). */
const RETICLE_REAR_UNITS = 1.2;

/**
 * A reflex optic standing on the gun: the R7's open dark frame, the tinted glass at its front and the lit rune at the rear, so the eye
 * sees the rune clear of the tint. `mount.scale` 1 is the R7's. The rune's origin is `REFLEX_RISE_UNITS` x scale over the rail, which
 * is the `sightTop` that `ads-view.ts` lifts to the eye line.
 */
function reflexSight(g: THREE.Group, { rail, z, scale: s, rune }: ReflexMount): void {
  const centreY = rail + REFLEX_RISE_UNITS * s;
  bx(g, 1.4 * s, 0.5 * s, 4.4 * s, mats.gun, 0, rail + 0.25 * s, z);
  bx(g, 2.4 * s, 0.5 * s, 3.6 * s, mats.gun2, 0, rail + 0.75 * s, z);
  for (const x of [-1.1, 1.1]) bx(g, 0.4 * s, 2.4 * s, 3.6 * s, mats.gun2, x * s, centreY, z);
  bx(g, 2.4 * s, 0.5 * s, 3.6 * s, mats.gun2, 0, centreY + 1.45 * s, z);
  bx(g, 1.8 * s, 2.4 * s, 0.12 * s, mats.lens, 0, centreY, z - 1.4 * s);
  const stroke = RETICLE_STROKE_UNITS * s;
  const rearZ = z + RETICLE_REAR_UNITS * s;
  for (const line of RUNES[rune]) {
    const { x, y, length, angle } = strokeBox(line, RUNE_HEIGHT_UNITS * s);
    bx(g, length + stroke, stroke, stroke, RETICLE_MATERIAL, x, centreY + y, rearZ, 0, 0, angle);
  }
  const dot = Math.max(DOT_MIN_UNITS, 0.3 * s);
  bx(g, dot, dot, stroke, RETICLE_MATERIAL, 0, centreY, rearZ);
}

function curvedMagazineGeometry(curve: number): THREE.ExtrudeGeometry {
  const profile = new THREE.Shape();
  profile.moveTo(-1.8, 0);
  profile.lineTo(1.8, 0);
  profile.quadraticCurveTo(1.8 - 0.1 * curve, -4.4, 1.8 + 1.7 * curve, -7.8);
  profile.lineTo(-1.8 + 2 * curve, -8.9);
  profile.quadraticCurveTo(-1.8 - 0.1 * curve, -4.4, -1.8, 0);
  return new THREE.ExtrudeGeometry(profile, { depth: 2.4, bevelEnabled: false, curveSegments: 6 })
    .translate(0, 0, -1.2).rotateY(Math.PI / 2);
}

const rifleMagazineGeo = curvedMagazineGeometry(1);
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
/** One round of the ammo belt, lying across the gun (axis X), and the glowing base of a tracer, on the end that faces outward. */
const roundGeo = new THREE.CylinderGeometry(0.42, 0.42, 2.6, 8).rotateZ(Math.PI / 2);
const tracerTipGeo = new THREE.CylinderGeometry(0.44, 0.44, 0.7, 8).rotateZ(Math.PI / 2);

export const SHARED_WEAPON_RESOURCES: ReadonlySet<THREE.BufferGeometry | THREE.Material | THREE.Texture> = new Set([
  ...Object.values(mats), rifleMagazineGeo, boxGeo, roundGeo, tracerTipGeo,
]);

function bx(g: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(boxGeo, m);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  g.add(mesh);
  return mesh;
}

/** The top face of a model box, whose y is its centre. */
function topOf([, height, , y]: BoxShape): number {
  return y + height / 2;
}

/**
 * A post that stands on the top of `body` and rises to `top`. Sights, scope mounts and carry-handle legs use it, so none hangs
 * in the air. The part below the body's top face is inside the body, so it does not show.
 */
function post(g: THREE.Group, body: BoxShape, x: number, z: number, width: number, depth: number, top: number, material: THREE.Material): void {
  const base = topOf(body);
  bx(g, width, top - base, depth, material, x, (base + top) / 2, z);
}

/** The body whose top a part at `z` stands on: the first one whose length covers that point. */
function bodyUnder(bodies: readonly BoxShape[], z: number): BoxShape {
  const body = bodies.find(([, , depth, , bodyZ]) => Math.abs(z - bodyZ) <= depth / 2);
  if (!body) throw new RangeError(`No body under z ${z}`);
  return body;
}

const RUNE_STROKE_SHARE = 0.11;
/** The name of every engraved rune's stroke mesh, so the tests can find the runes on a built model. */
export const ENGRAVED_RUNE_NAME = 'engraved rune';

/**
 * Engraves a rune on a side face of the gun: `x` is the centre plane of the glyph's thin box (see `engraveOn` for a flush one), `side`
 * 1 for the right face and -1 for the left, so the glyph reads upright and forward from either side. Each stroke is a thin lit box,
 * `size` units tall.
 */
function engraveRune(g: THREE.Object3D, rune: RuneId, size: number, x: number, y: number, z: number, side: 1 | -1, material: THREE.Material = mats.rune): void {
  for (const stroke of RUNES[rune]) {
    const { x: gx, y: gy, length, angle } = strokeBox(stroke, size);
    const turn = side === 1 ? angle + Math.PI : -angle;
    const mesh = bx(g, RUNE_DEPTH_UNITS, size * RUNE_STROKE_SHARE, length + size * RUNE_STROKE_SHARE, material, x, y + gy, z - side * gx, turn);
    mesh.name = ENGRAVED_RUNE_NAME;
  }
}

function cyl(g: THREE.Group, r: number, len: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), m);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}

/** One cartridge: a case with a steel primer, its head toward +Z. */
function shellCase(into: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number): THREE.Group {
  const shell = new THREE.Group();
  shell.position.set(x, y, z);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.55, 10), material);
  head.rotation.x = Math.PI / 2;
  const primer = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.6, 8), mats.steel);
  primer.rotation.x = Math.PI / 2;
  shell.add(head, primer);
  into.add(shell);
  return shell;
}

/** The Carrapeta Dourada drawn in relief on one side of the receiver: a stem, a dome and a pointed body, in gold. `side` is -1 or 1, the way the plate faces. */
function emblem(g: THREE.Group, x: number, y: number, z: number, side: number): void {
  const plate = new THREE.Group();
  plate.position.set(x, y, z);
  plate.rotation.y = side * Math.PI / 2;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mats.gold);
  dome.position.y = 0.6;
  dome.scale.z = 0.3;
  const body = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.6, 10), mats.gold);
  body.rotation.z = Math.PI;
  body.position.y = -0.7;
  body.scale.z = 0.3;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1, 6), mats.gold);
  stem.position.y = 2.4;
  const band = new THREE.Mesh(boxGeo, mats.walnut);
  band.scale.set(3.1, 0.22, 0.5);
  band.position.set(0, 0.55, 0.05);
  plate.add(dome, body, stem, band);
  g.add(plate);
}

/** The ammo indicator on a gun's receiver: the lit pips (one merged mesh, drawn by `setDrawRange`) and how many of them are lit now. */
export interface AmmoPipRig {
  mesh: THREE.Mesh;
  count: number;
  indicesPerPip: number;
  lit: number;
}

export const AMMO_TRACK_NAME = 'ammo track';
export const AMMO_PIPS_NAME = 'ammo pips';

/** The dark track and the lit pips of an ammo indicator, built on the gun's root. The pips are one geometry, so all of them cost one draw call. */
function buildAmmoPips(g: THREE.Group, { x, y, z, length }: AmmoPipsMount, count: number): AmmoPipRig {
  const top = y - AMMO_PIP_DEPTH_UNITS / 2;
  const track = bx(g, AMMO_PIP_WIDTH_UNITS, AMMO_PIP_DEPTH_UNITS, length, mats.ammoTrack, x, top, z);
  track.name = AMMO_TRACK_NAME;
  const litWidth = AMMO_PIP_WIDTH_UNITS * AMMO_PIP_FILL_SHARE;
  const pips = Array.from({ length: count }, (_, index) => {
    const span = ammoPipSpan(index, count, length);
    return boxGeo.clone().scale(litWidth, AMMO_PIP_DEPTH_UNITS, span.size).translate(x, top, z + span.centre);
  });
  const geometry = mergeGeometries(pips);
  if (!geometry) throw new RangeError('The ammo pips did not merge');
  const mesh = new THREE.Mesh(geometry, mats.ammoLime);
  mesh.name = AMMO_PIPS_NAME;
  g.add(mesh);
  return { mesh, count, indicesPerPip: boxGeo.getIndex()?.count ?? 0, lit: count };
}

/** Lights the pips of an indicator for the rounds left, and only touches the geometry when the number lit changes. */
export function showAmmoPips(pips: AmmoPipRig, rounds: { mag: number; capacity: number }): void {
  const lit = litAmmoPips(rounds.mag, rounds.capacity, pips.count);
  if (lit === pips.lit) return;
  pips.lit = lit;
  pips.mesh.geometry.setDrawRange(0, lit * pips.indicesPerPip);
}

/** Moving parts of a reload, in the weapon's own units. Null where the weapon has no such part. */
export interface ReloadRig {
  /** Shot and hand anchors in model units. */
  muzzle: THREE.Object3D;
  ejectionPort: THREE.Vector3 | null;
  supportGrip: THREE.Vector3;
  magazineGrip: THREE.Vector3 | null;
  sightTop: number;
  /** The reflex sight to build on the gun, from its render spec. */
  dot: ReflexMount | null;
  magazine: THREE.Object3D | null;
  /** A stripper clip the supporting hand carries and presses in, hidden until shown; `clipRest` is its seat. Null without one. */
  clip: THREE.Object3D | null;
  clipRest: THREE.Vector3 | null;
  /** The cartridges standing on the clip, shrunk toward the strip as they are pushed in. */
  clipRounds: THREE.Object3D | null;
  /** Where the supporting hand holds the clip, from the clip's seat. Null without one. */
  clipGrip: THREE.Vector3 | null;
  /** The thumb that pushes the rounds off the clip. */
  clipThumb: THREE.Object3D | null;
  /** Unit vector along which the magazine leaves the gun. */
  magDown: THREE.Vector3;
  /** Slide, charging handle, bolt handle or pump: whatever is worked at the end of a reload. */
  bolt: THREE.Object3D | null;
  /** Travel of `bolt` at full pull. */
  boltPull: THREE.Vector3;
  /** Extra upward travel of `bolt` (the bolt handle of the sniper rifle is lifted before it is pulled). */
  boltLift: number;
  /**
   * Where a hand takes hold of `bolt` at rest. `boltGrip` is the shooting hand's hold and `supportBoltGrip` the supporting
   * hand's; a gun offers the hold its reload style asks for (`client/test/reload-hands.test.ts` pairs the two), null otherwise.
   */
  boltGrip: THREE.Vector3 | null;
  supportBoltGrip: THREE.Vector3 | null;
  /** Shotgun shell, hidden at rest. */
  shell: THREE.Object3D | null;
  /** The front and rear shell of a pair held together inside `shell`; null for a gun fed one at a time. */
  shellPair: readonly [THREE.Object3D, THREE.Object3D] | null;
  /** How far the glove travels to push one shell of a pair home, in model units. */
  shellStroke: number;
  /** The fingers under a held pair, which carry the rear shell. */
  shellFingers: THREE.Object3D | null;
  /** The sniper's spent cartridge, hidden until the bolt throws it. */
  casing: THREE.Object3D | null;
  /** Where the supporting hand goes to swap the magazine or feed a shell. */
  handTarget: THREE.Vector3;
  /** Where the supporting hand goes instead of the magazine, on a gun whose reload is worked at the cover and the belt. */
  supportHandReach: THREE.Vector3 | null;
  /** Hinged feed cover or launcher drum, opened by rotating about Z by `coverOpenRad`. */
  cover: THREE.Object3D | null;
  coverOpenRad: number;
  /**
   * Where the hand throws the cover open and slaps it shut, in the cover's own frame: its swinging edge, the far side from the
   * hinge. Set on a gun whose reload is worked at the cover, so the glove rides the edge round instead of waiting beside it.
   */
  coverHandle: THREE.Vector3 | null;
  /** The rotating cylinder, the seated and loose cartridges, and the points the cartridges leave from. */
  drum: DrumRig | null;
  /** The ammo indicator on the receiver, on a gun with a magazine (see `ammoPipsOf`); null otherwise. */
  ammo: AmmoPipRig | null;
  /** The rear lens of an open-tube scope, the one that faces the shooter: the first-person view swaps its glass for the scope camera's picture. Null on guns without one. */
  scopeLens: THREE.Mesh | null;
  /** The tint over the scope camera's picture on `scopeLens`, from the scope's glass (`SCOPE_GLASS`). */
  scopeTint: string;
  /** The ammo belt: its rounds move along the belt path, which bends to follow the box while it is out. Null without a belt. */
  belt: { group: THREE.Group; links: THREE.Object3D[] } | null;
}

export interface WeaponModel {
  id: WeaponId;
  family: RenderFamily;
  spec: RenderSpec;
  group: THREE.Group;
  muzzle: THREE.Object3D;
  rig: ReloadRig;
  pistols?: readonly [WeaponPart, WeaponPart];
}

export type WeaponPart = Pick<WeaponModel, 'group' | 'rig'>;

/** An empty group at a pivot, so its children are placed in the part's own frame. */
function part(g: THREE.Group, x: number, y: number, z: number, rx = 0): THREE.Group {
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.x = rx;
  g.add(p);
  return p;
}

/** One round and its clip, as a group so it can be moved and scaled as a unit. */
function beltRound(into: THREE.Group): THREE.Group {
  const link = new THREE.Group();
  link.add(new THREE.Mesh(roundGeo, mats.brass));
  const clip = new THREE.Mesh(boxGeo, mats.steel);
  clip.scale.set(0.6, 0.95, 0.95);
  clip.position.x = 0.4;
  link.add(clip);
  const tip = new THREE.Mesh(tracerTipGeo, mats.lime);
  tip.position.x = -1.15;
  link.add(tip);
  into.add(link);
  return link;
}

/**
 * Sets every round of the belt: `feed` counts the rounds fed so far, `laid` is 1 with the belt on the tray and 0 lifted off it,
 * `clear` is 1 with its end swung out to the left of the gun. The tip of every fourth round glows, so the flow reads while firing.
 */
export function placeBelt(links: readonly THREE.Object3D[], feed: number, laid: number, clear: number, fall: THREE.Vector3 = NO_FALL): void {
  const bent = reachedPath(laid, clear, fall);
  links.forEach((link, i) => {
    const { position, scale } = linkPlacement(i, links.length, feed, laid, clear, bent);
    link.position.set(position.x, position.y, position.z);
    link.scale.setScalar(scale);
    link.visible = scale > 0.02;
    link.children[TRACER_TIP].visible = isTracer(i, feed);
  });
}
const TRACER_TIP = 2;
const NO_FALL = new THREE.Vector3();

/**
 * Moves the feed cover and the ammo belt for one moment of a reload. The belt follows the box: its box end falls with the old one
 * and rises with the fresh one while the hand holds the tray end, then that end is laid on the tray.
 */
export function poseFeed(
  rig: ReloadRig,
  pose: Pick<ReloadPose, 'cover' | 'beltLaid' | 'beltClear' | 'magGone' | 'magDrop' | 'spareLift'>,
  feed: number,
  fallUnits: number,
): void {
  if (rig.cover) rig.cover.rotation.z = rig.coverOpenRad * pose.cover;
  if (!rig.belt) return;
  const fall = rig.magDown.clone().multiplyScalar((pose.magGone ? pose.spareLift : pose.magDrop) * fallUnits);
  placeBelt(rig.belt.links, feed, pose.beltLaid, pose.beltClear, fall);
}

/** Direction a magazine hanging below a pivot tilted by `rx` leaves the gun. */
const magDownFor = (rx: number): THREE.Vector3 => new THREE.Vector3(0, -Math.cos(rx), -Math.sin(rx));

/** The box a part's own meshes fill, in the part's frame, so an anchor can be read off a magazine whatever its shape. */
function localBox(group: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  for (const child of group.children) {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) continue;
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    if (!bounds) continue;
    box.expandByPoint(corner.copy(bounds.min).multiply(mesh.scale).add(mesh.position));
    box.expandByPoint(corner.copy(bounds.max).multiply(mesh.scale).add(mesh.position));
  }
  return box;
}

/** Original low-poly weapon models. Barrel points toward -Z, origin at the firing hand. */
type BoxShape = GeometryByFamily['rifle']['receiver'];
type CylinderShape = GeometryByFamily['pistol']['barrel'];
type MagazineShape = GeometryByFamily['pistol']['magazine'];
type StockShape = GeometryByFamily['rifle']['stock'];
type CarryOptic = Extract<GeometryByFamily['rifle']['optic'], { kind: 'carry' }>;
/** Width and height of the lime rails on a sniper's barrel (model units). */
const RAIL_UNITS = 0.35;

function stock(g: THREE.Group, { shape, finish, pitch }: StockShape): void {
  modelBox(g, shape, mats[finish], pitch);
}

function modelBox(g: THREE.Group, [w, h, d, y, z]: BoxShape, material: THREE.Material, pitch = 0): void {
  bx(g, w, h, d, material, 0, y, z, pitch);
}

function modelCylinder(g: THREE.Group, [radius, length, y, z]: CylinderShape, material: THREE.Material): void {
  cyl(g, radius, length, material, 0, y, z);
}

function boxMagazine(g: THREE.Group, [w, h, d, y, z, pitch]: MagazineShape, x: number, material: THREE.Material): THREE.Group {
  const magazine = part(g, x, y, z, pitch);
  bx(magazine, w, h, d, material, 0, 0, 0);
  return magazine;
}

const DEFAULT_SUPPORT_GRIP = [-0.4, -1.4, -16] as const;

interface DrumRig {
  group: THREE.Group;
  rounds: THREE.Object3D[];
  loose: THREE.Object3D[];
  tips: (THREE.Object3D | null)[];
  looseTips: (THREE.Object3D | null)[];
  chambers: THREE.Vector3[];
  pips: { meshes: THREE.Mesh[]; on: THREE.Material; off: THREE.Material };
  ejectOnFire: boolean;
  /** The speedloader that brings the revolver's fresh rounds, a part of the cylinder so it follows the crane; null for the others. */
  loader: { group: THREE.Group; rounds: readonly THREE.Object3D[]; knob: THREE.Object3D } | null;
}

interface DrumGeometry {
  chambers: number;
  radius: number;
  length: number;
  finish: THREE.Material;
  rims: readonly { radius: number; length: number; z: number; finish: THREE.Material }[];
  bore: { offset: number; radius: number; length: number };
  flute: { offset: number; width: number; depth: number; length: number };
  flight: { offset: number; z: number };
}

type DrumCartridge = { group: THREE.Group; tip: THREE.Object3D | null };

function buildDrum(
  parent: THREE.Group, drum: THREE.Group, geometry: DrumGeometry,
  presentation: {
    cartridge: (x: number, y: number, angle: number) => DrumCartridge;
    looseCartridge: () => DrumCartridge;
    pips: THREE.Mesh[];
    ejectOnFire: boolean;
  },
): DrumRig {
  const { chambers: count, radius, length, finish, rims, bore, flute, flight } = geometry;
  cyl(drum, radius, length, finish, 0, 0, 0);
  for (const rim of rims) cyl(drum, rim.radius, rim.length, rim.finish, 0, 0, rim.z);

  const rounds: DrumCartridge[] = [];
  const loose: DrumCartridge[] = [];
  const chambers: THREE.Vector3[] = [];
  const step = chamberStep(count);
  for (let chamber = 0; chamber < count; chamber++) {
    const angle = chamber * step;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const x = bore.offset * sin;
    const y = bore.offset * cos;
    cyl(drum, bore.radius, bore.length, mats.poly, x, y, 0);
    const round = presentation.cartridge(x, y, angle);
    drum.add(round.group);
    rounds.push(round);
    chambers.push(new THREE.Vector3(flight.offset * sin, flight.offset * cos, flight.z));
    const groove = angle + step / 2;
    bx(drum, flute.width, flute.depth, flute.length, mats.poly,
      flute.offset * Math.sin(groove), flute.offset * Math.cos(groove), 0, 0, 0, -groove);
  }
  for (let chamber = 0; chamber < count; chamber++) {
    const shell = presentation.looseCartridge();
    shell.group.visible = false;
    parent.add(shell.group);
    loose.push(shell);
  }
  return {
    group: drum, rounds: rounds.map((round) => round.group), loose: loose.map((round) => round.group),
    tips: rounds.map((round) => round.tip), looseTips: loose.map((round) => round.tip), chambers,
    pips: { meshes: presentation.pips, on: mats.lime, off: mats.pipOff }, ejectOnFire: presentation.ejectOnFire,
    loader: null,
  };
}

function buildSpecial(g: THREE.Group, rig: ReloadRig, skin: WeaponSkin): void {
  const finish = LAUNCHER_SKINS[skin];
  // Frame: a lower frame with the grip, and a thin top strap, with the sides between them open so the drum's rear face shows from behind.
  // The frame runs back to the rear cap, and the housing above it reaches from inside the frame to the strap's underside.
  bx(g, 3.4, 3.2, 12.9, mats.gun, 0, -2, 2.45);
  bx(g, 3.6, 0.6, 9.2, finish.darkTrim, 0, -3.7, 0.5);
  bx(g, 2.8, 1.6, 9.5, mats.gun, 0, 5.6, 0.2);
  bx(g, 3.1, 0.5, 9.7, finish.trim, 0, 6.65, 0.2);
  bx(g, 2.7, 5.4, 3, finish.furniture, 0, -4.4, 3.4, -0.28);
  bx(g, 3.1, 1, 3.4, finish.trim, 0, -7.4, 4.4, -0.28);
  bx(g, 0.8, 1.6, 3.2, mats.gun2, 0, -4.6, -1.4);
  bx(g, 0.7, 1.6, 0.7, finish.trim, 0, 7.2, 4.6, -0.45);
  bx(g, 3.2, 6, 1.8, mats.gun2, 0, 2, 5.2);
  bx(g, 3.5, 3.5, 1.8, finish.furniture, 0, -1.6, 9.8);
  if (finish.emblem) {
    for (const side of [-1, 1]) emblem(g, side * 1.75, -2, 0.5, side);
  }
  // Barrel with its shroud, rings and an open sight rail.
  bx(g, 3.6, 1.4, 16, mats.gun2, 0, 7, -9.5);
  // The barrel ends inside the muzzle ring, not level with it: two caps in one plane z-fight and the muzzle flickers.
  cyl(g, 2, 11.5, mats.gun, 0, 4.6, -18.75);
  cyl(g, 2.45, 2, finish.rings, 0, 4.6, -24);
  cyl(g, 2.3, 0.8, finish.darkTrim, 0, 4.6, -14);
  cyl(g, 2.3, 0.8, finish.darkTrim, 0, 4.6, -20);
  // The bore disc keeps its front 0.035 proud of the ring's cap (the bounds the render spec test pins) and sits well into the ring behind it, so no face of it shares the cap's plane.
  cyl(g, 1.45, 0.2, mats.poly, 0, 4.6, -24.935);
  bx(g, 4, 2.4, 6, finish.furniture, 0, 1.4, -17);
  // Iron sights: a notch at the rear, a lit post at the front. The aimed gun is lifted to put them on the centre of the view.
  bx(g, 3.2, 1.2, 1.2, mats.gun, 0, 7.2, 0.8);
  for (const x of [-1.3, 1.3]) bx(g, 0.8, 1.6, 0.8, mats.gun, x, 8.5, 0.8);
  bx(g, 0.5, 1.9, 0.6, mats.lime, 0, 8.65, -16.5);

  // Drum: swings out on its hinge, and turns inside it one chamber per round.
  const hinge = part(g, -4.5, 0.4, -8.5);
  const drum = part(hinge, 4.5, 0.4, 0);
  const chambers = weaponDef(WEAPON.MGL).mag;
  const rim = 5.45;
  rig.drum = buildDrum(g, drum, {
    chambers, radius: 5.4, length: 9, finish: mats.gun2,
    rims: [
      { radius: 5.5, length: 1.1, finish: finish.rings, z: -4.4 },
      { radius: 5.5, length: 1.1, finish: mats.gun, z: 4.4 },
    ],
    bore: { offset: 3.65, radius: 1.38, length: 9.5 },
    flute: { offset: rim, width: 0.7, depth: 0.45, length: 8.6 },
    flight: { offset: rim, z: 0 },
  }, {
    cartridge: (x, y, angle) => {
      const group = new THREE.Group();
      shellCase(group, finish.shells, x, y, 4.85);
      // The exposed strip lets the remaining rounds read from above and to the side.
      bx(group, 2.5, 0.5, 8.2, finish.shells, rim * Math.sin(angle), rim * Math.cos(angle), 0, 0, 0, -angle);
      return { group, tip: null };
    },
    looseCartridge: () => ({ group: shellCase(new THREE.Group(), finish.shells, 0, 0, 0), tip: null }),
    pips: [],
    ejectOnFire: true,
  });
  // One pip per round along the barrel, where the frame does not block the shooter's view.
  rig.drum.pips.meshes.push(...Array.from({ length: chambers }, (_, i) => bx(g, 0.9, 0.5, 1.2, mats.pipOff, -1.1, 7.95, -5 - i * 1.9)));
  rig.cover = hinge;
  rig.coverOpenRad = -1.65;
  rig.supportHandReach = new THREE.Vector3(-6, -4, -8.5);
}

/** A brass case with an exposed bullet and a bright live-primer mark, both hidden once fired. */
function revolverCartridge(x: number, y: number, z: number, length: number): DrumCartridge {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  cyl(group, 0.22, length, mats.bronze, 0, 0, 0);
  cyl(group, 0.25, 0.11, mats.bronze, 0, 0, length / 2);
  cyl(group, 0.1, 0.13, mats.raven, 0, 0, length / 2);
  const tip = part(group, 0, 0, 0);
  cyl(tip, 0.16, 0.34, mats.steel, 0, 0, -length / 2);
  cyl(tip, 0.08, 0.14, mats.bone, 0, 0, length / 2);
  return { group, tip };
}

/**
 * A speedloader: one brass case per chamber held by a disc with a knob. It sits behind the cylinder, on its axis, with the cases
 * pointing into the chambers, and stays hidden outside a reload. `DrumView` moves it.
 */
function speedloader(drum: THREE.Group, chambers: readonly THREE.Vector3[], length: number): NonNullable<DrumRig['loader']> {
  const group = part(drum, 0, 0, 0);
  group.visible = false;
  const rounds = chambers.map(({ x, y }) => {
    const round = part(group, x, y, 0);
    cyl(round, 0.3, length * 0.8, mats.brass, 0, 0, length * 0.1);
    cyl(round, 0.22, 0.55, mats.steel, 0, 0, -length * 0.3 - 0.27);
    return round;
  });
  cyl(group, 1.12, 0.6, mats.gun2, 0, 0, length / 2 + 0.3);
  const knob = part(group, 0, 0, length / 2 + 1.2);
  cyl(knob, 0.5, 1.2, mats.lime, 0, 0, 0);
  return { group, rounds, knob };
}

/** Turn a side profile drawn in Z and Y into a solid of the given width. */
function revolverProfile(g: THREE.Group, shape: THREE.Shape, width: number, material: THREE.Material, x = 0): void {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 8 });
  geometry.translate(0, 0, -width / 2).rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.x = x;
  g.add(mesh);
}

function revolverGrip(g: THREE.Group, [width, height, depth, y, z]: BoxShape): void {
  const grip = part(g, 0, y, z);
  grip.rotation.x = -0.3;
  const top = height / 2;
  const bottom = -top;
  const front = -depth / 2;
  const back = depth / 2;
  const core = new THREE.Shape().moveTo(front, top).lineTo(front + 0.18, bottom + 0.42)
    .quadraticCurveTo(front + 0.27, bottom, 0, bottom)
    .quadraticCurveTo(back, bottom, back, bottom + 0.72).lineTo(back, top);
  core.closePath();
  revolverProfile(grip, core, width, mats.gun);

  const panel = new THREE.Shape().moveTo(front + 0.12, top - 0.37).lineTo(front + 0.27, bottom + 0.54)
    .quadraticCurveTo(front + 0.34, bottom + 0.17, 0, bottom + 0.17)
    .quadraticCurveTo(back - 0.1, bottom + 0.17, back - 0.1, bottom + 0.75)
    .lineTo(back - 0.1, top - 0.29).quadraticCurveTo(0, top - 0.06, front + 0.12, top - 0.37);
  for (const side of [-1, 1]) {
    revolverProfile(grip, panel, 0.24, mats.ash, side * (width / 2 + 0.08));
  }

  const cap = new THREE.Shape().moveTo(front + 0.17, bottom + 0.48)
    .quadraticCurveTo(0, bottom + 0.1, back - 0.02, bottom + 0.72)
    .quadraticCurveTo(back + 0.02, bottom - 0.14, 0, bottom - 0.14)
    .quadraticCurveTo(front + 0.17, bottom - 0.14, front + 0.17, bottom + 0.48);
  revolverProfile(grip, cap, width + 0.43, mats.bronze);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.1, 10, 24), mats.bronze);
  ring.rotation.y = Math.PI / 2;
  ring.position.set(0, bottom - 0.63, 0);
  grip.add(ring);
}

function buildRevolver(g: THREE.Group, rig: ReloadRig, geometry: GeometryByFamily['revolver'], sightTop: number): void {
  const { frame, barrel, underlug, cylinder, grip } = geometry;
  modelBox(g, frame, mats.gun);
  revolverGrip(g, grip);
  for (const side of [-1, 1] as const) {
    engraveRune(g, 'othala', 0.94, side * frame[0] / 2, 1.12, 0.39, side);
  }
  bx(g, 1.86, 0.56, 5.15, mats.gun, 0, 0.22, -2.42);
  const strap: BoxShape = [1.48, 0.34, 5.65, 2.57, -2.79];
  modelBox(g, strap, mats.gun);

  const [barrelRadius, barrelLength, boreY, barrelZ] = barrel;
  const muzzleZ = barrelZ - barrelLength / 2;
  const coneZ = barrelZ + barrelLength / 2;
  const barrelProfile = [
    [0, muzzleZ + 0.6], [0.31, muzzleZ + 0.6], [0.31, muzzleZ + 0.08], [0.36, muzzleZ],
    [barrelRadius - 0.04, muzzleZ], [barrelRadius, muzzleZ + 0.04], [barrelRadius, coneZ - 0.38],
    [0.74, coneZ - 0.24], [0.74, coneZ - 0.06], [0.66, coneZ], [0, coneZ],
  ].map(([radius, z]) => new THREE.Vector2(radius, z));
  const barrelMesh = new THREE.Mesh(new THREE.LatheGeometry(barrelProfile, 32), mats.gun);
  barrelMesh.rotation.x = Math.PI / 2;
  barrelMesh.position.y = boreY;
  g.add(barrelMesh);

  const [lugWidth, lugHeight, lugLength, lugY, lugZ] = underlug;
  const lugFront = lugZ - lugLength / 2;
  const lugRear = lugZ + lugLength / 2;
  const lugTop = lugY + lugHeight / 2;
  const lugBottom = lugY - lugHeight / 2;
  const lug = new THREE.Shape().moveTo(lugFront, lugTop).lineTo(lugFront, lugBottom + 0.48)
    .quadraticCurveTo(lugFront + 0.06, lugBottom, lugFront + 0.54, lugBottom)
    .lineTo(lugRear, lugBottom).lineTo(lugRear, lugTop);
  lug.closePath();
  revolverProfile(g, lug, lugWidth, mats.gun);

  const rib: BoxShape = [0.66, 0.18, 5.76, 2.87, -7.89];
  modelBox(g, rib, mats.raven);
  for (const z of [-5.25, -6.8, -8.35, -9.9, -10.57]) {
    bx(g, 0.61, 0.24, 0.32, mats.gun, 0, 2.67, z);
  }

  // Rear notch and front blade share the same sight line.
  for (const x of [-0.45, 0.45]) post(g, strap, x, -0.3, 0.34, 0.39, sightTop, mats.gun2);
  post(g, rib, 0, -10.2, 0.37, 0.75, sightTop, mats.bronze);
  bx(g, 0.24, 0.21, 0.08, mats.lime, 0, sightTop - 0.17, -9.82);

  const guard = new THREE.Shape().moveTo(0.63, 0.04).lineTo(-2.08, 0.04)
    .quadraticCurveTo(-2.13, -1.65, -1.36, -1.65).lineTo(0.47, -1.65);
  guard.closePath();
  const opening = new THREE.Path().moveTo(0.21, -0.24).lineTo(-1.78, -0.24)
    .quadraticCurveTo(-1.75, -1.36, -1.16, -1.36).lineTo(0.09, -1.36);
  opening.closePath();
  guard.holes.push(opening);
  revolverProfile(g, guard, 0.52, mats.gun);
  bx(g, 0.29, 0.67, 0.28, mats.bronze, 0, -0.46, -0.64, 0.26);

  const hammer = part(g, 0, 0, 0);
  bx(hammer, 0.52, 0.89, 0.64, mats.bronze, 0, 2.36, 1.3, -0.28);
  bx(hammer, 0.69, 0.23, 0.64, mats.bronze, 0, 2.82, 1.55);
  rig.bolt = hammer;
  rig.boltPull.set(0, 0, 0.36);

  // The crane pivots from the lower frame. Positive Z rotation takes the cylinder left.
  const hinge = part(g, -0.82, 0.25, cylinder.z);
  bx(hinge, 0.42, 0.41, 0.53, mats.gun, 0.09, 0.05, -cylinder.length / 2 + 0.14);
  bx(hinge, 0.88, 1.1, 0.49, mats.gun, 0.55, 0.51, -cylinder.length / 2 + 0.14, 0, 0, -0.29);
  const drum = part(hinge, -hinge.position.x, cylinder.y - hinge.position.y, 0);
  // The loading hand goes to the cylinder once it is swung out on its crane.
  rig.supportHandReach = new THREE.Vector3(-2.6, 0.4, cylinder.z);
  const { radius, length } = cylinder;
  rig.drum = buildDrum(g, drum, {
    ...cylinder, finish: mats.gun2,
    rims: [
      // Each rim stands 0.05 proud of the drum's end, past the bores' caps (0.02 proud): flush, the faces fought (Draupnir).
      { radius: radius + 0.04, length: 0.18, finish: mats.gun, z: -length / 2 + 0.04 },
      { radius: radius + 0.04, length: 0.18, finish: mats.gun, z: length / 2 - 0.04 },
    ],
    bore: { offset: 0.7, radius: 0.27, length: length + 0.04 },
    flute: { offset: radius - 0.025, width: 0.42, depth: 0.15, length: length - 0.32 },
    flight: { offset: 0.7, z: 0 },
  }, {
    cartridge: (x, y) => revolverCartridge(x, y, 0, length + 0.06),
    looseCartridge: () => {
      // The empties are drawn thicker than the seated rounds, so they can be seen falling.
      const spent = revolverCartridge(0, 0, 0, length + 0.06);
      spent.group.scale.set(1.2, 1.2, 1);
      return spent;
    },
    pips: [],
    ejectOnFire: false,
  });
  rig.drum.loader = speedloader(drum, rig.drum.chambers, length);
  rig.cover = hinge;
  rig.coverOpenRad = 1.95;
  rig.supportHandReach = new THREE.Vector3(-2.3, -1.25, cylinder.z + 0.5);
}

/** Adds one box part of a gun, at its own turn. */
function addBlock(into: THREE.Object3D, { finish, box: [w, h, d, x, y, z], rot = [0, 0, 0] }: Block): void {
  bx(into, w, h, d, FINISH[finish], x, y, z, rot[0], rot[1], rot[2]);
}

/** Adds one style part of a pistol to the slide, the frame or the magazine. A rune is engraved on the slide side. */
function addPistolPart(piece: PistolPart, places: Record<PistolPlace, THREE.Object3D>): void {
  if ('engrave' in piece) {
    engraveRune(places.slide, piece.engrave, piece.size, piece.x, piece.y, piece.z, piece.side);
    return;
  }
  if ('cone' in piece) {
    const [radius, length, x, y, z] = piece.cone;
    const point = new THREE.Mesh(new THREE.ConeGeometry(radius, length, 4), FINISH[piece.finish]);
    // Turned so the four-sided point faces the muzzle, down the gun's -z.
    point.rotation.x = -Math.PI / 2;
    point.position.set(x, y, z);
    places[piece.place].add(point);
    return;
  }
  addBlock(places[piece.place], piece);
}

/**
 * A pistol: the slide (the receiver box, which moves with the slide), its named style parts, the magazine and the barrel. The
 * Faisca's style is the original gun, and every other pistol dresses the same base with its own parts.
 */
function buildPistol(g: THREE.Group, rig: ReloadRig, geometry: GeometryByFamily['pistol']): void {
  const slide = part(g, 0, 0, 0);
  modelBox(slide, geometry.receiver, FINISH[geometry.slideFinish ?? 'gun']);
  const clip = boxMagazine(g, geometry.magazine, 0, mats.gun2);
  const places: Record<PistolPlace, THREE.Object3D> = { slide, frame: g, magazine: clip };
  for (const piece of Object.values(geometry.style)) addPistolPart(piece, places);
  rig.magazine = clip;
  rig.magDown = magDownFor(geometry.magazine[5]);
  rig.bolt = slide;
  rig.boltPull.set(0, 0, 3.4);
  rig.supportBoltGrip = new THREE.Vector3(-1, 2.6, -0.5);
  modelCylinder(g, geometry.barrel, mats.steel);
}

function buildSmg(g: THREE.Group, rig: ReloadRig, geometry: GeometryByFamily['smg']): void {
  modelBox(g, geometry.receiver, mats.gun);
  modelBox(g, geometry.barrel, mats.steel);
  const { magazine, stock: smgStock } = geometry;
  const smgMag = boxMagazine(g, magazine.shape, 0, mats.gun2);
  if (magazine.kind === 'straight') bx(smgMag, 2.1, 0.6, 2.8, mats.lime, 0, -4.6, 0);
  bx(g, 2.2, 5, 2.6, mats.poly, 0, -2.2, 1, -0.3);
  if ('frame' in smgStock) {
    for (const [width, height, length, y, z, x = 0] of smgStock.frame) {
      bx(g, width, height, length, mats[smgStock.finish], x, y, z);
    }
  } else stock(g, smgStock);
  if (magazine.kind === 'top') {
    const [width, height, length] = magazine.shape;
    bx(smgMag, width, 0.3, length * 0.65, mats.lime, 0, height / 2 + 0.15, 0);
    modelBox(g, magazine.sight, mats.gun);
    if (rig.dot) reflexSight(g, rig.dot);
    // The magazine lies along the top and is drawn off to the side: lifted upward it would come up past the eye.
    rig.magDown.set(-1, 0, 0);
  } else {
    // Ends 0.05 inside the receiver's ends: flush, the rail's end faces shared the receiver's planes (Hel).
    bx(g, 3.1, 0.5, 9.9, mats.lime, 0, 3.85, -3);
    if (rig.dot) reflexSight(g, rig.dot);
    rig.magDown = magDownFor(magazine.shape[5]);
  }
  const smgHandle = part(g, 0, 0, 0);
  const { leftHandleY } = geometry;
  const [handleX, handleY] = leftHandleY === undefined ? [2.1, 2.6] : [-geometry.receiver[0] / 2 - 0.65, leftHandleY];
  bx(smgHandle, 1.4, 1.2, 2.6, mats.steel, handleX, handleY, -2);
  rig.magazine = smgMag;
  rig.bolt = smgHandle;
  rig.boltPull.set(0, 0, 4.5);
  // The handle stands clear of the side of the receiver, so the supporting hand comes off the magazine onto it, and it rides
  // up into its notch before it is drawn (the Brokkr's slap).
  rig.supportBoltGrip = new THREE.Vector3(leftHandleY === undefined ? 2.6 : handleX - 0.5, handleY, -2);
  rig.boltLift = HANDLE_NOTCH_UNITS;
}

/** How far a charging handle rides up into its notch before it is drawn back, in model units (tuning value). */
const HANDLE_NOTCH_UNITS = 1.2;

/** Where the front shell of a held pair sits behind the port, in model units (a tuning value). */
export const PAIR_STAGED_UNITS = 5.5;

/** Two shells held one behind the other: the gap between them, and how far below the receiver the hand holds them (tuning values). */
const PAIR_SHELL = { gap: 0.6, staged: PAIR_STAGED_UNITS, below: 2.6 } as const;
/** How far the brass head of a shell stands out from its hull, and its share of the shell's length (tuning values). */
const SHELL_HEAD = { flare: 1.1, share: 0.22 } as const;

/** A loose shotgun shell along z, brass head toward +Z, sized to the gun's bore (see `calibre.ts`). */
function shotgunShell(into: THREE.Group, radius: number): void {
  const length = radius * SHELL_LENGTH_RADII;
  const head = length * SHELL_HEAD.share;
  cyl(into, radius, length - head, mats.hull, 0, 0, -head / 2);
  cyl(into, radius * SHELL_HEAD.flare, head, mats.brass, 0, 0, (length - head) / 2);
}

/** A dark loading port under the receiver, and the two shells the hand holds behind it, hidden until the reload shows them. */
function buildShellPair(g: THREE.Group, rig: ReloadRig, [, height, , y, z]: BoxShape, radius: number): void {
  const underside = y - height / 2;
  bx(g, 2.6, 0.3, 8, mats.poly, 0, underside - 0.05, z - 5);
  bx(g, 3.1, 0.2, 8.6, mats.steel, 0, underside, z - 5);
  const { gap, staged, below } = PAIR_SHELL;
  const spacing = radius * SHELL_LENGTH_RADII + gap;
  const pair = part(g, 0, underside - below, z - 7);
  const shells = [0, 1].map((i) => {
    const shell = part(pair, 0, 0, staged + i * spacing);
    shotgunShell(shell, radius);
    return shell;
  });
  rig.shellFingers = bx(pair, 1.1, 1.2, spacing * 1.2, mats.glove, radius + 0.7, -0.3, 0);
  pair.visible = false;
  rig.shell = pair;
  rig.shellPair = [shells[0], shells[1]];
  rig.shellStroke = spacing;
  // Behind the rear shell, with the thumb on its base.
  rig.handTarget.set(0, underside - below - 0.5, z - 7 + staged + spacing + 6);
}

/** Two continuous edges and spaced bridges leave open vents above the barrel. Batch the repeated metalwork. */
function foldedShotgun(g: THREE.Group, handguard: GeometryByFamily['shotgun']['handguard']): void {
  modelBox(g, handguard, mats.poly);
  const pieces: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    pieces.push(new THREE.BoxGeometry(3.76, 2.94, 0.42).translate(0, 0.1, -12.6 - i));
    pieces.push(new THREE.BoxGeometry(2.6, 0.34, 0.68).translate(0, 3.14, -10.8 - i * 1.4));
  }
  for (const side of [-1, 1]) {
    pieces.push(new THREE.BoxGeometry(0.32, 1.76, 12.6).translate(side * 1.1, 2.37, -16.2));
  }
  const shroud = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  if (shroud) g.add(new THREE.Mesh(shroud, mats.gun2));

  // The receiver spine stands proud of the folded arms, leaving the rear notch open.
  bx(g, 2.12, 0.42, 14.35, mats.gun2, 0, 3.71, -3.05);
  for (const side of [-1, 1]) {
    bx(g, 0.35, 0.31, 15, mats.steel, side * 1.31, 3.67, -3.65);
    bx(g, 0.5, 0.66, 0.8, mats.gun, side * 1.32, 3.42, 3.92);
    // The dark butt plate wraps down over the shoulders of the heat shield.
    bx(g, 0.42, 1.24, 1.18, mats.poly, side * 1.39, 3.05, -11.1, 0, 0, side * 0.32);
  }
  // The folded stock: a slim strut from the rear hinge forward to the butt plate, which closes the front ends of both arms.
  bx(g, 0.9, 0.24, 15.3, mats.gun2, 0, 4.14, -3.25);
  for (const side of [-1, 1]) bx(g, 0.36, 0.85, 1.1, mats.gun, side * 0.62, 3.825, 3.75);
  // The plate stays under the front bead, and the SPAS hook curls up from its right end, clear of the sight line.
  bx(g, 3.1, 0.5, 1.3, mats.poly, 0, 4.02, -10.6);
  bx(g, 0.34, 1.2, 0.6, mats.poly, 0.8, 4.7, -10.9);
  bx(g, 0.36, 0.34, 1.9, mats.poly, 0.8, 5.2, -9.95);
  bx(g, 0.32, 0.55, 0.4, mats.poly, 0.8, 4.85, -9.3);
}

function buildShotgun(g: THREE.Group, rig: ReloadRig, geometry: GeometryByFamily['shotgun']): void {
  modelBox(g, geometry.receiver, mats.gun);
  modelBox(g, geometry.barrel, mats.steel);
  modelBox(g, geometry.magazine, mats.gun2);
  if (geometry.stock.kind === 'folded') {
    foldedShotgun(g, geometry.handguard);
    const handle = part(g, 0, 0, 0);
    bx(handle, 1.35, 0.55, 0.82, mats.steel, 2.22, 1.55, -5.3);
    rig.bolt = handle;
    rig.boltPull.set(0, 0, 3);
  } else {
    const pump = part(g, 0, 0, 0);
    rig.bolt = pump;
    rig.boltPull.set(0, 0, 5);
    modelBox(pump, geometry.handguard, mats.limeDim);
    bx(pump, 2.9, 0.5, 7.2, mats.lime, 0, 1.75, -17);
    stock(g, geometry.stock);
  }
  if (rig.dot) reflexSight(g, rig.dot);
  bx(g, 2.2, 5, 2.6, mats[geometry.furniture], 0, -2.4, 3.5, -0.4);
  if (geometry.loadingPort) {
    buildShellPair(g, rig, geometry.receiver, roundRadius(geometry.barrel[0]));
  } else {
    const shell = part(g, -0.5, -2.3, -5);
    shotgunShell(shell, roundRadius(geometry.barrel[0]));
    shell.visible = false;
    rig.shell = shell;
    // The glove sits under and behind the shell, so the round is held at the fingertips and not buried in the hand.
    rig.handTarget.set(-0.5, -4.6, -3.6);
  }
}

/**
 * How each scope glass is built: its lens, whether the tube is open (so the scene shows through), whether a lime ring frames
 * each lens, and the tint over the live picture on the rear lens (tuning values). The coated rifle glass keeps half the green
 * of its old solid teal lens, so the AUG and SG read greener than the clear sniper glass.
 */
const SCOPE_GLASS: Readonly<Record<ScopeGlass, { lens: THREE.Material; open: boolean; ring: boolean; picture: string }>> = {
  coated: { lens: mats.lens, open: false, ring: false, picture: '#9fdcae' },
  green: { lens: mats.scopeGlassDeep, open: true, ring: false, picture: '#d6ffd2' },
  'green-ringed': { lens: mats.scopeGlassRinged, open: true, ring: true, picture: '#d6ffd2' },
};
/** How far a scope's lens sits outside its collar (units), and how far its lime ring sits outside the lens. */
const SCOPE_LENS_OFFSET_UNITS = 1.1;
const SCOPE_RING_OFFSET_UNITS = 1.3;

/** The scope's tube and both collars as one open shell, turned from a profile: the bore stays clear end to end. */
function openScopeShell(g: THREE.Group, radius: number, front: number, rear: number, y: number, z: number): void {
  const bore = radius - 0.2;
  const profile: ReadonlyArray<readonly [number, number]> = [
    [bore, front - 1], [radius + 0.4, front - 1], [radius + 0.4, front + 1], [radius, front + 1],
    [radius, rear - 1], [radius + 0.2, rear - 1], [radius + 0.2, rear + 1], [bore, rear + 1], [bore, front - 1],
  ];
  const geometry = new THREE.LatheGeometry(profile.map(([r, at]) => new THREE.Vector2(r, at - z)), 14);
  geometry.rotateX(Math.PI / 2);
  const shell = new THREE.Mesh(geometry, mats.scopeShell);
  shell.position.set(0, y, z);
  g.add(shell);
}

/** A lime ring round each lens, merged into one mesh. The front one faces forward and the rear one faces the shooter. */
function scopeRings(g: THREE.Group, radius: number, front: number, rear: number, y: number): void {
  const rings = [front - SCOPE_RING_OFFSET_UNITS, rear + SCOPE_RING_OFFSET_UNITS].map((at, i) =>
    new THREE.RingGeometry(radius - 0.35, radius + 0.1, 14).rotateY(i === 0 ? Math.PI : 0).translate(0, y, at));
  const merged = mergeGeometries(rings);
  for (const ring of rings) ring.dispose();
  if (merged) g.add(new THREE.Mesh(merged, mats.lime));
}

/**
 * Maps a flat-capped cylinder's picture onto the cap that faces the shooter, upright and unmirrored: u follows the gun's x and v its up.
 * The stock cap UVs turn with the cylinder's own axes, which the quarter turn that lays it along the barrel leaves on their side.
 */
function faceCapUvs(geometry: THREE.BufferGeometry, radius: number): void {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / (2 * radius) + 0.5, 0.5 - position.getZ(i) / (2 * radius));
  uv.needsUpdate = true;
}

/** A scope on its mount, which stands on the receiver and reaches up into the tube (or, on an open one, up to the tube's underside). */
function scope(g: THREE.Group, shape: CylinderShape, receiver: BoxShape, glass: ScopeGlass): THREE.Mesh {
  const [radius, length, y, z] = shape;
  const front = z - length / 2;
  const rear = z + length / 2;
  const look = SCOPE_GLASS[glass];
  if (look.open) openScopeShell(g, radius, front, rear, y, z);
  else {
    modelCylinder(g, shape, mats.gun);
    cyl(g, radius + 0.4, 2, mats.gun2, 0, y, front);
    cyl(g, radius + 0.2, 2, mats.gun2, 0, y, rear);
  }
  cyl(g, radius + 0.1, 0.3, look.lens, 0, y, front - SCOPE_LENS_OFFSET_UNITS);
  const rearLens = cyl(g, radius - 0.1, 0.3, look.lens, 0, y, rear + SCOPE_LENS_OFFSET_UNITS);
  faceCapUvs(rearLens.geometry, radius - 0.1);
  if (look.ring) scopeRings(g, radius, front, rear, y);
  post(g, receiver, 0, z, 1.2, 1.6, look.open ? y - radius + 0.1 : y - 0.6, mats.gun);
  return rearLens;
}

function buildSniper(g: THREE.Group, rig: ReloadRig, geometry: GeometryByFamily['sniper']): void {
  modelBox(g, geometry.receiver, mats.gun);
  modelBox(g, geometry.barrel, mats.steel);
  const [barrelWidth, , length, barrelY, barrelZ] = geometry.barrel;
  bx(g, 2.6, 2.2, 4.4, mats.gun, 0, barrelY, barrelZ - length / 2 - 1.5);
  // The lime rails lie along the top of the barrel and straddle its two edges, whatever the barrel's width.
  const railY = topOf(geometry.barrel) + RAIL_UNITS / 2;
  for (const side of [-1, 1]) bx(g, RAIL_UNITS, RAIL_UNITS, length - 4, mats.lime, side * barrelWidth / 2, railY, barrelZ + 1);
  if (geometry.handguard) modelBox(g, geometry.handguard, mats.poly);
  rig.scopeLens = scope(g, geometry.optic, geometry.receiver, geometry.glass);
  rig.scopeTint = SCOPE_GLASS[geometry.glass].picture;
  stock(g, geometry.stock);
  const [, , stockLength, stockY, stockZ] = geometry.stock.shape;
  if (geometry.stock.kind === 'fixed') bx(g, 3.1, 1.2, stockLength - 4, mats.lime, 0, stockY + 1, stockZ);
  bx(g, 2.2, 5, 2.6, mats.poly, 0, -2.2, 2, -0.3);
  if (geometry.clip) buildClip(g, rig, geometry.clip, roundRadius(geometry.barrel[0]));
  const boltHandle = part(g, 0, 0, 0);
  // A clip-fed action is seen open: the bolt's body slides back out of the receiver.
  if (geometry.clip) bx(boltHandle, 1.3, 1.1, 7, mats.steel, -0.3, geometry.clip[1] - 0.45, 0.2);
  if (geometry.action === 'self-loading') {
    bx(boltHandle, 1.3, 1.1, 3, mats.steel, 1.9, 2.6, -5);
    rig.supportBoltGrip = new THREE.Vector3(2.4, 2.6, -5);
    rig.boltPull.set(0, 0, 4.5);
    rig.boltLift = HANDLE_NOTCH_UNITS;
  } else {
    bx(boltHandle, 2.6, 0.8, 0.8, mats.steel, 2, 2.6, 1.5);
    bx(boltHandle, 1.1, 1.1, 1.1, mats.steel, 3.4, 2.6, 1.5);
    rig.boltPull.set(0, 0, 5.5);
    rig.boltLift = 1.8;
    rig.boltGrip = new THREE.Vector3(4.4, 2.2, 1.8);
  }
  const magazine = boxMagazine(g, geometry.magazine, 0, mats.gun2);
  const [magWidth, magHeight, magLength] = geometry.magazine;
  modelBox(magazine, geometry.floorplate ?? [magWidth + 0.1, 0.5, magLength + 0.1, -magHeight / 2 - 0.1, 0], mats.lime);
  // A rifle cartridge lies along z like the shotgun's shell: a long brass case with a tapered neck and a bright rim.
  if (rig.ejectionPort && geometry.action !== 'self-loading') {
    const casing = part(g, rig.ejectionPort.x, rig.ejectionPort.y, rig.ejectionPort.z);
    const radius = roundRadius(geometry.barrel[0]);
    const length = radius * RIFLE_CASE_LENGTH_RADII;
    cyl(casing, radius, length, mats.brass, 0, 0, 0);
    cyl(casing, radius * 0.65, radius * 1.7, mats.brass, 0, 0, -(length + radius * 1.7) / 2);
    cyl(casing, radius * 1.1, 0.35, mats.steel, 0, 0, length / 2 + 0.1);
    casing.visible = false;
    rig.casing = casing;
  }
  rig.magazine = magazine;
  rig.magDown = magDownFor(geometry.magazine[5]);
  rig.bolt = boltHandle;
}

function buildLmg(g: THREE.Group, rig: ReloadRig, geometry: GeometryByFamily['lmg'], beltLinks: number): void {
  modelBox(g, geometry.receiver, mats.gun);
  modelBox(g, geometry.handguard, mats.gun2);
  for (let i = 0; i < 4; i++) bx(g, 2.9, 0.5, 1.6, mats.lime, 0, 3.45, -14 - i * 3.6);
  modelBox(g, geometry.barrel, mats.steel);
  const box = boxMagazine(g, geometry.magazine, -0.6, mats.limeDim);
  bx(box, 4.3, 1, 6.6, mats.lime, 0, 1.8, 0);
  // Carry handle: two short posts and a bridge, open in the middle, so it never walls off the view over the gun.
  bx(g, 1, 1.8, 0.9, mats.gun, 0, 5.4, -1.5);
  bx(g, 1, 1.8, 0.9, mats.gun, 0, 5.4, 2.5);
  bx(g, 1.1, 0.7, 5, mats.gun2, 0, 6.35, 0.5);
  const cover = part(g, 2.3, 4.5, -7.5);
  bx(cover, 4.6, 0.7, 9, mats.gun2, -2.3, 0.35, 0);
  bx(cover, 0.9, 0.18, 9.1, mats.lime, -1, 0.72, 0);
  rig.cover = cover;
  rig.coverOpenRad = -1.75;
  // The panel runs from the hinge out to local x -4.6: the hand takes it just inside that edge, on top.
  rig.coverHandle = new THREE.Vector3(-4.3, 0.7, 0);
  rig.supportHandReach = new THREE.Vector3(-4.5, 4, -6);
  if (beltLinks > 0) {
    const group = part(g, 0, 0, 0);
    const links = Array.from({ length: beltLinks }, () => beltRound(group));
    rig.belt = { group, links };
    placeBelt(links, 0, 1, 0);
  }
  const lmgHandle = part(g, 0, 0, 0);
  bx(lmgHandle, 1.6, 1.4, 3.2, mats.steel, 3.1, 3, -1);
  rig.magazine = box;
  rig.magDown = magDownFor(geometry.magazine[5]);
  rig.bolt = lmgHandle;
  // Once the cover is shut the supporting hand leaves the feed tray for the handle on the right of the receiver.
  rig.supportBoltGrip = new THREE.Vector3(3.9, 3, -1);
  rig.boltPull.set(0, 0, 5);
  stock(g, geometry.stock);
  bx(g, 2.2, 5, 2.6, mats.poly, 0, -2.6, 3, -0.3);
  bx(g, 0.5, 8, 0.5, mats.steel, 1.2, -2.5, -24, 0.4, 0, 0.25);
  bx(g, 0.5, 8, 0.5, mats.steel, -1.2, -2.5, -24, 0.4, 0, -0.25);
}

function buildMelee(g: THREE.Group, skin: WeaponSkin): void {
  if (skin !== 'standard') {
    toyHammer(g);
    return;
  }
  // Upright shaft: grip at the origin, shared by first- and third-person hands.
  bx(g, 1.8, 19, 1.8, mats.wood, 0, 2.5, 0);
  bx(g, 2.2, 10, 2.2, mats.poly, 0, -1.6, 0);
  for (const y of [-5.5, -3.5, -1.5, 0.5, 2.5]) bx(g, 2.35, 0.45, 2.35, mats.gun2, 0, y, 0);
  bx(g, 3, 1.8, 3, mats.steel, 0, -7, 0);
  bx(g, 3.6, 2, 3.6, mats.gun2, 0, 11.5, 0);
  bx(g, 12, 7, 7, mats.steel, 0, 16, 0);
  bx(g, 2, 7.6, 7.6, mats.gun2, -6, 16, 0);
  bx(g, 2, 7.6, 7.6, mats.gun2, 6, 16, 0);
  for (const x of [-3.8, 3.8]) bx(g, 0.7, 7.25, 7.25, mats.lime, x, 16, 0);
  for (const z of [-3.55, 3.55]) {
    bx(g, 3.4, 0.55, 0.16, mats.lime, 0, 16.7, z);
    bx(g, 0.55, 3, 0.16, mats.lime, 0, 15.9, z);
  }
}

/** A carry handle: a bridge over the gun on two legs. Each leg stands on the body under it, the receiver or the handguard. */
function carryHandle(g: THREE.Group, { span, z }: CarryOptic, bodies: readonly BoxShape[], sightTop: number): void {
  bx(g, 1, 0.65, span, mats.gun, 0, sightTop - 0.325, z);
  for (const end of [-1, 1]) {
    const legZ = z + end * (span - 1.25) / 2;
    post(g, bodyUnder(bodies, legZ), 0, legZ, 1.15, 1.25, sightTop - 0.35, mats.gun);
  }
}

/** The flat-top rail's rib width across the gun, its thickness and how far apart the ribs stand (model units). */
const FLAT_TOP_WIDTH_UNITS = 1.7;
const FLAT_TOP_RIB_UNITS = 0.5;
const FLAT_TOP_RIB_THICKNESS_UNITS = 0.35;
const FLAT_TOP_PITCH_UNITS = 1.1;
/** How far the front sight's post rises over the barrel, and its width (model units). It stays under the reflex window's lower edge. */
const FRONT_SIGHT_POST_TOP_UNITS = 4.1;
const FRONT_SIGHT_POST_WIDTH_UNITS = 0.35;

/**
 * An M4's flat top: a slotted rail along the receiver and the handguard (one merged mesh of ribs on a thin spine), and a gas block with
 * the front sight post and its two wings on the barrel. The ribs stand on the lower of the two tops, so the rail is one piece with the gun.
 */
function flatTop(g: THREE.Group, geometry: GeometryByFamily['rifle'], { from, to, sightZ }: FlatTop): void {
  const base = Math.min(topOf(geometry.receiver), topOf(geometry.handguard));
  const pieces: THREE.BufferGeometry[] = [];
  for (let at = from; at - FLAT_TOP_RIB_UNITS >= to; at -= FLAT_TOP_PITCH_UNITS) {
    pieces.push(new THREE.BoxGeometry(FLAT_TOP_WIDTH_UNITS, FLAT_TOP_RIB_THICKNESS_UNITS, FLAT_TOP_RIB_UNITS)
      .translate(0, base + FLAT_TOP_RIB_THICKNESS_UNITS / 2, at - FLAT_TOP_RIB_UNITS / 2));
  }
  pieces.push(new THREE.BoxGeometry(FLAT_TOP_WIDTH_UNITS - 0.6, FLAT_TOP_RIB_THICKNESS_UNITS - 0.1, from - to)
    .translate(0, base + (FLAT_TOP_RIB_THICKNESS_UNITS - 0.1) / 2, (from + to) / 2));
  const rail = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  if (rail) g.add(new THREE.Mesh(rail, mats.gun2));
  const barrelTop = topOf(geometry.barrel);
  bx(g, 1.5, 1, 2, mats.gun, 0, barrelTop + 0.3, sightZ);
  const postBase = barrelTop + 0.8;
  bx(g, FRONT_SIGHT_POST_WIDTH_UNITS, FRONT_SIGHT_POST_TOP_UNITS - postBase, FRONT_SIGHT_POST_WIDTH_UNITS, mats.gun2, 0, (postBase + FRONT_SIGHT_POST_TOP_UNITS) / 2, sightZ);
  for (const side of [-1, 1]) bx(g, 0.25, 1, 0.7, mats.gun2, side * 0.5, postBase + 0.5, sightZ);
}

/** The five rounds of a stripper clip: how many, and the gap between two of them along the gun (model units, tuning values). */
const CLIP_ROUNDS = { count: 5, gap: 0.08 } as const;

/** A stripper clip: five cartridges standing side by side on a steel strip, broad side to the gun's flank. Hidden until the reload shows it. */
function buildClip(g: THREE.Group, rig: ReloadRig, [x, y, z]: [number, number, number], radius: number): void {
  const clip = part(g, x, y, z);
  const { count, gap } = CLIP_ROUNDS;
  const pitch = 2 * radius + gap;
  const caseLength = radius * RIFLE_CASE_LENGTH_RADII;
  const neckLength = radius * 2;
  bx(clip, 1.9, 0.9, count * pitch + 0.6, mats.steel, 0, 0, 0);
  const rounds = part(clip, 0, 0.45, 0);
  for (let i = 0; i < count; i++) {
    const z = (i - (count - 1) / 2) * pitch;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, caseLength, 12), mats.cartridge);
    body.position.set(0, caseLength / 2, z);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.25, radius * 0.85, neckLength, 12), mats.cartridge);
    neck.position.set(0, caseLength + neckLength / 2, z);
    rounds.add(body, neck);
  }
  rig.clipRounds = rounds;
  // The thumb on top of the rounds, hooked up behind them from the hand at the end of the strip.
  const thumbTop = 0.45 + caseLength + neckLength + 0.6;
  const thumb = part(clip, 0, 0, 0);
  bx(thumb, 2.2, 1.5, 5.4, mats.glove, 0.2, thumbTop, 2.4);
  bx(thumb, 1.4, thumbTop, 1.5, mats.glove, 0.8, thumbTop / 2, count * pitch * 0.5 + 1);
  rig.clipThumb = thumb;
  rig.clipGrip = new THREE.Vector3(1, -0.4, count * pitch * 0.5 + 2.2);
  clip.visible = false;
  rig.clip = clip;
  rig.clipRest = new THREE.Vector3(x, y, z);
}

/** How far to the left of the seated magazine its clamped twin stands, and the names of the rounds showing at a feed end. */
const TWIN_OFFSET_UNITS = 2.7;
export const PAIR_ROUNDS = { rest: 'rounds-rest', flipped: 'rounds-flipped' } as const;

/**
 * Clamps a second magazine, upside down, beside the one in `mag`, and moves `mag`'s origin to the middle of the pair, so a turn
 * of half a circle about the barrel axis swaps the two exactly. Only the twin's rounds show at rest; the fresh pair the viewmodel
 * carries in shows them on the magazine going into the well instead (`PAIR_ROUNDS`).
 */
function clampPair(mag: THREE.Group): void {
  const inner = new THREE.Group();
  inner.add(...mag.children);
  const box = new THREE.Box3().setFromObject(inner);
  const centre = new THREE.Vector3(-TWIN_OFFSET_UNITS / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2);
  const twin = inner.clone();
  twin.rotation.z = Math.PI;
  twin.position.set(-TWIN_OFFSET_UNITS, 2 * centre.y, 0);
  const rounds = (name: string, x: number, y: number): THREE.Mesh => {
    const mesh = bx(inner, 1.4, 0.7, 2.2, mats.brass, x, y, 0);
    mesh.name = name;
    return mesh;
  };
  rounds(PAIR_ROUNDS.rest, -TWIN_OFFSET_UNITS, 2 * centre.y - box.max.y - 0.3);
  rounds(PAIR_ROUNDS.flipped, 0, box.max.y + 0.3).visible = false;
  // The clamp itself, a band round both.
  bx(inner, TWIN_OFFSET_UNITS + 2.8, 1.1, 3.9, mats.lime, centre.x, centre.y, centre.z);
  inner.add(twin);
  inner.position.copy(centre).negate();
  mag.add(inner);
  mag.position.add(centre.applyEuler(mag.rotation));
}

/** The top charging handle's width (wider than the receiver, so its ends show from the side) and its centre above the receiver. */
const TOP_HANDLE_WIDTH_UNITS = 5.6;
const TOP_HANDLE_RISE_UNITS = 0.25;

/** How far a rifle's charging handle travels, in model units (tuning value). */
const HANDLE_PULL_UNITS = 4.5;
/** Where the Forja R7's pin rests and how far its slot reaches round it, in model units (tuning values). */
const PIN_REST_Z = -5.4;
const PIN_SLOT_EDGE_UNITS = 0.55;

/** A round pin with a knob, standing out of a dark slot on the left face of the receiver. The slot is as long as its travel. */
function leftPin(g: THREE.Group, handle: THREE.Group, face: number, y: number): void {
  bx(g, 0.1, PIN_SLOT_EDGE_UNITS * 2, HANDLE_PULL_UNITS + PIN_SLOT_EDGE_UNITS * 2, mats.slot, face - 0.02, y, PIN_REST_Z + HANDLE_PULL_UNITS / 2);
  cyl(handle, 0.42, 2.2, mats.steel, face - 0.8, y, PIN_REST_Z).rotation.set(0, 0, Math.PI / 2);
  cyl(handle, 0.72, 0.8, mats.steel, face - 1.7, y, PIN_REST_Z).rotation.set(0, 0, Math.PI / 2);
}

function buildRifle(g: THREE.Group, rig: ReloadRig, geometry: GeometryByFamily['rifle']): void {
  modelBox(g, geometry.receiver, mats.gun);
  modelBox(g, geometry.handguard, mats[geometry.furniture]);
  const [guardWidth, , guardLength, guardY, guardZ] = geometry.handguard;
  modelBox(g, geometry.handguardTrim ?? [guardWidth + 0.1, 0.6, guardLength - 2, guardY + 1.2, guardZ], mats.lime);
  if (geometry.foregrip) modelBox(g, geometry.foregrip, mats[geometry.furniture], -0.15);
  modelBox(g, geometry.barrel, mats.steel);
  const [, , barrelLength, barrelY, barrelZ] = geometry.barrel;
  bx(g, 1.8, 1.8, 2.6, mats.gun, 0, barrelY, barrelZ - barrelLength / 2 - 0.5);
  if (geometry.flatTop) flatTop(g, geometry, geometry.flatTop);
  const { magazine } = geometry;
  if (magazine.kind === 'curved') {
    const mag = part(g, 0, magazine.y, magazine.z, magazine.pitch);
    const mesh = magazine.curve === 1 ? rifleMagazineGeo : curvedMagazineGeometry(magazine.curve);
    mag.add(new THREE.Mesh(mesh, mats.gun2));
    bx(mag, 2.5, 0.45, 3.5, mats.lime, 0, -8.35, -1.85 * magazine.curve, -0.32 * magazine.curve);
    if (magazine.clamped) clampPair(mag);
    rig.magazine = mag;
    rig.magDown = magDownFor(magazine.pitch);
  } else {
    rig.magazine = boxMagazine(g, magazine.shape, 0, mats.gun2);
    rig.magDown = magDownFor(magazine.shape[5]);
  }
  if (geometry.clip) buildClip(g, rig, geometry.clip, roundRadius(geometry.barrel[0]));
  bx(g, 2.2, 5, 2.6, mats.poly, 0, -2.2, 0, -0.3);
  stock(g, geometry.stock);
  const [stockWidth, , stockLength, stockY, stockZ] = geometry.stock.shape;
  if (geometry.stock.kind === 'fixed') {
    // The trim starts at the receiver's back face: inside the receiver its sides would share the receiver's planes (Vidar).
    const receiverBack = geometry.receiver[4] + geometry.receiver[2] / 2;
    const rear = stockZ + (stockLength - 2) / 2;
    const front = Math.max(stockZ - (stockLength - 2) / 2, receiverBack);
    bx(g, stockWidth + 0.1, 0.6, rear - front, mats.lime, 0, stockY + 1.5, (rear + front) / 2);
  }
  const { optic } = geometry;
  if (rig.dot) reflexSight(g, rig.dot);
  else if (optic === 'iron') post(g, geometry.handguard, 0, guardZ, 0.5, 0.5, rig.sightTop, mats.gun);
  else if (optic !== 'none') {
    if (optic.kind === 'scope') {
      rig.scopeLens = scope(g, optic.shape, geometry.receiver, 'coated');
      rig.scopeTint = SCOPE_GLASS.coated.picture;
    }
    else carryHandle(g, optic, [geometry.receiver, geometry.handguard], rig.sightTop);
  }
  const rifleHandle = part(g, 0, 0, 0);
  const { topHandle, leftPinY } = geometry;
  const [receiverWidth, receiverHeight, , receiverY] = geometry.receiver;
  // Kept below the sight line: it rests on the receiver's top, sunk a little so no face is shared.
  const handleY = receiverY + receiverHeight / 2 + TOP_HANDLE_RISE_UNITS;
  if (leftPinY !== undefined) leftPin(g, rifleHandle, -receiverWidth / 2, leftPinY);
  else if (topHandle === undefined) bx(rifleHandle, 1.3, 1.1, 3, mats.steel, 1.9, 2.6, -5);
  else bx(rifleHandle, TOP_HANDLE_WIDTH_UNITS, 0.7, 1.8, mats.lime, 0, handleY, topHandle);
  rig.bolt = rifleHandle;
  // The handle sits between both hands: the supporting hand reaches it over the magazine well, and a bullpup's shooting hand
  // can come off the grip for it instead. It lifts into its notch on the guns whose style draws it that way.
  // The glove takes the pin from under it, so the pin shows above the hand from the eye.
  const grip = leftPinY !== undefined ? [-receiverWidth / 2 - 1.2, leftPinY - 2.5, PIN_REST_Z + 0.8] as const
    : topHandle === undefined ? [2.4, 2.6, -5] as const : [-TOP_HANDLE_WIDTH_UNITS / 2 - 0.8, handleY, topHandle] as const;
  rig.supportBoltGrip = new THREE.Vector3(...grip);
  rig.boltGrip = new THREE.Vector3(...grip);
  rig.boltLift = HANDLE_NOTCH_UNITS;
  rig.boltPull.set(0, 0, HANDLE_PULL_UNITS);
}

export function buildWeapon(id: WeaponId, beltLinks = 0, skin: WeaponSkin = 'standard'): WeaponModel {
  const right = buildSingleWeapon(id, beltLinks, skin);
  const dual = right.spec.dual;
  if (!dual) return right;
  const left = buildSingleWeapon(id, beltLinks, skin);
  const { offset, mirrorX } = pistolPlacement(1, dual.leftOffset);
  left.group.position.fromArray(offset);
  left.group.scale.x = mirrorX;
  const group = new THREE.Group();
  group.name = right.group.name;
  group.add(right.group, left.group);
  return { ...right, group, pistols: [right, left] };
}

export function buildSingleWeapon(id: WeaponId, beltLinks = 0, skin: WeaponSkin = 'standard'): WeaponModel {
  const g = new THREE.Group();
  const spec = renderSpec(id);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(...spec.muzzle);
  g.name = `weapon:${id}:${spec.family}`;
  const rig: ReloadRig = {
    muzzle,
    ejectionPort: spec.casing ? new THREE.Vector3(...spec.casing.port) : null,
    supportGrip: new THREE.Vector3(...(spec.supportGrip ?? DEFAULT_SUPPORT_GRIP)),
    magazineGrip: spec.magazineGrip ? new THREE.Vector3(...spec.magazineGrip) : null,
    sightTop: spec.sightTop,
    dot: spec.dot ?? null,
    magazine: null,
    clip: null,
    clipRest: null,
    clipRounds: null,
    clipGrip: null,
    clipThumb: null,
    shellFingers: null,
    shellPair: null,
    shellStroke: 0,
    magDown: new THREE.Vector3(0, -1, 0),
    bolt: null,
    boltPull: new THREE.Vector3(),
    boltLift: 0,
    boltGrip: null,
    supportBoltGrip: null,
    shell: null,
    casing: null,
    handTarget: new THREE.Vector3(),
    supportHandReach: null,
    cover: null,
    coverOpenRad: 0,
    coverHandle: null,
    drum: null,
    belt: null,
    ammo: null,
    scopeLens: null,
    scopeTint: SCOPE_GLASS.green.picture,
  };
  switch (spec.family) {
    case 'special':
      if (id === WEAPON.SHIELD) buildShield(g, skin);
      else buildSpecial(g, rig, skin);
      break;
    case 'revolver':
      buildRevolver(g, rig, spec.geometry, spec.sightTop);
      break;
    case 'pistol':
      buildPistol(g, rig, spec.geometry);
      break;
    case 'smg':
      buildSmg(g, rig, spec.geometry);
      break;
    case 'shotgun':
      buildShotgun(g, rig, spec.geometry);
      break;
    case 'sniper':
      buildSniper(g, rig, spec.geometry);
      break;
    case 'lmg':
      buildLmg(g, rig, spec.geometry, beltLinks);
      break;
    case 'melee':
      buildMelee(g, skin);
      break;
    case 'rifle':
      buildRifle(g, rig, spec.geometry);
      break;
    default: {
      const unhandled: never = spec;
      throw new Error(`No model builder for weapon ${id}: ${String(unhandled)}`);
    }
  }
  for (const block of spec.sights ?? []) addBlock(g, block);
  // The toy hammer has no steel head to engrave, so its marks stay off.
  const isToyHammer = spec.family === 'melee' && skin !== 'standard';
  for (const mark of isToyHammer ? [] : spec.runes ?? []) {
    engraveRune(g, mark.engrave, mark.size, mark.x, mark.y, mark.z, mark.side, skin === 'carrapeta' ? mats.runeGold : mats.rune);
  }
  const mount = ammoPipsOf(spec);
  const { mag } = weaponDef(id);
  if (mount && mag > 0) rig.ammo = buildAmmoPips(g, mount, ammoPipCount(mag));
  g.add(muzzle);
  if (skin === 'carrapeta' && spec.family !== 'melee' && spec.family !== 'special') gild(g);
  if (rig.magazine) rig.handTarget.copy(rig.magazine.position).add(new THREE.Vector3(0, -3.2, 0));
  if (rig.supportHandReach) rig.handTarget.copy(rig.supportHandReach);
  // Every magazine is carried in by the supporting hand, so a gun whose spec names no hold gets one off its own magazine.
  if (rig.magazine && !rig.magazineGrip) rig.magazineGrip = defaultMagazineGrip(localBox(rig.magazine));
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return { id, family: spec.family, spec, group: g, muzzle, rig };
}
