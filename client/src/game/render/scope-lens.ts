import * as THREE from 'three';
import type { ScopeLensProfile } from './quality.ts';

/** Share of the 4:3 frame's height over its width: converts a CS horizontal FOV at 4:3 to the vertical one. */
const FOUR_THIRDS_HEIGHT_SHARE = 3 / 4;
/** The lens is lit like the scope's glass, a faint green over the picture so it keeps the gun's tone (tuning value). */
const LENS_TINT = '#d6ffd2';

/** Vertical FOV, in degrees, for a square lens that shows a CS zoom level (horizontal degrees at 4:3). Pure. */
export function scopeLensFov(zoomFovDegrees: number): number {
  const halfWidth = THREE.MathUtils.degToRad(zoomFovDegrees) / 2;
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfWidth) * FOUR_THIRDS_HEIGHT_SHARE));
}

/** True on the frames a lens of this profile redraws: every `everyFrames`-th, starting with the first. Pure. */
export function lensDueOnFrame(profile: ScopeLensProfile, frame: number): boolean {
  return profile.pixels > 0 && frame % profile.everyFrames === 0;
}

/**
 * What the gun sees through its scope: the world drawn again from the player's eye along the aim at the scope's zoom, into
 * a small target that the rear lens shows as its picture. Only built where `QualityProfile.scopeLens.pixels` is above zero.
 */
export class ScopeLens {
  readonly material: THREE.MeshBasicMaterial;
  /** Built on the first draw, when the renderer says which colour format it can draw into. */
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly camera = new THREE.PerspectiveCamera(20, 1, 0.5, 4000);
  private readonly profile: ScopeLensProfile;
  private readonly clearColor = new THREE.Color();
  private frame = 0;

  constructor(profile: ScopeLensProfile) {
    this.profile = profile;
    this.material = new THREE.MeshBasicMaterial({ color: LENS_TINT });
  }

  private ensureTarget(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
    if (this.target) return this.target;
    // Half floats keep the light above 1, because the lens is tone mapped like the rest of the gun when it is drawn. A card that
    // cannot draw into them gets 8 bits, which clips the brightest light but never leaves the lens broken.
    const { extensions } = renderer;
    const type = extensions.has('EXT_color_buffer_float') || extensions.has('EXT_color_buffer_half_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.target = new THREE.WebGLRenderTarget(this.profile.pixels, this.profile.pixels, { type, depthBuffer: true });
    this.material.map = this.target.texture;
    this.material.needsUpdate = true;
    return this.target;
  }

  /** Redraws the picture when it is due: the world seen from `eye`'s position and heading at `zoomFov`. */
  render(renderer: THREE.WebGLRenderer, world: THREE.Scene, eye: THREE.PerspectiveCamera, zoomFov: number): void {
    if (!lensDueOnFrame(this.profile, this.frame++)) return;
    const { camera } = this;
    const target = this.ensureTarget(renderer);
    camera.fov = scopeLensFov(zoomFov);
    camera.near = eye.near;
    camera.far = eye.far;
    camera.updateProjectionMatrix();
    eye.updateWorldMatrix(true, false);
    eye.matrixWorld.decompose(camera.position, camera.quaternion, camera.scale);
    const previousTarget = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    // Drawing a scene with a background sets the clear colour, which the main view and the viewer did not ask for.
    const clearColor = renderer.getClearColor(this.clearColor);
    const clearAlpha = renderer.getClearAlpha();
    // The shadow maps drawn for the main view stay valid, so the second draw does not rebuild them.
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(target);
    renderer.render(world, camera);
    renderer.setRenderTarget(previousTarget);
    renderer.shadowMap.autoUpdate = shadows;
    renderer.setClearColor(clearColor, clearAlpha);
  }

  dispose(): void {
    this.target?.dispose();
    this.material.dispose();
  }
}
