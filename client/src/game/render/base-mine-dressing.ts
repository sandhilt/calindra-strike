import * as THREE from 'three';
import { mulberry32 } from '../../../../shared/src/math.ts';
import type { MapDef } from '../../../../shared/src/maps/types.ts';
import { FLOOR_Y } from '../../../../shared/src/maps/base/mine.ts';
import { MINE_DRESSING, mineRockPatches, type MineDressing } from '../../../../shared/src/maps/base/mine-dressing.ts';
import { ColoredBuilder } from './base-hazard-shared.ts';
import { mineralSpike, mineRockGeometry } from './base-mine-rock.ts';

const HALF_PI = Math.PI / 2;

const WOOD_COLOR = 0x6d4c2c;
const STEEL_COLOR = 0x6f6a64;
const CART = {
  body: 0x5c4a40,
  rim: 0x1a1613,
  board: 0x8a7a5a,
  wheel: 0x2b2b2a,
  ore: 0x6b5a4c,
  bodyW: 46,
  bodyH: 30,
  bodyL: 70,
  bodyLift: 31,
  rimW: 38,
  rimH: 2,
  rimL: 62,
  rimLift: 46.4,
  boardX: 24,
  boardH: 5,
  boardL: 76,
  boardW: 4,
  boardLift: 45,
  wheelRadius: 9,
  wheelH: 5,
  wheelX: 19,
  wheelZ: 22,
  wheelLift: 10,
  oreSegments: 14,
} as const;
const ORE_SIZES = [8, 11, 14] as const;
const ORE_COLUMNS = 3;
const ORE_SPACING_X = 13;
const ORE_SPACING_Z = 21;
const ORE_LIFT = 49;
const ROCK_COLOR = 0x5c4a3a;
const CRACK_COLOR = 0xff7a1a;
const CRACK_LIFT_UNITS = 1;
const ROPE_COLOR = 0xc9762b;
const ROPE_RADIUS_UNITS = 0.8;
const ROPE_SEGMENTS = 40;
const ROPE_RADIAL_SEGMENTS = 5;
const LAMP_COLOR = 0x7dffe0;
const LAMP_RADIUS_UNITS = 2.4;
const LAMP_SEGMENTS = { width: 10, height: 8 } as const;
const CRACK_STAGGER_UNITS = 0.5;

/**
 * The look of the mine's tunnels and of the cave in the bottom hall, built from `MINE_DRESSING` (shared, look-only). Each
 * finish is one merged mesh with no light and no shadow, so the whole dressing costs a few draw calls on every tier.
 */
export class MineDressingView {
  readonly group = new THREE.Group();

