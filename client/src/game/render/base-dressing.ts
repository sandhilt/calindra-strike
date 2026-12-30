import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { FUEL_POOL } from '../../../../shared/src/maps/base/fuel-pool.ts';
import { BASE_HALF_X, BASE_HALF_Z } from '../../../../shared/src/maps/base/shell.ts';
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
    this.add('dressing-lit', built(fuelRods), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.add('dressing-water', built(waterSheet),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: WATER_OPACITY, depthWrite: false }));
    const wire = new THREE.LineSegments(onBothHalves(razorWire()), new THREE.MeshStandardMaterial({ color: WIRE_COLOR, metalness: 0.3, roughness: 0.6 }));
    wire.name = 'dressing-wire';
    this.group.add(wire);
  }

  dispose(): void {
    for (const mesh of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      mesh.geometry.dispose();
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
