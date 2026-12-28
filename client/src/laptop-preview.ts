import * as THREE from 'three';
import { BLACK_FRIDAY_FUSE_MS, DEFUSE_MS, PLANT_MS, PLAYER_COLORS, STANCE, type BombSite } from '@calindra-strike/shared';
import { drawLidBadge } from './game/laptop/badge.ts';
import { paintLaptopOverlay } from './game/laptop/overlay.ts';
import type { BombView } from './game/bomb.ts';
import { Avatar, type AvatarPose } from './game/render/avatar.ts';
import { BombRenderer, type CarrierPose } from './game/render/bomb.ts';
import { QUALITY } from './game/render/quality.ts';
import { LAPTOP_MODELS, chassisColor, drawBlackFridayRibbon, drawCalmScreen, drawIdleScreen, drawLaptop, drawLaptopScreen, drawPlantScreen } from './game/laptop/draw.ts';
import type { AppName } from './game/laptop/apps.ts';
import { drawIcon, ICONS } from './game/laptop/icons.ts';
import { SCENARIOS } from './game/laptop/scenarios.ts';

const PREVIEW_W = 720;
const PREVIEW_H = 460;
const TEXTURE_W = 512;
const TEXTURE_H = 320;
const BADGE_W = 256;
const BADGE_H = 96;
const LOOP_MS = 8000;
const IDLE_SECONDS = 40;
const BLACK_FRIDAY_SECONDS = BLACK_FRIDAY_FUSE_MS / 1000;

const style = document.createElement('style');
style.textContent = `
  body { margin: 0; background: #0c1320; color: #dce8f7; font: 16px system-ui; }
  main { max-width: 1500px; margin: auto; padding: 28px; }
  h1 { margin-bottom: 6px; }
  p { color: #a0b6d0; }
  #controls { position: sticky; top: 0; background: #182539; padding: 16px; border-radius: 12px; z-index: 1; }
  input { width: min(55vw, 600px); vertical-align: middle; }
  button { background: #80e5c2; border: 0; padding: 9px 20px; border-radius: 6px; margin-right: 20px; }
  output { margin-left: 16px; font-variant-numeric: tabular-nums; }
  #scenarios, #textures, #idles, #plants, #badges, #calms, #black-friday { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 480px), 1fr)); gap: 24px; }
  #icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); gap: 12px; }
  #icons section { background: #182539; border-radius: 8px; padding: 12px; }
  #icons h2 { margin: 0 0 8px; font-size: 14px; }
  #icons canvas { width: auto; background: transparent; }
  canvas { width: 100%; max-width: 720px; background: #101c2d; border-radius: 12px; }
  h2 { font-size: 18px; }
  #hud-overlay canvas { width: min(960px, 100%); max-width: none; aspect-ratio: 720 / 460; height: auto; }
  #hud-overlay select { margin-left: 8px; }
`;
document.head.append(style);

const subtitle = document.querySelector('#subtitle');
if (subtitle) subtitle.textContent = `${SCENARIOS.length} histórias de um bug em produção · Canvas 2D`;

function mountCanvas(container: Element | null, label: string, width: number, height: number): CanvasRenderingContext2D | null {
  const ratio = window.devicePixelRatio || 1;
  const section = document.createElement('section');
  const title = document.createElement('h2');
  title.textContent = label;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.setAttribute('aria-label', label);
  section.append(title, canvas);
  container?.append(section);
  return canvas.getContext('2d');
}

const iconGallery = document.querySelector('#icons');
const iconSizes = [16, 32, 64];
const iconWidth = 176;
const iconHeight = 86;
const iconPreviews = (Object.keys(ICONS) as AppName[]).sort().map((app) => {
  const ctx = mountCanvas(iconGallery, app, iconWidth, iconHeight);
  if (ctx) {
    ctx.canvas.style.width = `${iconWidth}px`;
    ctx.canvas.style.height = `${iconHeight}px`;
    ctx.canvas.setAttribute('aria-label', `${app} · ${iconSizes.join(', ')} px`);
  }
  return { app, ctx };
});

