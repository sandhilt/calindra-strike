import * as THREE from 'three';

/**
 * Desert horizon for Base Militar: three concentric depth layers of low-poly, flat-shaded sandstone canyon walls,
 * lone buttes, flat-topped mesas and a pale distant range, plus an under-sand ground skirt closing the gap past
 * `dressing-sand` (half-size 4400). Three static `MeshBasicMaterial` draw calls (vertex-coloured, fogged, white
 * base colour so `world.ts` dims them cleanly with `look.scenery`), zero per-frame work, strictly outside radius 4300.
 */

/** Minimum horizontal radius of any base horizon vertex (world units). Desert rocks, cacti, dunes and patrol jeep stay inside. */
export const BASE_HORIZON_INNER_RADIUS = 4300;
/** Draw-call budget across all base horizon layers. */
export const BASE_HORIZON_MAX_DRAW_CALLS = 3;
/** Triangle budget across all base horizon layers. */
export const BASE_HORIZON_MAX_TRIANGLES = 12000;

/** Foot elevation of every landform so sloping desert dunes never expose a gap underneath (world units). */
const FOOT_Y = -60;
/**
 * Sand-coloured skirt sitting 3.5 units under `dressing-sand` (`y = -0.5`, half-size 4400) so the desert floor continues
 * past the sand square and out under every mesa without z-fighting at 24-bit depth resolution across the whole map.
 */
const SKIRT_Y = -4;
const SKIRT_INNER_RADIUS = 4320;
const SKIRT_MID_RADIUS = 5600;
const SKIRT_OUTER_RADIUS = 7400;
const SKIRT_SEGMENTS = 72;

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

/** Baked sunlight direction matching Base Militar's azimuth (`sunDir: -0.65, 1, 0.38`) at a lower elevation for crisp cliff contrast. */
const SUN_LEN = Math.hypot(-0.65, 0.58, 0.38);
const SUN_X = -0.65 / SUN_LEN;
const SUN_Y = 0.58 / SUN_LEN;
const SUN_Z = 0.38 / SUN_LEN;

const STRATA_HEX = [
  0xa9563a, // rust sandstone
  0xc8884b, // golden ochre
  0xdcc193, // sunlit cream
  0xbc7240, // warm sienna
  0x974931, // deep iron rust
  0xd2ab78, // buff sandstone
] as const;

const TALUS_HEX = 0xb99468;
const TERRACE_HEX = 0xdcc092;
const CAP_TOP_HEX = 0xcfa572;
const CAP_BAND_HEX = 0x9b4d33;
const SUN_TINT_HEX = 0xffe5bd;
const SHADOW_BOUNCE_HEX = 0x4e5263;

const SKIRT_INNER_HEX = 0xb1976e;
const SKIRT_MID_HEX = 0xbda57f;
const SKIRT_OUTER_HEX = 0xc9b597;

type BandKind = 'talus' | 'lowerCliff' | 'terrace' | 'upperCliff' | 'capBand' | 'capTop';
type LayerIndex = 0 | 1 | 2;

interface LayerStyle {
  readonly name: string;
  readonly ambient: number;
  readonly sunGain: number;
  readonly skyGain: number;
  readonly hazeShare: number;
  readonly lowHazeShare: number;
  readonly lowHazeHeight: number;
  readonly hazeHex: number;
}

const LAYER_STYLES: readonly [LayerStyle, LayerStyle, LayerStyle] = [
  {
    name: 'base-horizon-near',
    ambient: 0.44,
    sunGain: 0.56,
    skyGain: 0.14,
    hazeShare: 0,
    lowHazeShare: 0,
    lowHazeHeight: 1,
    hazeHex: 0xd2bc9c,
  },
  {
    name: 'base-horizon-mid',
    ambient: 0.54,
    sunGain: 0.44,
    skyGain: 0.12,
    hazeShare: 0.24,
    lowHazeShare: 0.08,
    lowHazeHeight: 320,
    hazeHex: 0xd2bc9c,
  },
  {
    name: 'base-horizon-far',
    ambient: 0.64,
    sunGain: 0.32,
    skyGain: 0.1,
    hazeShare: 0.48,
    lowHazeShare: 0.12,
    lowHazeHeight: 420,
    hazeHex: 0xd8c5a5,
  },
];

interface ProfileRing {
  /** Fraction of total height above y = 0; `null` anchors the ring at `FOOT_Y`. */
  readonly heightShare: number | null;
  readonly radialScale: number;
  /** Geological role of the band rising from the previous ring to this ring. */
  readonly bandBelow: BandKind;
  /** Subtle ambient-occlusion darkening along structural creases (talus-cliff and terrace inner seams). */
  readonly creaseDarken: number;
}

