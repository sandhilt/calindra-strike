import * as THREE from 'three';
import { scale } from '../../../../shared/src/maps/base/geometry.ts';
import { PIPE_POSTS } from '../../../../shared/src/maps/base/pieces.ts';
import type { Box } from '@calindra-strike/shared';
import { COOLING_TOWERS } from './base-desert-layout.ts';
import { ColoredBuilder, createPuffTexture } from './base-hazard-shared.ts';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';

/**
 * The yard pieces of the Base Militar that the preview has and the map does not carry: four hyperboloid cooling towers
 * with their vapour, drawn from the preview's own tower (`MD.coolingTower`). Look-only: the towers stand beyond the
 * desert's walkable edge, on the sand that the sealed outer wall closes off, so nobody can stand inside them.
 */

/** Preview units; x and z go to game units by `scale`, y stays as it is. */
const THROAT_Y = 680;
const THROAT_RADIUS = 160;
const HYPERBOLA_B = 417;
const TOWER_TOP_Y = 896;
const TOWER_SHELL_BOTTOM_Y = 66;
const RIB_COUNT = 24;
const RIB_SEGMENTS = 12;
const RIB_WIDTH_UNITS = 9;
const RIB_DEPTH_UNITS = 7.7;
const RIB_BOTTOM_Y = 72;
const RIB_TOP_Y = 888;
const STRUT_PAIRS = 24;
const STRUT_BOTTOM_Y = 10;
const STRUT_TOP_Y = 70;
const STRUT_RADIUS_UNITS = 5;
const BEACON_RADIUS_UNITS = 4.5;


const SHELL_COLOR = 0x6f746d;
const RIB_COLOR = 0x7b8079;
const STRUT_COLOR = 0x4f544f;
const BASIN_COLOR = 0x5a605b;
const MAST_COLOR = 0x8b9490;
const BEACON_COLOR = 0xc3221a;
const STEEL_COLOR = 0x3f4541;
const PALLET_COLOR = 0x8b6a3c;
const CARTON_COLOR = 0xb98d52;
const PALLET_HEIGHT_UNITS = 8;
const CARTON_HEIGHT_UNITS = 16;
/** Air between cargo and its pallet, and between the cartons: touching faces would z-fight. */
const CARGO_GAP_UNITS = 1.2;
const CANOPY_COLOR = 0x5b6b3b;
const DISH_COLOR = 0xaeb6b0;
const LAMP_COLOR = 0xdfeaff;

const STEAM_COLOR = '#a9b8c2';
const STEAM_PUFFS = 5;
const STEAM_RATE_PER_S = 0.03;
const STEAM_DRIFT_UNITS = scale(260);
const STEAM_TOP_Y = 880;
const STEAM_RISE_UNITS = 620;
const STEAM_SIZE_MIN_UNITS = scale(300);
const STEAM_SIZE_GROWTH_UNITS = scale(620);
const STEAM_PEAK_OPACITY = 0.32;

/** The preview's hyperbola: the radius of the tower's shell at height `y` (preview units). */
function towerRadius(y: number): number {
  const d = (y - THROAT_Y) / HYPERBOLA_B;
  return THROAT_RADIUS * Math.sqrt(1 + d * d);
}

/** Horizontal game units of the shell at height `y`. */
const radiusAt = (y: number): number => scale(towerRadius(y));

function shellLathe(): THREE.BufferGeometry {
  const points = [
    new THREE.Vector2(radiusAt(TOWER_SHELL_BOTTOM_Y) - scale(8), TOWER_SHELL_BOTTOM_Y),
    new THREE.Vector2(radiusAt(TOWER_SHELL_BOTTOM_Y) + scale(5), TOWER_SHELL_BOTTOM_Y),
  ];
  for (let i = 0; i <= 18; i++) {
    const y = 70 + (i / 18) * (890 - 70);
    points.push(new THREE.Vector2(radiusAt(y), y));
  }
  const rim = radiusAt(TOWER_TOP_Y);
  points.push(new THREE.Vector2(rim + scale(8), 892), new THREE.Vector2(rim + scale(8), TOWER_TOP_Y), new THREE.Vector2(rim - scale(6), TOWER_TOP_Y));
  return new THREE.LatheGeometry(points, 36);
}