function drawIconGallery(): void {
  for (const { app, ctx } of iconPreviews) {
    if (!ctx) continue;
    scaled(ctx, iconWidth, iconHeight, (w, h) => {
      ctx.clearRect(0, 0, w, h);
      let x = 4;
      for (const size of iconSizes) {
        drawIcon(ctx, app, x, 64 - size, size);
        ctx.font = '11px system-ui';
        ctx.fillStyle = '#a0b6d0';
        ctx.textAlign = 'center';
        ctx.fillText(String(size), x + size / 2, 80);
        x += size + 20;
      }
    });
  }
}

drawIconGallery();
window.addEventListener('load', drawIconGallery, { once: true });

const laptops = SCENARIOS.map((scenario) => mountCanvas(document.querySelector('#scenarios'), scenario.title, PREVIEW_W, PREVIEW_H));
const textures = SCENARIOS.map((scenario) => mountCanvas(document.querySelector('#textures'), scenario.title, TEXTURE_W, TEXTURE_H));
const idles = SCENARIOS.map((scenario) => mountCanvas(document.querySelector('#idles'), scenario.title, PREVIEW_W, PREVIEW_H));
const calms = SCENARIOS.map((scenario) => mountCanvas(document.querySelector('#calms'), scenario.title, PREVIEW_W, PREVIEW_H));
const blackFriday = document.querySelector('#black-friday');
const blackFridayScreens = SCENARIOS.map(({ title }) => ({
  calm: mountCanvas(blackFriday, `${title} · Tela calma`, PREVIEW_W, PREVIEW_H),
  idle: mountCanvas(blackFriday, `${title} · Incidente`, PREVIEW_W, PREVIEW_H),
}));
LAPTOP_MODELS.forEach((model) => {
  const ctx = mountCanvas(document.querySelector('#badges'), `Selo da tampa · ${model}`, BADGE_W, BADGE_H);
  if (!ctx) return;
  ctx.fillStyle = chassisColor(model);
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.scale(ctx.canvas.width / BADGE_W, ctx.canvas.height / BADGE_H);
  drawLidBadge(ctx, BADGE_W, BADGE_H, model);
});
const slider = document.querySelector<HTMLInputElement>('#progress');
const play = document.querySelector<HTMLButtonElement>('#play');
const readout = document.querySelector<HTMLOutputElement>('#readout');

let playing = true;
let progress = 0;
let previous: number | undefined;

slider?.addEventListener('input', () => {
  progress = Number(slider.value);
  playing = false;
  if (play) play.textContent = 'Retomar';
});
play?.addEventListener('click', () => {
  playing = !playing;
  play.textContent = playing ? 'Pausar' : 'Retomar';
});

function scaled(ctx: CanvasRenderingContext2D, width: number, height: number, draw: (w: number, h: number) => void): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const ratio = ctx.canvas.width / width;
  ctx.scale(ratio, ratio);
  draw(width, height);
}

const plantGallery = document.querySelector('#plants');
/** The first frame follows the slider; the others are fixed moments of a plant. */
const plantPreviews = [
  { label: 'Ao vivo', planting: () => progress },
  ...[0, 0.5, 1].map((fixed) => ({ label: `${fixed * 100}%`, planting: () => fixed })),
].map(({ label, planting }) => ({ planting, ctx: mountCanvas(plantGallery, label, TEXTURE_W, TEXTURE_H) }));

const hudStory = document.createElement('select');
hudStory.append(...SCENARIOS.map((scenario, index) => new Option(scenario.title, String(index))));
const hudLabel = document.createElement('label');
hudLabel.append('História ', hudStory);
const hudCanvas = document.createElement('canvas');
hudCanvas.setAttribute('aria-label', 'Overlay do HUD');
document.querySelector('#hud-overlay')?.append(hudLabel, hudCanvas);