const PLAIN_PROFILE: readonly ProfileRing[] = [
  { heightShare: null, radialScale: 1.58, bandBelow: 'talus', creaseDarken: 0 },
  { heightShare: 0.24, radialScale: 1.0, bandBelow: 'talus', creaseDarken: 0.08 },
  { heightShare: 0.5, radialScale: 0.92, bandBelow: 'lowerCliff', creaseDarken: 0 },
  { heightShare: 0.57, radialScale: 0.72, bandBelow: 'terrace', creaseDarken: 0.14 },
  { heightShare: 0.88, radialScale: 0.66, bandBelow: 'upperCliff', creaseDarken: 0 },
  { heightShare: 1.0, radialScale: 0.61, bandBelow: 'capBand', creaseDarken: 0 },
];

const CROWNED_PROFILE: readonly ProfileRing[] = [
  { heightShare: null, radialScale: 1.58, bandBelow: 'talus', creaseDarken: 0 },
  { heightShare: 0.22, radialScale: 1.0, bandBelow: 'talus', creaseDarken: 0.08 },
  { heightShare: 0.45, radialScale: 0.92, bandBelow: 'lowerCliff', creaseDarken: 0 },
  { heightShare: 0.52, radialScale: 0.74, bandBelow: 'terrace', creaseDarken: 0.12 },
  { heightShare: 0.74, radialScale: 0.69, bandBelow: 'upperCliff', creaseDarken: 0 },
  { heightShare: 0.8, radialScale: 0.46, bandBelow: 'terrace', creaseDarken: 0.14 },
  { heightShare: 0.95, radialScale: 0.41, bandBelow: 'capBand', creaseDarken: 0 },
  { heightShare: 1.0, radialScale: 0.37, bandBelow: 'upperCliff', creaseDarken: 0 },
];

interface WallSpec {
  readonly startDeg: number;
  readonly endDeg: number;
  readonly radius: number;
  readonly halfDepth: number;
  readonly minH: number;
  readonly maxH: number;
  readonly segments: number;
  readonly tintHex: number;
  readonly pattern: readonly number[];
}

interface MesaSpec {
  readonly angleDeg: number;
  readonly radius: number;
  readonly halfLen: number;
  readonly halfDepth: number;
  readonly height: number;
  readonly segments: number;
  readonly crowned: boolean;
  readonly yawOffset: number;
  readonly tintHex: number;
}

const TINT_OCHRE = 0xcfa060;
const TINT_RUST = 0xa64d32;
const TINT_BUFF = 0xd6b98b;

/**
 * Eight open desert sky corridors stay clear across all three layers (around 13°, 63°, 110°, 151°, 195°, 243°, 291°, 337°),
 * framing both vehicle gate roads (~15° east, ~195° west) and preventing the horizon from enclosing the base like a wall.
 */
const NEAR_WALLS: readonly WallSpec[] = [
  { startDeg: 346, endDeg: 364, radius: 4750, halfDepth: 175, minH: 290, maxH: 560, segments: 7, tintHex: TINT_RUST, pattern: [0.16, 0.22, 0.96, 1.0, 0.98, 0.56, 0.52, 0.1] },
  { startDeg: 74, endDeg: 91, radius: 4740, halfDepth: 180, minH: 330, maxH: 630, segments: 7, tintHex: TINT_OCHRE, pattern: [0.12, 0.6, 0.62, 1.0, 1.0, 0.94, 0.42, 0.08] },
  { startDeg: 120, endDeg: 136, radius: 4760, halfDepth: 170, minH: 270, maxH: 520, segments: 7, tintHex: TINT_BUFF, pattern: [0.14, 0.94, 1.0, 0.96, 0.44, 0.42, 0.68, 0.12] },
  { startDeg: 204, endDeg: 221, radius: 4750, halfDepth: 180, minH: 340, maxH: 650, segments: 7, tintHex: TINT_RUST, pattern: [0.1, 0.48, 0.52, 1.0, 1.0, 0.64, 0.6, 0.14] },
  { startDeg: 254, endDeg: 272, radius: 4740, halfDepth: 185, minH: 360, maxH: 680, segments: 7, tintHex: TINT_OCHRE, pattern: [0.18, 0.68, 0.72, 1.0, 1.0, 0.96, 0.48, 0.16] },
  { startDeg: 301, endDeg: 316, radius: 4760, halfDepth: 170, minH: 280, maxH: 530, segments: 7, tintHex: TINT_BUFF, pattern: [0.12, 0.58, 1.0, 0.96, 0.54, 0.52, 0.34, 0.08] },
];

