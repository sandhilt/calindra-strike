import type { Object3D } from 'three';

/** Marks the faces under `root` that z-fight, and returns what takes the marks away again. */
export type MarkFlickerFaces = (root: Object3D) => () => void;

/**
 * The seam of the studio's **marcar faces que piscam** row. The coplanar face detector (`client/src/debug/coplanar-faces.ts`,
 * being moved there on another branch) plugs in here; while this is undefined the row is not shown.
 */
export const markFlickerFaces: MarkFlickerFaces | undefined = undefined;
