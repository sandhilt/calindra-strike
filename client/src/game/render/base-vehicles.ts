import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TICK_RATE } from '@calindra-strike/shared';
import type {
  BaseTruckVariant,
  BaseVehicleCamo,
  BaseVehicleDef,
} from '@calindra-strike/shared';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';
import { markTexture } from './uniforms.ts';

/** Uniform scale applied to jeep and trucks to match the v18+ preview (+15%). */
export const VEHICLE_SCALE = 1.15;
/** Radar dish angular speed on powered radar trucks (rad/s, matches preview `0.7`). */
export const RADAR_DISH_RAD_PER_S = 0.7;

const PI = Math.PI;
const TAU = PI * 2;
const RAD = PI / 180;

/** Instance tints multiplying the neutral woodland camo map so each vehicle wears its assigned pattern. */
const CAMO_TINT: Readonly<Record<BaseVehicleCamo, number>> = {
  verde: 0x5c6d4a,
  floresta: 0x82915f,
  deserto: 0xd9bb8a,
  branco: 0xe6ecef,
  azul: 0x6f92b2,
};

const TARP_TINT: Readonly<Record<BaseVehicleCamo, number>> = {
  verde: 0x526047,
  floresta: 0x8a875e,
  deserto: 0xc9b080,
  branco: 0xdce2e6,
  azul: 0x5a7b9a,
};

/** Material palette matching the approved preview's vehicles and `tank()`. */
const HW_COLORS = {
  dark: 0x30342b,
  steel: 0x7d817a,
  rubber: 0x1d1d1b,
  seat: 0x4c4a30,
  wood: 0x7c6240,
  rust: 0x6b4a30,
  red: 0xa11d14,
  amber: 0xc97a1c,
  lens: 0xf3ecd0,
  tankDark: 0x3f4a2e,
  tankGun: 0x2b2e2a,
  tankRubber: 0x191a18,
  glassDark: 0x18272a,
} as const;

type HardwareKey = keyof typeof HW_COLORS;
type BucketKey = 'paint' | 'hardware' | 'canvas' | 'glass';

const STENCIL_ROWS = [
  { key: 'BRANCH-01', text: 'BRANCH-01', fg: '#e8ead8' },
  { key: 'CS-07', text: 'CS-07', fg: '#e8ead8' },
  { key: 'CS-114', text: 'CS-114', fg: '#e8ead8' },
  { key: 'CS-208', text: 'CS-208', fg: '#e8ead8' },
  { key: 'CS-131', text: 'CS-131', fg: '#e8ead8' },
  { key: 'CS-302', text: 'CS-302', fg: '#e8ead8' },
  { key: 'CALINDRA', text: 'CALINDRA', fg: '#e8ead8' },
  { key: 'INFLAMÁVEL', text: 'INFLAMÁVEL', fg: '#e9c22c' },
] as const;

type StencilKey = (typeof STENCIL_ROWS)[number]['key'];

const STENCIL_INDEX: Readonly<Record<StencilKey, number>> = {
  'BRANCH-01': 0,
  'CS-07': 1,
  'CS-114': 2,
  'CS-208': 3,
  'CS-131': 4,
  'CS-302': 5,
  CALINDRA: 6,
  INFLAMÁVEL: 7,
};

interface DecalSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rx?: number;
  readonly ry?: number;
  readonly rz?: number;
  readonly w: number;
  readonly h: number;
  readonly key?: StencilKey;
}

interface RadarDishAnchor {
  readonly index: number;
  readonly basePos: THREE.Vector3;
  readonly baseYaw: number;
}