const NEAR_BUTTES: readonly MesaSpec[] = [
  { angleDeg: 26, radius: 4720, halfLen: 220, halfDepth: 145, height: 470, segments: 14, crowned: true, yawOffset: 0.1, tintHex: TINT_RUST },
  { angleDeg: 46, radius: 4790, halfLen: 185, halfDepth: 135, height: 310, segments: 14, crowned: false, yawOffset: -0.14, tintHex: TINT_OCHRE },
  { angleDeg: 99, radius: 4710, halfLen: 145, halfDepth: 120, height: 280, segments: 14, crowned: false, yawOffset: 0.12, tintHex: TINT_BUFF },
  { angleDeg: 165, radius: 4730, halfLen: 215, halfDepth: 145, height: 450, segments: 14, crowned: true, yawOffset: -0.1, tintHex: TINT_OCHRE },
  { angleDeg: 181, radius: 4700, halfLen: 160, halfDepth: 125, height: 295, segments: 14, crowned: false, yawOffset: 0.15, tintHex: TINT_RUST },
  { angleDeg: 230, radius: 4780, halfLen: 160, halfDepth: 130, height: 340, segments: 14, crowned: false, yawOffset: -0.12, tintHex: TINT_BUFF },
  { angleDeg: 280, radius: 4730, halfLen: 165, halfDepth: 130, height: 410, segments: 14, crowned: true, yawOffset: 0.08, tintHex: TINT_RUST },
  { angleDeg: 324, radius: 4790, halfLen: 150, halfDepth: 120, height: 270, segments: 14, crowned: false, yawOffset: -0.14, tintHex: TINT_OCHRE },
];

const MID_WALLS: readonly WallSpec[] = [
  { startDeg: 347, endDeg: 364, radius: 5720, halfDepth: 195, minH: 540, maxH: 840, segments: 6, tintHex: TINT_OCHRE, pattern: [0.22, 0.92, 1.0, 0.96, 0.56, 0.52, 0.16] },
  { startDeg: 24, endDeg: 39, radius: 5690, halfDepth: 200, minH: 580, maxH: 880, segments: 6, tintHex: TINT_RUST, pattern: [0.18, 0.58, 1.0, 1.0, 0.72, 0.44, 0.12] },
  { startDeg: 74, endDeg: 88, radius: 5740, halfDepth: 205, minH: 600, maxH: 920, segments: 6, tintHex: TINT_BUFF, pattern: [0.24, 1.0, 1.0, 0.92, 0.62, 0.58, 0.18] },
  { startDeg: 120, endDeg: 138, radius: 5720, halfDepth: 195, minH: 560, maxH: 850, segments: 6, tintHex: TINT_OCHRE, pattern: [0.14, 0.6, 0.64, 1.0, 1.0, 0.48, 0.2] },
  { startDeg: 163, endDeg: 176, radius: 5700, halfDepth: 200, minH: 620, maxH: 940, segments: 6, tintHex: TINT_RUST, pattern: [0.22, 0.74, 1.0, 1.0, 0.86, 0.52, 0.18] },
  { startDeg: 204, endDeg: 219, radius: 5730, halfDepth: 200, minH: 590, maxH: 890, segments: 6, tintHex: TINT_BUFF, pattern: [0.18, 0.62, 1.0, 0.96, 0.58, 0.54, 0.14] },
  { startDeg: 254, endDeg: 270, radius: 5710, halfDepth: 205, minH: 640, maxH: 960, segments: 6, tintHex: TINT_OCHRE, pattern: [0.24, 0.78, 1.0, 1.0, 0.94, 0.58, 0.2] },
  { startDeg: 301, endDeg: 315, radius: 5730, halfDepth: 195, minH: 550, maxH: 840, segments: 6, tintHex: TINT_RUST, pattern: [0.18, 0.72, 0.96, 1.0, 0.56, 0.44, 0.14] },
];

const MID_BUTTES: readonly MesaSpec[] = [
  { angleDeg: 49, radius: 5750, halfLen: 225, halfDepth: 170, height: 660, segments: 12, crowned: true, yawOffset: 0.12, tintHex: TINT_BUFF },
  { angleDeg: 97, radius: 5680, halfLen: 205, halfDepth: 165, height: 710, segments: 12, crowned: true, yawOffset: -0.1, tintHex: TINT_RUST },
  { angleDeg: 184, radius: 5670, halfLen: 185, halfDepth: 155, height: 610, segments: 12, crowned: false, yawOffset: 0.08, tintHex: TINT_OCHRE },
  { angleDeg: 229, radius: 5760, halfLen: 215, halfDepth: 165, height: 720, segments: 12, crowned: true, yawOffset: -0.12, tintHex: TINT_OCHRE },
  { angleDeg: 279, radius: 5690, halfLen: 215, halfDepth: 165, height: 730, segments: 12, crowned: true, yawOffset: 0.1, tintHex: TINT_BUFF },
  { angleDeg: 323.5, radius: 5710, halfLen: 195, halfDepth: 160, height: 590, segments: 12, crowned: false, yawOffset: -0.09, tintHex: TINT_RUST },
];