function frame(time: number): void {
  if (playing) progress = (progress + (previous === undefined ? 0 : time - previous) / LOOP_MS) % 1;
  previous = time;
  if (slider) slider.value = String(progress);
  if (readout) readout.value = progress.toFixed(3);
  laptops.forEach((ctx, index) => ctx && scaled(ctx, PREVIEW_W, PREVIEW_H, (w, h) => drawLaptop(ctx, w, h, index, progress, time)));
  textures.forEach((ctx, index) => ctx && scaled(ctx, TEXTURE_W, TEXTURE_H, (w, h) => drawLaptopScreen(ctx, w, h, index, progress, time)));
  for (const { ctx, planting } of plantPreviews) {
    if (ctx) scaled(ctx, TEXTURE_W, TEXTURE_H, (w, h) => drawPlantScreen(ctx, w, h, 0, planting(), time));
  }
  paintLaptopOverlay(hudCanvas, { variant: Number(hudStory.value), progress, timeMs: time });
  idles.forEach((ctx, index) => ctx && scaled(ctx, PREVIEW_W, PREVIEW_H, (w, h) => drawIdleScreen(ctx, w, h, index, IDLE_SECONDS - progress * IDLE_SECONDS, time)));
  calms.forEach((ctx, index) => ctx && scaled(ctx, PREVIEW_W, PREVIEW_H, (w, h) => drawCalmScreen(ctx, w, h, index, time)));
  blackFridayScreens.forEach(({ calm, idle }, index) => {
    if (calm) scaled(calm, PREVIEW_W, PREVIEW_H, (w, h) => {
      drawCalmScreen(calm, w, h, index, time);
      drawBlackFridayRibbon(calm, w, h, time);
    });
    if (idle) scaled(idle, PREVIEW_W, PREVIEW_H, (w, h) => {
      drawIdleScreen(idle, w, h, index, BLACK_FRIDAY_SECONDS * (1 - progress), time);
      drawBlackFridayRibbon(idle, w, h, time);
    });
  });
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

const MODEL_W = 1100;
const MODEL_H = 520;
/** Camera orbit (units): both sites, the crate and both avatars stay inside the frame for the whole sway. */
const ORBIT_RADIUS_UNITS = 280;
const ORBIT_HEIGHT_UNITS = 130;
const ORBIT_LOOK_Y_UNITS = 30;
const SWAY_PERIOD_MS = 9000;
const SWAY_RAD = 0.7;
const SHADOW_HALF_UNITS = 240;
const FLOOR_WIDTH_UNITS = 1600;
const FLOOR_DEPTH_UNITS = 1200;
const SITE_X_UNITS = 110;
const SITE_RADIUS_UNITS = 60;
const HOME_Z_UNITS = -130;
const CARRIER_TURN_MS = 2500;
const CARRIER_ID = 7;
const PLANTER_ID = 8;
const CARRIER_SPOT = { x: 0, z: 10 };
const PLANTER_SPOT = { x: SITE_X_UNITS, z: 0 };
/** A quarter turn: the planter faces sideways to the camera, so the laptop screen in front of them still reads at an angle. */
const PLANTER_YAW_RAD = -Math.PI / 2;
const SITES: readonly BombSite[] = [
  { x: -SITE_X_UNITS, y: 0, z: 0, radius: SITE_RADIUS_UNITS, label: 'A' },
  { x: SITE_X_UNITS, y: 0, z: 0, radius: SITE_RADIUS_UNITS, label: 'B' },
];
const STANDING_POSE: AvatarPose = { speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, lean: 0, dropping: false, onGround: true, pitch: 0, protect: false, reloading: false };
const CROUCHING_POSE: AvatarPose = { ...STANDING_POSE, stance: STANCE.CROUCH };

/** One bomb on its stand: the renderer, the bomb it shows at `now`, and the sites it draws rings for. */
interface Station {
  renderer: BombRenderer;
  bomb: (now: number) => BombView;
  /** Only one renderer draws the site rings, so each ring and letter is drawn once. */
  places?: { sites: readonly BombSite[] };
}

/** The next multiple of `periodMs` after `now`: a bar that ends there runs from 0 to 1 once per period. */
function nextLoopEnd(now: number, periodMs: number): number {
  return (Math.floor(now / periodMs) + 1) * periodMs;
}

function placeAvatar(avatar: Avatar, pose: CarrierPose, dt: number, animation: AvatarPose): void {
  avatar.root.position.set(pose.x, pose.y, pose.z);
  avatar.root.rotation.y = pose.yaw;
  avatar.update(dt, animation);
}

function mountModel(container: Element | null): void {
  const canvas = document.createElement('canvas');
  canvas.style.maxWidth = `${MODEL_W}px`;
  container?.append(canvas);
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  } catch {
    canvas.replaceWith(Object.assign(document.createElement('p'), { textContent: 'Sem WebGL neste navegador.' }));
    return;
  }
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.setSize(MODEL_W, MODEL_H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1b2433');
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#3a3326', 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', 1.4);
  sun.position.set(120, 260, 160);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -SHADOW_HALF_UNITS, right: SHADOW_HALF_UNITS, top: SHADOW_HALF_UNITS, bottom: -SHADOW_HALF_UNITS, near: 50, far: 700 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 1.2;
  scene.add(sun);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_WIDTH_UNITS, FLOOR_DEPTH_UNITS), new THREE.MeshStandardMaterial({ color: '#4a4f57', roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const camera = new THREE.PerspectiveCamera(55, MODEL_W / MODEL_H, 1, 3000);

  const refreshMs = QUALITY.high.laptopScreenRefreshMs;
  const at = { y: 0, attackers: 0, blackFriday: false, plantByAt: 0 };
  const stations: Station[] = [
    {
      renderer: new BombRenderer(refreshMs),
      places: { sites: SITES },
      bomb: (now) => ({ ...at, x: -SITE_X_UNITS, z: 0, variant: 5, blackFriday: true, state: 'planted', siteLabel: 'A', explodeAt: now + BLACK_FRIDAY_FUSE_MS, defuser: 1, defuseDoneAt: nextLoopEnd(now, DEFUSE_MS) }),
    },
    { renderer: new BombRenderer(refreshMs), bomb: (now) => ({ ...at, x: SITE_X_UNITS, z: 0, variant: 1, state: 'planting', carrier: PLANTER_ID, doneAt: nextLoopEnd(now, PLANT_MS) }) },
    { renderer: new BombRenderer(refreshMs), bomb: () => ({ ...at, x: 0, z: HOME_Z_UNITS, variant: 0, state: 'home' }) },
    { renderer: new BombRenderer(refreshMs), bomb: () => ({ ...at, x: CARRIER_SPOT.x, z: CARRIER_SPOT.z, variant: 2, state: 'carried', carrier: CARRIER_ID }) },
  ];
  const carrierAvatar = new Avatar('portador', PLAYER_COLORS[0]);
  const planterAvatar = new Avatar('plantador', PLAYER_COLORS[1]);
  for (const avatar of [carrierAvatar, planterAvatar]) {
    avatar.showTag(false);
    scene.add(avatar.root);
  }
  for (const station of stations) scene.add(station.renderer.group);

  const poses = new Map<number, CarrierPose>();
  const poseOf = (id: number): CarrierPose | undefined => poses.get(id);
  let lastMs: number | undefined;
  const frame = (now: number) => {
    const dt = lastMs === undefined ? 0 : (now - lastMs) / 1000;
    lastMs = now;
    const carrierPose: CarrierPose = { ...CARRIER_SPOT, y: 0, yaw: Math.sin(now / CARRIER_TURN_MS) * Math.PI };
    const planterPose: CarrierPose = { ...PLANTER_SPOT, y: 0, yaw: PLANTER_YAW_RAD };
    poses.set(CARRIER_ID, carrierPose);
    poses.set(PLANTER_ID, planterPose);
    placeAvatar(carrierAvatar, carrierPose, dt, STANDING_POSE);
    placeAvatar(planterAvatar, planterPose, dt, CROUCHING_POSE);
    const angle = Math.sin((now / SWAY_PERIOD_MS) * Math.PI * 2) * SWAY_RAD;
    camera.position.set(Math.sin(angle) * ORBIT_RADIUS_UNITS, ORBIT_HEIGHT_UNITS, Math.cos(angle) * ORBIT_RADIUS_UNITS);
    camera.lookAt(0, ORBIT_LOOK_Y_UNITS, 0);
    for (const station of stations) station.renderer.update(station.bomb(now), now, now / 1000, camera.position, poseOf, station.places);
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

mountModel(document.querySelector('#model3d'));