function makeRng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function createCamoTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const n = 512;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const rnd = makeRng(7);
  const blob = (x: number, y: number, r: number, col: string): void => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU;
      const q = r * (0.55 + rnd() * 0.75);
      pts.push([x + Math.cos(a) * q * 1.5, y + Math.sin(a) * q]);
    }
    g.fillStyle = col;
    for (const ox of [-n, 0, n]) {
      for (const oy of [-n, 0, n]) {
        g.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const w = pts[(i + 1) % pts.length];
          const mx = (p[0] + w[0]) / 2 + ox;
          const my = (p[1] + w[1]) / 2 + oy;
          if (i === 0) g.moveTo(mx, my);
          else g.quadraticCurveTo(p[0] + ox, p[1] + oy, mx, my);
        }
        const p0 = pts[0];
        const p1 = pts[1];
        g.quadraticCurveTo(p0[0] + ox, p0[1] + oy, (p0[0] + p1[0]) / 2 + ox, (p0[1] + p1[1]) / 2 + oy);
        g.fill();
      }
    }
  };
  // Neutral luminance woodland blotches so per-instance camo tint yields forest, desert, dark olive, white or blue.
  g.fillStyle = '#d4d6ce';
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 9; i++) blob(rnd() * n, rnd() * n, 44 + rnd() * 34, '#9a9e92');
  for (let i = 0; i < 7; i++) blob(rnd() * n, rnd() * n, 34 + rnd() * 26, '#b4aa9a');
  for (let i = 0; i < 5; i++) blob(rnd() * n, rnd() * n, 18 + rnd() * 18, '#555850');
  for (let i = 0; i < 3600; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.06)';
    g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  for (let i = 0; i < 46; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    g.strokeStyle = i % 3 ? 'rgba(220,224,205,0.28)' : 'rgba(42,34,26,0.38)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 46, y + (rnd() - 0.5) * 12);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createWeaveTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const n = 256;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const rnd = makeRng(29);
  g.fillStyle = '#dcdad0';
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < n; i += 2) {
    g.fillStyle = i % 4 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.05)';
    g.fillRect(i, 0, 1, n);
    g.fillRect(0, i, n, 1);
  }
  for (let i = 0; i < 30; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    const grd = g.createRadialGradient(x, y, 2, x, y, 40);
    grd.addColorStop(0, i % 2 ? 'rgba(58,53,34,0.2)' : 'rgba(180,175,140,0.14)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - 40, y - 40, 80, 80);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createStencilAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const rowH = 64;
  const h = rowH * STENCIL_ROWS.length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 48px "Saira Condensed", "Arial Narrow", Arial, sans-serif';
  for (let i = 0; i < STENCIL_ROWS.length; i++) {
    const row = STENCIL_ROWS[i];
    g.fillStyle = row.fg;
    g.fillText(row.text, w / 2, i * rowH + rowH / 2, w - 16);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function arcPoints(cx: number, cy: number, r: number, a0Deg: number, a1Deg: number, n = 10): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0Deg + ((a1Deg - a0Deg) * i) / n) * RAD;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

interface BuiltBuckets {
  readonly paint?: THREE.BufferGeometry;
  readonly hardware?: THREE.BufferGeometry;
  readonly canvas?: THREE.BufferGeometry;
  readonly glass?: THREE.BufferGeometry;
}

/**
 * Vehicle geometry builder modelled in preview `f` coordinates (f forward = -z, y up, x side),
 * merging every part into at most four material buckets with planar UVs and bottom-up mud/AO vertex shading.
 */
class VehicleKit {
  private readonly buckets: Record<BucketKey, { geo: THREE.BufferGeometry; tint: number }[]> = {
    paint: [],
    hardware: [],
    canvas: [],
    glass: [],
  };
  private readonly dummy = new THREE.Object3D();

  private pushRaw(
    bucket: BucketKey,
    tint: number,
    source: THREE.BufferGeometry,
    x = 0,
    y = 0,
    f = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ): void {
    this.dummy.position.set(x, y, -f);
    this.dummy.rotation.set(rx, ry, rz);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    const geo = source.index ? source.toNonIndexed() : source;
    if (geo !== source) source.dispose();
    geo.applyMatrix4(this.dummy.matrix);
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    this.buckets[bucket].push({ geo, tint });
  }

  pushMat(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    source: THREE.BufferGeometry,
    x = 0,
    y = 0,
    f = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
  ): void {
    if (mat === 'paint' || mat === 'canvas' || mat === 'glass') {
      this.pushRaw(mat, 0xffffff, source, x, y, f, rx, ry, rz, sx, sy, sz);
    } else {
      this.pushRaw('hardware', HW_COLORS[mat], source, x, y, f, rx, ry, rz, sx, sy, sz);
    }
  }

  pushMatrix(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    source: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
  ): void {
    const geo = source.index ? source.toNonIndexed() : source;
    if (geo !== source) source.dispose();
    geo.applyMatrix4(matrix);
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    if (mat === 'paint' || mat === 'canvas' || mat === 'glass') {
      this.buckets[mat].push({ geo, tint: 0xffffff });
    } else {
      this.buckets.hardware.push({ geo, tint: HW_COLORS[mat] });
    }
  }

  box(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    w: number,
    h: number,
    l: number,
    x: number,
    y: number,
    f: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void {
    this.pushMat(mat, new THREE.BoxGeometry(w, h, l), x, y, f, rx, ry, rz);
  }

  rod(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    r: number,
    l: number,
    x: number,
    y: number,
    f: number,
    ax: 'x' | 'y' | 'f' = 'y',
    segs = 10,
    rTop = r,
  ): void {
    this.pushMat(
      mat,
      new THREE.CylinderGeometry(rTop, r, l, segs),
      x,
      y,
      f,
      ax === 'f' ? -PI / 2 : 0,
      0,
      ax === 'x' ? -PI / 2 : 0,
    );
  }

  bar(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    r: number,
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    segs = 8,
  ): void {
    const p = new THREE.Vector3(a[0], a[1], -a[2]);
    const q = new THREE.Vector3(b[0], b[1], -b[2]);
    const d = q.clone().sub(p);
    const len = d.length();
    if (len < 1e-5) return;
    const g = new THREE.CylinderGeometry(r, r, len, segs);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(quat));
    const c = p.add(q).multiplyScalar(0.5);
    this.pushMat(mat, g, c.x, c.y, -c.z);
  }

  pipe(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    r: number,
    pts: readonly (readonly [number, number, number])[],
    segs = 20,
  ): void {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(p[0], p[1], -p[2])),
      false,
      'catmullrom',
      0.15,
    );
    this.pushMat(mat, new THREE.TubeGeometry(curve, segs, r, 6, false));
  }

  side(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    pts: readonly (readonly [number, number])[],
    w: number,
    x: number,
    holes: readonly (readonly (readonly [number, number])[])[] = [],
    bev = 0,
  ): void {
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    const depth = Math.max(0.1, w - 2 * bev);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bev > 0,
      bevelSize: bev,
      bevelThickness: bev,
      bevelSegments: 1,
      curveSegments: 8,
    });
    g.translate(0, 0, -depth / 2);
    g.rotateY(PI / 2);
    this.pushMat(mat, g, x);
  }

  front(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    pts: readonly (readonly [number, number])[],
    l: number,
    f: number,
    holes: readonly (readonly (readonly [number, number])[])[] = [],
    bev = 0,
    rx = 0,
    y = 0,
  ): void {
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    const depth = Math.max(0.1, l - 2 * bev);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bev > 0,
      bevelSize: bev,
      bevelThickness: bev,
      bevelSegments: 1,
      curveSegments: 8,
    });
    g.translate(0, 0, -depth / 2);
    this.pushMat(mat, g, 0, y, f, rx);
  }

  loft(
    mat: 'paint' | 'canvas' | 'glass' | HardwareKey,
    secs: readonly (readonly [number, readonly (readonly [number, number])[]])[],
    cap = true,
    close = false,
  ): void {
    const verts: number[] = [];
    const tri = (a: readonly [number, number, number], b: readonly [number, number, number], c: readonly [number, number, number]): void => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    };
    const pt = (s: readonly [number, readonly (readonly [number, number])[]], i: number): [number, number, number] => [
      s[1][i][0],
      s[1][i][1],
      -s[0],
    ];
    const n = secs[0][1].length;
    for (let j = 0; j < secs.length - 1; j++) {
      for (let i = 0; i < (close ? n : n - 1); i++) {
        const k = (i + 1) % n;
        const a = pt(secs[j], i);
        const b = pt(secs[j], k);
        const c = pt(secs[j + 1], k);
        const d = pt(secs[j + 1], i);
        tri(a, b, c);
        tri(a, c, d);
      }
    }
    if (cap) {
      for (const s of [secs[0], secs[secs.length - 1]]) {
        const tris = THREE.ShapeUtils.triangulateShape(
          s[1].map((p) => new THREE.Vector2(p[0], p[1])),
          [],
        );
        for (const q of tris) {
          const a = pt(s, q[0]);
          const b = pt(s, q[1]);
          const c = pt(s, q[2]);
          tri(a, b, c);
          tri(a, c, b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    this.pushMat(mat, g);
  }

  finish(mudHeight: number, topHeight: number, postTransform?: THREE.Matrix4): BuiltBuckets {
    const out: { paint?: THREE.BufferGeometry; hardware?: THREE.BufferGeometry; canvas?: THREE.BufferGeometry; glass?: THREE.BufferGeometry } = {};
    const rgb = new THREE.Color();

    for (const key of ['paint', 'hardware', 'canvas', 'glass'] as const) {
      const list = this.buckets[key];
      if (list.length === 0) continue;

      let totalVerts = 0;
      for (const item of list) totalVerts += item.geo.getAttribute('position').count;
      const pos = new Float32Array(totalVerts * 3);
      const nrm = new Float32Array(totalVerts * 3);
      const uv = new Float32Array(totalVerts * 2);
      const col = new Float32Array(totalVerts * 3);
      const uvScale = key === 'canvas' ? 1 / 40 : 1 / 105;

      let offset = 0;
      for (const item of list) {
        const pArr = item.geo.getAttribute('position').array;
        const nArr = item.geo.getAttribute('normal').array;
        const count = item.geo.getAttribute('position').count;
        pos.set(pArr, offset * 3);
        nrm.set(nArr, offset * 3);
        rgb.setHex(item.tint);

        for (let j = 0; j < count; j++) {
          const v = offset + j;
          const x = pos[v * 3];
          const y = pos[v * 3 + 1];
          const z = pos[v * 3 + 2];
          const ax = Math.abs(nrm[v * 3]);
          const ay = Math.abs(nrm[v * 3 + 1]);
          const az = Math.abs(nrm[v * 3 + 2]);
          if (ay >= ax && ay >= az) {
            uv[v * 2] = x * uvScale;
            uv[v * 2 + 1] = z * uvScale;
          } else if (ax >= az) {
            uv[v * 2] = z * uvScale;
            uv[v * 2 + 1] = y * uvScale;
          } else {
            uv[v * 2] = x * uvScale;
            uv[v * 2 + 1] = y * uvScale;
          }
          const h = mudHeight > 0.05 ? Math.max(0, 1 - y / mudHeight) * (0.75 + 0.25 * Math.sin(x * 0.7 + z * 0.31)) : 0;
          const k = 0.74 + 0.26 * Math.min(1, y / Math.max(1, topHeight));
          const under = nrm[v * 3 + 1] < -0.5 ? 0.58 : 1;
          col[v * 3] = rgb.r * (k * (1 - h) + 0.62 * h) * under;
          col[v * 3 + 1] = rgb.g * (k * (1 - h) + 0.5 * h) * under;
          col[v * 3 + 2] = rgb.b * (k * (1 - h) + 0.36 * h) * under;
        }
        offset += count;
        item.geo.dispose();
      }
      list.length = 0;

      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (key !== 'glass') merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (postTransform) merged.applyMatrix4(postTransform);
      merged.computeBoundingSphere();
      out[key] = merged;
    }
    return out;
  }
}

function addWheel(k: VehicleKit, x: number, f: number, r: number, w: number, s: -1 | 1, rim = true): void {
  const h = w / 2;
  const profile = [
    [r * 0.6, -h * 0.82],
    [r * 0.8, -h],
    [r * 0.93, -h * 0.9],
    [r * 0.975, -h * 0.55],
    [r * 0.975, h * 0.55],
    [r * 0.93, h * 0.9],
    [r * 0.8, h],
    [r * 0.6, h * 0.82],
  ].map((p) => new THREE.Vector2(p[0], p[1]));
  k.pushMat('rubber', new THREE.LatheGeometry(profile, 20), x, r, f, 0, 0, PI / 2);

  const lugs = Math.min(14, Math.round(r * 0.85));
  for (let i = 0; i < lugs; i++) {
    for (const q of [-1, 1] as const) {
      const a = ((i + (q > 0 ? 0.5 : 0)) / lugs) * TAU;
      const g = new THREE.BoxGeometry(h * 0.94, r * 0.075, r * 0.11);
      g.rotateY(q * 0.42);
      g.translate(q * h * 0.48, r * 0.985, 0);
      g.rotateX(a);
      k.pushMat('rubber', g, x, r, f);
    }
  }
  if (!rim) return;
  const o = x + s * h * 0.55;
  const dish = [
    [r * 0.62, h * 0.35],
    [r * 0.56, h * 0.25],
    [r * 0.52, -h * 0.3],
    [r * 0.44, -h * 0.35],
    [r * 0.34, 0],
    [r * 0.28, -1],
    [0, -1],
  ].map((p) => new THREE.Vector2(p[0], p[1]));
  k.pushMat('paint', new THREE.LatheGeometry(dish, 16), o, r, f, 0, 0, -s * PI / 2);
  k.pushMat('dark', new THREE.CylinderGeometry(r * 0.6, r * 0.6, 1, 16), x, r, f, 0, 0, PI / 2);
  k.rod('dark', r * 0.17, h * 0.9, o + s * h * 0.3, r, f, 'x', 10);
  k.rod('steel', r * 0.09, h * 0.5, o + s * h * 0.78, r, f, 'x', 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.rod('steel', r * 0.038, 1.6, o + s * 1.1, r + Math.sin(a) * r * 0.26, f + Math.cos(a) * r * 0.26, 'x', 6);
  }
}

function addHeadlight(k: VehicleKit, x: number, y: number, f: number, r: number): void {
  k.rod('paint', r * 1.18, r * 1.1, x, y, f - r * 0.4, 'f', 14);
  k.pushMat('lens', new THREE.SphereGeometry(r, 12, 6, 0, TAU, 0, PI / 2), x, y, f + r * 0.12, -PI / 2, 0, 0, 1, 0.35, 1);
  k.pushMat('dark', new THREE.TorusGeometry(r * 1.08, r * 0.13, 5, 14), x, y, f + r * 0.2);
}

function addJerry(k: VehicleKit, x: number, y: number, f: number, ry = 0): void {
  k.pushMat('paint', new THREE.BoxGeometry(5, 14, 10), x, y + 7, f, 0, ry);
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  for (const q of [-1, 1] as const) {
    for (const e of [-1, 1] as const) {
      k.pushMat(
        'dark',
        new THREE.BoxGeometry(0.5, 14.6, 0.9),
        x + q * 2.65 * c + e * 3 * s,
        y + 7.1,
        f + q * 2.65 * s - e * 3 * c,
        0,
        ry,
      );
    }
  }
  k.box('dark', 1.2, 1.4, 8, x, y + 15.6, f, 0, ry);
  k.rod('dark', 1.3, 1.8, x + 3.4 * s, y + 15.1, f - 3.4 * c, 'y', 8);
}

function addTow(k: VehicleKit, x: number, y: number, f: number, s = 1): void {
  k.pushMat('dark', new THREE.TorusGeometry(2.6, 0.8, 5, 10, PI * 1.5), x, y, f, 0, PI / 2, s > 0 ? 0 : PI);
}

function addChair(k: VehicleKit, x: number, y: number, f: number, w = 16): void {
  k.box('seat', w, 4.5, 15, x, y, f, 0.06);
  k.box('seat', w, 18, 4, x, y + 10, f - 8.6, -0.16);
  for (const q of [-1, 1] as const) {
    k.bar('dark', 0.8, [x + q * w * 0.45, y - 6.8, f + 5], [x + q * w * 0.45, y - 0.3, f - 6]);
  }
}

function addHelm(k: VehicleKit, x: number, y: number, f: number, r = 7): void {
  k.pushMat('dark', new THREE.TorusGeometry(r, 0.75, 6, 16), x, y, f, -0.55);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + PI / 2;
    k.bar('dark', 0.45, [x, y, f], [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85, f + Math.sin(a) * r * 0.52]);
  }
  k.bar('dark', 0.9, [x, y, f], [x, y - 9, f + 13]);
}

// =========================================================================
// 1. Main Battle Tank (nose along +x, matches `base3d.html` `tank()`)
// =========================================================================

const TANK_TURRET_YAW = 0.28;
const TANK_TURRET_POS = new THREE.Vector3(-6, 54, 0);

function buildTankBuckets(): BuiltBuckets {
  const k = new VehicleKit();
  const addSlab = (
    mat: 'paint' | HardwareKey,
    pts: readonly (readonly [number, number])[],
    depth: number,
    zStart: number,
    bev = 2,
  ): void => {
    const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    const inner = Math.max(0.2, depth - 2 * bev);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: inner,
      bevelEnabled: bev > 0,
      bevelSize: bev,
      bevelThickness: bev,
      bevelSegments: 1,
      curveSegments: 6,
    });
    geo.translate(0, 0, zStart + bev);
    k.pushMatrix(mat, geo, new THREE.Matrix4());
  };

  // Twin armoured track pods, roadwheels, drive sprockets, cleats, fenders and side skirts (bottom at y = 0).
  for (const z of [-66, 40] as const) {
    addSlab(
      'tankRubber',
      [[-122, 15], [-108, 3], [104, 3], [128, 20], [130, 32], [112, 42], [-116, 42], [-128, 30]],
      26,
      z,
      3,
    );
    const zc = z + 13;
    for (let i = 0; i < 6; i++) {
      const wx = -88 + i * 35;
      k.pushMat('tankDark', new THREE.CylinderGeometry(14, 14, 28.6, 14), wx, 17.5, -zc, PI / 2);
      k.pushMat('tankGun', new THREE.CylinderGeometry(5, 5, 31, 10), wx, 17.5, -zc, PI / 2);
    }
    k.pushMat('tankGun', new THREE.CylinderGeometry(11, 11, 29, 12), 114, 28, -zc, PI / 2);
    k.pushMat('tankGun', new THREE.CylinderGeometry(11, 11, 29, 12), -114, 28, -zc, PI / 2);
    for (let i = 0; i < 24; i++) {
      k.box('tankGun', 5, 2.2, 26.8, -108 + i * 9.3, 46.2, -zc);
    }
    k.box('paint', 236, 3, 29.6, -2, 49.5, -zc);
    const skirtZ = z < 0 ? z - 2.6 : z + 28.6;
    for (let i = 0; i < 5; i++) {
      k.box('paint', 40, 17, 2, -82 + i * 42, 39.2, -skirtZ);
    }
  }

  // Main sloped hull (z = -41.5..+41.5 avoids sharing ±40 with track inner faces) and engine louvres.
  addSlab('paint', [[-122, 20], [-112, 12], [92, 12], [130, 30], [72, 52], [-118, 54]], 83, -41.5, 2);
  for (let i = 0; i < 5; i++) {
    k.box('tankGun', 30, 1.6, 3, -92, 55.0, 28 - i * 14);
  }

  // Rotating-style angled turret merged in its resting angle (0.28 rad) around (-6, 54, 0).
  const turretMat = new THREE.Matrix4().compose(
    TANK_TURRET_POS,
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, TANK_TURRET_YAW, 0)),
    new THREE.Vector3(1, 1, 1),
  );
  const addTurretPart = (
    mat: 'paint' | HardwareKey,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void => {
    const local = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    );
    local.premultiply(turretMat);
    k.pushMatrix(mat, geo, local);
  };

  const turretShape = new THREE.Shape(
    [[-62, -36], [-20, -44], [34, -38], [56, -16], [56, 16], [34, 38], [-20, 44], [-62, 36]].map(
      (q) => new THREE.Vector2(q[0], q[1]),
    ),
  );
  const turretBody = new THREE.ExtrudeGeometry(turretShape, {
    depth: 20,
    bevelEnabled: true,
    bevelSize: 5,
    bevelThickness: 4,
    bevelSegments: 1,
    curveSegments: 6,
  });
  addTurretPart('paint', turretBody, 0, 4.3, 0, -PI / 2);
  addTurretPart('tankDark', new THREE.BoxGeometry(22, 18, 24), 60, 16, 0);
  addTurretPart('paint', new THREE.CylinderGeometry(5, 5.6, 120, 14), 128, 17, 0, 0, 0, PI / 2);
  addTurretPart('tankDark', new THREE.CylinderGeometry(7.5, 7.5, 22, 14), 124, 17, 0, 0, 0, PI / 2);
  addTurretPart('tankGun', new THREE.CylinderGeometry(7, 7, 12, 12), 190, 17, 0, 0, 0, PI / 2);
  addTurretPart('tankDark', new THREE.CylinderGeometry(14, 15, 8.8, 14), -16, 33.1, -18);
  addTurretPart('tankDark', new THREE.CylinderGeometry(11, 12, 6, 14), -14, 31.7, 20);
  addTurretPart('tankGun', new THREE.BoxGeometry(40, 3, 3), 6, 46, -18);
  addTurretPart('tankGun', new THREE.BoxGeometry(10, 8, 7), -14, 45, -18);
  for (const z of [-46, 46] as const) {
    for (let i = 0; i < 3; i++) {
      addTurretPart('tankGun', new THREE.CylinderGeometry(3, 3, 12, 8), 22 + i * 8, 22, z * 0.94, z > 0 ? 0.9 : -0.9);
    }
  }
  addTurretPart('tankDark', new THREE.BoxGeometry(20, 16, 66), -72, 16, 0);
  addTurretPart('tankGun', new THREE.CylinderGeometry(0.55, 0.85, 90, 6), -50, 72, -26);

  return k.finish(22, 82);
}

