import type { CardId } from '@calindra-strike/shared';
import * as THREE from 'three';
import { CARD_META } from '../base/texts.ts';

const WIDTH_PX = 320;
const HEIGHT_PX = 200;

/**
 * The printed front of an access card: its colour and name on a band, the bearer's photo, lines of small print and the
 * card's symbol. Null without a canvas, where the card keeps its plain colour.
 */
export function cardFaceTexture(card: CardId): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH_PX;
  canvas.height = HEIGHT_PX;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const { colour, name, symbol } = CARD_META[card];
  g.fillStyle = '#eef1ec';
  g.fillRect(0, 0, WIDTH_PX, HEIGHT_PX);
  g.fillStyle = colour;
  g.fillRect(0, 0, WIDTH_PX, 62);
  g.fillStyle = '#ffffff';
  g.font = '700 40px Barlow, Arial, sans-serif';
  g.fillText(name.toUpperCase(), 16, 45);
  g.fillStyle = colour;
  g.font = '700 84px Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText(symbol, 250, 162);
  g.fillStyle = '#1c211f';
  g.fillRect(18, 84, 78, 92);
  g.fillStyle = '#8f9a94';
  g.beginPath();
  g.arc(57, 118, 18, 0, 2 * Math.PI);
  g.fill();
  g.fillRect(30, 142, 54, 34);
  g.fillStyle = '#6a746f';
  for (const [y, width] of [[92, 80], [116, 80], [140, 50]]) g.fillRect(112, y, width, 10);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
