import { THREE, taper, vec, osc, mix, bump, LOOP, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Garbage Collector';

const SHELL = 0x261d19;
const RUST = 0x573324;
const STEEL = 0x4f5a69;
const HAZARD = 0xf2b729;
const EYE = 0xff6624;
const SCRAP = 0x47e88d;

const TAU = Math.PI * 2;
const GEAR_TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, 0.38, 0.25));
// The gear's spin axis in the creature's own axes.
const GEAR_AXIS = new THREE.Vector3(0, 0, 1).applyQuaternion(GEAR_TILT);

function orientY(geo: THREE.BufferGeometry, dir: THREE.Vector3) {
  const n = dir.clone().normalize();
  if (n.lengthSq() < 1e-8) return geo;
  const q =
    n.y < -0.9999
      ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)
      : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  geo.applyQuaternion(q);
  return geo;
}

function addRod(b: Builder, p0: Point, p1: Point, r0: number, r1: number, color: THREE.ColorRepresentation, segs = 6) {
  const a = vec(p0);
  const c = vec(p1);
  const diff = c.clone().sub(a);
  const len = diff.length();
  if (len < 0.01) return;
  const mid = a.clone().addScaledVector(diff, 0.5);
  const g = new THREE.CylinderGeometry(r1, r0, len, segs);
  orientY(g, diff);
  b.add(g, color, { x: mid.x, y: mid.y, z: mid.z });
}

// A camera stalk is a chain of joints from the carapace. The camera head sits on its last joint,
// and the lens is its own joint so it can squeeze shut without moving the housing.
function addStalkEye(b: Builder, S: string, basePts: readonly Point[], headPos: Point, radius: number, ry: number) {
  b.chain('stalk' + S, basePts, 4, 'body');
  b.along('stalk' + S, null, () => b.add(taper(basePts, 1.45, 1.05, 10, 6), RUST));
  const [hx, hy, hz] = headPos;
  b.bone('head' + S, headPos, 'stalk' + S + '3');
  b.bone('lens' + S, headPos, 'head' + S);
  b.on('head' + S, () => {
    // Binocular camera housing
    const housing = new THREE.CylinderGeometry(radius * 1.15, radius * 1.25, 3.2, 12);
    housing.rotateX(Math.PI / 2);
    b.add(housing, STEEL, { x: hx, y: hy, z: hz, ry });
    // Hazard yellow focus ring
    b.add(new THREE.TorusGeometry(radius * 1.12, 0.36, 5, 14), HAZARD, { x: hx, y: hy, z: hz + 1.45, ry });
    // Small green status LED atop housing
    b.add(new THREE.SphereGeometry(0.45, 6, 5), SCRAP, { x: hx, y: hy + radius * 1.25, z: hz + 0.6 });
  });
  b.on('lens' + S, () => {
    // Glowing fiery-orange camera lens
    b.add(new THREE.SphereGeometry(radius * 0.96, 12, 8), EYE, { x: hx, y: hy, z: hz + 1.35, sz: 0.7 });
    // Dark aperture pupil
    b.add(new THREE.SphereGeometry(radius * 0.38, 8, 6), SHELL, { x: hx, y: hy, z: hz + 1.35 + radius * 0.58, sz: 0.45 });
  });
}

