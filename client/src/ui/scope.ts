import { h, svg } from './dom.ts';

/**
 * The full-screen sniper scope: the black surround, its lens and the CS reticle. The match HUD, the weapon viewer and the
 * scenario explorer all hang this one element over the view and turn it on with the `on` class, so every view shows the same scope.
 */
export function scopeElement(): HTMLElement {
  return h('div', { class: 'scope', 'aria-hidden': 'true' }, [
    h('div', { class: 'scope-glass' }),
    svg(`<svg class="scope-reticle" viewBox="-100 -100 200 200">
      <path d="M-100 0H100 M0 -100V100" fill="none" stroke="black" stroke-width=".35"/>
      ${[0, 90, 180, 270].map((angle) => `
        <g transform="rotate(${angle})">
          <path d="M100 -1.2H63L51 0 63 1.2H100Z"/>
          <path d="M4 -1V1 M12 -1V1 M20 -1V1 M28 -1V1 M36 -1V1 M44 -1V1"
                fill="none" stroke="black" stroke-width=".3"/>
          <circle cx="8" r=".65"/><circle cx="16" r=".65"/><circle cx="24" r=".65"/>
          <circle cx="32" r=".65"/><circle cx="40" r=".65"/><circle cx="48" r=".65"/>
        </g>`).join('')}
    </svg>`),
  ]);
}