function tankDecals(): { eitri: DecalSpec[]; stencils: DecalSpec[] } {
  const turretRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, TANK_TURRET_YAW, 0));
  const toHull = (lx: number, ly: number, lz: number, lry: number): { x: number; y: number; z: number; ry: number } => {
    const p = new THREE.Vector3(lx, ly, lz).applyQuaternion(turretRot).add(TANK_TURRET_POS);
    return { x: p.x, y: p.y, z: p.z, ry: lry + TANK_TURRET_YAW };
  };
  const leftMark = toHull(-38, 17, 45.6, -0.19);
  const rightMark = toHull(-38, 17, -45.6, PI + 0.19);
  const leftStencil = toHull(0, 17, 47.4, 0.11);
  const rightStencil = toHull(0, 17, -47.4, PI - 0.11);

  return {
    eitri: [
      { ...leftMark, w: 17, h: 17 },
      { ...rightMark, w: 17, h: 17 },
      { x: 101, y: 42.6, z: 0, rx: -PI / 2 + 0.36, ry: PI / 2, w: 22, h: 22 },
    ],
    stencils: [
      { ...leftStencil, w: 50, h: 13.5, key: 'BRANCH-01' },
      { ...rightStencil, w: 50, h: 13.5, key: 'BRANCH-01' },
    ],
  };
}

// =========================================================================
// 2. Armed Military Jeep (matches `veh.js` `jeepBuild`, scaled 1.15 & rotated +x)
// =========================================================================