const FAR_RANGES: readonly WallSpec[] = [
  { startDeg: 346, endDeg: 364, radius: 6760, halfDepth: 230, minH: 760, maxH: 1180, segments: 7, tintHex: TINT_BUFF, pattern: [0.22, 0.62, 1.0, 1.0, 0.84, 0.54, 0.44, 0.16] },
  { startDeg: 23, endDeg: 38, radius: 6780, halfDepth: 235, minH: 800, maxH: 1240, segments: 6, tintHex: TINT_OCHRE, pattern: [0.24, 0.72, 1.0, 1.0, 0.88, 0.52, 0.2] },
  { startDeg: 44, endDeg: 52, radius: 6740, halfDepth: 215, minH: 680, maxH: 1040, segments: 5, tintHex: TINT_RUST, pattern: [0.26, 0.82, 1.0, 0.96, 0.56, 0.22] },
  { startDeg: 74, endDeg: 88, radius: 6770, halfDepth: 235, minH: 840, maxH: 1270, segments: 6, tintHex: TINT_RUST, pattern: [0.24, 0.78, 1.0, 1.0, 0.82, 0.54, 0.2] },
  { startDeg: 94, endDeg: 101, radius: 6730, halfDepth: 215, minH: 700, maxH: 1060, segments: 5, tintHex: TINT_BUFF, pattern: [0.22, 0.88, 1.0, 0.86, 0.54, 0.2] },
  { startDeg: 120, endDeg: 139, radius: 6760, halfDepth: 230, minH: 740, maxH: 1190, segments: 7, tintHex: TINT_OCHRE, pattern: [0.16, 0.56, 0.94, 1.0, 0.88, 0.58, 0.48, 0.18] },
  { startDeg: 162, endDeg: 185, radius: 6770, halfDepth: 235, minH: 780, maxH: 1230, segments: 7, tintHex: TINT_BUFF, pattern: [0.2, 0.68, 1.0, 0.94, 0.62, 0.82, 0.52, 0.18] },
  { startDeg: 204, endDeg: 219, radius: 6760, halfDepth: 235, minH: 820, maxH: 1280, segments: 6, tintHex: TINT_RUST, pattern: [0.24, 0.72, 1.0, 1.0, 0.82, 0.52, 0.2] },
  { startDeg: 225, endDeg: 232, radius: 6730, halfDepth: 215, minH: 680, maxH: 1050, segments: 5, tintHex: TINT_OCHRE, pattern: [0.22, 0.82, 1.0, 0.9, 0.54, 0.2] },
  { startDeg: 254, endDeg: 270, radius: 6770, halfDepth: 240, minH: 860, maxH: 1290, segments: 7, tintHex: TINT_OCHRE, pattern: [0.26, 0.68, 1.0, 1.0, 0.96, 0.74, 0.52, 0.24] },
  { startDeg: 276, endDeg: 282, radius: 6730, halfDepth: 215, minH: 720, maxH: 1100, segments: 5, tintHex: TINT_RUST, pattern: [0.24, 0.88, 1.0, 0.84, 0.52, 0.2] },
  { startDeg: 301, endDeg: 326, radius: 6760, halfDepth: 235, minH: 760, maxH: 1170, segments: 7, tintHex: TINT_BUFF, pattern: [0.2, 0.62, 0.88, 1.0, 0.76, 0.58, 0.48, 0.18] },
];

type Rng = () => number;

function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

interface Point3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

interface ColorScratch {
  readonly strata: readonly THREE.Color[];
  readonly talus: THREE.Color;
  readonly terrace: THREE.Color;
  readonly capTop: THREE.Color;
  readonly capBand: THREE.Color;
  readonly sunTint: THREE.Color;
  readonly shadowBounce: THREE.Color;
  readonly haze: readonly [THREE.Color, THREE.Color, THREE.Color];
  readonly work: THREE.Color;
  readonly tint: THREE.Color;
}

function createColorScratch(): ColorScratch {
  return {
    strata: STRATA_HEX.map((hex) => new THREE.Color(hex)),
    talus: new THREE.Color(TALUS_HEX),
    terrace: new THREE.Color(TERRACE_HEX),
    capTop: new THREE.Color(CAP_TOP_HEX),
    capBand: new THREE.Color(CAP_BAND_HEX),
    sunTint: new THREE.Color(SUN_TINT_HEX),
    shadowBounce: new THREE.Color(SHADOW_BOUNCE_HEX),
    haze: [
      new THREE.Color(LAYER_STYLES[0].hazeHex),
      new THREE.Color(LAYER_STYLES[1].hazeHex),
      new THREE.Color(LAYER_STYLES[2].hazeHex),
    ],
    work: new THREE.Color(),
    tint: new THREE.Color(),
  };
}

class LayerMeshBuilder {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];

  pushFlat(a: Point3, b: Point3, c: Point3, color: THREE.Color): void {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    const { r, g, b: bl } = color;
    this.col.push(r, g, bl, r, g, bl, r, g, bl);
  }

  pushSmooth(a: Point3, b: Point3, c: Point3, ca: THREE.Color, cb: THREE.Color, cc: THREE.Color): void {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.col.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }

  build(name: string): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geometry.computeBoundingSphere();
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      fog: true,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    return mesh;
  }
}

