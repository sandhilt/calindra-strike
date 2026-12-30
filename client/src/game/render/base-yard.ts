import * as THREE from 'three';
import { DESERT_HALF_X, scale } from '../../../../shared/src/maps/base/geometry.ts';
import { ColoredBuilder, createPuffTexture } from './base-hazard-shared.ts';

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

/** The outer clearance keeps a tower's whole footprint beyond the desert's walkable edge. */
const TOWER_FOOTPRINT_UNITS = scale(306);
const TOWER_OUTSIDE_X = DESERT_HALF_X + TOWER_FOOTPRINT_UNITS + 40;
/** The preview's four tower spots, mirrored in pairs; x is pushed out past the desert, z kept. */
const TOWER_CENTRES: readonly (readonly [number, number])[] = [
  [TOWER_OUTSIDE_X, -1400], [-TOWER_OUTSIDE_X, 1400],
  [TOWER_OUTSIDE_X, 420], [-TOWER_OUTSIDE_X, -420],
];

const SHELL_COLOR = 0x6f746d;
const RIB_COLOR = 0x7b8079;
const STRUT_COLOR = 0x4f544f;
const BASIN_COLOR = 0x5a605b;
const MAST_COLOR = 0x8b9490;
const BEACON_COLOR = 0xc3221a;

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
  private readonly materials: THREE.Material[] = [];
  private readonly puffTexture = createPuffTexture();

  constructor() {
    this.group.name = 'base-yard';
    const body = new ColoredBuilder();
    const lit = new ColoredBuilder();
    for (const [cx, cz] of TOWER_CENTRES) addCoolingTower(body, lit, cx, cz);
    this.addMesh('yard-towers', body.merge(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    this.addMesh('yard-beacons', lit.merge(), new THREE.MeshBasicMaterial({ vertexColors: true }));

    for (const [cx, cz] of TOWER_CENTRES) {
      for (let i = 0; i < STEAM_PUFFS; i++) {
        const material = new THREE.SpriteMaterial({ map: this.puffTexture, color: STEAM_COLOR, transparent: true, opacity: 0, depthWrite: false });
        this.materials.push(material);
        const sprite = new THREE.Sprite(material);
        this.group.add(sprite);
        this.puffs.push({ sprite, x: cx, z: cz, t: i / STEAM_PUFFS });
      }
    }
  }

  /** Moves the vapour up and out, from the lintel to the rim, and fades it in and out. */
  update(dt: number): void {
    for (const puff of this.puffs) {
      puff.t = (puff.t + dt * STEAM_RATE_PER_S) % 1;
      puff.sprite.position.set(puff.x + puff.t * STEAM_DRIFT_UNITS, STEAM_TOP_Y + puff.t * STEAM_RISE_UNITS, puff.z);
      puff.sprite.scale.setScalar(STEAM_SIZE_MIN_UNITS + puff.t * STEAM_SIZE_GROWTH_UNITS);
      (puff.sprite.material as THREE.SpriteMaterial).opacity = STEAM_PEAK_OPACITY * Math.sin(puff.t * Math.PI);
    }
  }

  dispose(): void {
    for (const mesh of this.group.children) {
      if (mesh instanceof THREE.Mesh) mesh.geometry.dispose();
    }
    for (const material of this.materials) material.dispose();
    this.puffTexture.dispose();
    this.group.clear();
    this.group.removeFromParent();
  }

  private addMesh(name: string, geometry: THREE.BufferGeometry | null, material: THREE.Material): void {
    if (!geometry) return;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    this.materials.push(material);
    this.group.add(mesh);
  }
}
