import type * as THREE from 'three';

/** The hue of the lime the base maps are painted in (degrees), taken from the neon `#a5fa00`. */
export const LIME_HUE_DEGREES = 80;
/** Greens and yellow-greens turn with the accent, so browns, greys and the dark ink around a mark stay as they are (degrees). */
const SHIFT_FROM_DEGREES = 45;
const SHIFT_TO_DEGREES = 175;
/** Pixels paler or greyer than this keep their colour: only paint that is really lime is turned. */
const MIN_SATURATION = 0.2;

/** The dark ink of the lime markers' glyph (`--lime-ink` in `styles.css`). */
const LIME_INK = '#112000';
const WHITE = '#ffffff';

/** The hue (0 to 360 degrees) of a `#rrggbb` colour. */
export function hueOf(hex: string): number {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  return rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255)[0];
}

/** The look of a HUD marker on a map's accent: the glyph's ink (the dark lime ink, or white where it reads better) and the glow round its icon. */
export function markerLook(accent: string): { ink: string; glow: string } {
  const n = Number.parseInt(accent.replace('#', ''), 16);
  const background = relativeLuminance(n);
  const ink = contrastRatio(background, relativeLuminance(Number.parseInt(LIME_INK.slice(1), 16))) >= contrastRatio(background, relativeLuminance(0xffffff)) ? LIME_INK : WHITE;
  return { ink, glow: `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, 0.8)` };
}

/** WCAG relative luminance of a packed `0xrrggbb` colour. */
function relativeLuminance(packed: number): number {
  const [r, g, b] = [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255].map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** How far lime's hue must turn to reach the accent (degrees, -180 to 180). */
export function accentShift(accent: string): number {
  const turn = (((hueOf(accent) - LIME_HUE_DEGREES) % 360) + 540) % 360 - 180;
  return turn;
}

/** Turns the lime-green pixels of RGBA bytes by `shiftDegrees` in place, keeping each pixel's saturation, lightness and alpha. */
export function recolorLime(data: Uint8ClampedArray, shiftDegrees: number): void {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    if (s < MIN_SATURATION || h < SHIFT_FROM_DEGREES || h > SHIFT_TO_DEGREES) continue;
    const [r, g, b] = hslToRgb((h + shiftDegrees + 360) % 360, s, l);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}

/** Repaints a canvas texture's lime in the accent, in place, and returns it. A texture that is not a canvas is left alone. */
export function withAccent(texture: THREE.CanvasTexture, accent: string | undefined): THREE.CanvasTexture {
  const canvas = texture.image;
  const g = canvas.getContext('2d');
  if (accent === undefined || !g) return texture;
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height);
  recolorLime(pixels.data, accentShift(accent));
  g.putImageData(pixels, 0, 0);
  texture.needsUpdate = true;
  return texture;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const [rf, gf, bf] = [r / 255, g / 255, b / 255];
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rf ? (gf - bf) / d + (gf < bf ? 6 : 0) : max === gf ? (bf - rf) / d + 2 : (rf - gf) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