/** Computes flat-shaded sandstone strata colour for one triangle face and writes it into `scratch.work`. */
function shadeSandstoneFace(
  a: Point3,
  b: Point3,
  c: Point3,
  band: BandKind,
  layer: LayerIndex,
  crevice: number,
  creaseDarken: number,
  tintHex: number,
  strataPhase: number,
  facetJitter: number,
  scratch: ColorScratch,
): THREE.Color {
  const e1x = b.x - a.x;
  const e1y = b.y - a.y;
  const e1z = b.z - a.z;
  const e2x = c.x - a.x;
  const e2y = c.y - a.y;
  const e2z = c.z - a.z;
  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  const nLen = Math.hypot(nx, ny, nz);
  if (nLen > 1e-8) {
    nx /= nLen;
    ny /= nLen;
    nz /= nLen;
  } else {
    nx = 0;
    ny = 1;
    nz = 0;
  }

  const mx = (a.x + b.x + c.x) / 3;
  const my = (a.y + b.y + c.y) / 3;
  const mz = (a.z + b.z + c.z) / 3;
  const angle = Math.atan2(mz, mx);

  // Horizontal sedimentary rock strata with a gentle geological dip across the basin.
  const bedCount = scratch.strata.length;
  const bedCoord = (my + 24 * Math.sin(angle * 3 + strataPhase)) / 108;
  const bedFloor = Math.floor(bedCoord);
  const idx = ((bedFloor % bedCount) + bedCount) % bedCount;
  const nextIdx = (idx + 1) % bedCount;
  const bedBlend = smoothstep(((bedCoord - bedFloor) - 0.72) / 0.28);

  const out = scratch.work.copy(scratch.strata[idx]).lerp(scratch.strata[nextIdx], bedBlend);
  out.lerp(scratch.tint.setHex(tintHex), 0.16);

  if (band === 'talus') {
    const heightFade = clamp01((my + 20) / 220);
    out.lerp(scratch.talus, 0.78 - 0.36 * heightFade);
  } else if (band === 'terrace') {
    out.lerp(scratch.terrace, 0.36);
  } else if (band === 'capTop') {
    out.lerp(scratch.capTop, 0.44);
  } else if (band === 'capBand') {
    out.lerp(scratch.capBand, 0.26);
  }

  // Baked sunlit side, shaded side and crevice ambient occlusion.
  const style = LAYER_STYLES[layer];
  const ndotl = nx * SUN_X + ny * SUN_Y + nz * SUN_Z;
  const sunLit = clamp01((ndotl + 0.12) / 1.12);
  const shadeShare = 1 - clamp01((ndotl + 0.5) / 1.0);
  const skyFill = 0.5 + 0.5 * ny;
  const ao = Math.max(0.58, 1 - 0.3 * crevice - creaseDarken);
  const light = (style.ambient + style.sunGain * sunLit + style.skyGain * skyFill) * ao * facetJitter;

  out.multiplyScalar(light);
  if (sunLit > 0.35) out.lerp(scratch.sunTint, 0.1 * (sunLit - 0.35));
  if (shadeShare > 0) out.lerp(scratch.shadowBounce, 0.14 * shadeShare);

  // Aerial perspective: paler and softer with depth layer, plus faint ground dust near the feet of distant ranges.
  const dustHaze = style.lowHazeShare * clamp01(1 - my / style.lowHazeHeight);
  const totalHaze = clamp01(style.hazeShare + dustHaze);
  if (totalHaze > 0) out.lerp(scratch.haze[layer], totalHaze);

  out.r = clamp01(out.r);
  out.g = clamp01(out.g);
  out.b = clamp01(out.b);
  return out;
}

/**
 * Computes per-station inward concavity in `[0, 1]` for a clockwise-from-`+Y` perimeter loop.
 * Inward gullies and canyon alcoves return high values so crevices bake darker than protruding buttresses.
 */
function perimeterCrevices(loop: readonly Point3[]): number[] {
  const n = loop.length;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const prev = loop[(i - 1 + n) % n];
    const curr = loop[i];
    const next = loop[(i + 1) % n];
    const dx1 = curr.x - prev.x;
    const dz1 = curr.z - prev.z;
    const dx2 = next.x - curr.x;
    const dz2 = next.z - curr.z;
    const l1 = Math.hypot(dx1, dz1);
    const l2 = Math.hypot(dx2, dz2);
    if (l1 < 1e-5 || l2 < 1e-5) {
      out[i] = 0;
      continue;
    }
    const crossY = (dz1 / l1) * (dx2 / l2) - (dx1 / l1) * (dz2 / l2);
    out[i] = clamp01(crossY * 1.45);
  }
  return out;
}

