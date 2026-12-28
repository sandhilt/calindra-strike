import * as THREE from 'three';
import { type OutfitId, STANCE } from '@calindra-strike/shared';
import { Avatar, type AvatarPose, playerLook } from '../game/render/avatar.ts';
import { QUALITY, type Quality } from '../game/render/quality.ts';

/** The figure turns this fast on its own (radians per second). */
const SPIN_RAD_PER_S = 0.5;
/** A drag turns the figure this far per pixel of pointer travel (radians). */
const DRAG_RAD_PER_PX = 0.01;
/** Largest frame step counted, so a stall (a hidden tab, a slow frame) does not jump the figure. */
const MAX_STEP_S = 0.1;
/** Camera sits this far from the figure, with a vertical field of view, in model units. */
const CAMERA_DISTANCE = 200;
const CAMERA_FOV_DEG = 30;
const CAMERA_TARGET_Y = 36;
const SHADOW_MAP_PX = 1024;
const GROUND_SIZE = 220;
const REST: AvatarPose = { speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, lean: 0, dropping: false, onGround: true, pitch: 0, protect: false, reloading: false };

export interface OutfitPreview {
  /** Swaps the figure for another outfit in the same colour. */
  setOutfit(outfit: OutfitId): void;
  /** Stops the loop, frees the figure and gives the WebGL context back. */
  dispose(): void;
}

/**
 * One renderer and one figure for the outfit screen. Returns null where WebGL is missing, so the cards still work
 * without the picture. The performance tier draws at pixel ratio 1 with no antialiasing and no shadows; the
 * shadow map and its ground are only built when the tier has shadows.
 */
export function createOutfitPreview(canvas: HTMLCanvasElement, name: string, color: string, quality: Quality, outfit: OutfitId): OutfitPreview | null {
  const profile = QUALITY[quality];
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: profile.antialias, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxPixelRatio));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = profile.shadows;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 1, 1, 2000);
  camera.position.set(0, CAMERA_TARGET_Y + 4, CAMERA_DISTANCE);
  camera.lookAt(0, CAMERA_TARGET_Y, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(60, 140, 90);
  if (profile.shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_MAP_PX, SHADOW_MAP_PX);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), new THREE.ShadowMaterial({ opacity: 0.35 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
  }
  scene.add(sun);

  let avatar: Avatar | null = null;
  const place = (next: OutfitId): void => {
    if (avatar) {
      scene.remove(avatar.root);
      avatar.dispose();
    }
    avatar = new Avatar(name, color, playerLook(next, false));
    avatar.showTag(false);
    scene.add(avatar.root);
  };
  place(outfit);

  let yaw = 0;
  let dragging = false;
  let lastX = 0;
  let raf = 0;
  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(MAX_STEP_S, (now - last) / 1000);
    last = now;
    yaw += SPIN_RAD_PER_S * dt;
    if (avatar) {
      avatar.root.rotation.y = yaw;
      avatar.update(dt, REST);
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  const start = (): void => {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const stop = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const onVisibility = (): void => (document.hidden ? stop() : start());

  const resize = (): void => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const onDown = (e: PointerEvent): void => {
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent): void => {
    if (!dragging) return;
    yaw += (e.clientX - lastX) * DRAG_RAD_PER_PX;
    lastX = e.clientX;
  };
  const onUp = (): void => {
    dragging = false;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  document.addEventListener('visibilitychange', onVisibility);
  start();

  return {
    setOutfit(next) {
      place(next);
    },
    dispose() {
      stop();
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      if (avatar) avatar.dispose();
      avatar = null;
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
