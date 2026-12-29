/**
 * Elder Futhark runes as straight strokes, for the engravings on the guns and the reticles of their reflex sights. Pure data, no WebGL.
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
  /** Thurisaz, the thorn of Thor's hammer: the Martelo. */
  thurisaz: [[-0.2, -0.5, -0.2, 0.5], [-0.2, 0.5, 0.25, 0.15], [0.25, 0.15, -0.2, -0.1]],
  /** Sowilo, the sun and the lightning bolt: the Faísca's spark. */
  sowilo: [[-0.25, -0.5, 0.25, -0.1], [0.25, -0.1, -0.25, 0.1], [-0.25, 0.1, 0.25, 0.5]],
  /** Raidho, the ride: the R7's rune. */
  raidho: [[-0.2, -0.5, -0.2, 0.5], [-0.2, 0.5, 0.25, 0.2], [0.25, 0.2, -0.2, 0], [0, 0, 0.25, -0.5]],
  /** Hagalaz, the hail: the rapid fire of Brokkr. */
  hagalaz: [[-0.3, -0.5, -0.3, 0.5], [0.3, -0.5, 0.3, 0.5], [-0.3, 0.5, 0.3, -0.5]],
  /** Laguz, the water: the spray of the Trovão's pellets. */
  laguz: [[-0.2, -0.5, -0.2, 0.5], [-0.2, 0.5, 0.25, 0]],
  /** Jera, the harvest and the turn of the year: Ragnarök. */
  jera: [[-0.3, 0.5, 0, 0.2], [0, 0.2, 0.3, 0.5], [-0.3, -0.1, 0, -0.4], [0, -0.4, 0.3, -0.1]],
  /** Gebo, the gift: the olive oil of the Azeitadora. */
  gebo: [[-0.35, -0.5, 0.35, 0.5], [-0.35, 0.5, 0.35, -0.5]],
  /** Eihwaz, the yew and the world tree: the storm's spine. */
  eihwaz: [[0, -0.5, 0, 0.5], [0, 0.5, -0.3, 0.1], [0, -0.5, 0.3, -0.1]],
  /** Perthro, the cup of fate: Loki's lot. */
  perthro: [[-0.25, -0.5, -0.25, 0.5], [-0.25, 0.5, 0.25, 0.3], [0.25, 0.3, -0.25, 0], [-0.25, -0.5, 0.25, -0.2]],
  /** Isa, the ice: Hel's cold. */
  isa: [[0, -0.5, 0, 0.5]],
  /** Uruz, the aurochs: the wild strength of the berserkers. */
  uruz: [[-0.2, -0.5, -0.2, 0.5], [-0.2, -0.5, 0.25, -0.25], [0.25, -0.25, 0.25, 0.5]],
  /** Fehu, the cattle and wealth: Freyr's rune. */
  fehu: [[-0.2, -0.5, -0.2, 0.5], [-0.2, 0.5, 0.25, 0.25], [-0.2, 0.1, 0.25, -0.15]],
  /** Ehwaz, the horse: Sleipnir, Odin's eight-legged steed. */
  ehwaz: [[-0.3, -0.5, -0.3, 0.5], [0.3, -0.5, 0.3, 0.5], [-0.3, 0.5, 0, 0.2], [0, 0.2, 0.3, 0.5]],
  /** Berkanan, the birch and shelter: the Escudo's rune. */
  berkanan: [[-0.2, -0.5, -0.2, 0.5], [-0.2, 0.5, 0.25, 0.25], [0.25, 0.25, -0.2, 0], [-0.2, 0, 0.25, -0.25], [0.25, -0.25, -0.2, -0.5]],
  /** Wunjo, joy: Vidar's rune. */
  wunjo: [[-0.2, -0.5, -0.2, 0.5], [-0.2, 0.5, 0.25, 0.25], [0.25, 0.25, -0.2, 0]],
  /** Yr, the yew bow (Younger Futhark): Ullr's rune. */
  yr: [[0, -0.5, 0, 0.5], [0, 0, -0.3, -0.35], [0, 0, 0.3, -0.35]],
  /** Hagall, hail (Younger Futhark): the Mjölnir's rune. */
  hagall: [[0, -0.5, 0, 0.5], [-0.3, -0.3, 0.3, 0.3], [-0.3, 0.3, 0.3, -0.3]],
  /** Gar, the spear: Gungnir, Odin's spear. */
  gar: [[-0.35, -0.5, 0.35, 0.5], [-0.35, 0.5, 0.35, -0.5], [0, 0.25, 0.2, 0], [0.2, 0, 0, -0.25], [0, -0.25, -0.2, 0], [-0.2, 0, 0, 0.25]],
  /** Ear, the grave: the Valquíria's rune. */
  ear: [[0, -0.5, 0, 0.5], [0, 0.5, -0.3, 0.25], [0, 0.5, 0.3, 0.25], [0, 0.15, -0.3, -0.1], [0, 0.15, 0.3, -0.1]],
  /** Cweorth, fire: Surtr's rune. */
  cweorth: [[0, -0.5, 0, 0.5], [0, 0, -0.3, 0.25], [0, 0, 0.3, 0.25], [-0.3, 0.25, -0.3, 0.5], [0.3, 0.25, 0.3, 0.5]],
  /** Gleipnir, the bind rune: the double fetter that bound Fenrir. */
  gleipnir: [[0, -0.5, 0, 0.5], [-0.3, 0.35, 0.3, 0.05], [-0.3, -0.05, 0.3, -0.35]],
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