/** Emits all side wall bands connecting consecutive clockwise-from-`+Y` elevation rings. */
function emitWallBands(
  builder: LayerMeshBuilder,
  rings: readonly (readonly Point3[])[],
  profile: readonly ProfileRing[],
  crevices: readonly number[],
  layer: LayerIndex,
  tintHex: number,
  strataPhase: number,
  rng: Rng,
  scratch: ColorScratch,
): void {
  const n = rings[0].length;
  for (let r = 0; r < rings.length - 1; r++) {
    const lo = rings[r];
    const hi = rings[r + 1];
    const { bandBelow, creaseDarken } = profile[r + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const p0 = lo[i];
      const p1 = lo[j];
      const q0 = hi[i];
      const q1 = hi[j];
      const crevice = (crevices[i] + crevices[j]) * 0.5;
      const c1 = shadeSandstoneFace(p0, q0, p1, bandBelow, layer, crevice, creaseDarken, tintHex, strataPhase, 0.96 + rng() * 0.08, scratch);
      builder.pushFlat(p0, q0, p1, c1);
      const c2 = shadeSandstoneFace(q0, q1, p1, bandBelow, layer, crevice, creaseDarken, tintHex, strataPhase, 0.96 + rng() * 0.08, scratch);
      builder.pushFlat(q0, q1, p1, c2);
    }
  }
}

/** Enforces the outer desert clearance so no flared talus foot ever crosses inside `BASE_HORIZON_INNER_RADIUS`. */
function clampOutside(x: number, y: number, z: number, minRadius: number): Point3 {
  const r = Math.hypot(x, z);
  if (r >= minRadius || r < 1e-6) return { x, y, z };
  const s = minRadius / r;
  return { x: x * s, y, z: z * s };
}

/** Adds one freestanding flat-topped butte or double-stepped mesa with talus foot, terraces and carved crevices. */
function addMesa(
  builder: LayerMeshBuilder,
  spec: MesaSpec,
  layer: LayerIndex,
  rng: Rng,
  scratch: ColorScratch,
): void {
  const angle = spec.angleDeg * DEG;
  const cx = Math.cos(angle) * spec.radius;
  const cz = Math.sin(angle) * spec.radius;
  const basisAngle = angle + spec.yawOffset;
  const rx = Math.cos(basisAngle);
  const rz = Math.sin(basisAngle);
  const tx = -rz;
  const tz = rx;

  const n = spec.segments;
  const profile = spec.crowned ? CROWNED_PROFILE : PLAIN_PROFILE;
  const ph1 = rng() * TAU;
  const ph2 = rng() * TAU;
  const strataPhase = rng() * TAU;

  const shapeR = new Array<number>(n);
  const heightJitter = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const phi = (i / n) * TAU;
    const lobe = 0.08 * Math.sin(2 * phi + ph1) + 0.06 * Math.cos(3 * phi + ph2);
    // Periodic sharp flutes carve real canyon gullies between protruding sandstone ribs.
    const flute = i % 3 === 1 ? -(0.06 + rng() * 0.1) : (rng() - 0.38) * 0.14;
    shapeR[i] = Math.max(0.76, Math.min(1.13, 1 + lobe + flute));
    heightJitter[i] = (rng() - 0.5) * 0.028;
  }

  const rings: Point3[][] = [];
  for (let rIdx = 0; rIdx < profile.length; rIdx++) {
    const ringSpec = profile[rIdx];
    const isTop = rIdx === profile.length - 1;
    const ring: Point3[] = [];
    for (let i = 0; i < n; i++) {
      const phi = (i / n) * TAU;
      const u = Math.cos(phi) * spec.halfDepth * shapeR[i] * ringSpec.radialScale;
      const v = Math.sin(phi) * spec.halfLen * shapeR[i] * ringSpec.radialScale;
      const wx = cx + rx * u + tx * v;
      const wz = cz + rz * u + tz * v;
      let wy = FOOT_Y;
      if (ringSpec.heightShare !== null) {
        const jScale = isTop ? 0.45 : 1;
        wy = spec.height * (ringSpec.heightShare + heightJitter[i] * jScale);
      }
      ring.push(clampOutside(wx, wy, wz, BASE_HORIZON_INNER_RADIUS + 20));
    }
    rings.push(ring);
  }

  const crevices = perimeterCrevices(rings[1]);
  emitWallBands(builder, rings, profile, crevices, layer, spec.tintHex, strataPhase, rng, scratch);

  // Flat mesa plateau cap (star-shaped fan from centroid; clockwise loop yields upward normal `(center, next, curr)`).
  const topRing = rings[rings.length - 1];
  const centerTop = clampOutside(cx, spec.height * 1.008, cz, BASE_HORIZON_INNER_RADIUS + 20);
  for (let i = 0; i < n; i++) {
    const next = topRing[(i + 1) % n];
    const curr = topRing[i];
    const col = shadeSandstoneFace(centerTop, next, curr, 'capTop', layer, 0, 0, spec.tintHex, strataPhase, 0.98 + rng() * 0.04, scratch);
    builder.pushFlat(centerTop, next, curr, col);
  }
}

