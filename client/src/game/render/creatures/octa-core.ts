import { THREE, taper, osc, mix, bump, LOOP, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Octa-core';

const skin = 0x1a203e, ridge = 0x2e3d64, ink = 0x0d1024, gold = 0x85794f, pearl = 0xd5cdaf;
const copper = 0xb47649, steel = 0x737d8a, frame = 0x171b2b, pad = 0xd0a75a;
/** One colour per core. The same colour rings the arm that core drives. */
const CORES = [0x477b70, 0x3b617a, 0x477b70, 0x3b617a, 0x4f4977, 0x477b70, 0x3b617a, 0x4f4977];
const ARMS = 8, JOINTS = 5, FAN = [0, 21.6, 7.4];
const armAngle = (i: number): number => ((i + 0.5) * Math.PI) / 4;

/** A box with every edge rounded: the head is a processor package that grew flesh. */
function pillow(w: number, h: number, d: number, power = 4) {
  const g = new THREE.SphereGeometry(1, 22, 14), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (Math.abs(x) ** power + Math.abs(y) ** power + Math.abs(z) ** power) ** (-1 / power);
    p.setXYZ(i, x * k * w / 2, y * k * h / 2, z * k * d / 2);
  }
  g.computeVertexNormals(); return g;
}

export function build(b: Builder): void {
  const oval = (color: THREE.ColorRepresentation, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0): void => b.add(new THREE.SphereGeometry(1, 10, 6), color, { x, y, z, sx, sy, sz, ry });
  b.bone('mantle', [0, -2, 0]);
  b.bone('fan', FAN, 'mantle');

  b.on('mantle', () => {
    b.add(pillow(30, 21, 24), skin, { y: 3 });
    oval(skin, 0, -6, 1, 12, 7, 11);
    // Steel lid between the head and the cooler, with gold pads along its front edge
    b.box(21, 1.6, 17, steel, { y: 13.6 });
    for (let i = 0; i < 7; i++) b.box(1.5, 1.3, 0.5, pad, { x: (i - 3) * 2.7, y: 13.6, z: 8.6 });
    // Tower cooler: stacked fins with copper heat pipes through them
    for (let i = 0; i < 8; i++) b.box(20, 0.6, 9, i % 3 === 1 ? 0x9099a4 : steel, { y: 15.8 + i * 1.62, z: 0 });
    for (const x of [-8.4, 8.4]) for (const z of [-2.4, 2.4]) {
      b.add(taper([[x * 0.8, 12, z], [x, 16, z], [x, 22, z], [x, 28.6, z]], 0.95, 0.95, 8, 6), copper);
      oval(copper, x, 28.6, z, 1, 0.9, 1);
    }
    // Fan frame in front of the fins
    b.add(new THREE.TorusGeometry(6.7, 0.8, 5, 22), frame, { x: 0, y: FAN[1], z: 6.6 });
    b.add(new THREE.TorusGeometry(5.9, 0.25, 4, 22), CORES[0], { x: 0, y: FAN[1], z: 7.3 });
    for (const x of [-5.6, 5.6]) for (const y of [-5.6, 5.6]) b.box(2.6, 2.6, 1.4, frame, { x, y: FAN[1] + y, z: 5.8, rz: Math.PI / 4 });
  });
  b.on('fan', () => {
    for (let i = 0; i < 7; i++) {
      const blade = new THREE.BoxGeometry(2.2, 4, 0.3).rotateY(0.55).translate(0, 3.5, 0).rotateZ((i * 2 * Math.PI) / 7);
      b.add(blade, 0x435077, { x: FAN[0], y: FAN[1], z: FAN[2] });
    }
    b.cylinder(1.6, 1.6, 1.2, 12, ink, { x: FAN[0], y: FAN[1], z: FAN[2] + 0.2, rx: Math.PI / 2 });
    b.cylinder(1, 1, 0.5, 8, gold, { x: FAN[0], y: FAN[1], z: FAN[2] + 1, rx: Math.PI / 2 });
  });

  // The die on the forehead: eight lit cores in two rows of four.
  b.on('mantle', () => { b.box(17.6, 7.4, 1.2, ink, { y: 7.6, z: 11.6 }); });
  CORES.forEach((color, i) => {
    const x = ((i % 4) - 1.5) * 4.1, y = i < 4 ? 9.3 : 5.9;
    b.bone('core' + i, [x, y, 12.2], 'mantle');
    b.on('core' + i, () => b.box(3.2, 2.5, 0.8, color, { x, y, z: 12.4 }));
  });

  for (const s of [-1, 1]) {
    const yaw = s * 0.5, eye = s < 0 ? 'eyeL' : 'eyeR', pupil = s < 0 ? 'pupilL' : 'pupilR';
    b.bone(eye, [s * 9.6, -1.4, 10], 'mantle'); b.bone(pupil, [s * 10.8, -1.4, 13], eye);
    b.on('mantle', () => oval(ridge, s * 9.2, -1.8, 8.4, 5.4, 5.2, 4.4, yaw));
    b.on(eye, () => { oval(ink, s * 9.6, -1.4, 10.4, 4.3, 3.9, 3, yaw); oval(gold, s * 10.1, -1.4, 11.9, 2.3, 1.9, 2.1, yaw); });
    b.on(pupil, () => { oval(ink, s * 10.9, -1.4, 13.5, 1.6, 0.55, 0.75, yaw); oval(pearl, s * 10.9 - 0.9, -0.3, 13.6, 0.25, 0.25, 0.25); });
  }

  // Eight arms at even angles, open like the legs of a chip, each ringed in its core's colour.
  for (let i = 0; i < ARMS; i++) {
    const a = armAngle(i), s = Math.sin(a), c = Math.cos(a), up = i % 2 ? 5 : 0, side = i % 2 ? 1 : -1;
    const points = [[5, -8, 0], [12, -12, 0], [20, -17 + up, 1], [25, -25 + up, 2], [24, -29.5 + up, 1], [19, -29.5 + up, 0], [18, -25.5 + up, -1]]
      .map(([r, y, d]) => [s * r + c * d * side, y, 1 + c * r - s * d * side]);
    b.chain('arm' + i, points, JOINTS, 'mantle');
    const arm = taper(points, 4, 0.7, 20, 7), path = arm.parameters.path;
    b.along('arm' + i, null, () => b.add(arm, skin));
    for (const [n, u] of [0.24, 0.42, 0.6].entries()) {
      const p = path.getPointAt(u), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), path.getTangentAt(u));
      const ring = new THREE.TorusGeometry((4 - 3.3 * u) * 1.04, 0.55 - n * 0.1, 4, 10).applyQuaternion(q);
      b.along('arm' + i, u, () => b.add(ring, CORES[i], { x: p.x, y: p.y, z: p.z }));
    }
    const tip = path.getPointAt(1);
    b.along('arm' + i, 1, () => oval(CORES[i], tip.x, tip.y, tip.z, 1.35, 1.35, 1.35));
    // Gold contacts in the place of the suckers
    if (c > 0) for (let j = 0; j < 5; j++) {
      const u = 0.3 + j * 0.12, tangent = path.getTangentAt(u), across = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 0, 1)).normalize();
      const out = across.cross(tangent).normalize(), at = path.getPointAt(u).addScaledVector(out, (4 - 3.3 * u) * 0.97);
      const contact = new THREE.CylinderGeometry(0.75 - j * 0.07, 0.75 - j * 0.07, 0.5, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), out));
      b.along('arm' + i, u, () => b.add(contact, pad, { x: at.x, y: at.y, z: at.z }));
    }
  }
}

