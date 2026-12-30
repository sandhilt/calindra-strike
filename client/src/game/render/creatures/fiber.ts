import { THREE, taper, osc, mix, bump, LOOP, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Fiber';

const bell = 0x20393f, bellDark = 0x0c1518, bone = 0x74887a, rim = 0x3a655c, ink = 0x040607, steel = 0x2a3436;
/** The only lights: a sick pale green in the fibres and eyes, and the dull red of the processor inside the ribs. */
const pale = 0xa9d8b4, eyeLight = 0xe2e8a0, ember = 0x9c2018, emberDim = 0x4a120f;
const FIBRE = [0x1a2f33, 0x2b484b, 0x1f3a40];
const THREADS = 9, JOINTS = 5, WINDOWS = 9;
/** Two pairs of small eyes, sunk in the brow at uneven heights: [yaw, y, size]. */
const EYES = [[-0.62, 6.6, 0.75], [-0.25, 7.8, 1], [0.25, 7.8, 1], [0.62, 6.6, 0.75]];
const EYE_YAW = EYES.map(([yaw]) => yaw);

const lathe = (points: readonly Point[], from = 0, length = Math.PI * 2, segments = 26) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments, from, length);
const angleOf = (i: number) => ((i + 0.5) * 2 * Math.PI) / THREADS;

export function build(b: Builder): void {
  b.bone('bell', [0, 8, 0]);
  b.bone('core', [0, 15, 0], 'bell');
  EYE_YAW.forEach((yaw, i) => b.bone('eye' + i, [Math.sin(yaw) * 19.4, EYES[i][1], Math.cos(yaw) * 19.4], 'bell'));

  b.on('bell', () => {
    // Lower band, closed inside, with the lit rim; the crown on top; ribs between them leave windows to the processor.
    b.add(lathe([[15, 3], [18.6, 2.6], [19.6, 5], [19.4, 9], [18.4, 12.4], [16.6, 12.4], [16.6, 6], [15, 3]]), bell);
    b.add(new THREE.TorusGeometry(18.4, 0.8, 5, 32).rotateX(Math.PI / 2).translate(0, 2.8, 0), rim);
    b.add(lathe([[8.2, 24.6], [11.4, 23.4], [9.4, 26], [5.4, 28.2], [0.01, 29.2]]), bell);
    b.add(lathe([[0.01, 24.2], [8.2, 24.6]].toReversed()), bellDark);
    for (let i = 0; i < WINDOWS; i++) {
      const from = ((i + 0.5) * 2 * Math.PI) / WINDOWS - 0.12;
      b.add(lathe([[16.8, 11.6], [18.6, 11.6], [17.4, 15.6], [15, 19.8], [11.2, 23.8], [9.6, 23.8], [13.6, 19.4], [15.8, 15.4], [16.8, 11.6]], from, 0.24, 1), bellDark);
      const a = from + 0.12;
      b.add(taper([[Math.sin(a) * 18.7, 11.6, Math.cos(a) * 18.7], [Math.sin(a) * 17.6, 15.6, Math.cos(a) * 17.6], [Math.sin(a) * 15.2, 19.8, Math.cos(a) * 15.2], [Math.sin(a) * 11.4, 23.8, Math.cos(a) * 11.4]], 1.15, 0.7, 6, 5), bone);
    }
    // Floor under the processor, and the braid of three strands that hangs from it
    b.add(lathe([[0.01, 5.2], [16.8, 6]].toReversed()), bellDark);
    for (let s = 0; s < 3; s++) {
      const points = Array.from({ length: 11 }, (_, k) => { const a = k * 1.15 + (s * 2 * Math.PI) / 3, r = 3.1 - k * 0.13; return [Math.sin(a) * r, 6 - k * 2.7, Math.cos(a) * r]; });
      b.add(taper(points, 1.7, 0.7, 28, 5), [0x2b1a1c, 0x1d2729, 0x241f22][s]);
    }
  });

  b.on('core', () => {
    // The processor beats behind the ribs like a heart: black package, dull red cores, one of them brighter.
    b.box(13, 11, 13, ink, { y: 15.4, ry: Math.PI / 4 });
    for (let f = 0; f < 4; f++) {
      const a = Math.PI / 4 + (f * Math.PI) / 2, s = Math.sin(a), c = Math.cos(a);
      [emberDim, ember, emberDim, emberDim].forEach((color, i) => { const u = i % 2 ? 2.9 : -2.9, v = i < 2 ? 17.8 : 13; b.box(4.6, 4, 0.7, color, { x: s * 6.6 + c * u, y: v, z: c * 6.6 - s * u, ry: a }); });
    }
  });

  EYES.forEach(([yaw, y, size], i) => {
    const at = (out: number) => ({ x: Math.sin(yaw) * out, y, z: Math.cos(yaw) * out, ry: yaw });
    b.on('bell', () => b.add(new THREE.SphereGeometry(1, 10, 7), ink, { ...at(18.9), sx: 3.1 * size, sy: 2.5 * size, sz: 1.2 }));
    b.on('eye' + i, () => {
      b.add(new THREE.SphereGeometry(1, 8, 6), eyeLight, { ...at(19.6), sx: 1.15 * size, sy: 0.95 * size, sz: 0.75 });
      b.add(new THREE.SphereGeometry(1, 6, 5), ink, { ...at(20.2), sx: 0.28 * size, sy: 0.8 * size, sz: 0.3 });
    });
  });

  // The threads: thin fibres from the rim, each with a plug-like root and lit knots on its joints.
  for (let i = 0; i < THREADS; i++) {
    const a = angleOf(i), s = Math.sin(a), c = Math.cos(a), color = FIBRE[i % 3], low = [-30, -19, -26][i % 3];
    const points = [[17, 3], [18.4, -5], [19.6, -13], [18.2, -21], [20, low]].map(([r, y], k) => [s * r + c * (k % 2 ? 1.4 : -1.4) * (k > 0 ? 1 : 0), y, c * r - s * (k % 2 ? 1.4 : -1.4) * (k > 0 ? 1 : 0)]);
    const chain = b.chain('thread' + i + '_', points, JOINTS, 'bell');
    b.on('bell', () => b.cylinder(2, 1, 3.4, 7, steel, { x: s * 17, y: 2.4, z: c * 17 }));
    const fibre = taper(points, 1.15, 0.3, 18, 5);
    b.along(chain, null, () => b.add(fibre, color));
    for (let j = 0; j < JOINTS; j++) {
      const u = (j + 0.5) / JOINTS, p = fibre.parameters.path.getPointAt(u);
      b.along(chain, u, () => b.add(new THREE.SphereGeometry(0.72, 6, 5), pale, { x: p.x, y: p.y, z: p.z }));
    }
    const tip = fibre.parameters.path.getPointAt(1);
    b.along(chain, 1, () => b.add(new THREE.SphereGeometry(0.5, 6, 4), pale, { x: tip.x, y: tip.y, z: tip.z }));
  }
}