/** The cold-water basin at the foot, a hollow ring that the struts stand on. */
function basinLathe(): THREE.BufferGeometry {
  const foot = radiusAt(10);
  return new THREE.LatheGeometry([
    [foot - scale(12), 0], [foot + scale(8), 0], [foot + scale(8), 16], [foot - scale(4), 16], [foot - scale(4), 4], [0.5, 4],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 32);
}

/** One wind rib: a box that lies along the shell between two heights, standing out from it. */
function addRib(b: ColoredBuilder, angle: number, y0: number, y1: number, offset: THREE.Matrix4): void {
  const [radial, up] = [new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)), new THREE.Vector3(0, 1, 0)];
  const r0 = radiusAt(y0);
  const r1 = radiusAt(y1);
  const along = new THREE.Vector3().addScaledVector(radial, r1 - r0).addScaledVector(up, y1 - y0);
  const length = along.length();
  along.normalize();
  const tangent = new THREE.Vector3(-radial.z, 0, radial.x);
  const depth = new THREE.Vector3().crossVectors(tangent, along);
  const centre = new THREE.Vector3().addScaledVector(radial, (r0 + r1) / 2).addScaledVector(up, (y0 + y1) / 2);
  const basis = new THREE.Matrix4().makeBasis(tangent, along, depth).setPosition(centre);
  const box = new THREE.BoxGeometry(RIB_WIDTH_UNITS, length, RIB_DEPTH_UNITS);
  b.addMatrix(box, RIB_COLOR, basis.premultiply(offset));
}

/** A strut joins the basin to the lintel, slanted outward at the same angle as the tower's cross-bracing. */
function addStrut(b: ColoredBuilder, from: THREE.Vector3, to: THREE.Vector3, offset: THREE.Matrix4): void {
  const diff = new THREE.Vector3().subVectors(to, from);
  const cylinder = new THREE.CylinderGeometry(STRUT_RADIUS_UNITS, STRUT_RADIUS_UNITS, diff.length(), 6);
  const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
  const middle = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
  const matrix = new THREE.Matrix4().compose(middle, orientation, new THREE.Vector3(1, 1, 1));
  b.addMatrix(cylinder, STRUT_COLOR, matrix.premultiply(offset));
}

function addCoolingTower(body: ColoredBuilder, lit: ColoredBuilder, cx: number, cz: number): void {
  const place = new THREE.Matrix4().makeTranslation(cx, -1, cz);
  body.addMatrix(shellLathe(), SHELL_COLOR, place);
  body.addMatrix(basinLathe(), BASIN_COLOR, place);
  body.addMatrix(new THREE.CylinderGeometry(radiusAt(84) - scale(12), radiusAt(84) - scale(12), 4, 24), BASIN_COLOR,
    new THREE.Matrix4().makeTranslation(cx, 84, cz));

  const step = (TOWER_TOP_Y - RIB_BOTTOM_Y) / RIB_SEGMENTS;
  const ribSpan = RIB_TOP_Y - RIB_BOTTOM_Y;
  for (let rib = 0; rib < RIB_COUNT; rib++) {
    for (let s = 0; s < RIB_SEGMENTS; s++) {
      const y0 = RIB_BOTTOM_Y + (s / RIB_SEGMENTS) * ribSpan;
      addRib(body, (rib / RIB_COUNT) * Math.PI * 2, y0, y0 + step, place);
    }
  }

  const foot = radiusAt(STRUT_BOTTOM_Y);
  const lintel = radiusAt(STRUT_TOP_Y);
  const pitch = (Math.PI * 2) / STRUT_PAIRS;
  for (let i = 0; i < STRUT_PAIRS; i++) {
    const mid = i * pitch;
    const bottom = new THREE.Vector3(Math.cos(mid) * foot, STRUT_BOTTOM_Y, Math.sin(mid) * foot);
    for (const side of [-0.46, 0.46]) {
      const a = mid + side * pitch;
      const top = new THREE.Vector3(Math.cos(a) * lintel, STRUT_TOP_Y, Math.sin(a) * lintel);
      addStrut(body, bottom, top, place);
    }
  }

  const rimRadius = radiusAt(TOWER_TOP_Y) + scale(4);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const x = cx + Math.cos(a) * rimRadius;
    const z = cz + Math.sin(a) * rimRadius;
    body.addMatrix(new THREE.CylinderGeometry(scale(1), scale(1.3), 4, 6), MAST_COLOR, new THREE.Matrix4().makeTranslation(x, 895.5, z));
    lit.addMatrix(new THREE.SphereGeometry(BEACON_RADIUS_UNITS, 8, 6), BEACON_COLOR, new THREE.Matrix4().makeTranslation(x, 896.8, z));
  }
}

