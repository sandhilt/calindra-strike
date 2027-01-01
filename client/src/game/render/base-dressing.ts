import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { CISTERN } from '../../../../shared/src/maps/base/cistern.ts';
import { FUEL_POOL } from '../../../../shared/src/maps/base/fuel-pool.ts';
import { BASE_SCENERY } from '../../../../shared/src/maps/base/scenery.ts';
import { BASE_HALF_X, BASE_HALF_Z, DESERT_HALF_X, DESERT_HALF_Z } from '../../../../shared/src/maps/base/geometry.ts';
import { ColoredBuilder } from './base-hazard-shared.ts';

const HALF_PI = Math.PI / 2;

const ROD_COLOR = 0x7fe0ff;
const POOL_FLOOR_COLOR = 0x0a3f8f;
const WATER_COLOR = 0x1c8cff;
const WATER_OPACITY = 0.6;
const ROD_SIZE_UNITS = 18;
const ROD_COLUMNS = 5;
const ROD_ROWS = 3;
const ROD_SPACING_X_UNITS = 38;
const ROD_SPACING_Z_UNITS = 46;

/** The spent fuel of the Ring 1 pool: a blue floor and fifteen rods that glow by themselves, so a blackout leaves them lit. */
function fuelRods(lit: ColoredBuilder): void {
  const { x, y, z, width, depth, waterDepth } = FUEL_POOL;
  lit.add(new THREE.PlaneGeometry(width, depth), POOL_FLOOR_COLOR, { x, y: y + 0.6, z, rx: -HALF_PI });
  for (let column = 0; column < ROD_COLUMNS; column++) for (let row = 0; row < ROD_ROWS; row++) {
    lit.box(ROD_SIZE_UNITS, ROD_SIZE_UNITS, ROD_SIZE_UNITS, ROD_COLOR, {
      x: x + (column - (ROD_COLUMNS - 1) / 2) * ROD_SPACING_X_UNITS,
      y: y + waterDepth / 2 + 0.6,
      z: z + (row - (ROD_ROWS - 1) / 2) * ROD_SPACING_Z_UNITS,
    });
  }
}

function waterSheet(water: ColoredBuilder): void {
  const { x, y, z, width, depth, waterDepth } = FUEL_POOL;
  water.add(new THREE.PlaneGeometry(width, depth), WATER_COLOR, { x, y: y + waterDepth, z, rx: -HALF_PI });
}

const WIRE_COLOR = 0x97a19a;
/** The coil sits on the 240-unit wall: its middle is over the wall's own middle, 11 units out from the inner face. */
const WIRE_Y_UNITS = 254;
const WIRE_OUT_UNITS = 11;
const COIL_RADIUS_UNITS = 13;
const COIL_STEP_UNITS = 2.4;
const COIL_STEP_RAD = 0.55;
/** The vehicle gate's opening in the east wall, pillars included. */
const GATE_START_Z = 896;
const GATE_END_Z = 1344;

const STAKE_COLOR = 0x6d5638;
const FENCE_WIRE_COLOR = 0x8a8f8c;
const FLAG_COLOR = 0xd3261b;
const STAKE_WIDTH_UNITS = 5;
const SIGN_STAKE_HEIGHT_UNITS = 64;
/** The two stakes of a sign stand this far to each side of its middle, and this far behind its face (units). */
const SIGN_STAKE_SIDE_UNITS = 40;
const SIGN_STAKE_BACK_UNITS = 5;
const FENCE_STAKE_HEIGHT_UNITS = 38;
const FENCE_STAKE_SPACING_UNITS = 110;
const FENCE_WIRE_HEIGHTS = [18, 33] as const;
/** The fences run out from the wall on both sides of the road, whose middle is the gate's (units). */
const FENCE_START_X = BASE_HALF_X + 105;
const FENCE_LENGTH_UNITS = DESERT_HALF_X - FENCE_START_X;
const FENCE_ROAD_HALF_UNITS = 420;
const GATE_MIDDLE_Z = 1120;

const stake = (b: ColoredBuilder, x: number, z: number, height: number): ColoredBuilder =>
  b.box(STAKE_WIDTH_UNITS, height, STAKE_WIDTH_UNITS, STAKE_COLOR, { x, y: height / 2, z });

/** The scenery table lists the authored half first, then its mirror in the same order. */
const AUTHORED_HALF = BASE_SCENERY.signs.slice(0, BASE_SCENERY.signs.length / 2);

