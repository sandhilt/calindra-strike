import * as THREE from 'three';
import { STORE_SCREEN_BRANDS, type ScreenContent, type StoreScreenBrand } from '@calindra-strike/shared';

/** One tile per store screen on the shared atlas, in the screens' proportion (pixels). */
const TILE_WIDTH = 320;
const TILE_HEIGHT = 200;
const COLUMNS = 4;
/** The top band of a tile holds the store's name, on the store's accent colour (share of the tile's height). */
const HEADER_SHARE = 0.24;
const INK = '#0d1110';
const PAPER = '#f4f1e8';
const PRICE = '#f2e7c9';

/** Where a brand's tile sits on the atlas, in texture coordinates (v grows upward). */
export interface TileRect {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

/** The largest font size, up to `basePx`, at which `text` fits in `maxWidth` pixels. */
function fitFont(g: CanvasRenderingContext2D, text: string, maxWidth: number, basePx: number, weight: 'bold' | 'normal'): void {
  let px = basePx;
  do {
    g.font = `${weight} ${px}px sans-serif`;
    if (g.measureText(text).width <= maxWidth) break;
    px -= 1;
  } while (px > 6);
}

/** Draws one screen into the tile at (x, y): a menu of priced items, or a promotion's headline and short lines. */
export function paintScreen(g: CanvasRenderingContext2D, content: ScreenContent, x: number, y: number, w: number, h: number): void {
  const pad = w * 0.05;
  g.fillStyle = INK;
  g.fillRect(x, y, w, h);
  const headerH = h * HEADER_SHARE;
  g.fillStyle = hex(content.accent);
  g.fillRect(x, y, w, headerH);
  g.fillStyle = PAPER;
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  fitFont(g, content.title, w - 2 * pad, headerH * 0.62, 'bold');
  g.fillText(content.title, x + pad, y + headerH / 2);
  const bodyTop = y + headerH + h * 0.05;
  const bodyH = h - headerH - h * 0.1;
  if (content.kind === 'menu') {
    const rowH = bodyH / content.items.length;
    content.items.forEach((item, i) => {
      const cy = bodyTop + rowH * (i + 0.5);
      const priceW = w * 0.3;
      fitFont(g, item.price, priceW, rowH * 0.5, 'bold');
      g.fillStyle = PRICE;
      g.textAlign = 'right';
      g.fillText(item.price, x + w - pad, cy);
      fitFont(g, item.name, w - 2 * pad - priceW - pad, rowH * 0.5, 'normal');
      g.fillStyle = PAPER;
      g.textAlign = 'left';
      g.fillText(item.name, x + pad, cy);
    });
    return;
  }
  const lineH = bodyH / (content.lines.length + 0.5);
  content.lines.forEach((line, i) => {
    const cy = bodyTop + lineH * (i + 0.5);
    g.fillStyle = hex(content.accent);
    g.fillRect(x + pad, cy - lineH * 0.12, lineH * 0.24, lineH * 0.24);
    fitFont(g, line, w - 3 * pad - lineH * 0.3, lineH * 0.42, 'normal');
    g.fillStyle = PAPER;
    g.textAlign = 'left';
    g.fillText(line, x + pad + lineH * 0.45, cy);
  });
}

/**
 * Every store screen's content on one canvas, laid out in `COLUMNS` tiles per row, and the texture that carries it. A
 * screen's UVs frame its brand's tile, so the whole set draws in one call.
 */
export function storeScreenAtlas(content: Readonly<Record<StoreScreenBrand, ScreenContent>>): { texture: THREE.CanvasTexture; rect: (brand: StoreScreenBrand) => TileRect } {
  const rows = Math.ceil(STORE_SCREEN_BRANDS.length / COLUMNS);
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS * TILE_WIDTH;
  canvas.height = rows * TILE_HEIGHT;
  const g = canvas.getContext('2d');
  const slot = (brand: StoreScreenBrand) => {
    const index = STORE_SCREEN_BRANDS.indexOf(brand);
    return { col: index % COLUMNS, row: Math.floor(index / COLUMNS) };
  };
  if (g) {
    for (const brand of STORE_SCREEN_BRANDS) {
      const { col, row } = slot(brand);
      paintScreen(g, content[brand], col * TILE_WIDTH, row * TILE_HEIGHT, TILE_WIDTH, TILE_HEIGHT);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Half a texel in from each edge, so linear filtering never blends in the neighbouring tile.
  const du = 0.5 / canvas.width;
  const dv = 0.5 / canvas.height;
  const rect = (brand: StoreScreenBrand): TileRect => {
    const { col, row } = slot(brand);
    return { u0: col / COLUMNS + du, u1: (col + 1) / COLUMNS - du, v1: 1 - row / rows - dv, v0: 1 - (row + 1) / rows + dv };
  };
  return { texture, rect };
}
