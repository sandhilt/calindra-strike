import { WEAPONS } from '@calindra-strike/shared';
import * as THREE from 'three';
import { buildSingleWeapon } from '../game/render/weapons3d.ts';

/**
 * Dev contact sheet: every gun in WEAPONS from the side and from three quarters, so silhouettes can be compared side by side.
 * Open /weapon-sheet.html (optional ?ids=8,9,10&skin=carrapeta); the title turns 'sheet:ready' when drawn.
 */
const params = new URLSearchParams(location.search);
const ids = params.get('ids')?.split(',').map(Number);
const skin = params.get('skin') === 'carrapeta' ? 'carrapeta' : 'standard';
const list = WEAPONS.filter((w) => !ids || ids.includes(w.id));
const CELL_W = 420;
const CELL_H = 260;
const cols = Number(params.get('cols') ?? 2);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(CELL_W, CELL_H);
renderer.setClearColor('#c9c2b0');
const out = document.createElement('canvas');
out.width = CELL_W * 2 * cols;
out.height = CELL_H * Math.ceil(list.length / cols);
document.body.append(out);
const ctx = out.getContext('2d')!;
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight('#ffffff', '#555048', 1.6));
const sun = new THREE.DirectionalLight('#ffffff', 2.2);
sun.position.set(3, 6, 4);
scene.add(sun);
list.forEach((w, i) => {
  const model = buildSingleWeapon(w.id, 20, skin);
  scene.add(model.group);
  const box = new THREE.Box3().setFromObject(model.group);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const half = Math.max(size.z / 2 / (CELL_W / CELL_H), size.y / 2) * 1.15;
  const cam = new THREE.OrthographicCamera(-half * CELL_W / CELL_H, half * CELL_W / CELL_H, half, -half, -500, 500);
  const views: [number, number, number][] = [[1, 0, 0], [0.75, 0.45, -0.6]];
  views.forEach((v, k) => {
    cam.position.copy(centre).add(new THREE.Vector3(...v).normalize().multiplyScalar(100));
    cam.lookAt(centre);
    renderer.render(scene, cam);
    const x = ((i % cols) * 2 + k) * CELL_W;
    const y = Math.floor(i / cols) * CELL_H;
    ctx.drawImage(renderer.domElement, x, y);
  });
  ctx.fillStyle = '#111';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`${w.id} ${w.name} (${w.tag}) — ${w.ads?.kind ?? (w.zoomFov.length ? 'scope' : '-')}`, (i % cols) * 2 * CELL_W + 8, Math.floor(i / cols) * CELL_H + 22);
  scene.remove(model.group);
});
document.title = 'sheet:ready';
