import { THREE, taper, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Rogue Process';

const FLESH = 0xa8ddd2;   // pale teal skin
const SPINE = 0x5f9c94;
const SOCKET = 0x16282a;  // shallow dark sockets
const EYE = 0xffc06a;     // small lit eyes: small ones scare more than big ones (owner's choice)
const METAL = 0xb7c2c8;   // steel of the mechanical arm and the chest port
const JOINT = 0x3d4a52;   // dark joints and pads
const CIRCUIT = 0x7cfff0; // glowing lines
const CABLE = 0xd9864a;   // copper cable that came loose from the port
const SIDES = [-1, 1];

/** The whole figure fits between y -36 and y 34 of the tank. */
const SCALE = 0.9;

/** Sculpt-space [x, y, z] converted to tank-space (facing +z, scaled). */
const pt = (x: number, y: number, z: number) => [-x * SCALE, y * SCALE, -z * SCALE];

/** Places one piece the way the specimen was sculpted, then turns the figure to face +z and scales it. */
function place(
  geo: THREE.BufferGeometry,
  x?: number,
  y?: number,
  z?: number,
  rx?: number,
  ry?: number,
  rz?: number,
  sx?: number,
  sy?: number,
  sz?: number,
): THREE.BufferGeometry {
  if (sx !== undefined) geo.scale(sx, sy !== undefined ? sy : sx, sz !== undefined ? sz : sx);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  if (x || y || z) geo.translate(x || 0, y || 0, z || 0);
  return geo.rotateY(Math.PI).scale(SCALE, SCALE, SCALE);
}

/** Tapered capsule from a lathe, since the three.js capsule primitive is not used here. */
function makeCapsuleGeo(rBot: number, rTop: number, bodyLen: number, radSegs: number, capSegs: number) {
  const half = bodyLen * 0.5;
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= capSegs; i++) {
    const a = -Math.PI * 0.5 + (i / capSegs) * (Math.PI * 0.5);
    pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * rBot), -half + Math.sin(a) * rBot));
  }
  for (let i = 0; i <= capSegs; i++) {
    const a = (i / capSegs) * (Math.PI * 0.5);
    pts.push(new THREE.Vector2(Math.max(0.002, Math.cos(a) * rTop), half + Math.sin(a) * rTop));
  }
  return new THREE.LatheGeometry(pts, radSegs);
}