/** Pulses each thread sends down its fibre per loop: no two neighbours run at the same speed. */
const SPEED = [2, 4, 3, 5, 2, 3, 5, 4, 3];

export function animate(pose: Pose, t: number, hot: number): void {
  // The bell hangs and barely breathes, with one spasm a loop; agitated, it beats short and hard.
  const spasm = bump(t, 3.7, 0.35) * (1 - hot), pump = mix(osc(t, 1) + 1.4 * spasm, osc(t, 6), hot), squeeze = mix(0.035, 0.075, hot) * pump;
  pose.size('bell', 1 - squeeze, 1 + squeeze * 0.9, 1 - squeeze);
  pose.move('bell', 0, mix(0.9, 1.2, hot) * osc(t, 2, -0.2) - 1.5, 0);
  pose.turn('bell', 0.05 * osc(t, 1, 0.1) + 0.04 * hot * osc(t, 5), 0.12 * osc(t, 1), 0.06 * osc(t, 1, 0.35) + 0.05 * hot * osc(t, 4));

  // The processor: turns a quarter per loop when calm, a whole turn when agitated. Its four faces are equal, so the loop closes.
  const turn = ((t % LOOP) / LOOP) * 2 * Math.PI;
  pose.turn('core', 0, turn * 0.25 + hot * 0.5 * osc(t, 3), 0);
  // Two beats close together, then a rest: a heart, not a fan.
  const beat = [0.6, 0.95, 2.6, 2.95, 4.6, 4.95].reduce((sum, at) => sum + bump(t, at, 0.3), 0);
  pose.size('core', 1 + mix(0.07 * beat, 0.1 * Math.max(0, osc(t, 12)), hot));

  // Four small eyes: calm, they close one after the other; agitated, none of them blinks.
  EYE_YAW.forEach((_, i) => { const blink = bump(t, 0.8 + i * 1.4, 0.36) * (1 - hot); pose.size('eye' + i, 1 + 0.1 * hot, (1 + 0.14 * hot) * (1 - 0.88 * blink), 1); });

  for (let i = 0; i < THREADS; i++) {
    const a = angleOf(i), s = Math.sin(a), c = Math.cos(a), n = SPEED[i], shift = i * 0.37;
    let above = 1;
    pose.wave('thread' + i + '_', (j, k) => {
      const calm = 0.1 * osc(t, 1 + (i % 2), shift - 0.5 * k);
      // Agitated: every thread races for the same braid in the middle, whips in and out, and crosses its neighbours.
      const race = 0.13 + 0.17 * osc(t, 3 + (i % 3), shift - 0.4 * k);
      const inward = mix(calm, race, hot), sideways = mix(0.08 * osc(t, 1 + (i % 3), shift + 0.3 - 0.5 * k), 0.2 * osc(t, 2 + (i % 4), shift - 0.6 * k), hot);
      return [inward * c + sideways * s, 0, -inward * s + sideways * c];
    });
    // The pulse of work running down the fibre: one joint after the other swells. The next joint undoes the scale it inherits.
    for (let j = 0; j < JOINTS; j++) {
      const pulse = Math.max(0, osc(t, n * (hot > 0.5 ? 2 : 1), shift - j / JOINTS)) ** 3, own = 1 + mix(0.9, 1.6, hot) * pulse;
      pose.size('thread' + i + '_' + j, own / above, 1, own / above); above = own;
    }
  }
}
