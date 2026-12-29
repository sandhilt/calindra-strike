import { ERUPTION_WARNING_SECONDS } from '@calindra-strike/shared';
import { clamp01, type EruptionView } from '../eruption.ts';
import { eruptionTension, POUR_MS } from '../eruption-timeline.ts';

const BRIM_TENSION = eruptionTension({ phase: 'warning', untilMs: ERUPTION_WARNING_SECONDS * 1000 },
  ERUPTION_WARNING_SECONDS * 1000 - POUR_MS, 0);

/** Depth below the false rim in world units. Release from full as soon as the supply stops. */
export function poolDepth(view: EruptionView | null, nowMs: number, lastEndMs: number): number {
  const tension = eruptionTension(view, nowMs, lastEndMs);
  return 16 * (1 - clamp01(view ? tension / BRIM_TENSION : tension));
}

// The anvil has a projecting metal trim from y=90 to 96. Hug the concrete below it.
export const PLATFORM_TOP = 96;
/** Half of a strip's width: from the pool's middle it reaches past the platform's corner, where the shader mitres it. */
export const POUR_HALF_WIDTH_UNITS = 38;
export const POUR_PATH = [
  // outward offset from the square foot, height
  [3, PLATFORM_TOP + 0.45], [3.6, PLATFORM_TOP], [3.6, 89.6], [0.55, 88], [0.55, 1.2], [0, 0.6],
] as const;
