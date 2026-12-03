/**
 * Elder Futhark runes as straight strokes, for the engravings on the guns and the reticles of their ring sights. Pure data, no WebGL.
 * A glyph spans -0.5..0.5 on both axes (x right, y up); the aim point of a reticle is its origin, so every rune used as a reticle
 * is laid out around (0, 0).
 */
export type Stroke = readonly [x0: number, y0: number, x1: number, y1: number];

export const RUNES = {
  /** Ansuz, Odin's rune. */
  ansuz: [[-0.2, -0.5, -0.2, 0.5], [-0.2, 0.5, 0.25, 0.2], [-0.2, 0.15, 0.25, -0.15]],
  /** Naudiz, need: the norn Skuld's rune. */
  naudiz: [[0, -0.5, 0, 0.5], [-0.25, 0.2, 0.25, -0.15]],
  /** Kaunan, the forge torch: the smith Sindri's rune. */
  kaunan: [[0.2, 0.45, -0.2, 0], [-0.2, 0, 0.2, -0.45]],
  /** Mannaz, the mind: Huginn, Odin's raven of thought. */
  mannaz: [[-0.3, -0.5, -0.3, 0.5], [0.3, -0.5, 0.3, 0.5], [-0.3, 0.5, 0.3, 0], [0.3, 0.5, -0.3, 0]],
  /** Dagaz, the pair of days: the twin Corvos. */
  dagaz: [[-0.4, -0.4, -0.4, 0.4], [0.4, -0.4, 0.4, 0.4], [-0.4, 0.4, 0.4, -0.4], [-0.4, -0.4, 0.4, 0.4]],
  /** Othala, the closed loop: Draupnir, Odin's ring. */
  othala: [[0, 0.5, -0.3, 0.15], [0, 0.5, 0.3, 0.15], [-0.3, 0.15, 0.25, -0.5], [0.3, 0.15, -0.25, -0.5]],
  /** Tiwaz, the arrow of Tyr: aim at the tip. */
  tiwaz: [[0, 0, 0, -0.5], [0, 0, -0.3, -0.25], [0, 0, 0.3, -0.25]],
  /** Algiz, the watcher's rune for Heimdall: aim where the three strokes meet. */
  algiz: [[0, 0, 0, -0.5], [0, 0, -0.3, 0.35], [0, 0, 0.3, 0.35]],
  /** Ingwaz, a closed diamond for Skadi: aim at its centre. */
  ingwaz: [[0, 0.4, 0.3, 0], [0.3, 0, 0, -0.4], [0, -0.4, -0.3, 0], [-0.3, 0, 0, 0.4]],
} as const satisfies Record<string, readonly Stroke[]>;

export type RuneId = keyof typeof RUNES;

/** A stroke as a box to draw: its centre, length and the angle from +x, in glyph units scaled by `size`. */
export function strokeBox([x0, y0, x1, y1]: Stroke, size: number): { x: number; y: number; length: number; angle: number } {
  return {
    x: ((x0 + x1) / 2) * size,
    y: ((y0 + y1) / 2) * size,
    length: Math.hypot(x1 - x0, y1 - y0) * size,
    angle: Math.atan2(y1 - y0, x1 - x0),
  };
}