/** The stakes under the outer warning signs, and wire with red flags along both sides of each road: where the mines begin. */
function minefieldEdge(b: ColoredBuilder): void {
  for (const sign of AUTHORED_HALF) {
    if (!sign.onStakes) continue;
    const [sin, cos] = [Math.sin(sign.yaw), Math.cos(sign.yaw)];
    for (const side of [-SIGN_STAKE_SIDE_UNITS, SIGN_STAKE_SIDE_UNITS]) {
      stake(b, sign.x - sin * SIGN_STAKE_BACK_UNITS + cos * side, sign.z - cos * SIGN_STAKE_BACK_UNITS - sin * side, SIGN_STAKE_HEIGHT_UNITS);
    }
  }
  const spans = Math.ceil(FENCE_LENGTH_UNITS / FENCE_STAKE_SPACING_UNITS);
  const span = FENCE_LENGTH_UNITS / spans;
  for (const z of [GATE_MIDDLE_Z - FENCE_ROAD_HALF_UNITS, GATE_MIDDLE_Z + FENCE_ROAD_HALF_UNITS]) {
    for (let i = 0; i <= spans; i++) stake(b, FENCE_START_X + i * span, z, FENCE_STAKE_HEIGHT_UNITS);
    for (const y of FENCE_WIRE_HEIGHTS) b.box(FENCE_LENGTH_UNITS, 1, 1, FENCE_WIRE_COLOR, { x: FENCE_START_X + FENCE_LENGTH_UNITS / 2, y, z });
    for (let i = 0; i < spans; i++) b.box(15, 11, 0.4, FLAG_COLOR, { x: FENCE_START_X + (i + 0.5) * span, y: 27, z });
  }
}

const EDGE_STAKE_HEIGHT_UNITS = 72;
const EDGE_WIRE_HEIGHTS = [16, 34, 52, 68] as const;
/** The far fence stands this far past the last step a player can take, so nobody walks through it (units). */
const EDGE_OUT_UNITS = 20;

/** The barbed wire that closes the desert where the map ends, along two sides; the other half has the other two. */
function desertEdge(b: ColoredBuilder): void {
  const [x, z] = [DESERT_HALF_X + EDGE_OUT_UNITS, DESERT_HALF_Z + EDGE_OUT_UNITS];
  const spansX = Math.round(2 * x / FENCE_STAKE_SPACING_UNITS);
  const spansZ = Math.round(2 * z / FENCE_STAKE_SPACING_UNITS);
  for (let i = 0; i < spansX; i++) stake(b, -x + 2 * x * i / spansX, -z, EDGE_STAKE_HEIGHT_UNITS);
  for (let i = 0; i < spansZ; i++) stake(b, x, -z + 2 * z * i / spansZ, EDGE_STAKE_HEIGHT_UNITS);
  for (const y of EDGE_WIRE_HEIGHTS) {
    b.box(2 * x, 1, 1, FENCE_WIRE_COLOR, { x: 0, y, z: -z });
    b.box(1, 1, 2 * z, FENCE_WIRE_COLOR, { x, y, z: 0 });
  }
}

type Run = readonly [x1: number, z1: number, x2: number, z2: number];
const WIRE_RUNS: readonly Run[] = [
  [-BASE_HALF_X, -BASE_HALF_Z - WIRE_OUT_UNITS, BASE_HALF_X, -BASE_HALF_Z - WIRE_OUT_UNITS],
  [BASE_HALF_X + WIRE_OUT_UNITS, -BASE_HALF_Z, BASE_HALF_X + WIRE_OUT_UNITS, GATE_START_Z],
  [BASE_HALF_X + WIRE_OUT_UNITS, GATE_END_Z, BASE_HALF_X + WIRE_OUT_UNITS, BASE_HALF_Z],
];

/** Razor wire coiled along the outer walls, as line segments that carry a normal so day and night light them. */
function razorWire(): THREE.BufferGeometry {
  const points: number[] = [];
  for (const [x1, z1, x2, z2] of WIRE_RUNS) {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const alongX = z1 === z2;
    const steps = Math.floor(length / COIL_STEP_UNITS);
    const at = (step: number): [number, number, number] => {
      const share = step / steps;
      const across = Math.cos(step * COIL_STEP_RAD) * COIL_RADIUS_UNITS;
      return [
        x1 + (x2 - x1) * share + (alongX ? 0 : across),
        WIRE_Y_UNITS + Math.sin(step * COIL_STEP_RAD) * COIL_RADIUS_UNITS,
        z1 + (z2 - z1) * share + (alongX ? across : 0),
      ];
    };
    for (let step = 0; step < steps; step++) points.push(...at(step), ...at(step + 1));
  }
  const wire = new THREE.BufferGeometry();
  wire.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  wire.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return wire;
}

const TANK_PAINT = 0xa9aca0;
const CRADLE_COLOR = 0x3f4a2e;
const BAND_COLOR = 0x2b2e2a;
const PIPE_COLOR = 0xc8472f;
const STENCIL_COLOR = '#a3201a';
const STENCIL_WIDTH_UNITS = 84;
const STENCIL_HEIGHT_UNITS = 20;

