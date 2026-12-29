import type { Stroke } from '../src/game/render/runes.ts';

/**
 * Two glyphs whose strokes all match within this, once each is scaled to its own box (see `canonicalStrokes`), draw the same shape.
 * The Skuld's naudiz and the Fenrir's old nauthiz differ by 0.1 at their worst end, so 0.11 catches them.
 */
export const SHAPE_TOLERANCE = 0.11;

/**
 * A glyph in its own frame: centred on the middle of its box, scaled so its longer side spans 1, each stroke's ends in order (left
 * end first). Two glyphs that differ only in size, place or the way a stroke is drawn come out the same.
 */
export function canonicalStrokes(strokes: readonly Stroke[]): Stroke[] {
  const xs = strokes.flatMap(([x0, , x1]) => [x0, x1]);
  const ys = strokes.flatMap(([, y0, , y1]) => [y0, y1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) || 1;
  return strokes.map(([x0, y0, x1, y1]): Stroke => {
    const a = [(x0 - cx) / span, (y0 - cy) / span];
    const b = [(x1 - cx) / span, (y1 - cy) / span];
    const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? [a, b] : [b, a];
    return [p[0], p[1], q[0], q[1]];
  });
}

/** Whether two canonical glyphs draw the same shape: as many strokes, each matched by a distinct one of the other within `tolerance`. */
export function sameShape(a: readonly Stroke[], b: readonly Stroke[], tolerance = SHAPE_TOLERANCE): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  const free = [...b];
  for (const stroke of a) {
    const at = free.findIndex((other) => stroke.every((v, i) => Math.abs(v - other[i]) <= tolerance));
    if (at < 0) return false;
    free.splice(at, 1);
  }
  return true;
}
