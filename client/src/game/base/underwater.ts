import { isSubmerged, surfaceAt, type BaseHazards, type FloodState, type Vec3 } from '@calindra-strike/shared';

/** Whether the viewer's head is under the water now: the same test the server's drowning uses, so the veil and the air agree. */
export function viewerUnderwater(places: BaseHazards, flood: FloodState, at: Vec3, crouched: boolean): boolean {
  return isSubmerged(surfaceAt(places.water, flood, at), at, crouched);
}
