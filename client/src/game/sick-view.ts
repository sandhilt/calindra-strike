import { INFECTION_COUGH_TICKS, TICK_MS } from '@calindra-strike/shared';
import { coughJolt } from './render/avatar.ts';

/** Where the viewer is in the infection: `seconds` counts from the start of the cough, of the fall, or of the rise. */
export type Sickness =
  | { readonly kind: 'meter'; readonly percent: number }
  | { readonly kind: 'cough' | 'fallen' | 'zombie'; readonly seconds: number };

/** What the viewer's own eyes and head do about it. */
export interface SickView {
  /** How far each eyelid comes over the screen, as a share of its height: past 0.5 they meet. */
  readonly shut: number;
  readonly veil: 'sick' | 'zombie';
  /** Opacity of the veil, 0 to 1. */
  readonly veilOpacity: number;
  /** 0 on their feet, 1 lying on their side on the floor. */
  readonly down: number;
  /** The head thrown down by a cough (radians). */
  readonly nod: number;
}

// The approved 3D preview's own numbers (seconds, shares and radians).
const COUGH_SECONDS = (INFECTION_COUGH_TICKS * TICK_MS) / 1000;
export const SICK_FALL_SECONDS = 1.6;
const RISE_SECONDS = 1.4;
const HEAVY_LIDS = 0.18;
const BLINK = 0.12;
const CLOSED_LIDS = 0.52;
const CLOSE_AFTER_SECONDS = SICK_FALL_SECONDS * 0.7;
const CLOSE_SECONDS = 0.9;
const OPEN_PER_SECOND = 0.4;
const NOD_RAD = 0.09;
const FULL_METER_VEIL = 100 / 160;
/** Share of the eye height lost on the floor, and the roll of the head there (radians). */
export const DOWN_EYE_SHARE = 0.84;
export const DOWN_ROLL_RAD = 1.25;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export function sickView(s: Sickness): SickView {
  switch (s.kind) {
    case 'meter': return { shut: 0, veil: 'sick', veilOpacity: FULL_METER_VEIL * clamp01(s.percent / 100), down: 0, nod: 0 };
    case 'cough': {
      const jolt = coughJolt(s.seconds);
      const along = clamp01(s.seconds / COUGH_SECONDS);
      return { shut: HEAVY_LIDS * along + (jolt > 0.3 ? BLINK : 0), veil: 'sick', veilOpacity: 0.5 + 0.5 * along, down: 0, nod: Math.sin(jolt * Math.PI) * NOD_RAD };
    }
    case 'fallen': return {
      shut: HEAVY_LIDS + (CLOSED_LIDS - HEAVY_LIDS) * clamp01((s.seconds - CLOSE_AFTER_SECONDS) / CLOSE_SECONDS),
      veil: 'sick', veilOpacity: 1, down: clamp01(s.seconds / SICK_FALL_SECONDS), nod: 0,
    };
    case 'zombie': return { shut: Math.max(0, CLOSED_LIDS - s.seconds * OPEN_PER_SECOND), veil: 'zombie', veilOpacity: 1, down: clamp01(1 - s.seconds / RISE_SECONDS), nod: 0 };
  }
}

/** The eyelids and the veil: DOM layers over the canvas, built on the first infection and written only when they change. */
export class SickOverlay {
  private readonly veil = document.createElement('div');
  private readonly lids = [document.createElement('div'), document.createElement('div')];
  private written = '';

  /** The layers go right over the canvas, so the HUD stays readable above them. */
  constructor(canvas: HTMLElement) {
    this.veil.className = 'sick-veil';
    this.lids.forEach((lid, i) => (lid.className = i === 0 ? 'eyelid top' : 'eyelid bottom'));
    for (const el of [this.veil, ...this.lids]) el.setAttribute('aria-hidden', 'true');
    canvas.after(this.veil, ...this.lids);
  }

  set(view: SickView | null): void {
    const shut = view ? view.shut.toFixed(3) : '0';
    const opacity = view ? view.veilOpacity.toFixed(2) : '0';
    const key = `${shut} ${opacity} ${view?.veil}`;
    if (key === this.written) return;
    this.written = key;
    for (const lid of this.lids) lid.style.height = `${Number(shut) * 100}%`;
    this.veil.style.opacity = opacity;
    this.veil.classList.toggle('zombie', view?.veil === 'zombie');
  }

  dispose(): void {
    for (const el of [this.veil, ...this.lids]) el.remove();
  }
}