function buildJeepBuckets(): BuiltBuckets {
  const k = new VehicleKit();
  const R = 16;
  const FA = 41;
  const RA = -37;

  for (const s of [-1, 1] as const) {
    addWheel(k, s * 28, FA, R, 11, s);
    addWheel(k, s * 28, RA, R, 11, s);
    k.side(
      'paint',
      [
        [-60, 24], [-60, 51], [-22, 51], [-19, 49], [-16, 42], [-12, 33], [-8, 30], [7, 30],
        [11, 33], [14, 43], [16, 49], [19, 51.5], [23, 51.5], [23, 23], [-17, 23],
        ...arcPoints(RA, 16, 20.5, 20, 160, 10),
      ],
      3,
      s * 31.8,
      [],
      0.6,
    );
    k.pipe('dark', 0.75, [
      [s * 33.4, 50.8, -59], [s * 33.4, 50.8, -23], [s * 33.4, 42, -15.5], [s * 33.4, 31, -8.5],
      [s * 33.4, 31, 7.5], [s * 33.4, 43, 14.5], [s * 33.4, 51, 20],
    ], 32);
    k.box('paint', 10.6, 2, 46, s * 25.3, 38, RA - 1);
    k.box('paint', 2, 14.6, 45.2, s * 20.5, 30.8, RA - 1);
    k.side(
      'paint',
      [[21, 41], [27, 43.5], [56, 42.5], [61, 40], [62.5, 34], [60.5, 34], ...arcPoints(FA, 16, 21, 60, 124, 10), [21, 33]],
      13.6,
      s * 27.2,
      [],
      0.8,
    );
    k.box('paint', 2.8, 15.6, 33.6, s * 20.6, 34.1, FA);
    k.box('dark', 4, 1.5, 24, s * 34.2, 24.5, -1);
    k.bar('dark', 0.8, [s * 33.5, 24, 9], [s * 33.5, 30, 9]);
    k.bar('dark', 0.8, [s * 33.5, 24, -11], [s * 33.5, 30, -11]);
    addHeadlight(k, s * 14.5, 40, 58.6, 4.6);
    k.rod('amber', 1.7, 1.6, s * 27, 45.2, 56, 'y', 8);
    k.rod('red', 2, 1.4, s * 27, 45, -61.2, 'f', 8);
    k.pushMat('dark', new THREE.TorusGeometry(2.2, 0.4, 5, 10), s * 27, 45, -61.7);
    k.bar('dark', 0.6, [s * 31, 54, 17], [s * 39, 62, 18]);
    k.box('dark', 1.5, 8, 6, s * 39.5, 64, 18, 0, PI / 2 + 0.15 * s);
    k.box('steel', 0.3, 6.6, 5, s * 39.5, 64, 17.0, 0, PI / 2 + 0.15 * s);
    k.pipe('steel', 0.55, [[s * 33.5, 46, -28], [s * 35.5, 46, -30], [s * 35.5, 46, -44], [s * 33.5, 46, -46]], 12);
    for (const f of [-55, -26] as const) {
      k.pushMat('dark', new THREE.TorusGeometry(1.4, 0.4, 5, 8), s * 33.9, 38, f, 0, PI / 2);
    }
    k.box('dark', 1, 4, 2.4, s * 22.0, 43, 38);
    for (const f of [FA, RA] as const) {
      for (let i = 0; i < 4; i++) k.box('dark', 3.4, 0.8, 34 - i * 7, s * 17, 17.5 + i * 0.9, f);
    }
    addTow(k, s * 18, 19, 66);
    addTow(k, s * 18, 19, -65, -1);
  }

  for (const s of [-1, 1] as const) k.box('dark', 4, 5, 118, s * 14, 22, 0);
  for (const f of [FA, RA] as const) {
    k.rod('dark', 2.4, 48, 0, 16, f, 'x', 8);
    k.pushMat('dark', new THREE.SphereGeometry(5.5, 10, 7), 0, 16, f);
  }
  k.bar('dark', 1.4, [3, 18, RA + 4], [3, 20, FA - 5]);
  k.rod('rust', 3.6, 24, -10, 17, -8, 'f', 10);
  k.pipe('rust', 1.2, [[-10, 17, -20], [-12, 16, -40], [-20, 16, -62]], 12);
  k.box('dark', 60.2, 2, 81, 0, 25.6, -18);
  k.box('paint', 59.6, 23.6, 2, 0, 38.1, -59.4);
  k.box('paint', 60, 2.2, 2.6, 0, 51.1, -59.4);

  // Cowl, tapered bonnet, and 5-slot radiator grille.
  k.loft('paint', [
    [13, [[-30.2, 25.5], [-30.2, 48], [-27, 53], [0, 54.5], [27, 53], [30.2, 48], [30.2, 25.5]]],
    [22.8, [[-29.6, 25.5], [-29.6, 47], [-25, 52], [0, 53.5], [25, 52], [29.6, 47], [29.6, 25.5]]],
  ]);
  k.loft('paint', [
    [23.0, [[-21.8, 28], [-22.2, 46], [-18, 51], [0, 52.6], [18, 51], [22.2, 46], [21.8, 28]]],
    [42, [[-20.5, 28], [-20.8, 45], [-16.8, 49.6], [0, 51.2], [16.8, 49.6], [20.8, 45], [20.5, 28]]],
    [57.5, [[-19.5, 28], [-19.6, 43], [-15.6, 47.4], [0, 48.8], [15.6, 47.4], [19.6, 43], [19.5, 28]]],
  ]);
  k.bar('dark', 0.5, [0, 53.7, 23], [0, 49.3, 57]);
  for (const s of [-1, 1] as const) {
    for (let i = 0; i < 4; i++) k.box('dark', 0.8, 5, 1.3, s * 21.5, 38.5, 33 + i * 3.4);
  }
  const slot = (x: number): [number, number][] => [[x - 1.15, 29], [x - 1.15, 44], [x + 1.15, 44], [x + 1.15, 29]];
  k.front(
    'paint',
    [[-21, 25], [-21.5, 44], [-17, 49], [17, 49], [21.5, 44], [21, 25]],
    2.4,
    59.2,
    [-7.2, -3.6, 0, 3.6, 7.2].map(slot),
    0.5,
  );
  k.box('dark', 30, 17, 1, 0, 36.5, 56.6);
  k.box('dark', 62, 6, 4, 0, 22, 65);
  k.rod('dark', 4, 16, 0, 27.6, 63.5, 'x', 12);
  k.rod('steel', 2.7, 17.2, 0, 27.6, 63.5, 'x', 10);
  k.box('dark', 5, 8.8, 6, 10.5, 27.1, 63.5);
  k.box('dark', 5, 8.8, 6, -10.5, 27.1, 63.5);
  k.box('dark', 26, 5, 3, 0, 21, -63);
  k.pushMat('dark', new THREE.TorusGeometry(3.2, 1, 6, 12), 0, 20, -66.5, 0, PI / 2);

  // Leaning split windscreen frame, glass and wipers.
  const y0 = 53;
  const y1 = 76;
  const lean = (y: number): number => 17 - (y - y0) * 0.24;
  k.bar('paint', 1.3, [-28, y0, 17], [-28, y1, lean(y1)]);
  k.bar('paint', 1.3, [28, y0, 17], [28, y1, lean(y1)]);
  k.bar('paint', 1.3, [-28, y1, lean(y1)], [28, y1, lean(y1)]);
  k.bar('paint', 1.3, [-28, y0 + 1, 17], [28, y0 + 1, 17]);
  k.bar('paint', 1.3, [0, y0, 17], [0, y1, lean(y1)]);
  for (const s of [-1, 1] as const) {
    k.box('glass', 25.4, 21.4, 0.5, s * 14, 64.5, lean(64.5), 0.235);
    k.bar('dark', 0.4, [s * 14, y1 - 2, lean(y1) + 1.6], [s * 6, y0 + 7, lean(y0 + 7) + 1.4]);
  }
  k.box('dark', 54, 8, 3, 0, 47, 11.4);
  for (const x of [-15, -9, -19] as const) {
    k.pushMat('steel', new THREE.CylinderGeometry(2, 2, 0.6, 10), x, 48, 9.6, PI / 2);
  }
  addHelm(k, -14, 52, 3);
  k.bar('dark', 0.7, [-1, 27, 4], [1, 41, 0]);
  k.pushMat('dark', new THREE.SphereGeometry(1.5, 8, 6), 1, 42, 0);
  k.bar('dark', 0.6, [4, 27, 2], [5, 38, -1]);
  addChair(k, -14, 33, -9);
  addChair(k, 14, 33, -9);

  // Pedestal-mounted pintle machine gun, twin angled shields, ammo box and belt.
  k.rod('dark', 3.4, 42, 0, 46, -32, 'y', 10, 2.2);
  k.rod('dark', 7, 1.8, 0, 27.6, -32, 'y', 12);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    k.bar('dark', 1, [Math.sin(a) * 13, 27.2, -32 + Math.cos(a) * 13], [0, 44, -32]);
  }
  k.box('dark', 4, 8, 6, 0, 69, -32);
  k.box('dark', 5, 7, 26, 0, 76, -31);
  k.box('dark', 3.6, 2, 16, 0, 80.6, -33);
  k.rod('steel', 1.7, 34, 0, 76.4, -2, 'f', 10, 1.5);
  for (let i = 0; i < 7; i++) {
    k.pushMat('dark', new THREE.TorusGeometry(2.1, 0.45, 5, 10), 0, 76.4, -16 + i * 3);
  }
  k.rod('dark', 2.3, 5, 0, 76.4, 16.5, 'f', 8);
  for (const s of [-1, 1] as const) {
    k.box('paint', 14, 22, 1, s * 10.6, 78, -15, -0.12, s * 0.22);
    k.bar('dark', 0.9, [s * 2, 76, -44], [s * 3, 76, -49]);
    k.box('dark', 1.8, 6, 1.8, s * 3, 76, -49);
  }
  k.box('dark', 22, 2, 1.4, 0, 83.8, -16.2);
  k.bar('dark', 0.9, [0, 80, -20], [0, 83.6, -16]);
  for (const s of [-1, 1] as const) k.bar('dark', 0.8, [s * 2.4, 76, -22], [s * 9, 74, -15.6]);
  k.box('paint', 7, 9, 12, 9, 73, -30);
  for (let i = 0; i < 6; i++) k.rod('amber', 0.7, 4, 3.4 + i * 0.6, 78.8 - i * 0.3, -30, 'f', 6);

  // Back seat, roll hoop, spare tyre, jerry can, side tools and whip antenna.
  k.box('seat', 36, 4, 13, 0, 35, -51);
  k.box('seat', 35.4, 14, 3.5, 0, 44.3, -56.8, -0.12);
  k.pipe('dark', 1.5, [[-29, 40, -22], [-28.6, 66, -23], [-25, 71, -23], [25, 71, -23], [28.6, 66, -23], [29, 40, -22]], 32);
  for (const s of [-1, 1] as const) k.bar('dark', 1.2, [s * 27.6, 68, -23], [s * 29, 50, -52]);
  k.pushMat('rubber', new THREE.TorusGeometry(10.5, 4.6, 8, 18), -8, 42, -65.5);
  k.pushMat('paint', new THREE.CylinderGeometry(8, 8, 4, 16), -8, 42, -64.5, PI / 2);
  k.rod('dark', 2, 5.4, -8, 42, -65.6, 'f', 8);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    k.rod('steel', 0.7, 1, -8 + Math.cos(a) * 4.6, 42 + Math.sin(a) * 4.6, -67.1, 'f', 6);
  }
  k.box('dark', 9, 1.4, 8, 18, 32.8, -64);
  addJerry(k, 18, 33.7, -64, PI / 2);
  k.bar('wood', 0.9, [34.1, 34, -18], [34.1, 34, 14]);
  k.box('steel', 0.9, 8, 9, 34.7, 34, 18);
  k.bar('wood', 0.8, [-34.1, 35, -18], [-34.1, 35, 12]);
  k.box('steel', 1.4, 7, 3.4, -34.7, 35, 13);
  k.rod('dark', 1.5, 5, -28, 54, -57, 'y', 8);
  k.pipe('dark', 0.35, [[-28, 56, -57], [-28.5, 86, -58], [-30, 112, -62]], 12);

  // Rotate -PI/2 around Y and scale by VEHICLE_SCALE so jeep points along +x, matching `veh.js`.
  const xform = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0, 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -PI / 2, 0)),
    new THREE.Vector3(VEHICLE_SCALE, VEHICLE_SCALE, VEHICLE_SCALE),
  );
  return k.finish(26, 60, xform);
}

function jeepDecals(): { eitri: DecalSpec[]; stencils: DecalSpec[] } {
  const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -PI / 2, 0));
  const mapSpec = (d: DecalSpec): DecalSpec => {
    const p = new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(VEHICLE_SCALE).applyQuaternion(rot);
    return {
      ...d,
      x: p.x,
      y: p.y,
      z: p.z,
      ry: (d.ry ?? 0) - PI / 2,
      w: d.w * VEHICLE_SCALE,
      h: d.h * VEHICLE_SCALE,
    };
  };
  return {
    eitri: [
      mapSpec({ x: 0, y: 52.3, z: -37, rx: -PI / 2 + 0.075, ry: 0, w: 13, h: 13 }),
      mapSpec({ x: 33.9, y: 43, z: 37.5, ry: PI / 2, w: 11, h: 11 }),
      mapSpec({ x: -33.9, y: 43, z: 37.5, ry: -PI / 2, w: 11, h: 11 }),
    ],
    stencils: [mapSpec({ x: 0, y: 22, z: -67.6, ry: PI, w: 18, h: 6, key: 'CS-07' })],
  };
}

// =========================================================================
// 3. 6x6 Army Trucks (shared chassis+cab + 4 bed variants, matches `veh.js`)
// =========================================================================

const TRUCK_SCALE_MAT = new THREE.Matrix4().makeScale(VEHICLE_SCALE, VEHICLE_SCALE, VEHICLE_SCALE);
const B0 = -117;
const B1 = 12;
const BED_LEN = B1 - B0;
const BED_MID = (B0 + B1) / 2;