function addClaw(b: Builder, side: number, heavy: boolean) {
  const S = side < 0 ? 'L' : 'R';
  // Jointed arm from carapace shoulder reaching forward (+z)
  const sh = [side * 15.2, -3.2, 4.2];
  const elbow = [side * 23.8, heavy ? -4.2 : -1.4, 10.8];
  const wrist = [side * 21.8, heavy ? -3.8 : 1.6, 18.6];
  const shElbow = [(sh[0] + elbow[0]) * 0.5, sh[1] - 0.8, (sh[2] + elbow[2]) * 0.5];
  const elWrist = [(elbow[0] + wrist[0]) * 0.5, (elbow[1] + wrist[1]) * 0.5, (elbow[2] + wrist[2]) * 0.5];

  const palmX = wrist[0] - side * 1.2;
  const palmY = wrist[1];
  const palmZ = wrist[2] + 3.0;
  const palmScale = heavy ? 1.18 : 0.96;

  b.bone('sh' + S, sh, 'body');
  b.bone('el' + S, elbow, 'sh' + S);
  b.bone('wr' + S, wrist, 'el' + S);
  b.bone('ju' + S, [palmX, palmY, palmZ], 'wr' + S);
  b.bone('jl' + S, [palmX, palmY, palmZ], 'wr' + S);

  b.on('sh' + S, () => {
    b.add(taper([sh, shElbow, elbow], 2.5, 2.0, 8, 6), RUST);
  });
  b.on('el' + S, () => {
    b.add(new THREE.SphereGeometry(2.35, 8, 6), STEEL, { x: elbow[0], y: elbow[1], z: elbow[2] });
    b.add(new THREE.CylinderGeometry(0.85, 0.85, 4.8, 6), HAZARD, { x: elbow[0], y: elbow[1], z: elbow[2] });
    b.add(taper([elbow, elWrist, wrist], 2.05, 2.5, 8, 6), SHELL);
  });
  b.on('wr' + S, () => {
    // Armored steel cuff at wrist
    const cuff = new THREE.CylinderGeometry(2.75, 2.5, 2.2, 10);
    cuff.rotateX(Math.PI / 2);
    b.add(cuff, STEEL, { x: wrist[0], y: wrist[1], z: wrist[2], ry: -side * 0.35 });

    // Heavy palm housing
    b.add(new THREE.SphereGeometry(3.2 * palmScale, 10, 8), SHELL, {
      x: palmX, y: palmY, z: palmZ, sx: 0.92, sy: 1.05, sz: 1.22,
    });
    b.add(new THREE.BoxGeometry(3.8 * palmScale, 1.1, 3.2 * palmScale), HAZARD, {
      x: palmX, y: palmY + 2.5 * palmScale, z: palmZ, ry: -side * 0.3,
    });

    // Inner grip teeth along pincer jaw
    for (let i = 0; i < 3; i++) {
      const tz = palmZ + 3.4 + i * 1.35;
      const tx = palmX - side * (0.9 + i * 0.95);
      b.add(new THREE.OctahedronGeometry(0.55, 0), heavy ? HAZARD : SCRAP, { x: tx, y: palmY + 0.7, z: tz });
    }
  });
  // Upper & lower curved pincer blades (slightly open, facing inward/forward)
  b.on('ju' + S, () => {
    const upperPts = [
      [palmX, palmY + 1.6 * palmScale, palmZ + 2.2],
      [palmX - side * 1.6, palmY + 2.6 * palmScale, palmZ + 5.8],
      [palmX - side * 4.4, palmY + 0.8 * palmScale, palmZ + 7.6],
    ];
    b.add(taper(upperPts, 1.85 * palmScale, 0.35, 10, 6), STEEL);
  });
  b.on('jl' + S, () => {
    const lowerPts = [
      [palmX, palmY - 1.6 * palmScale, palmZ + 2.0],
      [palmX - side * 1.4, palmY - 2.6 * palmScale, palmZ + 5.4],
      [palmX - side * 3.8, palmY - 1.0 * palmScale, palmZ + 7.0],
    ];
    b.add(taper(lowerPts, 1.55 * palmScale, 0.32, 10, 6), STEEL);
  });
}

// Four legs: front (F) and back (B) pairs on each side (L, R), each three joints.
const LEG_SPECS = [
  { name: 'F', pts: [[13.4, -7.8, 2.6], [22.4, -10.8, 5.4], [26.2, -19.2, 6.2], [23.2, -25.8, 7.6]] },
  { name: 'B', pts: [[11.8, -8.8, -5.6], [20.8, -11.4, -8.4], [23.8, -20.2, -9.2], [20.2, -26.8, -7.4]] },
];

