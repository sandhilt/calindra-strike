import * as THREE from 'three';
import { canvasTexture } from './textures.ts';
import { PHONE_LOOKS, type PhoneScreenLook } from './phone-screen-look.ts';

/** A phone's picture, portrait like the phone's own screen. Each is drawn once and shared by every phone that shows it. */
const PICTURE_WIDTH = 256;
const PICTURE_HEIGHT = 512;
type Ctx = CanvasRenderingContext2D;

function wallpaperWithClock(g: Ctx): void {
  const sky = g.createLinearGradient(0, 0, 0, PICTURE_HEIGHT);
  sky.addColorStop(0, '#2b6cb0');
  sky.addColorStop(0.55, '#7b4fd6');
  sky.addColorStop(1, '#f2739a');
  g.fillStyle = sky;
  g.fillRect(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.font = '300 78px sans-serif';
  g.fillText('10:24', PICTURE_WIDTH / 2, 190);
  g.font = '500 20px sans-serif';
  g.fillText('sexta, 27 de dezembro', PICTURE_WIDTH / 2, 228);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(44 + i * 56, 440, 20, 0, Math.PI * 2);
    g.fill();
  }
}

const APP_COLOURS = ['#e4572e', '#29b6f6', '#66bb6a', '#ffca28', '#ab47bc', '#26a69a', '#ef5350', '#42a5f5'] as const;

function appGrid(g: Ctx): void {
  g.fillStyle = '#0f1620';
  g.fillRect(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 4; col++) {
      g.fillStyle = APP_COLOURS[(row * 4 + col) % APP_COLOURS.length];
      g.beginPath();
      g.roundRect(18 + col * 60, 70 + row * 84, 48, 48, 12);
      g.fill();
    }
  }
}

function cameraView(g: Ctx): void {
  g.fillStyle = '#16181d';
  g.fillRect(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
  const light = g.createRadialGradient(PICTURE_WIDTH * 0.4, PICTURE_HEIGHT * 0.45, 10, PICTURE_WIDTH * 0.4, PICTURE_HEIGHT * 0.45, 260);
  light.addColorStop(0, 'rgba(255,214,150,0.35)');
  light.addColorStop(1, 'rgba(255,214,150,0)');
  g.fillStyle = light;
  g.fillRect(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 1;
  for (const k of [1, 2]) {
    g.beginPath();
    g.moveTo((PICTURE_WIDTH * k) / 3, 0);
    g.lineTo((PICTURE_WIDTH * k) / 3, PICTURE_HEIGHT);
    g.moveTo(0, (PICTURE_HEIGHT * k) / 3);
    g.lineTo(PICTURE_WIDTH, (PICTURE_HEIGHT * k) / 3);
    g.stroke();
  }
  g.strokeStyle = '#ffd60a';
  g.lineWidth = 2;
  g.strokeRect(PICTURE_WIDTH / 2 - 36, PICTURE_HEIGHT / 2 - 36, 72, 72);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(PICTURE_WIDTH / 2, PICTURE_HEIGHT - 70, 30, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(PICTURE_WIDTH / 2, PICTURE_HEIGHT - 70, 20, 0, Math.PI * 2);
  g.fill();
}

function musicCard(g: Ctx): void {
  const back = g.createLinearGradient(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
  back.addColorStop(0, '#ff9a8b');
  back.addColorStop(0.6, '#ff6a88');
  back.addColorStop(1, '#ffd166');
  g.fillStyle = back;
  g.fillRect(0, 0, PICTURE_WIDTH, PICTURE_HEIGHT);
  g.fillStyle = 'rgba(40,20,40,0.35)';
  g.beginPath();
  g.roundRect(28, 120, 200, 200, 18);
  g.fill();
  g.fillStyle = '#fff3e0';
  g.beginPath();
  g.arc(128, 220, 60, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2b1b2e';
  g.beginPath();
  g.moveTo(118, 196);
  g.lineTo(118, 244);
  g.lineTo(152, 220);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillRect(40, 370, 176, 6);
  g.fillRect(40, 370, 110, 6);
}

const DRAWINGS: readonly ((g: Ctx) => void)[] = [wallpaperWithClock, appGrid, cameraView, musicCard];

const materials = new Map<PhoneScreenLook, THREE.MeshStandardMaterial>();

/** The material of one phone picture: lit like the other screens, but glassier. Built once per picture. */
export function phoneScreenMaterial(look: PhoneScreenLook): THREE.MeshStandardMaterial {
  const known = materials.get(look);
  if (known) return known;
  const index = PHONE_LOOKS.indexOf(look);
  const draw = DRAWINGS[index];
  const map = canvasTexture(PICTURE_WIDTH, (g) => draw(g), false, PICTURE_WIDTH, PICTURE_HEIGHT);
  const material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.8, roughness: 0.2 });
  materials.set(look, material);
  return material;
}
