// Rainbow sprays: the server rolls them (SPRAY_RAINBOW_CHANCE) and marks the event `rb`.
// The client paints them with one cached texture keyed by RAINBOW_PAINT, so no animation,
// pass or per-frame work is added and every quality tier draws them the same way.

/** Paint used in place of a player colour: the texture-cache key, never a valid hex colour. */
export const RAINBOW_PAINT = 'rainbow';
export const RAINBOW_STOPS = 7;

export function isRainbowPaint(paint: string): boolean {
  return paint === RAINBOW_PAINT;
}

/** Hues from red to violet, evenly spaced. Violet stops short of red, so the two ends differ. */
export function rainbowColors(count: number = RAINBOW_STOPS): string[] {
  return Array.from({ length: count }, (_, i) => `hsl(${(i / (count - 1)) * 300} 100% 50%)`);
}

export interface ColorStops {
  addColorStop(offset: number, color: string): void;
}

export function addRainbowStops(gradient: ColorStops, count: number = RAINBOW_STOPS): void {
  rainbowColors(count).forEach((color, i) => gradient.addColorStop(i / (count - 1), color));
}
