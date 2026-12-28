import { buildEscritorio } from './escritorio.ts';
import { buildForja } from './forja.ts';
import { buildForjaVulcao } from './forja-vulcao.ts';
import { buildShoppingNatal } from './shopping-natal.ts';
import { buildShopping } from './shopping.ts';
import { withSpeakerSpots } from './speaker-spots.ts';
import { carveCoplanarOverlaps } from './coplanar.ts';
import type { MapDef } from './types.ts';

export * from './types.ts';
export * from './brands.ts';
export * from './stations.ts';
export * from './staff.ts';
export { MapBuilder } from './builder.ts';
export * from './water.ts';
export * from './lava.ts';
export * from './light-band.ts';
export * from './duct.ts';
export * from './security-camera.ts';
export * from './store-screens.ts';
export * from './sale.ts';
export { RECYCLE_BIN_WIDTH_UNITS, RECYCLE_BIN_DEPTH_UNITS, RECYCLE_BIN_HEIGHT_UNITS, SALE_EASEL_WIDTH_UNITS, SALE_EASEL_DEPTH_UNITS } from './shopping-scenery.ts';
export { isKitchenFloorSkin } from './shopping-kitchens.ts';

let cache: MapDef[] | null = null;

/** The maps as their builders author them, before the tabled speakers are added (`tools/speaker-spots.ts` reads these). */
export function buildMaps(): MapDef[] {
  return [buildForja(), buildEscritorio(), buildShopping(), buildShoppingNatal(), buildForjaVulcao()];
}

/**
 * Map rotation order. Built lazily and cached (both client and server need identical data). Flush faces that z-fight are
 * carved out of the boxes here (`carveCoplanarOverlaps`), so the drawn geometry and the solids agree on every side.
 */
export function getMaps(): MapDef[] {
  if (!cache) cache = buildMaps().map(withSpeakerSpots).map((map) => ({ ...map, boxes: carveCoplanarOverlaps(map.boxes) }));
  return cache;
}

export function getMap(index: number): MapDef {
  const maps = getMaps();
  return maps[((index % maps.length) + maps.length) % maps.length];
}
