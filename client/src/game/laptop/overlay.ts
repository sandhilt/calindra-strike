import { drawLaptop } from './draw.ts';

/** What the defusion laptop overlay shows: a story (`variant`), how far the defuse is (0 to 1) and the clock the animation reads (ms). */
export interface LaptopOverlayScene {
  variant: number;
  progress: number;
  timeMs: number;
}

/**
 * Paints the whole laptop onto `canvas` at its displayed size and device pixel ratio.
 * The match HUD and the debug scenario explorer share it, so the explorer shows exactly what the HUD draws.
 */
export function paintLaptopOverlay(canvas: HTMLCanvasElement, scene: LaptopOverlayScene): void {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx || width === 0 || height === 0) return;
  const ratio = window.devicePixelRatio || 1;
  const backingWidth = Math.round(width * ratio);
  const backingHeight = Math.round(height * ratio);
  if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
    canvas.width = backingWidth;
    canvas.height = backingHeight;
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawLaptop(ctx, width, height, scene.variant, scene.progress, scene.timeMs);
}