/** The preview's spots are in its own units: x and z go to game units by the map's factor, y stays. */
const TO_GAME = new THREE.Matrix4().makeScale(scale(1), 1, scale(1));
const DISH_SPIN_RAD_PER_S = 0.7;

/** Each yard piece is authored once, for the half at `side` = 1, and drawn again turned half a circle for `side` = -1. */
const SIDES = [1, -1] as const;
type Side = (typeof SIDES)[number];

/** Where a piece stands in the preview's units, and the yaw of the half it belongs to (the preview's `at(..., h)`). */
interface Placement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

function placeOn(side: Side, x: number, y: number, z: number): Placement {
  return { x: x * side, y, z: z * side, yaw: side > 0 ? 0 : Math.PI };
}

/** The transform from a piece's own preview units to the game, for a piece standing at `place`. */
function toWorld(place: Placement, piece: THREE.Matrix4 = new THREE.Matrix4()): THREE.Matrix4 {
  return TO_GAME.clone()
    .multiply(new THREE.Matrix4().makeTranslation(place.x, place.y, place.z))
    .multiply(new THREE.Matrix4().makeRotationY(place.yaw))
    .multiply(piece);
}

const at = (x: number, y: number, z: number): THREE.Matrix4 => new THREE.Matrix4().makeTranslation(x, y, z);

/** A yard light pole with its arm and a lit head, on each half of the yard. */
function addLightPoles(body: ColoredBuilder, lit: ColoredBuilder): void {
  for (const side of SIDES) {
    const place = placeOn(side, -30, 0, -660);
    body.addMatrix(new THREE.CylinderGeometry(4, 6, 210, 8), STEEL_COLOR, toWorld(place, at(0, 105, 0)));
    body.addMatrix(new THREE.BoxGeometry(70, 5, 5), STEEL_COLOR, toWorld(place, at(-28, 208, 0)));
    lit.addMatrix(new THREE.BoxGeometry(34, 5, 14), LAMP_COLOR, toWorld(place, at(-52, 203, 0)));
  }
}

/**
 * The goods on a crate: a wooden pallet under a stack of cartons, filling the crate's footprint and height. The crate itself
 * is solid and not drawn (`hidden` in `shell.ts`), so this is its only look.
 */
function addPalletCargo(b: ColoredBuilder, crate: Box): void {
  const width = crate.max.x - crate.min.x;
  const depth = crate.max.z - crate.min.z;
  const centreX = (crate.min.x + crate.max.x) / 2;
  const centreZ = (crate.min.z + crate.max.z) / 2;
  const base = crate.min.y;
  b.box(width, PALLET_HEIGHT_UNITS, depth, PALLET_COLOR, { x: centreX, y: base + PALLET_HEIGHT_UNITS / 2, z: centreZ });
  const cargoTop = base + PALLET_HEIGHT_UNITS + CARGO_GAP_UNITS;
  const layers = Math.max(1, Math.round((crate.max.y - cargoTop) / CARTON_HEIGHT_UNITS));
  const layerHeight = (crate.max.y - cargoTop) / layers;
  for (let layer = 0; layer < layers; layer++) {
    for (const [i, j] of [[0, 0], [0, 1], [1, 0], [1, 1]] as const) {
      b.box(width / 2 - CARGO_GAP_UNITS, layerHeight - CARGO_GAP_UNITS, depth / 2 - CARGO_GAP_UNITS, CARTON_COLOR, {
        x: centreX + (i - 0.5) * width / 2,
        y: cargoTop + (layer + 0.5) * layerHeight,
        z: centreZ + (j - 0.5) * depth / 2,
      });
    }
  }
}