  constructor(map: MapDef, dressing: MineDressing = MINE_DRESSING) {
    this.group.name = 'mine-dressing';
    this.add('mine-timber', this.timber(dressing), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    this.add('mine-rails', this.rails(dressing), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.45 }));
    this.add('mine-carts', this.carts(dressing), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.6 }));
    this.add('mine-rock', this.rock(dressing), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    this.add('mine-ropes', this.ropes(dressing), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    this.add('mine-glow', this.glow(dressing), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const cave = mineRockGeometry(mineRockPatches(map));
    this.add('mine-rock-skin', cave.rock, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    this.add('mine-tools', cave.tools, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, emissive: 0x171510 }));
    this.add('mine-mineral-glow', cave.glow, new THREE.MeshBasicMaterial({ vertexColors: true }));
  }

  dispose(): void {
    for (const mesh of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.group.clear();
    this.group.removeFromParent();
  }

  private timber(dressing: MineDressing): ColoredBuilder {
    const wood = new ColoredBuilder();
    for (const b of dressing.timber) {
      wood.box(b.sx, b.sy, b.sz, WOOD_COLOR, { x: b.x, y: b.y, z: b.z, rx: b.rx, rz: b.rz });
    }
    return wood;
  }

  private rails(dressing: MineDressing): ColoredBuilder {
    const steel = new ColoredBuilder();
    for (const b of dressing.rails) {
      steel.box(b.sx, b.sy, b.sz, STEEL_COLOR, { x: b.x, y: b.y, z: b.z });
    }
    return steel;
  }

  /** A cart is its body, rim, side boards, four wheels and, loaded, nine lumps of ore; it turns to lie along its tunnel. */
  private carts(dressing: MineDressing): ColoredBuilder {
    const parts = new ColoredBuilder();
    for (const cart of dressing.carts) {
      const place = new THREE.Matrix4().makeRotationY(cart.alongX ? HALF_PI : 0).setPosition(cart.x, FLOOR_Y, cart.z);
      const local = (geometry: THREE.BufferGeometry, color: number, matrix = new THREE.Matrix4()): void => {
        parts.addMatrix(geometry, color, new THREE.Matrix4().multiplyMatrices(place, matrix));
      };
      local(new THREE.BoxGeometry(CART.bodyW, CART.bodyH, CART.bodyL), CART.body, new THREE.Matrix4().makeTranslation(0, CART.bodyLift, 0));
      local(new THREE.BoxGeometry(CART.rimW, CART.rimH, CART.rimL), CART.rim, new THREE.Matrix4().makeTranslation(0, CART.rimLift, 0));
      for (const side of [-1, 1]) {
        local(new THREE.BoxGeometry(CART.boardW, CART.boardH, CART.boardL), CART.board,
          new THREE.Matrix4().makeTranslation(side * CART.boardX, CART.boardLift, 0));
        for (const end of [-1, 1]) {
          const wheel = new THREE.CylinderGeometry(CART.wheelRadius, CART.wheelRadius, CART.wheelH, CART.oreSegments).rotateZ(HALF_PI);
          local(wheel, CART.wheel, new THREE.Matrix4().makeTranslation(side * CART.wheelX, CART.wheelLift, end * CART.wheelZ));
        }
      }
      if (!cart.loaded) continue;
      for (let i = 0; i < ORE_SIZES.length * ORE_COLUMNS; i++) {
        const radius = ORE_SIZES[i % ORE_SIZES.length];
        const x = -ORE_SPACING_X + (i % ORE_COLUMNS) * ORE_SPACING_X;
        const z = -ORE_SPACING_Z + Math.floor(i / ORE_COLUMNS) * ORE_SPACING_Z;
        local(new THREE.DodecahedronGeometry(radius, 0), CART.ore, new THREE.Matrix4().makeTranslation(x, ORE_LIFT, z));
      }
    }
    return parts;
  }

  /** The rubble at the dead ends of the tunnels. */
  private rock(dressing: MineDressing): ColoredBuilder {
    const rocks = new ColoredBuilder();
    for (const rock of dressing.rocks) {
      rocks.add(new THREE.DodecahedronGeometry(rock.radius, 0), ROCK_COLOR, { x: rock.x, y: rock.y, z: rock.z });
    }
    const rng = mulberry32(0x5350494b);
    for (const spike of dressing.spikes) {
      rocks.add(mineralSpike(spike.radius, spike.height, rng), ROCK_COLOR, { x: spike.x, y: spike.y, z: spike.z, rx: spike.hangs ? Math.PI : 0 });
      // Smaller companions stay within the original footprint, anchored to the same floor or ceiling.
      for (const side of [-1, 1]) {
        const height = spike.height * (0.25 + rng() * 0.2);
        const base = spike.y + (spike.hangs ? 1 : -1) * spike.height / 2;
        rocks.add(mineralSpike(spike.radius * 0.24, height, rng), ROCK_COLOR, {
          x: spike.x + side * spike.radius * 0.62,
          y: base + (spike.hangs ? -1 : 1) * height / 2,
          z: spike.z + spike.radius * 0.32,
          rx: spike.hangs ? Math.PI : 0,
        });
      }
    }
    return rocks;
  }

  /** The guide rope of each trench, a thin tube through its nodes. */
  private ropes(dressing: MineDressing): ColoredBuilder {
    const rope = new ColoredBuilder();
    for (const nodes of dressing.ropes) {
      const curve = new THREE.CatmullRomCurve3(nodes.map((node) => new THREE.Vector3(node.x, node.y, node.z)));
      rope.add(new THREE.TubeGeometry(curve, ROPE_SEGMENTS, ROPE_RADIUS_UNITS, ROPE_RADIAL_SEGMENTS), ROPE_COLOR, { x: 0, y: 0, z: 0 });
    }
    return rope;
  }

  /** The lamps on the ropes and the lava cracks: glowing surfaces, drawn without a light of their own. */
  private glow(dressing: MineDressing): ColoredBuilder {
    const glow = new ColoredBuilder();
    dressing.cracks.forEach((crack) => {
      crack.points.slice(1).forEach(([x2, z2], i) => {
        const [x1, z1] = crack.points[i];
        // Neighbouring pieces lift by a different amount, so their overlapping ends never share a plane.
        const lift = CRACK_LIFT_UNITS + (i % 2) * CRACK_STAGGER_UNITS;
        glow.add(new THREE.PlaneGeometry(Math.hypot(x2 - x1, z2 - z1), crack.width), CRACK_COLOR, {
          x: (x1 + x2) / 2, y: FLOOR_Y + lift, z: (z1 + z2) / 2, rx: -HALF_PI, ry: -Math.atan2(z2 - z1, x2 - x1),
        });
      });
    });
    for (const nodes of dressing.ropes) {
      for (const node of nodes) {
        glow.add(new THREE.SphereGeometry(LAMP_RADIUS_UNITS, LAMP_SEGMENTS.width, LAMP_SEGMENTS.height), LAMP_COLOR, node);
      }
    }
    return glow;
  }

  private add(name: string, builder: ColoredBuilder, material: THREE.Material): void {
    const geometry = builder.merge();
    if (!geometry) {
      material.dispose();
      return;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    this.group.add(mesh);
  }
}
