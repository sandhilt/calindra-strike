import { isSubmerged, surfaceAt, type BaseHazards, type FloodState, type Vec3 } from '@calindra-strike/shared';

/** The veil over the view under water: the preview's `#wet` layer, a teal at 60% over everything (preview CSS). */
export const UNDERWATER_VEIL_COLOUR = '#0b4a5a99';

/** Whether the viewer's head is under the water now: the same test the server's drowning uses, so the veil and the air agree. */
export function viewerUnderwater(places: BaseHazards, flood: FloodState, at: Vec3, crouched: boolean): boolean {
  return isSubmerged(surfaceAt(places.water, flood, at), at, crouched);
}

/**
 * A full-screen veil in `parent`, hidden until `set(true)`. It takes no pointer input. The owner calls `set` each frame with
 * `viewerUnderwater`; the veil only changes when its state does.
 */
export function createUnderwaterVeil(parent: HTMLElement): { set(under: boolean): void; dispose(): void } {
  const veil = parent.ownerDocument.createElement('div');
  veil.id = 'wet';
  veil.hidden = true;
  Object.assign(veil.style, {
    position: 'fixed',
    inset: '0',
    background: UNDERWATER_VEIL_COLOUR,
    pointerEvents: 'none',
  });
  parent.appendChild(veil);
  let shown = false;
  return {
    set(under: boolean): void {
      if (under === shown) return;
      shown = under;
      veil.hidden = !under;
    },
    dispose(): void {
      veil.remove();
    },
  };
}