/** The canopy on four posts, standing on the stair block's roof: the posts are thin and the roof sits above head height. */
function addCanopy(body: ColoredBuilder): void {
  for (const side of SIDES) {
    const place = placeOn(side, 1104, 96, -816);
    for (const dx of [-88, 88]) {
      for (const dz of [-88, 88]) {
        body.addMatrix(new THREE.BoxGeometry(7, 110, 7), STEEL_COLOR, toWorld(place, at(dx, 55, dz)));
      }
    }
    body.addMatrix(new THREE.BoxGeometry(176, 5, 5), CANOPY_COLOR, toWorld(place, at(0, 40, -88)));
    body.addMatrix(new THREE.BoxGeometry(5, 5, 176), CANOPY_COLOR, toWorld(place, at(88, 40, 0)));
    const pyramid = at(0, 130, 0).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4));
    body.addMatrix(new THREE.ConeGeometry(150, 40, 4), CANOPY_COLOR, toWorld(place, pyramid));
  }
}

/** A satellite dish on its mast, in game units around its own foot: it turns on the mast, so it is drawn as its own mesh. */
function dishGeometry(): THREE.BufferGeometry {
  const bowl: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) bowl.push(new THREE.Vector2(i * 7, i * i * 0.42));
  const tilt = new THREE.Matrix4().makeRotationX(-0.9);
  const dish = new ColoredBuilder();
  dish.addMatrix(new THREE.LatheGeometry(bowl, 28), DISH_COLOR, TO_GAME.clone().multiply(at(0, 52, 0)).multiply(tilt));
  dish.addMatrix(new THREE.CylinderGeometry(4, 7, 50, 8), STEEL_COLOR, TO_GAME.clone().multiply(at(0, 25, 0)));
  dish.addMatrix(new THREE.CylinderGeometry(1, 1, 40, 6), STEEL_COLOR, TO_GAME.clone().multiply(at(0, 66, -18)).multiply(tilt));
  const merged = dish.merge();
  if (!merged) throw new Error('Empty satellite dish');
  return merged;
}

/**
 * The infirmary, authored in game units for the half with z < 0 and turned half a circle for the morgue: a red cross on each
 * side wall and one on the back wall, IV stands between the beds, a monitor on the back wall and blood on the floor.
 */
const CROSS_COLOR = 0xc3221a;
const CROSS_WHITE = 0xdfe6e0;
const SCREEN_COLOR = 0x0c2a22;
const IV_BAG_COLOR = 0xb9e6ff;
const BLOOD_COLOR = 0x3d0d0a;
const CROSS_WIDTH_UNITS = 42;
const CROSS_LIFT_UNITS = 1.2;
const INFIRMARY_WEST_X = -397.5;
const INFIRMARY_BACK_Z = -1825;
const IV_STAND_X_UNITS = [-196, -56, 84, 224] as const;
const IV_Z_UNITS = -1806;
const BLOOD_STAINS: readonly { x: number; z: number; radius: number }[] = [
  { x: -42, z: -1666, radius: 36 }, { x: 84, z: -1624, radius: 25 }, { x: -322, z: -1652, radius: 28 },
];

/** The transform of a piece authored on the half at `side`: the mirror half is the same piece turned half a circle. */
function halfAt(side: Side, x: number, y: number, z: number, yaw = 0): THREE.Matrix4 {
  return new THREE.Matrix4().makeTranslation(x * side, y, z * side)
    .multiply(new THREE.Matrix4().makeRotationY(yaw + (side > 0 ? 0 : Math.PI)));
}

/** A red cross on a white plate; the cross stands a little in front of the plate so the two never z-fight. */
function addCross(lit: ColoredBuilder, side: Side, x: number, y: number, z: number, yaw: number): void {
  const plate = halfAt(side, x, y, z, yaw);
  const size = CROSS_WIDTH_UNITS;
  lit.addMatrix(new THREE.PlaneGeometry(size, size), CROSS_WHITE, plate);
  const front = new THREE.Matrix4().makeTranslation(0, 0, CROSS_LIFT_UNITS);
  lit.addMatrix(new THREE.PlaneGeometry(size * 0.7, size * 0.24), CROSS_COLOR, plate.clone().multiply(front));
  lit.addMatrix(new THREE.PlaneGeometry(size * 0.24, size * 0.7), CROSS_COLOR, plate.clone().multiply(front));
}

