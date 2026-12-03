// Rainbow sprays: the server rolls them (SPRAY_RAINBOW_CHANCE) and marks the event `rb`.
// The client paints them with one cached neon texture keyed by RAINBOW_PAINT. The glow, hot core and gloss
// are all baked into that canvas, and the slot material turns tone mapping off for them, so no pass,
// animation or per-frame work is added and every quality tier draws them the same way.

/** Paint used in place of a player colour: the texture-cache key, never a valid hex colour. */
export const RAINBOW_PAINT = 'rainbow';
/** Neon bands across the spray, red to violet. Tuning value. */
export const RAINBOW_STOPS = 9;
/** Lightness of the neon bands at full saturation: a lit tube, not a paint swatch. Tuning value. */
export const NEON_LIGHTNESS_PCT = 60;
/** Blur radii in px (256 px texture) of the halo passes under the tube, widest first. Tuning values. */
export const NEON_GLOW_BLUR_PX: readonly number[] = [14, 7, 3];
/** Transparent margin for the outer halo at 256 px. */
export const NEON_HALO_MARGIN_PX = 40;
/** Hot core: how far in, in px, the white core sits from the tube's edge, and its opacity. Tuning values. */
export const NEON_CORE_ERODE_PX = 10;
export const NEON_CORE_ALPHA = 0.6;
/** Gloss: a diagonal white sheen across the spray, centred at SHEEN_CENTER of its length (0 to 1). Tuning values. */
export const SHEEN_CENTER = 0.5;
export const SHEEN_HALF_WIDTH = 0.1;
export const SHEEN_ALPHA = 0.6;
/** Halo colour for the fallback when the canvas has no blur filter (shadowBlur takes one colour). */
const NEON_FALLBACK_SHADOW = 'rgba(255, 60, 255, 0.9)';
const NEON_FALLBACK_BLUR_PX = 16;

export function isRainbowPaint(paint: string): boolean {
  return paint === RAINBOW_PAINT;
}

/** Hues from red to violet, evenly spaced, fully saturated. Violet stops short of red, so the two ends differ. */
export function rainbowColors(count: number = RAINBOW_STOPS): string[] {
  return Array.from({ length: count }, (_, i) => `hsl(${(i / (count - 1)) * 300} 100% ${NEON_LIGHTNESS_PCT}%)`);
}

export interface ColorStops {
  addColorStop(offset: number, color: string): void;
}

export function addRainbowStops(gradient: ColorStops, count: number = RAINBOW_STOPS): void {
  rainbowColors(count).forEach((color, i) => gradient.addColorStop(i / (count - 1), color));
}

/** The eight neighbour offsets at `radius` px: intersecting copies shifted by these erode a shape by `radius`. */
export function erosionOffsets(radius: number): [number, number][] {
  const diagonal = radius * Math.SQRT1_2;
  return [
    [radius, 0], [-radius, 0], [0, radius], [0, -radius],
    [diagonal, diagonal], [-diagonal, diagonal], [diagonal, -diagonal], [-diagonal, -diagonal],
  ];
}

/** Colour stops of the gloss band: transparent, a white peak, transparent again. */
export function sheenStops(): [number, string][] {
  return [
    [SHEEN_CENTER - SHEEN_HALF_WIDTH, 'rgba(255, 255, 255, 0)'],
    [SHEEN_CENTER, `rgba(255, 255, 255, ${SHEEN_ALPHA})`],
    [SHEEN_CENTER + SHEEN_HALF_WIDTH, 'rgba(255, 255, 255, 0)'],
  ];
}

/** Draws the spray shape (the Eitri mark, or a disc without it) filled with `fill`, on a fresh canvas. */
export function drawSprayShape(g: CanvasRenderingContext2D, image: HTMLImageElement | null, size: number, fill: string | CanvasGradient): void {
  if (image) {
    const scale = size / Math.max(image.naturalWidth, image.naturalHeight);
    const w = image.naturalWidth * scale;
    const h = image.naturalHeight * scale;
    g.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = fill;
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'source-over';
    return;
  }
  g.fillStyle = fill;
  g.beginPath();
  g.arc(size / 2, size / 2, size * (120 / 256), 0, Math.PI * 2);
  g.fill();
}

function scratchCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

/** The glowing tube: halo under the shape, the shape in neon, a white hot core and a gloss band. `shape` holds the rainbow-filled shape. */
export function paintNeonSpray(g: CanvasRenderingContext2D, shape: HTMLCanvasElement, size: number): void {
  const hasFilter = typeof g.filter === 'string';
  for (const blur of NEON_GLOW_BLUR_PX) {
    if (hasFilter) g.filter = `blur(${blur}px)`;
    else {
      g.shadowColor = NEON_FALLBACK_SHADOW;
      g.shadowBlur = NEON_FALLBACK_BLUR_PX;
    }
    g.drawImage(shape, 0, 0);
  }
  if (hasFilter) g.filter = 'none';
  g.shadowBlur = 0;
  g.drawImage(shape, 0, 0);

  const core = scratchCanvas(size);
  const cg = core.getContext('2d');
  if (cg) {
    cg.drawImage(shape, 0, 0);
    for (const [dx, dy] of erosionOffsets(NEON_CORE_ERODE_PX)) {
      cg.globalCompositeOperation = 'destination-in';
      cg.drawImage(shape, dx, dy);
    }
    cg.globalCompositeOperation = 'source-in';
    cg.fillStyle = '#ffffff';
    cg.fillRect(0, 0, size, size);
    g.globalAlpha = NEON_CORE_ALPHA;
    if (hasFilter) g.filter = 'blur(2px)';
    g.drawImage(core, 0, 0);
    if (hasFilter) g.filter = 'none';
    g.globalAlpha = 1;
  }

  const grad = g.createLinearGradient(0, 0, size, size);
  for (const [offset, color] of sheenStops()) grad.addColorStop(offset, color);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = 'source-over';
}

/** A rainbow spray: the shape filled with the neon bands, then painted as a glowing tube. */
export function paintRainbowSpray(g: CanvasRenderingContext2D, image: HTMLImageElement | null, size: number): void {
  const shape = scratchCanvas(size);
  const sg = shape.getContext('2d');
  if (!sg) return;
  const margin = size * (NEON_HALO_MARGIN_PX / 256);
  const shapeSize = size - 2 * margin;
  sg.translate(margin, margin);
  const bands = sg.createLinearGradient(0, 0, shapeSize, shapeSize);
  addRainbowStops(bands);
  drawSprayShape(sg, image, shapeSize, bands);
  paintNeonSpray(g, shape, size);
}
