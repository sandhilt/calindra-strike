import { MapBuilder } from '../builder.ts';
import type { Mat } from '../types.ts';

const HORIZONTAL_SCALE = 1.4;
export const scale = (units: number): number => units * HORIZONTAL_SCALE;

/** The base inside its walls, half its width and depth, and the walls' thickness (preview units). */
const HALF_X = 1728;
const HALF_Z = 1344;
const WALL = 32;
/**
 * The desert people can walk around the yard (units): the mines reach 690 past the walls. A whole number of 48-unit nav cells,
 * so the server's grid keeps its lines on the doorways inside.
 */
const DESERT_UNITS = 17 * 48;
export const BASE_HALF_X = scale(HALF_X);
export const BASE_HALF_Z = scale(HALF_Z);
export const DESERT_HALF_X = BASE_HALF_X + DESERT_UNITS;
export const DESERT_HALF_Z = BASE_HALF_Z + DESERT_UNITS;

/** The vehicle gate in the middle of the east wall's thickness, in world units; the west one mirrors it. */
export const GATE = { x: scale(HALF_X + WALL / 2), z: scale(800), width: scale(260), height: 244 } as const;

export const CONCRETE = '#8b9184';
export const DARK_CONCRETE = '#59614f';
export const STEEL = '#b98a3e';
export const SHEET = '#d0a04c';
export const YELLOW = '#ffd023';
export const BLACK = '#17170f';
export const GREEN = '#5b6b3b';
export const WHITE = '#c9d3cf';
export const FLOOR = '#4b5248';
export const ROCK = '#4a3c33';

const MATERIAL: Readonly<Record<string, Mat>> = {
  [CONCRETE]: 'concrete',
  [DARK_CONCRETE]: 'concrete',
  [STEEL]: 'metal',
  [SHEET]: 'metal',
  [GREEN]: 'concrete',
  [FLOOR]: 'ground',
  [ROCK]: 'concrete',
  '#a8976a': 'concrete',
  '#9aa3a0': 'metal',
  '#7f98a3': 'metal',
  '#c8472f': 'metal',
  '#c3ccc6': 'white',
  [WHITE]: 'white',
};

interface PreviewBox {
  mat?: Mat;
  look?: boolean;
  roof?: boolean;
  ghost?: boolean;
  duct?: boolean;
  /** Solid but not drawn: a model stands in its place. */
  hidden?: boolean;
}

/** The colour each material's texture is painted on (`client/src/game/render/textures.ts`). A box's tint multiplies it. */
const TEXTURE_COLOR: Partial<Readonly<Record<Mat, string>>> = {
  ground: '#b8a283', sand: '#b8a283', concrete: '#c4beb3', metal: '#949ca1', container: '#7dbd14', white: '#e8e7e2', crate: '#a3713d', desk: '#d6b892', sandbag: '#a8976a',
};

const channels = (color: string): number[] => [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16) / 255);
const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** The tint that makes a material read as `color`, instead of `color` darkened by the texture under it. */
export function tintFor(mat: Mat, color: string): number {
  const under = channels(TEXTURE_COLOR[mat] ?? '#ffffff');
  return channels(color).reduce((tint, c, i) => tint * 256 + Math.round(toSrgb(Math.min(1, toLinear(c) / toLinear(under[i]))) * 255), 0);
}

/** Geometry is authored in preview coordinates. Actor-sized proxies move with their centres and keep their size. */
export class BaseGeometry {
  readonly builder = new MapBuilder();

  box(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, color: string, options: PreviewBox = {}): void {
    const dx = (x1 + x2) / 2 * (HORIZONTAL_SCALE - 1);
    const dz = (z1 + z2) / 2 * (HORIZONTAL_SCALE - 1);
    const a = options.ghost ? x1 + dx : scale(x1);
    const c = options.ghost ? z1 + dz : scale(z1);
    const d = options.ghost ? x2 + dx : scale(x2);
    const f = options.ghost ? z2 + dz : scale(z2);
    const mat = options.mat ?? MATERIAL[color] ?? 'white';
    if (options.look) {
      this.builder.deco(a, y1, c, d, y2, f, mat, tintFor(mat, color));
      return;
    }
    this.builder.add(a, y1, c, d, y2, f, mat, { tint: tintFor(mat, color), duct: options.duct, visible: !options.hidden });
  }

  stairs(x1: number, x2: number, z1: number, z2: number, dir: '+x' | '-x' | '+z' | '-z', height: number, mat: Mat, y0: number, tint: string): void {
    const first = this.builder.boxes.length;
    this.builder.stairs(scale(x1), scale(x2), scale(z1), scale(z2), dir, height, mat, y0);
    for (const step of this.builder.boxes.slice(first)) step.tint = tintFor(mat, tint);
  }

  mirrored(build: (side: 1 | -1) => void): void {
    let side: 1 | -1 = 1;
    this.builder.mirrored(() => {
      build(side);
      side = -1;
    });
  }
}
