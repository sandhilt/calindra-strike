import type { PlaqueId } from '@calindra-strike/shared';
import * as THREE from 'three';
import { PLAQUE_TEXT } from './plaque-text.ts';
import { canvasTexture } from './textures.ts';

/** Pixel size of a plaque's face, in the proportion of the board the map places. */
export const PLAQUE_PIXELS = { w: 512, h: 296 } as const;

const ICE = '#eaf7ff';
const EDGE = '#8fd3f0';
const INK = '#16375a';
const TITLE_FONT = 'Arial Black, Arial, sans-serif';
const BODY_FONT = 'Arial, sans-serif';

/** Text centred on (cx, cy), shrunk until it fits `maxW`. */
function fitted(g: CanvasRenderingContext2D, text: string, cx: number, cy: number, size: number, maxW: number, font: string): void {
  let s = size;
  do {
    g.font = `${s}px ${font}`;
    s -= 2;
  } while (g.measureText(text).width > maxW && s > 10);
  g.fillText(text, cx, cy);
}

/** The board's face: a pale frost panel with an icy border, the title large and the cold line under it. */
function drawPlaque(g: CanvasRenderingContext2D, id: PlaqueId): void {
  const { w, h } = PLAQUE_PIXELS;
  const { title, lines } = PLAQUE_TEXT[id];
  g.fillStyle = ICE;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = EDGE;
  g.lineWidth = 14;
  g.strokeRect(7, 7, w - 14, h - 14);
  g.fillStyle = INK;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fitted(g, title, w / 2, h * 0.27, 80, w - 60, TITLE_FONT);
  lines.forEach((line, i) => fitted(g, line, w / 2, h * (0.6 + i * 0.17), 40, w - 60, BODY_FONT));
}

/** The plaque's face as a texture, drawn once per id. */
export function plaqueTexture(id: PlaqueId): THREE.CanvasTexture {
  return canvasTexture(PLAQUE_PIXELS.w, (g) => drawPlaque(g, id), false, PLAQUE_PIXELS.w, PLAQUE_PIXELS.h);
}