export function build(b: Builder): void {
  const mY = -3.6;
  const mZ = 13.6;
  const gearX = -5.2;
  const gearY = 13.8;
  const gearZ = -1.8;

  // The chassis is one joint: breath and rock move the shell, grinder, legs and claw roots together.
  b.bone('body', [0, 0, 0]);
  b.on('body', () => {
    // --- Round armored crab carapace (flattened sculpted lathe dome) ---
    const shellProfile = [
      [0.1, -11.2], [7.8, -10.4], [12.8, -7.8], [15.2, -3.6], [15.6, 0.2],
      [14.2, 4.4], [10.8, 7.6], [5.8, 9.2], [0.1, 9.6],
    ];
    b.add(
      new THREE.LatheGeometry(shellProfile.map(([r, y]) => new THREE.Vector2(r, y)), 20),
      SHELL,
      { y: -1.8, sx: 1.12, sz: 0.94 },
    );

    // Equatorial riveted steel bumper belt
    const belt = new THREE.TorusGeometry(15.4, 1.25, 6, 20);
    belt.rotateX(Math.PI / 2);
    b.add(belt, STEEL, { y: -2.2, sx: 1.12, sz: 0.94 });

    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const rx = Math.sin(a) * 18.0;
      const rz = Math.cos(a) * 15.1;
      // Skip rivets directly over the front mouth opening
      if (rz > 11.5 && Math.abs(rx) < 9.5) continue;
      b.add(new THREE.SphereGeometry(0.62, 6, 4), HAZARD, { x: rx, y: -2.2, z: rz });
    }

    // Organic-armored rust side cheek shells & rear exhaust vents
    for (const s of [-1, 1]) {
      b.add(new THREE.SphereGeometry(5.6, 10, 8), RUST, {
        x: s * 13.8, y: 0.6, z: 6.2, sx: 0.85, sy: 0.72, sz: 1.15, ry: s * 0.45,
      });
      // Rear-flank exhaust vent box
      b.add(new THREE.BoxGeometry(3.4, 3.8, 4.6), STEEL, { x: s * 13.4, y: 2.0, z: -7.8, ry: -s * 0.45 });
      b.add(new THREE.CylinderGeometry(1.1, 1.3, 2.2, 8), SHELL, {
        x: s * 14.6, y: 2.4, z: -9.4, rx: -0.5, rz: -s * 0.4,
      });
    }

    // --- BIG INDUSTRIAL GRINDER MOUTH (+z front) ---
    // Armored steel hopper frame (top lip, bottom lip, left & right cheeks)
    b.add(new THREE.BoxGeometry(17.6, 1.9, 4.8), STEEL, { y: mY + 4.0, z: mZ });
    b.add(new THREE.BoxGeometry(16.8, 2.0, 4.8), STEEL, { y: mY - 4.0, z: mZ });
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(2.4, 9.4, 5.2), STEEL, { x: s * 8.4, y: mY, z: mZ });
      // Hazard yellow caution bumper stripes on jaw cheeks
      for (const dy of [-2.4, 0, 2.4]) {
        b.add(new THREE.BoxGeometry(2.65, 1.15, 1.8), HAZARD, {
          x: s * 8.4, y: mY + dy, z: mZ + 2.0, rz: s * 0.28,
        });
      }
    }
    // Dark throat recess + warm furnace backglow
    b.add(new THREE.BoxGeometry(14.4, 6.2, 1.8), SHELL, { y: mY, z: mZ - 0.6 });
    b.add(new THREE.BoxGeometry(11.6, 2.2, 0.5), EYE, { y: mY, z: mZ + 0.35 });

    // Funny half-chewed circuit-board scrap poking out the right corner of the grinder mouth!
    b.add(new THREE.BoxGeometry(3.8, 0.55, 4.4), SHELL, {
      x: 4.8, y: mY + 0.2, z: mZ + 3.8, rx: 0.25, ry: -0.35, rz: 0.42,
    });
    b.add(new THREE.BoxGeometry(2.8, 0.65, 3.2), SCRAP, {
      x: 5.0, y: mY + 0.25, z: mZ + 4.1, rx: 0.25, ry: -0.35, rz: 0.42,
    });

    // --- CARGO RACK on its back: welded steel retaining rail around upper carapace ---
    const rackRing = new THREE.TorusGeometry(10.6, 0.45, 5, 16);
    rackRing.rotateX(Math.PI / 2);
    b.add(rackRing, STEEL, { y: 8.6, z: -1.0 });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 + 0.3;
      const px = Math.sin(a) * 10.4;
      const pz = -1.0 + Math.cos(a) * 10.4;
      addRod(b, [px, 5.2, pz], [px, 8.8, pz], 0.42, 0.42, STEEL, 5);
    }

    // Scrap 3: Broken green RAM / PCB stick jutting up diagonally at center-front of pile
    b.add(new THREE.BoxGeometry(9.6, 4.4, 0.85), SHELL, { x: 0.8, y: 12.8, z: 3.4, rx: -0.22, ry: 0.18, rz: -0.34 });
    b.add(new THREE.BoxGeometry(8.6, 3.2, 0.95), SCRAP, { x: 0.8, y: 13.0, z: 3.45, rx: -0.22, ry: 0.18, rz: -0.34 });
    for (const cx of [-2.4, 0.2, 2.8]) {
      b.add(new THREE.BoxGeometry(1.5, 1.5, 1.15), SHELL, {
        x: 0.8 + cx * 0.94, y: 13.1 - cx * 0.32, z: 3.5, rx: -0.22, ry: 0.18, rz: -0.34,
      });
    }
    b.add(new THREE.BoxGeometry(8.4, 0.72, 1.05), HAZARD, { x: 0.2, y: 11.2, z: 3.7, rx: -0.22, ry: 0.18, rz: -0.34 });
  });

  // Twin horizontal counter-rotating spiked shredder rollers, each its own joint.
  for (const [name, ryOff, phase] of [['rollA', 1.65, 0], ['rollB', -1.65, 0.55]] as const) {
    const rollerY = mY + ryOff;
    const rollerZ = mZ + 1.55;
    b.bone(name, [0, rollerY, rollerZ], 'body');
    b.on(name, () => {
      b.add(new THREE.CylinderGeometry(1.25, 1.25, 14.4, 10), STEEL, { y: rollerY, z: rollerZ, rz: Math.PI / 2 });
      // Staggered industrial shredder teeth discs along each roller
      for (let i = 0; i < 9; i++) {
        const tx = -6.0 + i * 1.5;
        const rotX = phase + i * 0.72;
        b.add(new THREE.BoxGeometry(0.62, 3.35, 0.88), i % 2 === 0 ? STEEL : RUST, { x: tx, y: rollerY, z: rollerZ, rx: rotX });
        b.add(new THREE.BoxGeometry(0.62, 0.88, 3.35), i % 2 === 0 ? RUST : STEEL, { x: tx, y: rollerY, z: rollerZ, rx: rotX });
      }
    });
  }

  // Scrap 1: Big tilted industrial gear/cog sticking up on the left-back
  b.bone('gear', [gearX, gearY, gearZ], 'body');
  b.on('gear', () => {
    const gearWheel = new THREE.CylinderGeometry(4.8, 4.8, 1.5, 14);
    gearWheel.rotateX(Math.PI / 2);
    gearWheel.applyQuaternion(GEAR_TILT);
    b.add(gearWheel, STEEL, { x: gearX, y: gearY, z: gearZ });

    const gearHub = new THREE.CylinderGeometry(1.9, 1.9, 1.75, 10);
    gearHub.rotateX(Math.PI / 2);
    gearHub.applyQuaternion(GEAR_TILT);
    b.add(gearHub, SHELL, { x: gearX, y: gearY, z: gearZ });

    // Gear teeth around the tilted cog
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const tooth = new THREE.BoxGeometry(1.45, 1.45, 1.45);
      tooth.rotateZ(a);
      tooth.translate(Math.cos(a) * 5.25, Math.sin(a) * 5.25, 0);
      tooth.applyQuaternion(GEAR_TILT);
      b.add(tooth, i % 2 === 0 ? STEEL : HAZARD, { x: gearX, y: gearY, z: gearZ });
    }
  });

  // Scrap 2: Bent satellite/radar dish on right-back, its antenna ending in an eye.
  const dishBase = [6.4, 12.6, -2.4];
  const antTip = [9.8, 23.0, 0.6];
  b.bone('dish', dishBase, 'body');
  b.bone('ant', antTip, 'dish');
  b.on('dish', () => {
    const dishProfile = [[0.1, 0.0], [2.4, 0.35], [4.4, 1.25], [5.6, 2.4]];
    b.add(new THREE.LatheGeometry(dishProfile.map(([r, y]) => new THREE.Vector2(r, y)), 14), RUST, {
      x: dishBase[0], y: dishBase[1], z: dishBase[2], rx: 0.42, rz: -0.52,
    });
    addRod(b, dishBase, [9.8, 22.8, 0.6], 0.38, 0.18, STEEL, 5);
  });
  b.on('ant', () => {
    b.add(new THREE.OctahedronGeometry(0.95, 0), EYE, { x: antTip[0], y: antTip[1], z: antTip[2] });
  });

  // Scrap 4: Dented hazard canister lying across rear of rack
  b.bone('can', [-0.6, 10.6, -6.8], 'body');
  b.on('can', () => {
    const canBody = new THREE.CylinderGeometry(2.3, 2.3, 8.8, 10);
    canBody.rotateZ(Math.PI / 2);
    b.add(canBody, RUST, { x: -0.6, y: 10.6, z: -6.8, ry: 0.22, rz: -0.15 });
    const canBand = new THREE.CylinderGeometry(2.42, 2.42, 1.8, 10);
    canBand.rotateZ(Math.PI / 2);
    b.add(canBand, HAZARD, { x: -0.6, y: 10.6, z: -6.8, ry: 0.22, rz: -0.15 });
  });

  // Scrap 5: Tangled salvaged power cable coil draped over the junk heap
  const cablePts = [[-8.8, 8.6, 2.2], [-6.4, 14.8, 5.4], [1.2, 16.4, 1.8], [7.2, 14.2, -5.2], [2.2, 9.8, -9.2]];
  b.chain('cable', cablePts, 4, 'body');
  b.along('cable', null, () => b.add(taper(cablePts, 0.65, 0.52, 16, 5), HAZARD));

  // --- COMICAL STALKED CAMERA CRAB-EYES ---
  addStalkEye(b, 'L', [[-5.6, 4.6, 10.2], [-7.2, 8.2, 11.4], [-6.4, 11.4, 12.2]], [-6.2, 11.8, 12.6], 2.45, -0.14);
  addStalkEye(b, 'R', [[5.6, 4.6, 10.2], [7.4, 7.6, 11.2], [6.4, 10.0, 12.4]], [6.2, 10.4, 12.8], 2.1, 0.18);

  // --- TWO BIG ASYMMETRICAL FRONT CLAWS ---
  addClaw(b, -1, true);
  addClaw(b, 1, false);

  // --- FOUR ARTICULATED CRAB-MECH LEGS UNDERNEATH ---
  for (const s of [-1, 1]) {
    for (const spec of LEG_SPECS) {
      const p = spec.pts.map(([x, y, z]) => [s * x, y, z]);
      const leg = spec.name + (s < 0 ? 'L' : 'R');
      b.bone('hip' + leg, p[0], 'body');
      b.bone('knee' + leg, p[1], 'hip' + leg);
      b.bone('ankle' + leg, p[2], 'knee' + leg);
      b.on('hip' + leg, () => addRod(b, p[0], p[1], 1.75, 1.35, RUST, 6));
      b.on('knee' + leg, () => {
        b.add(new THREE.SphereGeometry(1.75, 8, 6), STEEL, { x: p[1][0], y: p[1][1], z: p[1][2] });
        addRod(b, p[1], p[2], 1.3, 0.9, SHELL, 6);
      });
      b.on('ankle' + leg, () => {
        b.add(new THREE.SphereGeometry(1.25, 6, 5), HAZARD, { x: p[2][0], y: p[2][1], z: p[2][2] });
        addRod(b, p[2], p[3], 0.9, 0.32, STEEL, 5);
      });
    }
  }
}