function buildTruckCabBuckets(): BuiltBuckets {
  const k = new VehicleKit();
  const R = 20;
  const FA = 84;
  const RA = [-50, -92] as const;

  for (const s of [-1, 1] as const) {
    addWheel(k, s * 36, FA, R, 14, s);
    for (const f of RA) {
      addWheel(k, s * 38.5, f, R, 11, s);
      addWheel(k, s * 26, f, R, 11, s, false);
    }
    k.box('dark', 4.5, 8, 222, s * 17, 34, 0);
    k.box('dark', 7, 1.2, 220, s * 15.5, 38.7, 0);
    for (let i = 0; i < 5; i++) {
      k.box('dark', 5, 1.1, 46 - i * 8, s * 20, 27 + i * 1.25, FA);
      k.box('dark', 5, 1.1, 58 - i * 10, s * 20, 30 - i * 1.25, -71);
    }
    k.side(
      'paint',
      [[50, 41], [56, 50], [63, 54.5], [106, 54.5], [112, 51], [114.5, 44], [114.5, 37], [109, 37], ...arcPoints(FA, 20, 25.5, 42, 140, 10), [50, 38]],
      19,
      s * 35,
      [],
      1,
    );
    k.pipe('dark', 0.8, [
      [s * 44.8, 37, 113], [s * 44.8, 45, 113.5], [s * 44.8, 53, 109],
      [s * 44.8, 54, 64], [s * 44.8, 49, 55], [s * 44.8, 41, 51],
    ], 22);
    k.box('dark', 13, 2, 26, s * 38, 35, 38);
    for (let i = 0; i < 5; i++) k.box('steel', 11, 0.5, 1, s * 38, 36.4, 29 + i * 4.6);
    k.box('dark', 10, 1.6, 16, s * 39, 24, 38);
    for (const f of [31, 45] as const) k.bar('dark', 0.8, [s * 39, 24.5, f], [s * 39, 34.5, f]);

    // Glazed cab side with cut-out window, door seam, handle and mirrors.
    const win: [number, number][] = [[35, 75], [60, 75], [57, 96], [35, 96]];
    k.side('paint', [[24, 38], [24, 101], [28, 104], [57, 104], [60, 101], [66, 74], [70, 71], [70, 38]], 3.2, s * 37.4, [win], 0.6);
    k.side('glass', win, 0.4, s * 37.0);
    k.pipe('dark', 0.5, [
      [s * 39.3, 40, 32], [s * 39.3, 99, 32], [s * 39.3, 99, 58.5],
      [s * 39.3, 73, 65.5], [s * 39.3, 40, 65.5], [s * 39.3, 40, 32],
    ], 36);
    k.box('steel', 1.6, 1.6, 6, s * 40.1, 66, 37);
    for (const y of [48, 68] as const) k.box('dark', 1.4, 4, 2.6, s * 39.7, y, 66);
    for (const y of [74, 97] as const) k.box('dark', 0.8, 1, 25, s * 39.4, y, 47);

    k.pipe('dark', 0.7, [[s * 38, 97, 62], [s * 49, 97, 66], [s * 49, 72, 66], [s * 39, 70, 66]], 18);
    k.box('dark', 1.8, 16, 8, s * 49, 85, 66, 0, PI / 2 + 0.12 * s);
    k.box('steel', 0.3, 14, 6.6, s * 49, 85, 64.7, 0, PI / 2 + 0.12 * s);
    addHeadlight(k, s * 33, 48, 113.6, 6.2);
    for (let i = -1; i <= 1; i++) k.bar('dark', 0.5, [s * 33 + i * 3.6, 41, 118], [s * 33 + i * 3.6, 55, 118]);
    for (const y of [41, 55] as const) k.bar('dark', 0.7, [s * 33 - 7, y, 118], [s * 33 + 7, y, 118]);
    k.rod('amber', 2, 1.8, s * 40, 56.5, 104, 'y', 8);
    addTow(k, s * 20, 28, 120);

    k.box('dark', 13, 6, 2, s * 33, 38, -117);
    k.rod('red', 2.2, 1.4, s * 30, 38, -118.6, 'f', 8);
    k.rod('amber', 2, 1.4, s * 36, 38, -118.6, 'f', 8);
    k.box('rubber', 24, 19, 0.8, s * 33, 24, -113, 0.08);
    for (const f of [8, -108] as const) k.rod('amber', 1.7, 0.8, s * 45.2, 43, f, 'x', 8);
    addTow(k, s * 14, 30, -120, -1);
  }

  for (const f of [-112, -71, -20, 24, 70] as const) k.box('dark', 29.4, 6, 5, 0, 34, f);
  for (const f of [FA, ...RA] as const) {
    k.rod('dark', 2.8, 64, 0, 20, f, 'x', 8);
    k.pushMat('dark', new THREE.SphereGeometry(7.5, 10, 7), f === FA ? 5 : 0, 20, f);
  }
  k.bar('dark', 1.8, [0, 22, RA[0] + 7], [0, 30, 22]);
  k.bar('dark', 1.8, [0, 20, RA[1] + 7], [0, 20, RA[0] - 7]);

  // Tapering louvered bonnet, grille, brush guard and front bumper.
  k.loft('paint', [
    [69.4, [[-27, 40], [-28, 68], [-22, 74], [0, 76.5], [22, 74], [28, 68], [27, 40]]],
    [90, [[-24.5, 40], [-25.2, 65.5], [-19.8, 71.2], [0, 73.4], [19.8, 71.2], [25.2, 65.5], [24.5, 40]]],
    [110.6, [[-22, 40], [-22.4, 62], [-17.4, 67.4], [0, 69.4], [17.4, 67.4], [22.4, 62], [22, 40]]],
  ]);
  k.bar('dark', 0.6, [0, 77.1, 69], [0, 70.0, 110]);
  for (const s of [-1, 1] as const) {
    for (let i = 0; i < 7; i++) k.box('dark', 0.9, 9, 1.7, s * (26.4 - i * 0.4), 60, 77 + i * 4);
    k.box('steel', 1, 3.4, 2, s * 25.9, 51, 80);
    k.box('steel', 1, 3.4, 2, s * 23.9, 51, 104);
    k.bar('dark', 0.7, [s * 21, 74.3, 76], [s * 21, 76.3, 82]);
  }
  k.front(
    'paint',
    [[-23.5, 38], [-24, 62], [-18.5, 69], [18.5, 69], [24, 62], [23.5, 38]],
    3,
    112.0,
    [[[-18, 43], [-18, 61], [-15, 64], [15, 64], [18, 61], [18, 43]]],
    0.6,
  );
  k.box('dark', 36, 22, 1, 0, 53.5, 109.6);
  for (let i = 0; i < 9; i++) k.box('dark', 1.3, 21, 1.6, -16 + i * 4, 53.5, 112.8);
  for (const x of [-22, -11, 0, 11, 22] as const) k.bar('dark', 0.95, [x, 36, 117.8], [x, 62, 117.8]);
  for (const y of [44, 54, 62] as const) k.bar('dark', 0.95, [-22, y, 117.8], [22, y, 117.8]);
  k.front('dark', [[-44, 27], [-44, 35], [-41, 37], [41, 37], [44, 35], [44, 27]], 5, 117.5, [], 1);

  // Cab floor, roof, back wall, split windscreen, wipers, roof lights, interior and vertical exhaust.
  k.box('dark', 70.6, 2, 43.2, 0, 39.2, 47);
  k.loft('paint', [
    [23.2, [[-38.5, 101.2], [-38, 104.5], [-30, 107], [0, 108], [30, 107], [38, 104.5], [38.5, 101.2]]],
    [56, [[-38.5, 101.2], [-38, 104.5], [-30, 107], [0, 108], [30, 107], [38, 104.5], [38.5, 101.2]]],
    [62.5, [[-38.5, 100.2], [-38, 102], [-30, 103.6], [0, 104.4], [30, 103.6], [38, 102], [38.5, 100.2]]],
  ]);
  k.front('paint', [[-35.6, 39.5], [-35.6, 101], [35.6, 101], [35.6, 39.5]], 2.2, 24.4, [[[-14, 78], [-14, 95], [14, 95], [14, 78]]]);
  k.box('glass', 27.6, 16.6, 0.4, 0, 86.5, 24.4);
  k.box('paint', 71.2, 33, 2.2, 0, 56.2, 68.8);
  k.loft('paint', [
    [66, [[-37.8, 70.2], [-37.8, 73.5], [0, 76], [37.8, 73.5], [37.8, 70.2]]],
    [70.8, [[-36.8, 69.2], [-36.8, 71], [0, 74.5], [36.8, 71], [36.8, 69.2]]],
  ]);
  const wy0 = 74;
  const wy1 = 101;
  const wF = (y: number): number => 66.5 - (y - wy0) * 0.24;
  for (const x of [-36.5, 0, 36.5] as const) k.bar('paint', 1.5, [x, wy0, wF(wy0)], [x, wy1, wF(wy1)]);
  k.bar('paint', 1.5, [-36.5, wy1, wF(wy1)], [36.5, wy1, wF(wy1)]);
  k.bar('paint', 1.5, [-36.5, wy0 + 1, wF(wy0)], [36.5, wy0 + 1, wF(wy0)]);
  for (const s of [-1, 1] as const) {
    k.box('glass', 34.2, 25.2, 0.5, s * 18, 87.5, wF(87.5), 0.235);
    k.bar('dark', 0.5, [s * 22, wy0 + 2, wF(wy0) + 1.6], [s * 11, wy0 + 17, wF(wy0 + 17) + 1.6]);
    k.bar('dark', 0.9, [s * 12, wy0 + 16, wF(wy0 + 16) + 1.6], [s * 9.6, wy0 + 20, wF(wy0 + 20) + 1.6]);
  }
  for (const x of [-26, -9, 9, 26] as const) k.rod('amber', 1.7, 2, x, 107.8, 57, 'y', 8);
  k.box('dark', 69, 9, 4, 0, 69, 63);
  addHelm(k, -18, 74, 54, 8);
  addChair(k, -18, 52, 40, 18);
  k.box('seat', 30, 4.5, 15, 14, 52, 40, 0.06);
  k.box('seat', 30, 20, 4, 14, 63, 30.8, -0.16);
  k.bar('dark', 0.8, [0, 40.5, 54], [2, 62, 50]);
  k.pushMat('dark', new THREE.SphereGeometry(1.8, 8, 6), 2, 63, 50);

  // Fuel tank, battery box, air tank, vertical exhaust stack, air cleaner and whip aerial.
  k.rod('paint', 10, 30, -37, 29, 8, 'f', 14);
  for (const f of [-2, 18] as const) k.pushMat('steel', new THREE.TorusGeometry(10.2, 0.6, 5, 16), -37, 29, f);
  k.rod('dark', 2.4, 2, -40, 39.7, 14, 'y', 8);
  k.box('paint', 16, 17, 22, 37, 29, 9);
  k.box('dark', 1, 13, 18, 45.6, 29, 9);
  k.rod('dark', 5, 24, 24, 27, -16, 'f', 12);
  k.pipe('rust', 2.6, [[30, 42, 20], [36, 46, 19], [36.5, 60, 18.5], [36.5, 122, 18.5], [37, 126, 15]], 24);
  k.rod('steel', 4.3, 34, 36.5, 84, 18.5, 'y', 12);
  k.rod('dark', 8, 15, -28, 84, 17.5, 'y', 12);
  k.rod('dark', 9, 3, -28, 93.1, 17.5, 'y', 12);
  k.pipe('dark', 2.6, [[-28, 76, 17.5], [-27, 62, 18], [-22, 56, 22]], 10);
  k.rod('dark', 1.7, 5, -34, 106.5, 27, 'y', 8);
  k.pipe('dark', 0.4, [[-34, 108, 27], [-34.6, 136, 25], [-37, 160, 19]], 12);

  return k.finish(30, 90, TRUCK_SCALE_MAT);
}

