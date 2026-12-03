import { type WeaponId } from '@calindra-strike/shared';
import { renderSpec } from './weapon-render-spec.ts';

/** Where the first-person weapon sits in the view, in the weapon's own units and radians. */
export interface GunPlacement {
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly scale: number;
}

export function placementFor(id: WeaponId): GunPlacement {
  return renderSpec(id).placement;
}

const trim = (v: number): number => Math.round(v * 1000) / 1000;

/** The placement as the lines to paste into the render spec. */
export function formatPlacement(p: GunPlacement): string {
  return `{ position: [${p.position.map(trim).join(', ')}], rotation: [${p.rotation.map(trim).join(', ')}], scale: ${trim(p.scale)} }`;
}