function addInfirmary(body: ColoredBuilder, lit: ColoredBuilder, decal: ColoredBuilder): void {
  for (const side of SIDES) {
    addCross(lit, side, INFIRMARY_WEST_X, 126, -1753, Math.PI / 2);
    addCross(lit, side, -INFIRMARY_WEST_X, 126, -1753, -Math.PI / 2);
    addCross(lit, side, -130, 112, INFIRMARY_BACK_Z, 0);
    for (const x of IV_STAND_X_UNITS) {
      const stand = halfAt(side, x, 0, IV_Z_UNITS);
      body.addMatrix(new THREE.CylinderGeometry(1.7, 1.7, 78, 6), STEEL_COLOR, stand.clone().multiply(at(0, 39, 0)));
      lit.addMatrix(new THREE.BoxGeometry(12.6, 14, 5.6), IV_BAG_COLOR, stand.clone().multiply(at(0, 72, 0)));
      lit.addMatrix(new THREE.BoxGeometry(31, 22, 5.6), SCREEN_COLOR, halfAt(side, x - 11, 60, INFIRMARY_BACK_Z + 2.8));
    }
    for (const stain of BLOOD_STAINS) {
      const flat = new THREE.Matrix4().makeTranslation(stain.x * side, 1, stain.z * side)
        .multiply(new THREE.Matrix4().makeRotationY(side > 0 ? 0 : Math.PI))
        .multiply(new THREE.Matrix4().makeScale(1, 1, 0.6))
        .multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
      decal.addMatrix(new THREE.CircleGeometry(stain.radius, 18), BLOOD_COLOR, flat);
    }
  }
}

/**
 * Pipe bridges over the yard, authored in game units from the preview's overhead runs: three pipes from the west wall
 * towards the east, two long ones along the yard's east side on posts. They hang above head height and touch no wall face.
 */
const PIPE_STEEL_COLOR = 0x7f98a3;
const PIPE_RED_COLOR = 0xc8472f;
const PIPE_POST_COLOR = 0x3d4a47;
const PIPE_RUN_X_UNITS = { from: 450, to: 1130 } as const;
const PIPE_RUN_Y_UNITS = { bottom: 128, top: 140 } as const;
/** The three runs, by their centre z and their diameter (preview units scaled to game units). */
const PIPE_RUNS_Z_UNITS = [-210, -246, -283] as const;
const PIPE_RUN_WIDTH_UNITS = 16.8;
const LONG_PIPE_X_UNITS = [1750, 1783.6] as const;
const LONG_PIPE_Y_UNITS = { bottom: 140, top: 154 } as const;
const LONG_PIPE_WIDTH_UNITS = 19.6;
const LONG_PIPE_Z_UNITS = { from: -896, to: 868 } as const;

function addPipeBridges(b: ColoredBuilder): void {
  PIPE_RUNS_Z_UNITS.forEach((z, i) => {
    const colour = i === 1 ? PIPE_RED_COLOR : PIPE_STEEL_COLOR;
    const { from, to } = PIPE_RUN_X_UNITS;
    const { bottom, top } = PIPE_RUN_Y_UNITS;
    b.box(to - from, top - bottom, PIPE_RUN_WIDTH_UNITS, colour, { x: (from + to) / 2, y: (bottom + top) / 2, z });
  });
  const { bottom, top } = LONG_PIPE_Y_UNITS;
  const { from, to } = LONG_PIPE_Z_UNITS;
  for (const x of LONG_PIPE_X_UNITS) {
    b.box(LONG_PIPE_WIDTH_UNITS, top - bottom, to - from, PIPE_STEEL_COLOR, { x, y: (bottom + top) / 2, z: (from + to) / 2 });
  }
  for (const z of PIPE_POSTS.zs) {
    b.box(PIPE_POSTS.width, PIPE_POSTS.height, PIPE_POSTS.width, PIPE_POST_COLOR, { x: PIPE_POSTS.x, y: PIPE_POSTS.height / 2, z });
  }
}

interface SteamPuff {
  readonly sprite: THREE.Sprite;
  readonly x: number;
  readonly z: number;
  t: number;
}