function addTruckDeck(k: VehicleKit, wood: boolean): void {
  k.box('dark', 83.4, 3, BED_LEN - 0.6, 0, 42.5, BED_MID);
  k.box(wood ? 'wood' : 'paint', 82.6, 1.6, BED_LEN - 1.4, 0, 44.9, BED_MID);
  for (let i = 0; i < 7; i++) {
    k.box('dark', 87.6, 3.2, 3, 0, 40.9, B0 + 6 + (i * (BED_LEN - 12)) / 6);
  }
  for (const s of [-1, 1] as const) k.box('paint', 2, 6, BED_LEN, s * 44, 43, BED_MID);
}

function addTruckSides(k: VehicleKit, h = 20): void {
  for (const s of [-1, 1] as const) {
    k.box('paint', 1.8, h, BED_LEN, s * 43, 46.1 + h / 2, BED_MID);
    for (let i = 0; i < 8; i++) {
      k.box('paint', 2.0, h - 0.4, 3.4, s * 44.8, 46.1 + h / 2, B0 + 4 + (i * (BED_LEN - 8)) / 7);
    }
    k.box('paint', 3.4, 2.4, BED_LEN + 0.4, s * 43.4, 47.2 + h, BED_MID);
    k.box('dark', 0.8, 1, BED_LEN - 4, s * 45.2, 52.5, BED_MID);
  }
  k.box('paint', 83.8, h, 1.8, 0, 46.1 + h / 2, B1 - 0.2);
  k.box('paint', 83.8, h, 1.8, 0, 46.1 + h / 2, B0 + 0.2);
  for (let i = 0; i < 6; i++) k.box('paint', 3.4, h - 0.4, 2.0, -37.5 + i * 15, 46.1 + h / 2, B0 - 1.7);
  k.box('paint', 87.4, 2.4, 3.4, 0, 47.2 + h, B0);
  for (const s of [-1, 1] as const) {
    k.box('steel', 2, 5, 2, s * 41, 62, B0 - 2.8);
    k.pipe('steel', 0.4, [[s * 44, 63, B0 - 1], [s * 46, 56, B0 - 2], [s * 42, 50, B0 - 2.4]], 8);
  }
}

function buildTruckBedBuckets(variant: BaseTruckVariant): BuiltBuckets {
  const k = new VehicleKit();

  if (variant === 'canvas') {
    addTruckDeck(k, true);
    addTruckSides(k, 20);
    for (const s of [-1, 1] as const) {
      for (let j = 0; j < 3; j++) k.box('wood', 1.6, 4.6, BED_LEN - 6, s * 42, 72 + j * 6.4, BED_MID);
      k.box('wood', 11, 1.6, BED_LEN - 14, s * 35, 60.5, BED_MID);
      for (let i = 0; i < 5; i++) k.bar('dark', 0.7, [s * 31, 45.8, B0 + 14 + i * 25], [s * 31, 59.7, B0 + 14 + i * 25]);
    }
    const prof = (sag: number, f: number): [number, number][] => {
      const p: [number, number][] = [];
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        const a = PI * u;
        const c = Math.cos(a);
        const q = Math.sin(a);
        const x = Math.sign(c) * Math.pow(Math.abs(c), 0.42) * (44.6 - sag * 0.8);
        const y = 86 + Math.pow(q, 0.62) * (33 - sag * 1.5) + Math.sin(f * 0.21 + i) * 0.35;
        p.push([x, y]);
      }
      return [[44.8 + Math.sin(f * 0.5) * 0.8, 67], ...p, [-44.8 - Math.sin(f * 0.5 + 1) * 0.8, 67]];
    };
    const secs: [number, [number, number][]][] = [];
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
      const f = B0 - 1 + ((BED_LEN + 2) * i) / segs;
      const u = ((i / segs) * 4) % 1;
      secs.push([f, prof(Math.sin(PI * u) * 2.4, f)]);
    }
    k.loft('canvas', secs, false);
    k.front('canvas', prof(1, 0).map((p): [number, number] => [p[0] * 0.98, p[1] - 0.8]), 0.8, B1 - 0.4);
    for (let i = 0; i <= 4; i++) {
      const f = B0 + 1 + ((BED_LEN - 2) * i) / 4;
      k.pipe(
        'dark',
        0.9,
        prof(1.6, 0)
          .filter((_, j) => j % 2 === 0)
          .map((p): [number, number, number] => [p[0] * 0.96, p[1] - 1.3, f]),
        30,
      );
    }
    for (const s of [-1, 1] as const) {
      for (let i = 0; i < 12; i++) {
        const f = B0 + 4 + (i * (BED_LEN - 8)) / 11;
        k.bar('seat', 0.35, [s * 45.4, 68, f], [s * 45.5, 60, f + (i % 2 ? 3 : -3)]);
      }
    }
    k.rod('canvas', 4.2, 78, 0, 112, B0 - 2.2, 'x', 12);
    for (const x of [-22, 22] as const) k.pushMat('seat', new THREE.TorusGeometry(4.6, 0.6, 5, 12), x, 112, B0 - 2.2, 0, PI / 2);
    for (const s of [-1, 1] as const) {
      k.loft(
        'canvas',
        [
          [B0 - 1.2, [[s * 44, 67], [s * 44, 100], [s * 38, 110]]],
          [B0 - 3.2, [[s * 35, 67], [s * 36, 100], [s * 33, 110]]],
        ],
        false,
      );
    }
    k.box('wood', 22, 14, 22, -14, 52.8, -84);
    k.box('wood', 18, 12, 20, 14, 51.8, -60, 0, 0.3);
    addJerry(k, 8, 45.8, -104);
    addJerry(k, 16, 45.8, -104);
  } else if (variant === 'tank') {
    addTruckDeck(k, false);
    const ellipse = (sc: number, n = 28): [number, number][] =>
      Array.from({ length: n }, (_, i) => {
        const a = (-i / n) * TAU;
        return [Math.cos(a) * 41 * sc, 76 + Math.sin(a) * 28 * sc];
      });
    const F0 = B0 + 5;
    const F1 = B1 - 3;
    k.loft(
      'paint',
      [
        [F0 - 5, ellipse(0.55)],
        [F0 - 3, ellipse(0.82)],
        [F0, ellipse(0.97)],
        [F0 + 3, ellipse(1)],
        [F1 - 3, ellipse(1)],
        [F1, ellipse(0.97)],
        [F1 + 3, ellipse(0.82)],
        [F1 + 5, ellipse(0.55)],
      ],
      true,
      true,
    );
    for (const u of [0.12, 0.38, 0.62, 0.88] as const) {
      const f = F0 + (F1 - F0) * u;
      const strap = Array.from({ length: 29 }, (_, i): [number, number, number] => {
        const a = (i / 28) * TAU;
        return [Math.cos(a) * 41.6, 76 + Math.sin(a) * 28.6, f];
      });
      k.pipe('dark', 1.1, strap, 40);
      k.box('dark', 62, 8, 5, 0, 49.8, f);
    }
    k.box('dark', 22, 1, BED_LEN - 26, 0, 105.2, BED_MID);
    for (const s of [-1, 1] as const) {
      k.bar('steel', 0.7, [s * 11, 110.2, F0 + 12], [s * 11, 110.2, F1 - 12]);
      for (let i = 0; i < 4; i++) {
        const f = F0 + 12 + (i * (F1 - F0 - 24)) / 3;
        k.bar('steel', 0.6, [s * 11, 104.2, f], [s * 11, 110.2, f]);
      }
    }
    for (const f of [-86, -52, -18] as const) {
      k.rod('steel', 9, 4, 0, 106.4, f, 'y', 16);
      k.rod('dark', 7.6, 1.4, 0, 109.1, f, 'y', 14);
      k.box('dark', 12, 1.4, 1.6, 0, 110.6, f);
    }
    for (const s of [-1, 1] as const) k.bar('steel', 0.8, [30 + s * 5, 43, B0 - 1.4], [26 + s * 4, 97, B0 + 1]);
    for (let i = 0; i < 7; i++) {
      k.bar('steel', 0.6, [24.6 - i * 0.45, 50 + i * 7, B0 - 1 + i * 0.3], [35.2 - i * 0.5, 50 + i * 7, B0 - 1 + i * 0.3]);
    }
    k.box('paint', 26, 18, 8, -14, 56, B0 - 1.2);
    k.box('dark', 22, 14, 0.8, -14, 56, B0 - 5.7);
    for (const x of [-20, -9] as const) {
      k.rod('steel', 2.4, 4, x, 53, B0 - 7.5, 'f', 10);
      k.pushMat('red', new THREE.TorusGeometry(3, 0.55, 5, 12), x, 60, B0 - 6.9);
    }
    for (const s of [-1, 1] as const) {
      k.rod('dark', 4.6, BED_LEN - 20, s * 39, 51, BED_MID, 'f', 12);
      k.rod('steel', 4.8, 2, s * 39, 51, B0 + 8.6, 'f', 12);
    }
    k.rod('red', 3.4, 16, 41, 52, 16, 'y', 10);
  } else if (variant === 'cargo') {
    addTruckDeck(k, true);
    addTruckSides(k, 16);
    for (const s of [-1, 1] as const) {
      for (let i = 0; i < 6; i++) k.box('paint', 2.2, 24.4, 3, s * 41.8, 75.5, B0 + 6 + (i * (BED_LEN - 12)) / 5);
      for (let j = 0; j < 3; j++) k.box('wood', 1.4, 5, BED_LEN - 4, s * 43.7, 68 + j * 8, BED_MID);
    }
    const crate = (x: number, y: number, f: number, w: number, h: number, l: number, ry = 0): void => {
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      const rot = (dx: number, df: number): [number, number] => [x + dx * c - df * s, f + dx * s + df * c];
      k.box('wood', w, h, l, x, y + h / 2, f, 0, ry);
      for (const q of [-1, 1] as const) {
        for (const e of [-1, 1] as const) {
          const [a, b] = rot(q * (w / 2 - 1), e * (l / 2 - 1));
          k.box('seat', 2.8, h + 0.8, 2.8, a, y + h / 2, b, 0, ry);
        }
      }
      for (const e of [-1, 1] as const) {
        for (const t of [2.2, h - 2.2] as const) {
          const [a, b] = rot(0, e * (l / 2 + 0.4));
          k.box('seat', w - 4.4, 2.4, 1.0, a, y + t, b, 0, ry);
          const [m, n] = rot(e * (w / 2 + 0.4), 0);
          k.box('seat', 1.0, 2.4, l - 4.4, m, y + t, n, 0, ry);
        }
      }
    };
    crate(-21, 45.9, -6, 34, 26.8, 32);
    crate(20, 45.9, -7, 36, 30, 30);
    crate(-20, 73.6, -6, 28, 18, 26, 0.12);
    crate(-20, 45.9, -44, 36, 32, 34);
    crate(22, 45.9, -42, 32, 23.6, 32, -0.05);
    crate(21, 70.4, -42, 30, 16, 28, 0.08);
    crate(20, 45.9, -92, 34, 22, 30, 0.06);
    for (const [x, f] of [[-27, -78], [-10, -80], [-26, -98], [-9, -99]] as const) {
      k.rod('paint', 8, 24, x, 58.1, f, 'y', 14);
      for (const y of [50, 58, 66] as const) k.pushMat('dark', new THREE.TorusGeometry(8.1, 0.5, 5, 14), x, y, f, PI / 2);
      k.rod('steel', 1.4, 1, x + 3, 70.6, f, 'y', 8);
    }
    for (const f of [-6, -43] as const) {
      k.pipe('seat', 0.9, [
        [-43, 62, f], [-38, 79, f], [-33, f === -6 ? 93 : 79, f], [-4, f === -6 ? 93 : 79, f],
        [4, f === -6 ? 78 : 88, f], [36, f === -6 ? 78 : 88, f], [40, 74, f], [43, 62, f],
      ], 34);
    }
    addJerry(k, 0, 45.9, -108);
    addJerry(k, -7, 45.9, -108);
  } else {
    // Signals & radar shelter
    addTruckDeck(k, false);
    const s0 = B0 + 2;
    const s1 = -48;
    const sm = (s0 + s1) / 2;
    const sl = s1 - s0;
    k.box('paint', 81.2, 52, sl, 0, 72.1, sm);
    for (const s of [-1, 1] as const) {
      for (let i = 0; i < 6; i++) k.box('paint', 1.4, 49.4, 2.4, s * 41.4, 72.1, s0 + 3 + (i * (sl - 6)) / 5);
      for (const y of [47.4, 97.2] as const) k.box('dark', 1.6, 2, sl + 1, s * 41.8, y, sm);
    }
    k.box('paint', 86, 2.4, sl + 4, 0, 99.4, sm);
    for (let i = 0; i < 4; i++) k.box('dark', 80, 1, 1.6, 0, 101.2, s0 + 10 + i * 15);
    k.box('dark', 28, 44, 1, -14, 69, s0 - 0.6);
    k.box('paint', 25.4, 41.4, 1.2, -14, 69, s0 - 1.7);
    k.box('glassDark', 10, 8, 0.8, -14, 81, s0 - 2.6);
    k.bar('steel', 0.7, [-4, 66, s0 - 2.8], [-4, 74, s0 - 2.8]);
    k.box('dark', 22, 18, 9, 23, 84, s0 - 4.7);
    for (let i = 0; i < 6; i++) k.box('steel', 19, 0.9, 0.8, 23, 77 + i * 2.8, s0 - 9.6);
    k.pushMat('steel', new THREE.TorusGeometry(6, 0.6, 5, 14), 23, 58, s0 - 1.2);
    for (let i = 0; i < 3; i++) k.box('dark', 22, 1.4, 6, -14, 41 - i * 9, s0 - 3 - i * 2);
    for (const q of [-1, 1] as const) k.bar('dark', 0.7, [-14 + q * 10, 44, s0 - 1], [-14 + q * 10, 22, s0 - 8]);
    for (const s of [-1, 1] as const) {
      k.box('dark', 1, 12, 20, s * 41.8, 84, -62);
      for (let i = 0; i < 4; i++) k.box('steel', 1, 1, 18, s * 42.7, 80 + i * 2.8, -62);
    }
    k.box('paint', 34, 26, 24, -22, 59.1, -30);
    for (let i = 0; i < 6; i++) k.box('dark', 26, 1.3, 0.8, -22, 51 + i * 3.4, -17.5);
    k.rod('rust', 1.8, 16, -32, 79, -34, 'y', 8);
    k.pushMat('dark', new THREE.CylinderGeometry(12, 12, 2, 16), 16, 58, -34, 0, 0, PI / 2);
    k.pushMat('dark', new THREE.CylinderGeometry(12, 12, 2, 16), 30, 58, -34, 0, 0, PI / 2);
    k.rod('rubber', 9, 11.6, 23, 58, -34, 'x', 14);
    k.pipe('rubber', 0.8, [[23, 66, -30], [10, 50, -26], [4, 48, -10], [0, 56, -2]], 18);
    k.rod('dark', 14, 5, 0, 48.4, -4, 'y', 16);
    k.rod('paint', 8, 32, 0, 66.5, -4, 'y', 14, 6);
    k.rod('steel', 5, 34, 0, 96.5, -4, 'y', 12);
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2 + 0.78;
      k.bar('dark', 1.1, [Math.cos(a) * 22, 46.2, -4 + Math.sin(a) * 13], [0, 76, -4]);
    }
    for (const s of [-1, 1] as const) {
      k.rod('dark', 2.6, 34, s * 41, 31, -20, 'y', 8);
      k.box('dark', 12, 1.6, 12, s * 41, 13.6, -20);
    }
  }

  return k.finish(30, 90, TRUCK_SCALE_MAT);
}

