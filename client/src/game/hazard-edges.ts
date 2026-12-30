import type { HarmIcon } from './base/escape-texts.ts';

/** How strongly each edge of the screen shows, 0 to 1: frost by the viewer's cold, blue by a shock, orange by fire. */
export interface HazardEdgeLevels {
  readonly frost: number;
  readonly shock: number;
  readonly heat: number;
}

export interface HazardEdgeInput {
  /** The viewer's cold, percent. */
  readonly cold: number;
  /** The last harm the base did to the viewer, and how long ago (ms); null when there was none. */
  readonly harm: { readonly icon: string; readonly ageMs: number } | null;
  readonly seconds: number;
  readonly reducedMotion: boolean;
}

export const NO_EDGES: HazardEdgeLevels = { frost: 0, shock: 0, heat: 0 };

/** A harm's edge holds this long at full, so harm that repeats reads as steady, then fades (ms, tuning values). */
const HOLD_MS = 400;
const FADE_MS = 900;
const SHOCK_LEVEL = 0.9;
/** The shock's edge trembles by this share, unless the player asked for less motion. */
const SHOCK_TREMBLE = 0.2;
const SHOCK_TREMBLE_RAD_PER_SECOND = 40;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export function hazardEdges({ cold, harm, seconds, reducedMotion }: HazardEdgeInput): HazardEdgeLevels {
  const recent = (icon: HarmIcon): number => (harm?.icon === icon ? clamp01(1 - (harm.ageMs - HOLD_MS) / FADE_MS) : 0);
  const tremble = reducedMotion ? 1 : 1 - SHOCK_TREMBLE * (0.5 + 0.5 * Math.sin(seconds * SHOCK_TREMBLE_RAD_PER_SECOND));
  return { frost: clamp01(cold / 100), shock: recent('shock') * SHOCK_LEVEL * tremble, heat: recent('fire') };
}

const EDGES = ['frost', 'shock', 'heat'] as const;

/** One DOM layer per edge right over the canvas, under the HUD. They are written only when a level changes. */
export class HazardEdgeOverlay {
  private readonly layers = EDGES.map((edge) => {
    const layer = document.createElement('div');
    layer.className = `hazard-edge ${edge}`;
    layer.setAttribute('aria-hidden', 'true');
    return { edge, layer, written: '0' };
  });

  constructor(canvas: HTMLElement) {
    canvas.after(...this.layers.map(({ layer }) => layer));
  }

  set(levels: HazardEdgeLevels): void {
    for (const each of this.layers) {
      const opacity = levels[each.edge].toFixed(2);
      if (opacity === each.written) continue;
      each.written = opacity;
      each.layer.style.opacity = opacity;
    }
  }

  dispose(): void {
    for (const { layer } of this.layers) layer.remove();
  }
}
