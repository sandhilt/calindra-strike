import { MapBuilder } from '../builder.ts';
import type { Mat } from '../types.ts';

const HORIZONTAL_SCALE = 1.4;
export const scale = (units: number): number => units * HORIZONTAL_SCALE;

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
}

const rgb = (color: string): number => Number.parseInt(color.slice(1), 16);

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
      this.builder.deco(a, y1, c, d, y2, f, mat, rgb(color));
      return;
    }
    this.builder.add(a, y1, c, d, y2, f, mat, { tint: rgb(color), duct: options.duct });
  }

  stairs(x1: number, x2: number, z1: number, z2: number, dir: '+x' | '-x' | '+z' | '-z', height: number, mat: Mat, y0: number, tint: string): void {
    const first = this.builder.boxes.length;
    this.builder.stairs(scale(x1), scale(x2), scale(z1), scale(z2), dir, height, mat, y0);
    for (const step of this.builder.boxes.slice(first)) step.tint = rgb(tint);
  }

  mirrored(build: (side: 1 | -1) => void): void {
    let side: 1 | -1 = 1;
    this.builder.mirrored(() => {
      build(side);
      side = -1;
    });
  }
}