/** Parabolic mesh radar dish mounted atop the radar truck mast (rotates in `update`). */
function buildRadarDishGeometry(): THREE.BufferGeometry {
  const k = new VehicleKit();
  k.rod('dark', 7, 8, 0, 4, 0, 'y', 12);
  k.box('dark', 10, 16, 12, 0, 14, 0);
  const rib = (x: number, y: number): [number, number, number] => [x, 30 + y, 8 - (x * x) / 170 - (y * y) / 80];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const x = -50 + (100 * i) / n;
    const h = 22 * Math.sqrt(Math.max(0.18, 1 - (x / 54) ** 2));
    k.pipe(
      'steel',
      0.55,
      [-1, -0.5, 0, 0.5, 1].map((v): [number, number, number] => {
        const p = rib(x, v * h);
        return [p[0], p[1], -p[2] + 8];
      }),
      8,
    );
  }
  for (let j = -3; j <= 3; j++) {
    const y = j * 6.5;
    const w = 50 * Math.sqrt(Math.max(0.12, 1 - (y / 23.5) ** 2));
    k.pipe(
      'steel',
      0.48,
      Array.from({ length: 7 }, (_, i): [number, number, number] => {
        const p = rib(-w + (2 * w * i) / 6, y);
        return [p[0], p[1], -p[2] + 8];
      }),
      16,
    );
  }
  for (const s of [-1, 1] as const) {
    k.bar('dark', 1.2, [s * 4, 20, 0], [s * 22, 30, 3]);
    k.bar('dark', 0.8, [s * 30, 18, 6], [0, 28, 30]);
  }
  k.box('tankDark', 7, 9, 7, 0, 29, 31);
  k.bar('dark', 1, [0, 14, 4], [0, 26, 29]);
  const built = k.finish(0, 45, TRUCK_SCALE_MAT);
  if (!built.hardware) throw new Error('Failed to build radar dish geometry');
  return built.hardware;
}

function truckDecals(variant: BaseTruckVariant): { eitri: DecalSpec[]; stencils: DecalSpec[] } {
  const sc = (d: DecalSpec): DecalSpec => ({
    ...d,
    x: d.x * VEHICLE_SCALE,
    y: d.y * VEHICLE_SCALE,
    z: d.z * VEHICLE_SCALE,
    w: d.w * VEHICLE_SCALE,
    h: d.h * VEHICLE_SCALE,
  });
  const eitri: DecalSpec[] = [];
  const stencils: DecalSpec[] = [];
  for (const s of [-1, 1] as const) {
    eitri.push(sc({ x: s * 40.0, y: 57, z: -49, ry: (s * PI) / 2, w: 17, h: 17 }));
    if (variant === 'canvas') eitri.push(sc({ x: s * 46.6, y: 86, z: 52, ry: (s * PI) / 2, w: 24, h: 24 }));
    if (variant === 'tank') {
      eitri.push(sc({ x: s * 42.3, y: 78, z: 52, ry: (s * PI) / 2, w: 26, h: 26 }));
      stencils.push(sc({ x: s * 42.5, y: 74, z: 88, ry: (s * PI) / 2, w: 40, h: 10, key: 'INFLAMÁVEL' }));
    }
    if (variant === 'cargo') eitri.push(sc({ x: s * 46.2, y: 54, z: 52, ry: (s * PI) / 2, w: 13, h: 13 }));
    if (variant === 'radar') eitri.push(sc({ x: s * 42.9, y: 72, z: 86, ry: (s * PI) / 2, w: 26, h: 26 }));
  }
  const codeByVariant: Readonly<Record<BaseTruckVariant, StencilKey>> = {
    canvas: 'CS-114',
    tank: 'CS-208',
    cargo: 'CS-131',
    radar: 'CS-302',
  };
  stencils.push(sc({ x: 0, y: 32, z: -120.5, ry: PI, w: 24, h: 6, key: codeByVariant[variant] }));
  stencils.push(sc({ x: -30, y: 32, z: -120.5, ry: PI, w: 20, h: 5.4, key: 'CALINDRA' }));
  return { eitri, stencils };
}

function makePlaceMatrix(place: BaseVehicleDef, out: THREE.Matrix4): THREE.Matrix4 {
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, place.yaw, 0));
  return out.compose(new THREE.Vector3(place.x, place.y, place.z), quat, new THREE.Vector3(1, 1, 1));
}

function decalMatrix(d: DecalSpec, vehicleMatrix: THREE.Matrix4): THREE.Matrix4 {
  const local = new THREE.Matrix4().compose(
    new THREE.Vector3(d.x, d.y, d.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(d.rx ?? 0, d.ry ?? 0, d.rz ?? 0, 'YXZ')),
    new THREE.Vector3(d.w, d.h, 1),
  );
  return local.premultiply(vehicleMatrix);
}