/** Adds one broken curved canyon wall or stepped desert range with flat plateau sections and terraced headlands. */
function addCanyonWall(
  builder: LayerMeshBuilder,
  spec: WallSpec,
  layer: LayerIndex,
  rng: Rng,
  scratch: ColorScratch,
): void {
  const s = spec.segments;
  const startRad = spec.startDeg * DEG;
  const endRad = spec.endDeg * DEG;
  const meanderPhase = rng() * TAU;
  const meanderAmp = layer === 0 ? 32 : layer === 1 ? 42 : 52;
  const strataPhase = rng() * TAU;

  const thetas = new Array<number>(s + 1);
  const rSpine = new Array<number>(s + 1);
  const dSpine = new Array<number>(s + 1);
  const hSpine = new Array<number>(s + 1);
  const fluteIn = new Array<number>(s + 1);
  const fluteOut = new Array<number>(s + 1);

  for (let k = 0; k <= s; k++) {
    const t = k / s;
    thetas[k] = startRad + (endRad - startRad) * t;
    rSpine[k] = spec.radius + meanderAmp * Math.sin(t * TAU + meanderPhase);
    const endTaper = k === 0 || k === s ? 0.78 : 1;
    dSpine[k] = spec.halfDepth * endTaper;
    const pIdx = Math.min(spec.pattern.length - 1, Math.round(t * (spec.pattern.length - 1)));
    const pVal = spec.pattern[pIdx];
    hSpine[k] = spec.minH + (spec.maxH - spec.minH) * pVal + (rng() - 0.5) * 14;
    // Negative fluteIn pushes the inner cliff away from the base into a shadowed vertical alcove.
    fluteIn[k] = k > 0 && k < s && k % 2 === 1 ? -(0.07 + rng() * 0.11) : (rng() - 0.4) * 0.14;
    fluteOut[k] = (rng() - 0.45) * 0.14;
  }

  const noseLow = (dSpine[0] * 0.72) / rSpine[0];
  const noseHigh = (dSpine[s] * 0.72) / rSpine[s];
  const hLowNose = hSpine[0] * 0.88;
  const hHighNose = hSpine[s] * 0.88;

  const profile = PLAIN_PROFILE;
  const rings: Point3[][] = [];
  const topInner: Point3[] = [];
  const topOuter: Point3[] = [];
  let topLowNose: Point3 = { x: 0, y: 0, z: 0 };
  let topHighNose: Point3 = { x: 0, y: 0, z: 0 };

  for (let rIdx = 0; rIdx < profile.length; rIdx++) {
    const ringSpec = profile[rIdx];
    const isTop = rIdx === profile.length - 1;
    const sc = ringSpec.radialScale;
    const yOf = (h: number): number => (ringSpec.heightShare === null ? FOOT_Y : h * ringSpec.heightShare);

    const outerPts: Point3[] = [];
    const innerPts: Point3[] = [];
    for (let k = 0; k <= s; k++) {
      const cosT = Math.cos(thetas[k]);
      const sinT = Math.sin(thetas[k]);
      const rOut = rSpine[k] + dSpine[k] * (1 + fluteOut[k]) * sc;
      const rIn = rSpine[k] - dSpine[k] * (1 + fluteIn[k]) * sc;
      const y = yOf(hSpine[k]);
      outerPts.push(clampOutside(cosT * rOut, y, sinT * rOut, BASE_HORIZON_INNER_RADIUS + 20));
      innerPts.push(clampOutside(cosT * rIn, y, sinT * rIn, BASE_HORIZON_INNER_RADIUS + 20));
    }

    const highAngle = thetas[s] + noseHigh * sc;
    const highNose = clampOutside(Math.cos(highAngle) * rSpine[s], yOf(hHighNose), Math.sin(highAngle) * rSpine[s], BASE_HORIZON_INNER_RADIUS + 20);
    const lowAngle = thetas[0] - noseLow * sc;
    const lowNose = clampOutside(Math.cos(lowAngle) * rSpine[0], yOf(hLowNose), Math.sin(lowAngle) * rSpine[0], BASE_HORIZON_INNER_RADIUS + 20);

    // Clockwise from +Y: outer (+theta) -> high headland -> inner (-theta) -> low headland.
    const loop: Point3[] = [...outerPts, highNose];
    for (let k = s; k >= 0; k--) loop.push(innerPts[k]);
    loop.push(lowNose);
    rings.push(loop);

    if (isTop) {
      for (let k = 0; k <= s; k++) {
        topInner.push(innerPts[k]);
        topOuter.push(outerPts[k]);
      }
      topLowNose = lowNose;
      topHighNose = highNose;
    }
  }

  const crevices = perimeterCrevices(rings[1]);
  emitWallBands(builder, rings, profile, crevices, layer, spec.tintHex, strataPhase, rng, scratch);

  // Flat top plateau strip along the spine plus both headland caps (all upward-facing +Y).
  for (let k = 0; k < s; k++) {
    const i0 = topInner[k];
    const i1 = topInner[k + 1];
    const o0 = topOuter[k];
    const o1 = topOuter[k + 1];
    const c1 = shadeSandstoneFace(i0, i1, o0, 'capTop', layer, 0, 0, spec.tintHex, strataPhase, 0.98 + rng() * 0.04, scratch);
    builder.pushFlat(i0, i1, o0, c1);
    const c2 = shadeSandstoneFace(o0, i1, o1, 'capTop', layer, 0, 0, spec.tintHex, strataPhase, 0.98 + rng() * 0.04, scratch);
    builder.pushFlat(o0, i1, o1, c2);
  }
  const cHigh = shadeSandstoneFace(topInner[s], topHighNose, topOuter[s], 'capTop', layer, 0, 0, spec.tintHex, strataPhase, 1, scratch);
  builder.pushFlat(topInner[s], topHighNose, topOuter[s], cHigh);
  const cLow = shadeSandstoneFace(topOuter[0], topLowNose, topInner[0], 'capTop', layer, 0, 0, spec.tintHex, strataPhase, 1, scratch);
  builder.pushFlat(topOuter[0], topLowNose, topInner[0], cLow);
}

