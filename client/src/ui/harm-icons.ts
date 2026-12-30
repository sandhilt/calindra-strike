import type { HarmIcon } from '../game/base/escape-texts.ts';

/**
 * The harm icons, drawn as our own inline SVG paths on a 24-unit grid, filled with the current colour. Each one stands for a
 * way the base hurts a player, so a hit reads at a glance beside the health bar.
 */

/** Radiation: three blades around a centre dot. */
function trefoil(): string {
  const point = (r: number, a: number): string => `${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`;
  const half = Math.PI / 6;
  return [0, 1, 2].map((i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
    return `M${point(4, a - half)}L${point(10.5, a - half)}A10.5 10.5 0 0 1 ${point(10.5, a + half)}L${point(4, a + half)}A4 4 0 0 0 ${point(4, a - half)}z`;
  }).join('');
}

/** Explosion: a jagged burst. */
function burst(): string {
  const points = Array.from({ length: 18 }, (_, i) => {
    const r = i % 2 ? 5.2 : 11 - (i % 4 ? 0 : 2.4);
    const a = (i / 18) * 2 * Math.PI;
    return `${(12 + Math.cos(a) * r).toFixed(1)} ${(12 + Math.sin(a) * r).toFixed(1)}`;
  });
  return `M${points.join('L')}z`;
}

/** Cold: three crossed snowflake arms, turned a third of a circle apart. */
function frost(): string {
  const arms = [0, 60, 120].map((a) => `<path transform="rotate(${a} 12 12)" d="M12 2v20M9 4.5l3 3 3-3M9 19.5l3-3 3 3"/>`).join('');
  return `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${arms}</g>`;
}

const SVG_BODY: Readonly<Record<HarmIcon, string>> = {
  turret: '<circle cx="12" cy="12" r="5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" stroke="currentColor" stroke-width="2.4" fill="none"/>',
  crash: '<path d="M12 2 23 21H1z"/>',
  fire: '<path d="M13 1.5c.6 4.4 5.8 6.4 5.8 12.3a6.8 6.8 0 0 1-13.6 0c0-3.3 2.3-4.6 2.3-8 1.9.9 2.9 2.3 3 4.4C12.2 8 13.6 5.2 13 1.5z"/>',
  explosion: `<path d="${burst()}"/>`,
  burn: '<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 14c-2.5-3 2.5-5 0-9M12 14c-2.5-3 2.5-6 0-11M18 14c-2.5-3 2.5-5 0-9"/><path d="M3 17h18v2.5H3zM5 20.5h14V22H5z"/>',
  lava: '<path d="M2 15q2.5-3 5 0t5 0 5 0 5 0v7H2zM7 3l2.6 7H4.4zM15.5 1.5l3.5 9h-7z"/>',
  radiation: `<circle cx="12" cy="12" r="2.4"/><path d="${trefoil()}"/>`,
  shock: '<path d="M14 1.5 4.5 13.5h6L8.5 22.5 19.5 9.5h-7z"/>',
  lightning: '<path d="M6.5 11a4.3 4.3 0 0 1 .8-8.5 5.2 5.2 0 0 1 9.6.8A4 4 0 0 1 18 11h-2l1.2-2.5h-5L9.5 11z"/><path d="M13 10.5 8 17h3.5L10 23l6.5-8.5H13z"/>',
  cold: frost(),
  hail: '<circle cx="6" cy="17" r="3"/><circle cx="13" cy="20" r="2.6"/><circle cx="18.5" cy="15.5" r="3"/><path d="M6.5 11a4.3 4.3 0 0 1 .8-8.5 5.2 5.2 0 0 1 9.6.8A4 4 0 0 1 18 11z"/>',
  air: '<circle cx="8" cy="5" r="2.8"/><circle cx="15.5" cy="7.5" r="2"/><circle cx="11" cy="10.5" r="1.3"/><path fill="none" stroke="currentColor" stroke-width="2.2" d="M2 15.5q2.5-3 5 0t5 0 5 0 5 0M2 20.5q2.5-3 5 0t5 0 5 0 5 0"/>',
  'cave-in': '<path d="M5 2h6l2.5 4.5L10 11H5.5L2.5 6.5zM15.5 8.5H20l2 3.5-2.5 4h-4L13.5 12zM2 19h20v3H2z"/>',
  claw: '<g fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M5 3q5 8 1.5 18M12 2q5 9 1.5 20M19 3q4.5 8 1 18"/></g>',
};

/** The icon's inline SVG, as the HUD writes it: a 24-unit grid, filled or stroked with the current colour. */
export function harmIconSvg(icon: HarmIcon): string {
  return `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">${SVG_BODY[icon]}</svg>`;
}
