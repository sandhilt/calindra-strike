import { dragOrbit, panOrbit, zoomOrbit, type Orbit } from './model-inspect.ts';

/** What the mouse moves: the orbit on show, the distance that frames the subject, and how a double click frames it again. */
export interface OrbitMouseTarget {
  readonly fovDegrees: number;
  orbit(): Orbit;
  move(next: Orbit): void;
  fit(): number;
  frame(): void;
}

/** The orbit mouse of the debug views: left drag turns, right drag or Shift drag pans, the wheel zooms, a double click frames again. */
export function orbitMouse(canvas: HTMLCanvasElement, target: OrbitMouseTarget): { readonly dragging: boolean; dispose(): void } {
  const listeners = new AbortController();
  const { signal } = listeners;
  let dragging: 'turn' | 'pan' | null = null;
  let lastX = 0;
  let lastY = 0;
  canvas.addEventListener('pointerdown', (event) => {
    dragging = event.button === 2 || event.shiftKey ? 'pan' : 'turn';
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    const pixelsPerUnit = canvas.clientHeight / (2 * Math.tan((target.fovDegrees * Math.PI) / 360));
    target.move(dragging === 'turn' ? dragOrbit(target.orbit(), dx, dy) : panOrbit(target.orbit(), dx, dy, pixelsPerUnit));
  }, { signal });
  canvas.addEventListener('pointerup', () => { dragging = null; }, { signal });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    target.move(zoomOrbit(target.orbit(), event.deltaY, target.fit()));
  }, { signal, passive: false });
  canvas.addEventListener('dblclick', () => target.frame(), { signal });
  return {
    get dragging() {
      return dragging !== null;
    },
    dispose: () => listeners.abort(),
  };
}
