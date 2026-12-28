import * as THREE from 'three';
import { OUTFITS, type OutfitId, STANCE } from '@calindra-strike/shared';
import { Avatar, type AvatarPose, playerLook } from '../game/render/avatar.ts';
import { QUALITY, type Quality } from '../game/render/quality.ts';
import { START_YAW_RAD, previewRenderOptions, turnRadPerSecond } from './outfit-nav.ts';

/** A drag turns the figure this far per pixel of pointer travel (radians). */
const DRAG_RAD_PER_PX = 0.01;
/** Largest frame step counted, so a stall (a hidden tab, a slow frame) does not jump the figure. */
const MAX_STEP_S = 0.1;
/** Camera sits this far from the figure, with a vertical field of view, in model units. */
const CAMERA_DISTANCE = 200;
const CAMERA_FOV_DEG = 30;
const CAMERA_TARGET_Y = 36;
const SHADOW_MAP_PX = 1024;
/** The simple floor disc under the feet, in model units. */
const FLOOR_RADIUS = 46;
/** Side of one outfit picture, in pixels. */
const PICTURE_PX = 256;
/** The waist sits this share of the figure's height above its feet. */
const WAIST_SHARE = 0.34;
/** Head to waist fills this share of a picture's height. */
const PICTURE_FILL_SHARE = 0.85;
const REST: AvatarPose = { speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, lean: 0, dropping: false, onGround: true, pitch: 0, protect: false, reloading: false };

export interface OutfitPreview {
  /** One PNG data URL per outfit in `OUTFITS`, head to waist, in the player's colour. Empty if drawing failed. */
  readonly pictures: readonly string[];
  /** Swaps the figure for another outfit, back to the three quarter view. */
  setOutfit(outfit: OutfitId): void;
  /** Stops the figure from being dragged, once the player has chosen. */
  lock(): void;
  /** Stops the loop, frees the figure and gives the WebGL context back. */
  dispose(): void;
}

/** Soft light and the floor disc. The shadow map is only switched on where the tier has shadows. */
function addStage(scene: THREE.Scene, shadows: boolean): THREE.Mesh {
  scene.add(new THREE.HemisphereLight(0xe6ffc0, 0x0c0d08, 0.9));
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(60, 140, 90);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_MAP_PX, SHADOW_MAP_PX);
  }
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(FLOOR_RADIUS, 48), new THREE.MeshStandardMaterial({ color: 0x1f2a10, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = shadows;
  scene.add(floor);
  return floor;
}

function figure(name: string, color: string, outfit: OutfitId): Avatar {
  const avatar = new Avatar(name, color, playerLook(outfit, false));
  avatar.showTag(false);
  return avatar;
}

/**
 * Camera distance and target height that frame the figure from its head down to its waist, filling most of the
 * picture. Measured over the visible meshes only, so the hidden name tag does not count.
 */
function pictureView(root: THREE.Object3D): { targetY: number; distance: number } {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverseVisible((o) => {
    if (o instanceof THREE.Mesh) box.expandByObject(o);
  });
  const height = Math.max(1, box.max.y - box.min.y);
  const headToWaist = height * (1 - WAIST_SHARE);
  const viewHeight = headToWaist / PICTURE_FILL_SHARE;
  return {
    targetY: box.max.y - headToWaist / 2,
    distance: viewHeight / 2 / Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV_DEG / 2)),
  };
}

/**
 * One renderer and one figure for the outfit screen. Returns null where WebGL is missing, so the cards drop their
 * pictures and the screen keeps working. The pictures are drawn with this same renderer before the loop starts.
 * The performance tier draws at pixel ratio 1 with no antialiasing and no shadows.
 */
export function createOutfitPreview(canvas: HTMLCanvasElement, name: string, color: string, quality: Quality, outfit: OutfitId): OutfitPreview | null {
  const options = previewRenderOptions(QUALITY[quality], window.devicePixelRatio);
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: options.antialias, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  renderer.setPixelRatio(options.pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = options.shadows;

  const scene = new THREE.Scene();
  const floor = addStage(scene, options.shadows);
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 1, 1, 2000);
  camera.position.set(0, CAMERA_TARGET_Y + 4, CAMERA_DISTANCE);
  camera.lookAt(0, CAMERA_TARGET_Y, 0);
  const pictureCamera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 1, 1, 2000);

  let avatar: Avatar | null = null;
  const place = (next: OutfitId): void => {
    if (avatar) {
      scene.remove(avatar.root);
      avatar.dispose();
    }
    avatar = figure(name, color, next);
    scene.add(avatar.root);
  };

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

  const pictures: string[] = [];
  try {
    renderer.setSize(PICTURE_PX, PICTURE_PX, false);
    OUTFITS.forEach((_, index) => {
      place(index);
      const root = avatar?.root;
      if (!avatar || !root) return;
      root.rotation.y = START_YAW_RAD;
      avatar.update(0, REST);
      const { targetY, distance } = pictureView(root);
      pictureCamera.aspect = 1;
      pictureCamera.updateProjectionMatrix();
      pictureCamera.position.set(0, targetY, distance);
      pictureCamera.lookAt(0, targetY, 0);
      renderer.render(scene, pictureCamera);
      pictures.push(canvas.toDataURL('image/png'));
    });
  } catch {
    pictures.length = 0;
  }
  resize();

  let yaw = START_YAW_RAD;
  let dragging = false;
  /** Once the player presses "entrar" the figure is frozen: no more dragging. */
  let locked = false;
  let lastX = 0;
  let raf = 0;
  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(MAX_STEP_S, (now - last) / 1000);
    last = now;
    yaw += turnRadPerSecond() * dt;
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

  const onDown = (e: PointerEvent): void => {
    if (locked) return;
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

  place(outfit);
  start();

  return {
    pictures,
    setOutfit(next) {
      yaw = START_YAW_RAD;
      place(next);
    },
    lock() {
      locked = true;
      dragging = false;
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
      // The figure's geometry is shared with the game (outfit-kits caches it), so only the floor this preview made is freed.
      floor.geometry.dispose();
      (floor.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
