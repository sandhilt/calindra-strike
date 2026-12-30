import * as THREE from 'three';
import { FUEL_POOL } from '../../../../shared/src/maps/base/fuel-pool.ts';
import { ColoredBuilder } from './base-hazard-shared.ts';

const HALF_PI = Math.PI / 2;
/** Both halves of the base: every piece stands on the authored half and turned half a circle on the other. */
const SIDES = [1, -1] as const;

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
  const { width, depth, waterDepth } = FUEL_POOL;
  for (const side of SIDES) {
    const [x, z] = [FUEL_POOL.x * side, FUEL_POOL.z * side];
    lit.add(new THREE.PlaneGeometry(width, depth), POOL_FLOOR_COLOR, { x, y: FUEL_POOL.y + 0.6, z, rx: -HALF_PI });
    for (let column = 0; column < ROD_COLUMNS; column++) for (let row = 0; row < ROD_ROWS; row++) {
      lit.box(ROD_SIZE_UNITS, ROD_SIZE_UNITS, ROD_SIZE_UNITS, ROD_COLOR, {
        x: x + (column - (ROD_COLUMNS - 1) / 2) * ROD_SPACING_X_UNITS,
        y: FUEL_POOL.y + waterDepth / 2 + 0.6,
        z: z + (row - (ROD_ROWS - 1) / 2) * ROD_SPACING_Z_UNITS,
      });
    }
  }
}

function waterSheets(): THREE.BufferGeometry {
  const sheets = new ColoredBuilder();
  for (const side of SIDES) {
    sheets.add(new THREE.PlaneGeometry(FUEL_POOL.width, FUEL_POOL.depth), WATER_COLOR,
      { x: FUEL_POOL.x * side, y: FUEL_POOL.y + FUEL_POOL.waterDepth, z: FUEL_POOL.z * side, rx: -HALF_PI });
  }
  return built(sheets);
}

function built(builder: ColoredBuilder): THREE.BufferGeometry {
  const geometry = builder.merge();
  if (!geometry) throw new Error('Empty base dressing');
  return geometry;
}

/**
 * The still pieces that dress the Base Militar and carry no rule. Each finish is one merged mesh, with no light and no
 * shadow, so it costs a few draw calls on every tier.
 */
export class BaseDressingView {
  readonly group = new THREE.Group();

  constructor() {
    this.group.name = 'base-dressing';
    const lit = new ColoredBuilder();
    fuelRods(lit);
    this.add('dressing-lit', built(lit), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.add('dressing-water', waterSheets(),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: WATER_OPACITY, depthWrite: false }));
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
