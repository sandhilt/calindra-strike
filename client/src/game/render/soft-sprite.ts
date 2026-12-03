import * as THREE from 'three';

const SPRITE_PX = 32;

/**
 * Opacity of a point sprite at `radius` from its centre (0 centre, 0.5 rim): full inside, fading out to nothing at the
 * rim, so a flake or an ember reads as a round dot rather than the square a bare GL point draws.
 */
export function discAlpha(radius: number): number {
  const t = Math.min(1, Math.max(0, (radius - 0.15) / (0.5 - 0.15)));
  return 1 - t * t * (3 - 2 * t);
}

let sprite: THREE.DataTexture | undefined;

/** One white radial sprite shared by every weather particle, built on first use. Tint comes from the material colour. */
export function softSpriteTexture(): THREE.DataTexture {
  if (sprite) return sprite;
  const data = new Uint8Array(SPRITE_PX * SPRITE_PX * 4);
  for (let y = 0; y < SPRITE_PX; y++) {
    for (let x = 0; x < SPRITE_PX; x++) {
      const dx = (x + 0.5) / SPRITE_PX - 0.5;
      const dy = (y + 0.5) / SPRITE_PX - 0.5;
      const at = 4 * (y * SPRITE_PX + x);
      data[at] = 255;
      data[at + 1] = 255;
      data[at + 2] = 255;
      data[at + 3] = Math.round(255 * discAlpha(Math.hypot(dx, dy)));
    }
  }
  sprite = new THREE.DataTexture(data, SPRITE_PX, SPRITE_PX, THREE.RGBAFormat);
  sprite.generateMipmaps = false;
  sprite.minFilter = THREE.LinearFilter;
  sprite.magFilter = THREE.LinearFilter;
  sprite.needsUpdate = true;
  return sprite;
}
