import * as THREE from 'three';
import { Parts } from './prop-parts.ts';
import { canvasTexture } from './textures.ts';

/**
 * The cab of a Base Militar lift: a diamond plate floor and bars on its two open sides (the sides with no door). The cab
 * moves with the shaft, so these are built in the cab's own frame.
 */

const PLATE_COLOR = '#50565a';
const PLATE_LINE_COLOR = 'rgba(0,0,0,0.35)';
const PLATE_CELL_PX = 32;
const PLATE_TEXTURE_PX = 256;
/** One texture covers this many units of floor: the preview's 92-unit deck. */
const PLATE_TILE_UNITS = 92;
const BAR_WIDTH_UNITS = 3;
const CAGE_HEIGHT_UNITS = 96;
/** The bars stand inside the cab's own frame, so no bar face touches a frame face. */
const BAR_INSET_UNITS = 6.5;
/** Posts at these shares of the cab's half depth, short of the front and back frames so no faces touch. */
const BAR_POST_SHARE = [-1, -0.5, 0, 0.5, 1] as const;
const BAR_POST_END_INSET_UNITS = 6.5;
/** Rails clear of the floor's top face and of the roof frame. */
const BAR_RAIL_Y_UNITS = [6, 48, 90] as const;

/** The diamond plate of the floor, or null where there is no canvas to paint it on (tests, workers). */
export function diamondPlateMaterial(width: number, depth: number): THREE.MeshStandardMaterial | null {
  if (typeof document === 'undefined') return null;
  const map = canvasTexture(PLATE_TEXTURE_PX, (g, size) => {
    g.fillStyle = PLATE_COLOR;
    g.fillRect(0, 0, size, size);
    g.strokeStyle = PLATE_LINE_COLOR;
    g.lineWidth = 3;
    for (let i = -PLATE_CELL_PX; i < size + PLATE_CELL_PX; i += PLATE_CELL_PX) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + PLATE_CELL_PX, PLATE_CELL_PX);
      g.moveTo(i, PLATE_CELL_PX);
      g.lineTo(i + PLATE_CELL_PX, 0);
      g.stroke();
    }
  });
  map.repeat.set(width / PLATE_TILE_UNITS, depth / PLATE_TILE_UNITS);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0.6 });
}

/** Posts and rails on the two open sides of the cab, merged into one geometry. */
export function cageBarsGeometry(width: number, depth: number): THREE.BufferGeometry | null {
  const parts = new Parts();
  const x = width / 2 - BAR_INSET_UNITS;
  const postReach = depth / 2 - BAR_POST_END_INSET_UNITS;
  for (const side of [-1, 1]) {
    for (const share of BAR_POST_SHARE) {
      parts.box(BAR_WIDTH_UNITS, CAGE_HEIGHT_UNITS, BAR_WIDTH_UNITS, 0, { x: side * x, y: CAGE_HEIGHT_UNITS / 2, z: share * postReach });
    }
    for (const y of BAR_RAIL_Y_UNITS) {
      parts.box(BAR_WIDTH_UNITS, BAR_WIDTH_UNITS, depth - 4, 0, { x: side * x, y, z: 0 });
    }
  }
  return parts.merge();
}