/**
 * Base Militar vehicles: main battle tanks, armed jeeps and four 6x6 army truck variants (canvas, tanker, cargo, radar),
 * with the white Eitri mark across every hull/cab/body and rotating radar dishes on `ambientMotion` tiers.
 * Static vehicle meshes are instanced per archetype so all 14 yard vehicles render in ~20 draw calls with zero lights
 * and zero per-frame allocations.
 */
export class VehiclesView {
  readonly group = new THREE.Group();
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly radarDishMesh: THREE.InstancedMesh | null = null;
  private readonly radarAnchors: RadarDishAnchor[] = [];
  private readonly scratchMat = new THREE.Matrix4();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly scratchScale = new THREE.Vector3(1, 1, 1);
  private ambientMotion: boolean;
  private lastDishAngle = Number.NaN;
  private disposed = false;

  constructor(
    places: readonly BaseVehicleDef[],
    profile: QualityProfile = QUALITY[DEFAULT_QUALITY],
  ) {
    this.group.name = 'base-vehicles';
    this.ambientMotion = profile.ambientMotion;
    if (places.length === 0) return;

    const camoTex = createCamoTexture();
    const weaveTex = createWeaveTexture();
    const stencilTex = createStencilAtlas();
    if (camoTex) this.ownedTextures.push(camoTex);
    if (weaveTex) this.ownedTextures.push(weaveTex);
    if (stencilTex) this.ownedTextures.push(stencilTex);

    const paintMat = new THREE.MeshStandardMaterial({
      ...(camoTex ? { map: camoTex } : {}),
      vertexColors: true,
      metalness: 0.18,
      roughness: 0.68,
    });
    const hwMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.35,
      roughness: 0.72,
    });
    const canvasMat = new THREE.MeshStandardMaterial({
      ...(weaveTex ? { map: weaveTex } : {}),
      vertexColors: true,
      roughness: 0.96,
      side: THREE.DoubleSide,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1b2a2c,
      metalness: 0.6,
      roughness: 0.08,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ownedMaterials.push(paintMat, hwMat, canvasMat, glassMat);

    const tanks = places.filter((p) => p.kind === 'tank');
    const jeeps = places.filter((p) => p.kind === 'jeep');
    const trucks = places.filter((p) => p.kind === 'truck');

    const eitriMatrices: THREE.Matrix4[] = [];
    const stencilPieces: THREE.BufferGeometry[] = [];
    const pushDecals = (place: BaseVehicleDef, decals: { eitri: DecalSpec[]; stencils: DecalSpec[] }): void => {
      const vMat = makePlaceMatrix(place, new THREE.Matrix4());
      for (const e of decals.eitri) eitriMatrices.push(decalMatrix(e, vMat));
      for (const st of decals.stencils) {
        if (!st.key) continue;
        const row = STENCIL_INDEX[st.key];
        const vTop = 1 - row / STENCIL_ROWS.length;
        const vBot = 1 - (row + 1) / STENCIL_ROWS.length;
        const raw = new THREE.PlaneGeometry(1, 1);
        const uv = raw.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) {
          uv.setY(i, uv.getY(i) > 0.5 ? vTop : vBot);
        }
        const geo = raw.toNonIndexed();
        raw.dispose();
        geo.applyMatrix4(decalMatrix(st, vMat));
        stencilPieces.push(geo);
      }
    };

    const addInstanced = (
      name: string,
      geo: THREE.BufferGeometry | undefined,
      mat: THREE.Material,
      list: readonly BaseVehicleDef[],
      tintTable: Readonly<Record<BaseVehicleCamo, number>> | null,
      castShadow: boolean,
    ): THREE.InstancedMesh | null => {
      if (!geo || list.length === 0) return null;
      this.ownedGeometries.push(geo);
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.name = name;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      const m = new THREE.Matrix4();
      const c = new THREE.Color();
      for (let i = 0; i < list.length; i++) {
        makePlaceMatrix(list[i], m);
        mesh.setMatrixAt(i, m);
        if (tintTable) {
          c.setHex(tintTable[list[i].camo]);
          mesh.setColorAt(i, c);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (mat === glassMat) mesh.renderOrder = 2;
      this.group.add(mesh);
      return mesh;
    };

    if (tanks.length > 0) {
      const built = buildTankBuckets();
      addInstanced('vehicles-tank-paint', built.paint, paintMat, tanks, CAMO_TINT, true);
      addInstanced('vehicles-tank-hardware', built.hardware, hwMat, tanks, null, true);
      const decals = tankDecals();
      for (const p of tanks) pushDecals(p, decals);
    }

    if (jeeps.length > 0) {
      const built = buildJeepBuckets();
      addInstanced('vehicles-jeep-paint', built.paint, paintMat, jeeps, CAMO_TINT, true);
      addInstanced('vehicles-jeep-hardware', built.hardware, hwMat, jeeps, null, true);
      addInstanced('vehicles-jeep-glass', built.glass, glassMat, jeeps, null, false);
      const decals = jeepDecals();
      for (const p of jeeps) pushDecals(p, decals);
    }

    if (trucks.length > 0) {
      const cab = buildTruckCabBuckets();
      addInstanced('vehicles-truck-cab-paint', cab.paint, paintMat, trucks, CAMO_TINT, true);
      addInstanced('vehicles-truck-cab-hardware', cab.hardware, hwMat, trucks, null, true);
      addInstanced('vehicles-truck-cab-glass', cab.glass, glassMat, trucks, null, false);

      for (const variant of ['canvas', 'tank', 'cargo', 'radar'] as const) {
        const subset = trucks.filter((t) => (t.variant ?? 'canvas') === variant);
        if (subset.length === 0) continue;
        const bed = buildTruckBedBuckets(variant);
        addInstanced(`vehicles-truck-${variant}-paint`, bed.paint, paintMat, subset, CAMO_TINT, true);
        addInstanced(`vehicles-truck-${variant}-hardware`, bed.hardware, hwMat, subset, null, true);
        addInstanced(`vehicles-truck-${variant}-canvas`, bed.canvas, canvasMat, subset, TARP_TINT, true);
        const decals = truckDecals(variant);
        for (const p of subset) pushDecals(p, decals);

        if (variant === 'radar') {
          const dishGeo = buildRadarDishGeometry();
          this.ownedGeometries.push(dishGeo);
          const dishMesh = new THREE.InstancedMesh(dishGeo, hwMat, subset.length);
          dishMesh.name = 'vehicles-truck-radar-dish';
          dishMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          dishMesh.castShadow = true;
          dishMesh.receiveShadow = true;
          for (let i = 0; i < subset.length; i++) {
            const p = subset[i];
            const localOffset = new THREE.Vector3(0, 112 * VEHICLE_SCALE, 4 * VEHICLE_SCALE)
              .applyAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
            this.radarAnchors.push({
              index: i,
              basePos: new THREE.Vector3(p.x + localOffset.x, p.y + localOffset.y, p.z + localOffset.z),
              baseYaw: p.yaw,
            });
          }
          this.radarDishMesh = dishMesh;
          this.group.add(dishMesh);
          this.writeDishMatrices(0);
        }
      }
    }

    // White Eitri mark across every tank, jeep and truck in one instanced draw call.
    // `markTexture()` is a shared cache owned by `uniforms.ts`, so `VehiclesView` never disposes it.
    if (eitriMatrices.length > 0 && typeof document !== 'undefined') {
      const quadGeo = new THREE.PlaneGeometry(1, 1);
      this.ownedGeometries.push(quadGeo);
      const eitriMat = new THREE.MeshStandardMaterial({
        map: markTexture(),
        color: 0xffffff,
        emissive: 0xffffff,
        emissiveIntensity: 0.18,
        transparent: true,
        depthWrite: false,
        roughness: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      this.ownedMaterials.push(eitriMat);
      const eitriMesh = new THREE.InstancedMesh(quadGeo, eitriMat, eitriMatrices.length);
      eitriMesh.name = 'vehicles-eitri-marks';
      for (let i = 0; i < eitriMatrices.length; i++) eitriMesh.setMatrixAt(i, eitriMatrices[i]);
      eitriMesh.instanceMatrix.needsUpdate = true;
      this.group.add(eitriMesh);
    }

    // Packed stencils (BRANCH-01, CS-07, CS-114..302, CALINDRA, INFLAMÁVEL) in one merged draw call.
    if (stencilPieces.length > 0 && stencilTex) {
      const mergedStencils = mergeGeometries(stencilPieces, false);
      for (const piece of stencilPieces) piece.dispose();
      if (mergedStencils) {
        mergedStencils.computeBoundingSphere();
        this.ownedGeometries.push(mergedStencils);
        const stencilMat = new THREE.MeshStandardMaterial({
          map: stencilTex,
          transparent: true,
          depthWrite: false,
          roughness: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        this.ownedMaterials.push(stencilMat);
        const stencilMesh = new THREE.Mesh(mergedStencils, stencilMat);
        stencilMesh.name = 'vehicles-stencils';
        this.group.add(stencilMesh);
      }
    } else {
      for (const piece of stencilPieces) piece.dispose();
    }
  }

  /** Updates quality-gated radar dish animation (`ambientMotion`: high & low only, still on performance). */
  setQuality(profile: QualityProfile): void {
    this.ambientMotion = profile.ambientMotion;
  }

  /** Advances radar truck dishes deterministically from server `tick` when powered and `ambientMotion` is on. */
  update(tick: number, powered = true): void {
    if (this.disposed || !this.radarDishMesh || !powered || !this.ambientMotion) return;
    const angle = (tick / TICK_RATE) * RADAR_DISH_RAD_PER_S;
    if (angle === this.lastDishAngle) return;
    this.writeDishMatrices(angle);
  }

  private writeDishMatrices(angle: number): void {
    if (!this.radarDishMesh) return;
    this.lastDishAngle = angle;
    for (let i = 0; i < this.radarAnchors.length; i++) {
      const a = this.radarAnchors[i];
      this.scratchEuler.set(0, a.baseYaw + angle, 0);
      this.scratchQuat.setFromEuler(this.scratchEuler);
      this.scratchMat.compose(a.basePos, this.scratchQuat, this.scratchScale);
      this.radarDishMesh.setMatrixAt(a.index, this.scratchMat);
    }
    this.radarDishMesh.instanceMatrix.needsUpdate = true;
  }

  /** Disposes every owned geometry, material and canvas texture once (preserving the shared `markTexture`). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.group.clear();
    for (const geo of this.ownedGeometries) geo.dispose();
    for (const mat of this.ownedMaterials) mat.dispose();
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
    this.ownedTextures.length = 0;
  }
}