/**
 * The cooling towers of the yard. Static pieces are merged into two meshes, the lit beacons in one; the vapour is one
 * sprite per puff, moved each frame without allocating.
 */
export class BaseYardView {
  readonly group = new THREE.Group();
  private readonly puffs: SteamPuff[] = [];
  private readonly materials = new Set<THREE.Material>();
  private readonly dishes: THREE.Mesh[] = [];
  private readonly puffTexture = createPuffTexture();
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor(crates: readonly Box[], profile: QualityProfile = QUALITY[DEFAULT_QUALITY]) {
    this.group.name = 'base-yard';
    const towers = new ColoredBuilder();
    const fixtures = new ColoredBuilder();
    const lit = new ColoredBuilder();
    for (const [cx, cz] of COOLING_TOWERS) addCoolingTower(towers, lit, cx, cz);
    addLightPoles(fixtures, lit);
    addCanopy(fixtures);
    addPipeBridges(fixtures);
    const blood = new ColoredBuilder();
    addInfirmary(fixtures, lit, blood);
    for (const crate of crates) if (crate.mat === 'crate' && !crate.visible) addPalletCargo(fixtures, crate);
    const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    this.addMesh('yard-towers', towers.merge(), painted);
    this.addMesh('yard-fixtures', fixtures.merge(), painted);
    this.addMesh('yard-lit', lit.merge(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.addMesh('yard-blood', blood.merge(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    this.addDishes();

    this.setQuality(profile);
  }

  /** The vapour of the towers is big see-through sprites, so a tier without `coolingSteam` does not build them. */
  setQuality(profile: QualityProfile): void {
    if (profile.coolingSteam === this.puffs.length > 0) return;
    if (!profile.coolingSteam) {
      this.dropSteam();
      return;
    }
    for (const [cx, cz] of COOLING_TOWERS) {
      for (let i = 0; i < STEAM_PUFFS; i++) {
        const material = new THREE.SpriteMaterial({ map: this.puffTexture, color: STEAM_COLOR, transparent: true, opacity: 0, depthWrite: false });
        const sprite = new THREE.Sprite(material);
        this.group.add(sprite);
        this.puffs.push({ sprite, x: cx, z: cz, t: i / STEAM_PUFFS });
      }
    }
  }

  private dropSteam(): void {
    for (const { sprite } of this.puffs) {
      sprite.removeFromParent();
      sprite.material.dispose();
    }
    this.puffs.length = 0;
  }

  /** Turns the dishes on their masts and moves the vapour up and out, from the lintel to the rim, fading it in and out. */
  update(dt: number): void {
    for (const dish of this.dishes) dish.rotation.y += dt * DISH_SPIN_RAD_PER_S;
    for (const puff of this.puffs) {
      puff.t = (puff.t + dt * STEAM_RATE_PER_S) % 1;
      puff.sprite.position.set(puff.x + puff.t * STEAM_DRIFT_UNITS, STEAM_TOP_Y + puff.t * STEAM_RISE_UNITS, puff.z);
      puff.sprite.scale.setScalar(STEAM_SIZE_MIN_UNITS + puff.t * STEAM_SIZE_GROWTH_UNITS);
      (puff.sprite.material as THREE.SpriteMaterial).opacity = STEAM_PEAK_OPACITY * Math.sin(puff.t * Math.PI);
    }
  }

  dispose(): void {
    this.dropSteam();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.puffTexture.dispose();
    this.group.clear();
    this.group.removeFromParent();
  }

  /** The dishes stand on the concrete walls at the roof's edge, where a player cannot walk under their bowls. */
  private addDishes(): void {
    const geometry = dishGeometry();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
    this.materials.add(material);
    for (const side of SIDES) {
      const place = placeOn(side, 1000, 330, -240);
      const dish = new THREE.Mesh(geometry, material);
      dish.name = 'yard-dish';
      dish.position.set(place.x * scale(1), place.y, place.z * scale(1));
      dish.rotation.y = place.yaw;
      this.dishes.push(dish);
      this.group.add(dish);
    }
    this.geometries.push(geometry);
  }

  private addMesh(name: string, geometry: THREE.BufferGeometry | null, material: THREE.Material): void {
    if (!geometry) return;
    this.geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    this.materials.add(material);
    this.group.add(mesh);
  }
}