// Gait: diagonal pairs (front-left with back-right, front-right with back-left) step together,
// the back pair lagging a little so the step rolls round the body.
const LEGS = [['FL', -1, 0], ['BR', 1, 0.06], ['FR', 1, 0.5], ['BL', -1, 0.56]] as const;
const CLAWS = [['L', -1, 0], ['R', 1, 0.5]] as const;
// The right eye blinks a beat after the left one, so the pair never shuts in step.
const EYES = [['L', -1, 0], ['R', 1, 0.2]] as const;

export function animate(pose: Pose, t: number, hot: number): void {
  // Chassis breathes and rocks; agitated, it rears up toward the glass.
  const breath = osc(t, 1);
  pose.size('body', 1 + 0.01 * breath, 1 + 0.02 * breath, 1 + 0.01 * breath);
  pose.move('body', 0, 0.15 * osc(t, 2, 0.25), 0);
  pose.turn('body', mix(0.025 * osc(t, 1, 0.25), -0.12 - 0.04 * osc(t, 2), hot), 0, mix(0.02, 0.05, hot) * osc(t, 2, 0.1));

  const swing = mix(0.12, 0.22, hot);
  const lift = mix(0.2, 0.36, hot);
  for (const [leg, s, phase] of LEGS) {
    pose.turn('hip' + leg, 0, 0, s * swing * osc(t, 1, phase));
    pose.turn('knee' + leg, 0, 0, -s * lift * (0.5 + 0.5 * osc(t, 1, phase + 0.25)));
    pose.turn('ankle' + leg, 0, 0, s * swing * 0.5 * osc(t, 1, phase + 0.5));
  }

  for (const [S, s, delay] of EYES) {
    // Stalks sway along their length, a travelling wave from base to head.
    const lean = mix(0.05, 0.12, hot);
    pose.wave('stalk' + S, (i) => [lean * osc(t, 2, 0.1 * i), s * lean * osc(t, 1, 0.5 - 0.08 * i), 0]);
    pose.turn('head' + S, 0.12 * osc(t, 2, s * 0.1), s * mix(0.3, 0.15, hot) * osc(t, 1, 0.3 - delay), 0);
    const blink = Math.min(1, bump(t, 3 + delay, 0.3) + bump(t, 5.4 + delay, 0.3));
    const bulge = mix(1, 1.14, hot);
    pose.size('lens' + S, bulge, bulge * (1 - 0.8 * blink), bulge);
  }

  for (const [S, s, phase] of CLAWS) {
    pose.turn('sh' + S, mix(0.06 * osc(t, 1, phase), -0.2 - 0.04 * osc(t, 2, phase), hot), 0, 0);
    pose.turn('el' + S, mix(0.1 * osc(t, 2, phase + 0.1), -0.1 - 0.04 * osc(t, 2, phase), hot), 0, 0);
    pose.turn('wr' + S, 0.12 * osc(t, 1, phase + 0.3), 0, s * 0.12 * osc(t, 2, phase));
    const open = 0.25 + 0.2 * osc(t, 1, phase);
    const snap = 0.55 * (0.5 + 0.5 * osc(t, 3, phase));
    const jaw = s * mix(open, snap, hot);
    pose.turn('ju' + S, 0, 0, jaw);
    pose.turn('jl' + S, 0, 0, -jaw);
  }

  // Two turns a loop is a steady grind; agitated, the rollers chatter on top of it.
  const grind = (TAU * 2 * t) / LOOP + mix(0, 0.35, hot) * osc(t, 6);
  pose.turn('rollA', grind, 0, 0);
  pose.turn('rollB', -grind, 0, 0);

  pose.bone('gear').quaternion.setFromAxisAngle(GEAR_AXIS, (-TAU * t) / LOOP);
  pose.turn('dish', 0, 0.5 * osc(t, 1, 0.25), 0);
  pose.turn('ant', 0, 0, 0.12 * osc(t, 2) + mix(0, 0.25, hot) * osc(t, 3));

  // Back scraps rattle: the canister jolts on bumps, the cable whips in a wave.
  pose.turn('can', 0.25 * bump(t, 1.7, 0.4) - 0.25 * bump(t, 4.1, 0.4) + mix(0, 0.2, hot) * osc(t, 4), 0, 0.08 * osc(t, 2, 0.2));
  pose.wave('cable', (i) => [0.05 * osc(t, 2, -0.15 * i), 0.05 * osc(t, 1, -0.2 * i), mix(0.04, 0.12, hot) * osc(t, 3, -0.25 * i)]);
}
