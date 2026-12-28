import * as THREE from 'three';
import { getMap } from '@calindra-strike/shared';
import { QUALITY, parseQuality } from './game/render/quality.ts';
import { buildWorld } from './game/render/world.ts';
import { WORLD_FAR_UNITS, WORLD_NEAR_UNITS } from './game/render/world-camera.ts';
import { DAY_EXPOSURE, buildLooks } from './game/render/day-look.ts';

const q = new URLSearchParams(location.search);
const n = (key: string, fallback: number) => (q.has(key) ? Number(q.get(key)) : fallback);
const map = getMap(n('map', 2));
const width = n('w', 1280);
const height = n('h', 720);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(width, height);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = DAY_EXPOSURE;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
const world = buildWorld(map, scene, QUALITY[parseQuality(q.get('quality') ?? 'low')]);
const looks = buildLooks(map.theme);
world.applyLook(looks.day);
renderer.toneMappingExposure = looks.day.exposure;
world.update(0, 0);
// `t` (seconds) lets the moving props, such as smoke, get going before the frame.
for (let step = 0; step < n('t', 0) * 60; step++) world.update(1 / 60, step);

const camera = new THREE.PerspectiveCamera(n('fov', 75), width / height, WORLD_NEAR_UNITS, WORLD_FAR_UNITS);
const yaw = (n('yaw', 0) * Math.PI) / 180;
const pitch = (n('pitch', 0) * Math.PI) / 180;
camera.position.set(n('x', 0), n('y', 100), n('z', 0));
camera.rotation.order = 'YXZ';
camera.rotation.set(pitch, yaw, 0);
renderer.render(scene, camera);
document.title = 'shot-done';
