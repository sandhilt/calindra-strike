import * as THREE from 'three';
import { mulberry32 } from '../../../../shared/src/math.ts';
import { FLOOR_Y } from '../../../../shared/src/maps/base/mine.ts';
import type { MineRockPatch } from '../../../../shared/src/maps/base/mine-dressing.ts';
import { ColoredBuilder } from './base-hazard-shared.ts';

const ROCK_SEED = 0x41535452;
const ROCK_COLORS = [0x4a3a2e, 0x54412f, 0x42352b, 0x5b4835, 0x483b32];
const DAMP_COLORS = [0x3b3a31, 0x434034, 0x3f3930];
const DETAIL_LIMIT = 30;
const CLUSTER_LIMIT = 24;

/** Static, shallow relief. Three batches, no textures, lights, shadows or per-frame work on any tier. */
export function mineRockGeometry(patches: readonly MineRockPatch[]): { rock: ColoredBuilder; tools: ColoredBuilder; glow: ColoredBuilder } {
  const rock = new ColoredBuilder();
  const tools = new ColoredBuilder();
  const glow = new ColoredBuilder();
  const rng = mulberry32(ROCK_SEED);
  let details = 0;
  let clusters = 0;
  let stacks = 0;
  for (const patch of patches) {
    const { at, u, v, normal: n } = patch;
    const matrix = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(u.x, u.y, u.z), new THREE.Vector3(v.x, v.y, v.z), new THREE.Vector3(n.x, n.y, n.z),
    ).setPosition(at.x, at.y, at.z);
    const w = patch.width / 2;
    const h = patch.height / 2;
    const damp = Math.sin(at.x * 0.007 + at.z * 0.013) + Math.cos(at.y * 0.035 + at.x * 0.009) > 0.9;
    const colors = damp ? DAMP_COLORS : ROCK_COLORS;
    const base = colors[Math.floor(rng() * colors.length)];
    const center = [(rng() - 0.5) * w, (rng() - 0.5) * h, patch.relief ? 4 + rng() * 3 : 1];
    // All boundary vertices sit one unit off the solid. Neighbours meet without a crack or a coplanar overlay.
    const edge = [[-w, -h, 1], [0, -h, 1], [w, -h, 1], [w, 0, 1], [w, h, 1], [0, h, 1], [-w, h, 1], [-w, 0, 1]];
    for (let i = 0; i < edge.length; i++) {
      const color = new THREE.Color(base).multiplyScalar(0.72 + rng() * 0.48);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([...center, ...edge[i], ...edge[(i + 1) % edge.length]], 3));
      rock.addMatrix(geometry, color.getHex(), matrix);
    }

    if (!patch.relief || patch.width < 42 || patch.height < 30) continue;
    if (patch.ceiling) {
      if (clusters < CLUSTER_LIMIT && rng() < 0.12) {
        clusters++;
        // These hang from the roof skin, with at least 90 units of standing clearance even in a tunnel.
        for (let i = 0; i < 3; i++) {
          const length = 10 + rng() * 18;
          const spike = mineralSpike(3 + rng() * 3, length, rng);
          spike.rotateX(Math.PI / 2).translate((i - 1) * 11, (rng() - 0.5) * 14, 2 + length / 2);
          rock.addMatrix(spike, base, matrix);
        }
      }
      continue;
    }
    // A detail is fully inside its reserved wall patch; none protrudes more than ten units into a route.
    if (stacks < 4 && at.y - h <= FLOOR_Y + 1) {
      stacks++;
      timberStack(tools, matrix, h);
      continue;
    }
    if (details >= DETAIL_LIMIT || rng() > 0.13) continue;
    const kind = details++ % 3;
    if (kind === 0) oreVein(tools, glow, matrix, rng);
    else if (kind === 1) lantern(tools, glow, matrix);
    else pickaxe(tools, matrix);
  }
  return { rock, tools, glow };
}

/** Offset polygon rings break up the identical straight cones without changing the existing spike footprint. */
export function mineralSpike(radius: number, height: number, rng: () => number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0, radius, height, 7, 3);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const t = (positions.getY(i) + height / 2) / height;
    const angle = Math.atan2(positions.getZ(i), positions.getX(i));
    const scale = 0.85 + 0.12 * Math.sin(angle * 3 + t * 6);
    positions.setXYZ(i, positions.getX(i) * scale + radius * 0.1 * Math.sin(t * 4), positions.getY(i), positions.getZ(i) * scale);
  }
  geometry.rotateY(rng() * Math.PI * 2);
  geometry.computeVertexNormals();
  return geometry;
}

function local(builder: ColoredBuilder, geometry: THREE.BufferGeometry, color: number, matrix: THREE.Matrix4, x: number, y: number, z: number): void {
  geometry.translate(x, y, z);
  builder.addMatrix(geometry, color, matrix);
}

function oreVein(tools: ColoredBuilder, glow: ColoredBuilder, matrix: THREE.Matrix4, rng: () => number): void {
  let x = -18, y = -8;
  for (let i = 0; i < 4; i++) {
    const nx = x + 9, ny = y + 1 + rng() * 4;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([x, y, 9, nx, ny, 9, nx, ny + 1.5, 9, x, y, 9, nx, ny + 1.5, 9, x, y + 1.5, 9], 3));
    tools.addMatrix(geometry, i % 2 ? 0x8d8060 : 0xb4a27b, matrix);
    x = nx; y = ny;
  }
  // Sparse pale teal crystal tips. The solid mineral and its glow are one surface, not nested coplanar shells.
  for (let i = 0; i < 3; i++) {
    const geometry = new THREE.ConeGeometry(1.7, 7 + rng() * 6, 5);
    local(glow, geometry, i === 1 ? 0x709c8e : 0x4d776d, matrix, -5 + i * 5, 2 + i * 2, 8);
  }
}

function lantern(tools: ColoredBuilder, glow: ColoredBuilder, matrix: THREE.Matrix4): void {
  for (const y of [-9, 9]) local(tools, new THREE.CylinderGeometry(6, 6, 3, 6).scale(1, 1, 0.4), 0x292d2c, matrix, 0, y, 7);
  local(glow, new THREE.CylinderGeometry(3.8, 3.8, 12, 6).scale(1, 1, 0.45), 0xe8b562, matrix, 0, 0, 7.5);
  for (const x of [-5, 5]) local(tools, new THREE.BoxGeometry(1.4, 14, 1.4), 0x474239, matrix, x, 0, 8.5);
  local(tools, new THREE.TorusGeometry(3.5, 0.8, 4, 8), 0x474239, matrix, 0, 13, 7);
}

function pickaxe(tools: ColoredBuilder, matrix: THREE.Matrix4): void {
  local(tools, new THREE.CylinderGeometry(1.3, 1.5, 24, 5).rotateZ(-0.3), 0x8e714b, matrix, 0, -2, 8);
  local(tools, new THREE.CylinderGeometry(0.4, 2.5, 17, 5).rotateZ(1.15), 0x8f9690, matrix, -3, 8, 7);
}

function timberStack(tools: ColoredBuilder, matrix: THREE.Matrix4, halfHeight: number): void {
  for (let i = 0; i < 3; i++) local(tools, new THREE.BoxGeometry(32 - i * 4, 5, 7), i % 2 ? 0x746044 : 0x897051, matrix, i - 2, -halfHeight + 3.5 + i * 6, 5);
}