/** A fuel cistern lying on two cradles in the yard, over its solids (`maps/base/cistern.ts`): domed ends, bands, a filler cap and an outlet pipe. */
function fuelCistern(b: ColoredBuilder): void {
  const { x, z, axisY, radius, length, domeLength, cradle } = CISTERN;
  b.cylinder(radius, radius, length, 26, TANK_PAINT, { x, y: axisY, z, rz: HALF_PI });
  for (const end of [-1, 1]) {
    b.add(new THREE.SphereGeometry(radius, 20, 12).scale(domeLength / radius, 1, 1), TANK_PAINT, { x: x + end * length / 2, y: axisY, z });
    b.box(cradle.width, cradle.height, cradle.depth, CRADLE_COLOR, { x: x + end * cradle.offset, y: cradle.height / 2, z });
    b.cylinder(radius + 1, radius + 1, 4, 26, BAND_COLOR, { x: x + end * cradle.offset, y: axisY, z, rz: HALF_PI });
  }
  b.cylinder(8, 8, 10, 16, BAND_COLOR, { x, y: 76, z });
  b.cylinder(2.5, 2.5, 60, 10, PIPE_COLOR, { x: x + 60, y: 30, z: z + 27 });
}

/** The word on both flanks of the cistern. The plane touches the round tank only along its middle, so it never fights it. */
function cisternStencil(): THREE.BufferGeometry {
  const { x, z, axisY, radius } = CISTERN;
  const flank = (turn: number) => new THREE.PlaneGeometry(STENCIL_WIDTH_UNITS, STENCIL_HEIGHT_UNITS)
    .translate(0, 0, radius + 1.6).rotateY(turn).translate(x, axisY, z);
  const flanks = [flank(0), flank(Math.PI)];
  const both = mergeGeometries(flanks, false);
  for (const each of flanks) each.dispose();
  if (!both) throw new Error('Cannot merge the cistern stencil');
  return onBothHalves(both);
}

function stencilTexture(text: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 122;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = STENCIL_COLOR;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 98px "Saira Condensed", "Arial Narrow", Arial, sans-serif';
  g.fillText(text, 256, 61, 500);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const SAND_COLOR = 0x9c8b6c;
/** The sand runs under the feet of the nearest mountains, which stand on a circle of 4300 units. */
const SAND_HALF_UNITS = 4400;
const SAND_DROP_UNITS = 0.5;

/** The desert floor past the sand people can walk on, which the map builds. Without it a view from the helicopter saw the tunnels through the sky. */
function desertFloor(): THREE.BufferGeometry {
  const square = (halfX: number, halfZ: number) => [[-halfX, -halfZ], [halfX, -halfZ], [halfX, halfZ], [-halfX, halfZ]]
    .map(([x, z]) => new THREE.Vector2(x, z));
  const sand = new THREE.Shape(square(SAND_HALF_UNITS, SAND_HALF_UNITS));
  sand.holes.push(new THREE.Path(square(DESERT_HALF_X, DESERT_HALF_Z)));
  return new THREE.ShapeGeometry(sand).rotateX(-HALF_PI).translate(0, -SAND_DROP_UNITS, 0);
}

/** What stands on the authored half, and the same turned half a circle about the centre for the other half. */
function onBothHalves(half: THREE.BufferGeometry): THREE.BufferGeometry {
  const other = half.clone().rotateY(Math.PI);
  const both = mergeGeometries([half, other], false);
  half.dispose();
  other.dispose();
  if (!both) throw new Error('Cannot merge the base dressing');
  return both;
}

function built(...pieces: readonly ((builder: ColoredBuilder) => void)[]): THREE.BufferGeometry {
  const builder = new ColoredBuilder();
  for (const piece of pieces) piece(builder);
  const geometry = builder.merge();
  if (!geometry) throw new Error('Empty base dressing');
  return onBothHalves(geometry);
}

/**
 * The still pieces that dress the Base Militar and carry no rule. Each finish is one merged mesh, with no light and no
 * shadow, so it costs a few draw calls on every tier.
 */
export class BaseDressingView {
  readonly group = new THREE.Group();

  constructor() {
    this.group.name = 'base-dressing';
    this.add('dressing-sand', desertFloor(), new THREE.MeshStandardMaterial({ color: SAND_COLOR, roughness: 1 }));
    this.add('dressing-body', built(minefieldEdge, desertEdge, fuelCistern), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    this.add('dressing-lit', built(fuelRods), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.add('dressing-water', built(waterSheet),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: WATER_OPACITY, depthWrite: false }));
    this.add('dressing-stencil', cisternStencil(),
      new THREE.MeshStandardMaterial({ map: stencilTexture('INFLAMÁVEL'), transparent: true, depthWrite: false, roughness: 0.9 }));
    const wire = new THREE.LineSegments(onBothHalves(razorWire()), new THREE.MeshStandardMaterial({ color: WIRE_COLOR, metalness: 0.3, roughness: 0.6 }));
    wire.name = 'dressing-wire';
    this.group.add(wire);
  }

  dispose(): void {
    for (const mesh of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      mesh.geometry.dispose();
      if (mesh.material instanceof THREE.MeshStandardMaterial) mesh.material.map?.dispose();
      mesh.material.dispose();
    }
    this.group.clear();
    this.group.removeFromParent();
  }

  private add(name: string, geometry: THREE.BufferGeometry, material: THREE.Material): void {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    this.group.add(mesh);
  }
}
