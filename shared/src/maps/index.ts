import { buildBase } from './base/index.ts';
import { buildEscritorio } from './escritorio.ts';
import { buildForja } from './forja.ts';
import { buildForjaVulcao } from './forja-vulcao.ts';
import { buildServidores } from './servidores.ts';
import { buildShoppingNatal } from './shopping-natal.ts';
import { buildShopping } from './shopping.ts';
import { withSpeakerSpots } from './speaker-spots.ts';
import type { MapDef } from './types.ts';

export * from './types.ts';
export { coplanarOverlaps, type CoplanarOverlap } from './coplanar.ts';
export * from './brands.ts';
export * from './stations.ts';
export * from './staff.ts';
export * from './fry-cook.ts';
export { MapBuilder } from './builder.ts';
export * from './water.ts';
export * from './lava.ts';
export * from './lava-drains.ts';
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
  return [buildForja(), buildEscritorio(), buildShopping(), buildShoppingNatal(), buildForjaVulcao(), buildServidores(), buildBase()];
}

/** Map rotation order. Built lazily and cached (both client and server need identical data). */
export function getMaps(): MapDef[] {
  if (!cache) cache = buildMaps().map(withSpeakerSpots);
  return cache;
}

export function getMap(index: number): MapDef {
  const maps = getMaps();
  return maps[((index % maps.length) + maps.length) % maps.length];
}

/** Whether a place lies inside the map's outer walls. Everywhere does on a map without ground beyond them. */
export function inYard({ yard }: MapDef, at: { readonly x: number; readonly z: number }): boolean {
  return !yard || (at.x >= yard.minX && at.x <= yard.maxX && at.z >= yard.minZ && at.z <= yard.maxZ);
}