/** Anatomical lathe from [radius, y] pairs, bottom to top, optionally squeezed front to back. */
function makeLimbLathe(pairs: readonly (readonly number[])[], radSegs: number, scaleX: number, scaleZ: number) {
  const pts = pairs.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(pts, radSegs).scale(scaleX, 1, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

/** Position of the lowest (dir -1) or highest (dir 1) vertex of a finished geometry. */
function tipOf(geo: THREE.BufferGeometry, dir: number) {
  const pos = geo.getAttribute('position');
  let best = 0;
  for (let i = 1; i < pos.count; i++) if (dir * pos.getY(i) > dir * pos.getY(best)) best = i;
  return [pos.getX(best), pos.getY(best), pos.getZ(best)];
}

/** Flesh arm on one side: shoulder, bent forearm, clawed hand. */
function fleshArm(b: Builder, s: number) {
  b.bone('shL', pt(s * 10.5, 12.8, 0), 'torso');
  b.bone('elL', pt(s * 17.5, 1.5, -3.2), 'shL');
  b.bone('handL', pt(s * 15.8, -8.5, -9.5), 'elL');

  b.on('shL', () => {
    b.add(place(new THREE.SphereGeometry(3.2, 8, 6), s * 10.5, 12.8, 0), FLESH);
    b.add(place(makeCapsuleGeo(2.2, 2.8, 11.5, 9, 3), s * 15.0, 6.8, -1.8, 0.25, 0, s * 0.55), FLESH);
  });
  b.on('elL', () => {
    b.add(place(makeCapsuleGeo(1.6, 2.1, 10.5, 9, 3), s * 17.2, -3.2, -5.8, 0.65, 0, s * -0.25), FLESH);
  });
  b.on('handL', () => {
    b.add(place(new THREE.SphereGeometry(2.1, 7, 5), s * 15.8, -9.2, -9.4, 0, 0, 0, 0.8, 1.3, 1.0), FLESH);
  });
}

/** Mechanical arm on one side: visible ball, elbow and wrist joints, steel parts, three-finger claw. */
function mechanicalArm(b: Builder, s: number) {
  b.bone('shR', pt(s * 10.5, 12.8, 0), 'torso');
  b.bone('elR', pt(s * 17.5, 1.5, -3.2), 'shR');

  b.on('shR', () => {
    b.add(place(new THREE.SphereGeometry(3.0, 10, 7), s * 10.5, 12.8, 0), JOINT);
    b.add(place(makeCapsuleGeo(2.0, 2.4, 11.5, 9, 3), s * 15.0, 6.8, -1.8, 0.25, 0, s * 0.55), METAL);
  });

  const forearm = place(makeCapsuleGeo(1.6, 2.0, 10.5, 9, 3), s * 17.2, -3.2, -5.8, 0.65, 0, s * -0.25);
  b.on('elR', () => {
    const elbow = new THREE.TorusGeometry(2.3, 0.6, 6, 14).rotateX(Math.PI / 2);
    b.add(place(elbow, s * 16.1, 1.8, -3.8, 0.65, 0, s * -0.25), JOINT);
    b.add(forearm, METAL);
  });

  const [wx, wy, wz] = tipOf(forearm, -1);
  b.bone('handR', [wx, wy, wz], 'elR');
  b.on('handR', () => {
    b.add(new THREE.SphereGeometry(1.5 * SCALE, 8, 6).translate(wx, wy, wz), JOINT);
    b.add(place(new THREE.SphereGeometry(2.0, 8, 6), s * 15.8, -9.2, -9.4, 0, 0, 0, 0.9, 0.7, 0.8), METAL);
  });

  for (const k of [-1, 0, 1]) {
    const fn = 'fingerR' + (k + 1);
    b.bone(fn, pt(s * (15.8 + k * 1.3) + 1.5 * Math.sin(k * 0.3), -12.0 + 1.5 * Math.cos(k * 0.3), -9.6), 'handR');
    b.on(fn, () => {
      b.add(place(new THREE.CylinderGeometry(0.4, 0.3, 3.0, 5), s * (15.8 + k * 1.3), -12.0, -9.6, 0, 0, -k * 0.3), METAL);
    });
  }
}

export function build(b: Builder): void {
  b.bone('torso', pt(0, 2.0, 0));
  b.bone('chest', pt(0, 6.0, 0), 'torso');
  b.bone('neck', pt(0, 15.5, -0.8), 'torso');
  b.bone('head', pt(0, 18.0, -1.4), 'neck');

  // Cranium on a hunched neck, tilted forward
  const head = makeLimbLathe([
    [0.1, 0.0], [2.4, 1.0], [4.0, 3.5], [5.4, 7.0],
    [6.2, 11.0], [6.0, 14.5], [4.4, 17.2], [1.8, 18.6], [0.1, 18.9]
  ], 14, 0.92, 1.15);
  b.on('head', () => {
    b.add(place(head, 0, 18.5, -1.6, -0.2), FLESH);
    for (const s of SIDES) {
      // Sensor pads on the temples
      b.add(place(new THREE.CylinderGeometry(1.3, 1.3, 0.8, 8), s * 4.9, 27.5, -4.2, 0, 0, Math.PI * 0.5), JOINT);
    }
  });
  b.on('neck', () => {
    b.add(place(makeCapsuleGeo(2.8, 2.4, 5.0, 10, 3), 0, 17.5, -1.2, -0.25), FLESH);
  });

  // Gaunt torso, spine, chest port and circuit lines breathe together on a leaf bone (avoids shear on limbs)
  const torso = makeLimbLathe([
    [4.8, -10.5], [6.4, -6.5], [5.5, -1.5], [7.8, 4.5],
    [9.4, 10.5], [8.6, 14.8], [5.2, 17.0], [2.8, 17.5]
  ], 14, 1.15, 0.82);
  b.on('chest', () => {
    b.add(place(torso), FLESH);
    for (let i = 0; i < 6; i++) {
      b.add(place(new THREE.SphereGeometry(1.55 - i * 0.08, 6, 5), 0, -4.5 + i * 3.6, 6.2 - Math.abs(i - 2.5) * 0.3), SPINE);
    }
    b.add(place(new THREE.CylinderGeometry(1.9, 1.9, 1.2, 10), 0, 7.5, -7.6, Math.PI * 0.5), METAL);
    b.add(place(new THREE.CylinderGeometry(1.0, 1.0, 1.4, 8), 0, 7.5, -8.3, Math.PI * 0.5), JOINT);
    for (const x of [-4.2, 4.2]) b.add(place(new THREE.BoxGeometry(0.28, 6.5, 0.4), x, 3.5, -6.4), CIRCUIT);
    b.add(place(new THREE.BoxGeometry(8.7, 0.28, 0.4), 0, 10.5, -6.3), CIRCUIT);
  });

  // Loose copper cable dangling from the chest port
  const cablePts = [
    [0, 7.5, -8.4], [1.6, 5.0, -10.2], [3.4, 2.2, -11.4],
    [2.6, -1.2, -11.6], [4.2, -4.5, -10.3], [3.8, -6.6, -9.6],
  ].map(([x, y, z]) => pt(x, y, z));
  b.chain('cable', cablePts, 4, 'torso');
  b.along('cable', null, () => {
    b.add(taper(cablePts, 0.8 * SCALE, 0.35 * SCALE, 24, 6), CABLE);
  });

  mechanicalArm(b, 1);
  fleshArm(b, -1);

  for (const s of SIDES) {
    const side = s > 0 ? 'R' : 'L';
    b.bone('hip' + side, pt(s * 5.2, -10.0, 0), 'torso');
    b.bone('knee' + side, pt(s * 7.1, -23.6, -1.6), 'hip' + side);

    // Weightless bent legs, the feet kept above the bottom aerator
    b.on('hip' + side, () => {
      b.add(place(new THREE.SphereGeometry(3.7, 8, 6), s * 5.2, -10.0, 0), FLESH);
      b.add(place(makeCapsuleGeo(2.5, 3.5, 12.5, 9, 3), s * 6.4, -18.2, -3.6, -0.45, 0, s * 0.12), FLESH);
    });
    b.on('knee' + side, () => {
      b.add(place(makeCapsuleGeo(1.7, 2.4, 12.0, 9, 3), s * 7.0, -29.0, -4.2, 0.35, 0, s * -0.06), FLESH);
      b.add(place(makeCapsuleGeo(1.4, 1.7, 4.0, 7, 3), s * 6.8, -34.5, -4.2, 1.15), FLESH);
    });

    // Two small lit points deep in dark sockets
    b.bone('eye' + side, pt(s * 2.55, 23.5, -8.15), 'head');
    b.on('head', () => b.add(place(new THREE.SphereGeometry(1.75, 10, 7), s * 2.5, 24.2, -7.35, 0, 0, s * -0.25, 1.05, 0.62, 0.62), SOCKET));
    b.on('eye' + side, () => {
      b.add(place(new THREE.SphereGeometry(0.62, 10, 7), s * 2.55, 23.5, -8.15), EYE);
    });
  }
}

export function animate(pose: Pose, t: number, hot: number): void {
  // Breathing: slow deep underwater heave when calm, faster pant layered in when agitated
  const breath = osc(t, 1) * mix(1, 0.7, hot) + osc(t, 3, 0.15) * 0.75 * hot;
  const bx = breath * mix(0.038, 0.055, hot);
  const by = breath * mix(0.014, 0.022, hot);
  const bz = breath * mix(0.058, 0.082, hot);
  pose.size('chest', 1 + bx, 1 + by, 1 + bz);

  // Subtle torso float, curl when calm -> upright press toward the glass (+z) when agitated
  pose.move(
    'torso',
    osc(t, 1, 0.32) * mix(0.45, 0.65, hot) + osc(t, 3, 0.1) * 0.3 * hot,
    osc(t, 1, 0.22) * mix(0.65, 0.55, hot) + osc(t, 3, 0.4) * 0.35 * hot + 0.3 * hot,
    mix(0, 2.4, hot) + osc(t, 2, 0.1) * 0.45 * hot,
  );
  pose.turn(
    'torso',
    mix(0.09 + osc(t, 1, 0.1) * 0.04, -0.05 + osc(t, 3, 0.2) * 0.05, hot),
    mix(osc(t, 1, 0.42) * 0.09, osc(t, 2, 0.3) * 0.08, hot),
    mix(osc(t, 1, 0.18) * 0.05, osc(t, 3, 0.05) * 0.06, hot),
  );

  // Keep copper cable base locked to the breathing chest port, with a travelling underwater wave
  pose.move('cable0', 0, by * 1.35, bz * 6.84);
  pose.wave('cable', (i, k) => {
    const amp = mix(0.06 + k * 0.11, 0.10 + k * 0.18, hot);
    return [
      osc(t, 1, 0.15 - k * 0.22) * amp * 0.65 + osc(t, 3, -k * 0.25) * 0.09 * k * hot,
      0,
      osc(t, 1, -k * 0.24) * amp + osc(t, 4, 0.1 - k * 0.3) * 0.11 * k * hot,
    ];
  });

  // Head & neck: hunched slow tilt when calm; lifts up to lock eyes on the viewer when agitated
  pose.turn(
    'neck',
    mix(0.09 + osc(t, 1, 0.05) * 0.03, -0.14 + osc(t, 3, 0.1) * 0.03, hot),
    mix(osc(t, 1, 0.38) * 0.06, osc(t, 2, 0.2) * 0.04, hot),
    mix(osc(t, 1, 0.12) * 0.06, osc(t, 3, 0.35) * 0.04, hot),
  );
  pose.turn(
    'head',
    mix(0.11 + osc(t, 1, 0.08) * 0.05, -0.22 + osc(t, 2, 0.25) * 0.04, hot),
    mix(osc(t, 1, 0.35) * 0.16, osc(t, 3, 0.18) * 0.07 + osc(t, 5) * 0.03 * hot, hot),
    mix(osc(t, 1, 0.14) * 0.15, osc(t, 2, 0.45) * 0.06, hot),
  );

  // Blinking: slow blinks when calm, sharper blinks when agitated
  const blink = Math.max(
    bump(t, 1.8, mix(0.32, 0.22, hot)),
    bump(t, 4.7, mix(0.28, 0.20, hot)),
  );
  const eyeY = 1 - blink * 0.88;
  pose.size('eyeR', 1, eyeY, 1);
  pose.size('eyeL', 1, eyeY, 1);

  // Mechanical right arm: hugs chest when calm -> raises high and lays open palm on the glass when agitated
  const press = osc(t, 2, 0.1) * 0.06 + osc(t, 4, 0.3) * 0.04;
  pose.turn(
    'shR',
    mix(-0.35 + breath * 0.05, -1.12 + press, hot),
    mix(0.25 + osc(t, 1, 0.25) * 0.04, 0.16 + osc(t, 2, 0.4) * 0.05, hot),
    mix(0.42 + breath * 0.04, 0.18 + osc(t, 3, 0.15) * 0.04, hot),
  );
  pose.turn(
    'elR',
    mix(-0.92 + osc(t, 1, 0.15) * 0.07, -0.52 - press * 0.6, hot),
    mix(0.34, 0.14, hot),
    mix(0.62 + osc(t, 1, 0.2) * 0.04, 0.08 + osc(t, 2, 0.2) * 0.04, hot),
  );
  pose.turn(
    'handR',
    mix(0.18 + osc(t, 2, 0.1) * 0.08, -1.26 - press * 0.5, hot),
    mix(0.12, -0.08 + osc(t, 3) * 0.05, hot),
    mix(-0.15 + osc(t, 1, 0.3) * 0.06, osc(t, 2, 0.5) * 0.06, hot),
  );

  // Three articulated fingers: slow asynchronous curl when calm, splayed and flexing against the glass when agitated
  for (let i = 0; i < 3; i++) {
    const k = i - 1;
    const phase = i * 0.28;
    const curl = mix(
      0.22 + osc(t, 2, phase) * 0.28 + osc(t, 1, phase + 0.1) * 0.12,
      -0.08 + osc(t, 3, phase) * 0.16 + osc(t, 5, phase) * 0.08,
      hot,
    );
    const spread = mix(osc(t, 1, phase) * 0.04, k * 0.22 + osc(t, 3, phase) * 0.05, hot);
    pose.turn('fingerR' + i, curl, 0, spread);
  }

  // Flesh left arm: cradles lower ribs when calm -> uncurls to brace and thrash when agitated
  pose.turn(
    'shL',
    mix(-0.24 + breath * 0.04, -0.62 + osc(t, 3, 0.42) * 0.22, hot),
    mix(-0.22 + osc(t, 1, 0.65) * 0.04, -0.18 + osc(t, 2, 0.15) * 0.12, hot),
    mix(-0.38 - breath * 0.04, -0.08 + osc(t, 3, 0.18) * 0.14, hot),
  );
  pose.turn(
    'elL',
    mix(-0.72 + osc(t, 1, 0.55) * 0.06, -0.58 + osc(t, 3, 0.26) * 0.24, hot),
    mix(-0.30, -0.12, hot),
    mix(-0.56 + osc(t, 1, 0.48) * 0.04, -0.14 + osc(t, 3, 0.35) * 0.10, hot),
  );
  pose.turn(
    'handL',
    mix(0.15 + osc(t, 2, 0.4) * 0.08, -0.25 + osc(t, 3, 0.1) * 0.22, hot),
    0,
    mix(0.12, -0.12 + osc(t, 4, 0.2) * 0.10, hot),
  );

  // Legs: weightless slow underwater drift when calm -> vigorous alternating kicks when agitated
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 'R' : 'L';
    const ph = i * 0.5;
    const kick = osc(t, 3, ph) * 0.36 + osc(t, 6, ph + 0.1) * 0.08;
    const kneeLag = osc(t, 3, ph - 0.17) * 0.42 + osc(t, 6, ph - 0.1) * 0.09;
    pose.turn(
      'hip' + side,
      mix(-0.08 + osc(t, 1, ph) * 0.14, -0.18 + kick, hot),
      0,
      mix((i === 0 ? 1 : -1) * 0.04, (i === 0 ? 1 : -1) * (0.06 + osc(t, 3, ph + 0.25) * 0.07), hot),
    );
    pose.turn(
      'knee' + side,
      mix(0.12 + osc(t, 1, ph - 0.18) * 0.16, 0.26 + kneeLag, hot),
      0,
      0,
    );
  }
}