/**
 * Adds a sand-coloured annular skirt at `y = SKIRT_Y` from radius 4320 (80 units inside the `dressing-sand` square)
 * out to radius 7400 (past the far mountain range) so no gap shows between the sand edge and the mesas or sky gaps.
 */
function addSandSkirt(builder: LayerMeshBuilder): void {
  const cInner = new THREE.Color(SKIRT_INNER_HEX);
  const cMid = new THREE.Color(SKIRT_MID_HEX);
  const cOuter = new THREE.Color(SKIRT_OUTER_HEX);
  const bands: readonly (readonly [number, number, THREE.Color, THREE.Color])[] = [
    [SKIRT_INNER_RADIUS, SKIRT_MID_RADIUS, cInner, cMid],
    [SKIRT_MID_RADIUS, SKIRT_OUTER_RADIUS, cMid, cOuter],
  ];
  for (const [r0, r1, col0, col1] of bands) {
    for (let i = 0; i < SKIRT_SEGMENTS; i++) {
      const a0 = (i / SKIRT_SEGMENTS) * TAU;
      const a1 = ((i + 1) / SKIRT_SEGMENTS) * TAU;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      const in0: Point3 = { x: c0 * r0, y: SKIRT_Y, z: s0 * r0 };
      const in1: Point3 = { x: c1 * r0, y: SKIRT_Y, z: s1 * r0 };
      const out0: Point3 = { x: c0 * r1, y: SKIRT_Y, z: s0 * r1 };
      const out1: Point3 = { x: c1 * r1, y: SKIRT_Y, z: s1 * r1 };
      // Increasing angle is clockwise from +Y, so `(in0, in1, out0)` and `(out0, in1, out1)` face strictly +Y.
      builder.pushSmooth(in0, in1, out0, col0, col0, col1);
      builder.pushSmooth(out0, in1, out1, col1, col0, col1);
    }
  }
}

/**
 * Builds the deterministic desert horizon group for Base Militar: three `MeshBasicMaterial` meshes (near canyon walls,
 * lone buttes and sand skirt; middle mesas; far pale range), <= 3 draw calls and <= 12,000 triangles.
 */
export function buildBaseHorizon(): THREE.Group {
  const rng = mulberry32(0xba5e_d357);
  const scratch = createColorScratch();

  const near = new LayerMeshBuilder();
  const mid = new LayerMeshBuilder();
  const far = new LayerMeshBuilder();

  addSandSkirt(near);
  for (const wall of NEAR_WALLS) addCanyonWall(near, wall, 0, rng, scratch);
  for (const butte of NEAR_BUTTES) addMesa(near, butte, 0, rng, scratch);

  for (const wall of MID_WALLS) addCanyonWall(mid, wall, 1, rng, scratch);
  for (const butte of MID_BUTTES) addMesa(mid, butte, 1, rng, scratch);

  for (const range of FAR_RANGES) addCanyonWall(far, range, 2, rng, scratch);

  const group = new THREE.Group();
  group.name = 'base-horizon';
  group.add(
    near.build(LAYER_STYLES[0].name),
    mid.build(LAYER_STYLES[1].name),
    far.build(LAYER_STYLES[2].name),
  );
  return group;
}