/** Order in which the cores take work: a core flashes and its arm answers. */
const TURN = [0, 5, 2, 7, 4, 1, 6, 3];

export function animate(pose: Pose, t: number, hot: number): void {
  pose.size('mantle', 1 + mix(0.014 * osc(t, 2), 0.022 * osc(t, 5), hot));
  pose.move('mantle', 0, 1.6 + mix(0.8 * osc(t, 1), 0.6 * osc(t, 4), hot), 0);
  pose.turn('mantle', mix(0.05 * osc(t, 1, 0.2), 0.07 + 0.03 * osc(t, 4), hot), 0.12 * osc(t, 1, 0.6) * (1 - 0.6 * hot), mix(0.03 * osc(t, 1), 0.05 * osc(t, 6), hot));

  // The cooler: seven equal blades, so any whole number of sevenths closes the loop. Agitated, it overclocks.
  pose.turn('fan', 0, 0, -((t % LOOP) / LOOP) * 2 * Math.PI * 4 - hot * 2.2 * Math.sin((2 * Math.PI * 3 * t) / LOOP));

  for (let i = 0; i < ARMS; i++) {
    const a = armAngle(i), s = Math.sin(a), c = Math.cos(a), slot = (TURN[i] * LOOP) / ARMS;
    // Calm, one core works at a time, in turn. Agitated, all eight run at once at full load.
    const load = mix(bump(t, slot, 1.1), 0.5 + 0.5 * osc(t, 6 + (i % 3), i * 0.21), hot);
    pose.size('core' + i, 1 + 0.22 * load, 1 + 0.22 * load, 1 + 1.4 * load);
    pose.wave('arm' + i, (j, k) => {
      const idle = 0.05 * osc(t, 1, i * 0.13 - 0.4 * k), work = 0.2 * load * (1 - hot) * (0.4 + 0.6 * k);
      const race = 0.1 * osc(t, 3 + (i % 2), i * 0.3 - 0.5 * k) - 0.04;
      const lift = -(mix(idle, race, hot) + work), curl = mix(0.05 * osc(t, 1, i * 0.2 - 0.3 * k), 0.12 * osc(t, 4, i * 0.25 - 0.5 * k), hot);
      return [lift * c, curl, -lift * s];
    });
  }

  for (const s of [-1, 1]) {
    const eye = s < 0 ? 'eyeL' : 'eyeR', blink = Math.min(1, bump(t, 2.2, 0.3) + bump(t, 5, 0.3)) * (1 - hot);
    pose.size(eye, 1, 1 - 0.88 * blink, 1);
    pose.turn(eye, 0, mix(0.22 * osc(t, 1, 0.15), 0, hot), 0);
    pose.size(s < 0 ? 'pupilL' : 'pupilR', 1, mix(1, 0.6, hot), 1);
  }
}
