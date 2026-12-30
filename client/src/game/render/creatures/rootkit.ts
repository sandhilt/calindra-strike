import { THREE, taper, vec, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Rootkit';

const BULB = 0x1a261e;
const FLESH = 0x2f3e2a;
const METAL = 0x45505e;
const CABLE = 0x141821;
const EYE = 0x9eff3b;
const COPPER = 0xd98a3c;

const HINGE_Y = 13.3;
const HINGE_Z = -9.8;
const LID_REST_ANGLE = -0.34;
const STRUT_TOP_Y0 = HINGE_Y + 0.2 * Math.cos(LID_REST_ANGLE) - 12.2 * Math.sin(LID_REST_ANGLE);
const STRUT_TOP_Z0 = HINGE_Z + 0.2 * Math.sin(LID_REST_ANGLE) + 12.2 * Math.cos(LID_REST_ANGLE);
const STRUT_TILT0 = Math.atan2(STRUT_TOP_Z0 - 2.2, STRUT_TOP_Y0 - 11.4);
const STRUT_HALF0 = Math.hypot(STRUT_TOP_Y0 - 11.4, STRUT_TOP_Z0 - 2.2) * 0.5;

// Outward XZ direction, phase and front-facing flag for the 10 root cables (matching build order).
const ROOT_META = [
  { ux: -0.68, uz: 0.73, phase: 0.0, front: true },
  { ux: 0.82, uz: 0.57, phase: 0.48, front: true },
  { ux: -0.99, uz: 0.12, phase: 0.16, front: false },
  { ux: 1.0, uz: 0.07, phase: 0.64, front: false },
  { ux: 0.06, uz: 1.0, phase: 0.31, front: true },
  { ux: -0.99, uz: 0.16, phase: 0.79, front: false },
  { ux: 0.98, uz: 0.21, phase: 0.24, front: false },
  { ux: -0.74, uz: -0.67, phase: 0.57, front: false },
  { ux: 0.76, uz: -0.65, phase: 0.88, front: false },
  { ux: -0.38, uz: 0.92, phase: 0.41, front: true },
];

function orientY(geo: THREE.BufferGeometry, dir: THREE.Vector3): THREE.BufferGeometry {
  const n = dir.clone().normalize();
  if (n.lengthSq() < 1e-8) return geo;
  const q =
    n.y < -0.9999
      ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)
      : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  geo.applyQuaternion(q);
  return geo;
}

function orientZ(geo: THREE.BufferGeometry, dir: THREE.Vector3): THREE.BufferGeometry {
  const n = dir.clone().normalize();
  if (n.lengthSq() < 1e-8) return geo;
  const q =
    n.z < -0.9999
      ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
      : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  geo.applyQuaternion(q);
  return geo;
}

function addRod(
  b: Builder,
  p0: Point,
  p1: Point,
  r0: number,
  r1: number,
  color: THREE.ColorRepresentation,
  segs = 6,
): void {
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

function addRj45Plug(b: Builder, pos: THREE.Vector3, dir: THREE.Vector3): void {
  const n = dir.clone().normalize();
  const base = pos.clone();
  const up = Math.abs(n.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const right = new THREE.Vector3().crossVectors(up, n).normalize();
  const localUp = new THREE.Vector3().crossVectors(n, right).normalize();
  const mat = new THREE.Matrix4().makeBasis(right, n, localUp);
  const q = new THREE.Quaternion().setFromRotationMatrix(mat);

  const place = (geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, lx: number, ly: number, lz: number): void => {
    geo.applyQuaternion(q);
    const wp = base
      .clone()
      .addScaledVector(right, lx)
      .addScaledVector(n, ly)
      .addScaledVector(localUp, lz);
    b.add(geo, color, { x: wp.x, y: wp.y, z: wp.z });
  };

  // Strain-relief boot
  place(new THREE.CylinderGeometry(1.15, 0.85, 1.8, 6), COPPER, 0, -0.4, 0);
  // Rectangular plug body
  place(new THREE.BoxGeometry(2.6, 3.4, 1.9), METAL, 0, 2.0, 0);
  // Latch clip on back face
  place(new THREE.BoxGeometry(0.95, 2.6, 0.55), CABLE, 0, 1.4, -1.15);
  // Glowing link LED
  place(new THREE.BoxGeometry(0.6, 0.55, 0.35), EYE, 0.75, 0.8, 1.0);
  // Gold contact pins
  for (const px of [-0.84, -0.28, 0.28, 0.84]) {
    place(new THREE.BoxGeometry(0.28, 1.2, 0.45), COPPER, px, 3.85, 0.55);
  }
}

function addCoaxPlug(b: Builder, pos: THREE.Vector3, dir: THREE.Vector3): void {
  const n = dir.clone().normalize();
  const base = pos.clone();

  const place = (geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, dist: number): void => {
    orientY(geo, n);
    const wp = base.clone().addScaledVector(n, dist);
    b.add(geo, color, { x: wp.x, y: wp.y, z: wp.z });
  };

  place(new THREE.CylinderGeometry(1.3, 0.95, 2.0, 8), METAL, 0.5);
  place(new THREE.CylinderGeometry(1.55, 1.55, 0.8, 8), COPPER, 1.9);
  place(new THREE.CylinderGeometry(1.1, 1.1, 1.6, 8), METAL, 3.0);
  place(new THREE.CylinderGeometry(0.32, 0.4, 1.9, 6), COPPER, 4.4);
}

function addForkRootlet(b: Builder, pos: THREE.Vector3, dir: THREE.Vector3): void {
  const n = dir.clone().normalize();
  const up = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const right = new THREE.Vector3().crossVectors(up, n).normalize();
  const fwd = new THREE.Vector3().crossVectors(n, right).normalize();

  // Metal crimp collar
  const collar = new THREE.CylinderGeometry(1.05, 0.85, 1.6, 7);
  orientY(collar, n);
  b.add(collar, METAL, { x: pos.x, y: pos.y, z: pos.z });

  const branches = [
    [0.9, 0.4, 3.4],
    [-0.95, 0.3, 3.2],
    [0.15, -0.9, 3.6],
  ];
  for (const [rx, fx, len] of branches) {
    const end = pos
      .clone()
      .addScaledVector(n, len)
      .addScaledVector(right, rx * 1.45)
      .addScaledVector(fwd, fx * 1.45);
    addRod(b, [pos.x, pos.y, pos.z], [end.x, end.y, end.z], 0.32, 0.14, COPPER, 5);
    b.add(new THREE.OctahedronGeometry(0.45, 0), EYE, { x: end.x, y: end.y, z: end.z });
  }
}

export function build(b: Builder): void {
  const hingeY = HINGE_Y;
  const hingeZ = HINGE_Z;
  const lidAngle = LID_REST_ANGLE;
  const cosA = Math.cos(lidAngle);
  const sinA = Math.sin(lidAngle);
  const lidPoint = (lx: number, ly: number, lz: number): Point => [
    lx,
    hingeY + ly * cosA - lz * sinA,
    hingeZ + ly * sinA + lz * cosA,
  ];
  const eyeY = 13.6;
  const eyeZ = 5.4;
  const sproutBase = lidPoint(0, 7.2, 9.8);
  const sproutMid = lidPoint(1.2, 12.2, 9.2);
  const sproutTip = lidPoint(3.4, 15.6, 10.6);

  b.bone('body', [0, 0, 0]);
  b.bone('eyeRig', [0, eyeY, eyeZ], 'body');
  b.bone('eyeBlink', [0, eyeY, eyeZ], 'eyeRig');
  b.bone('pupil', [0, eyeY - 0.05, eyeZ + 3.15], 'eyeBlink');
  b.bone('eyeLid', [0, eyeY + 2.55, eyeZ + 0.5], 'eyeRig');
  b.bone('eyeAperture', [0, eyeY, eyeZ + 2.2], 'eyeRig');
  b.bone('lid', [0, hingeY, hingeZ], 'body');
  b.bone('strutBase', [0, 11.4, 2.2], 'body');
  b.bone('strutRod', [0, STRUT_TOP_Y0, STRUT_TOP_Z0], 'lid');
  b.bone('sprout', sproutBase, 'lid');
  b.bone('leafL', lidPoint(-0.8, 9.2, 9.6), 'sprout');
  b.bone('leafR', lidPoint(0.8, 9.2, 9.6), 'sprout');

  // --- Sculpted alien onion-bulb body with hollowed top recess ---
  b.on('body', () => {
    const bulbProfile = [
      [0.1, -11.4],
      [4.4, -10.6],
      [8.2, -7.6],
      [11.4, -2.4],
      [12.7, 2.8],
      [12.1, 7.6],
      [10.4, 11.2],
      [9.4, 12.1],
      [8.1, 11.5],
      [7.4, 8.6],
      [0.1, 8.2],
    ];
    const bulbGeo = new THREE.LatheGeometry(
      bulbProfile.map(([r, y]) => new THREE.Vector2(r, y)),
      20,
    );
    b.add(bulbGeo, BULB, { y: 0 });

    // Organic ribbed botanical lobes hugging the bulb flanks
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI * 2) / 8 + 0.39;
      const s = Math.sin(ang);
      const c = Math.cos(ang);
      const topY = c > 0.55 ? 8.8 : 10.6;
      const ribPts = [
        [s * 5.2, -9.8, c * 5.2],
        [s * 10.8, -3.5, c * 10.8],
        [s * 12.6, 3.0, c * 12.6],
        [s * 10.4, topY, c * 10.4],
      ];
      b.add(taper(ribPts, 1.35, 1.05, 10, 5), FLESH);
    }

    // Dark inner shadow chamber so the peeking eye pops out
    b.add(new THREE.CylinderGeometry(8.1, 7.0, 5.2, 14), CABLE, { y: 11.0, z: -0.4 });

    // Heavy bolted metallic hatch collar rim around the top opening
    const rimGeo = new THREE.TorusGeometry(9.8, 1.25, 6, 18);
    rimGeo.rotateX(Math.PI / 2);
    b.add(rimGeo, METAL, { y: 11.9, rx: 0.14 });

    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI * 2) / 10;
      const bx = Math.sin(ang) * 10.5;
      const bz = Math.cos(ang) * 10.5;
      const by = 12.5 - bz * 0.14;
      b.add(new THREE.CylinderGeometry(0.52, 0.52, 0.75, 6), COPPER, {
        x: bx,
        y: by,
        z: bz,
        rx: 0.14,
      });
    }
  });

  // --- Hidden sly alien-camera eye peeking from under the lid (+z) ---
  b.on('eyeBlink', () => {
    // Main glowing eyeball
    b.add(new THREE.SphereGeometry(4.15, 14, 10), EYE, {
      y: eyeY,
      z: eyeZ,
      sx: 1.08,
      sy: 0.9,
      sz: 0.86,
    });
    // Iris specular glint
    b.add(new THREE.OctahedronGeometry(0.56, 0), COPPER, {
      x: -1.45,
      y: eyeY + 1.05,
      z: eyeZ + 3.25,
    });
  });
  b.on('pupil', () => {
    // Sharp vertical slit pupil
    b.add(new THREE.SphereGeometry(1.7, 10, 8), CABLE, {
      y: eyeY - 0.05,
      z: eyeZ + 3.15,
      sx: 0.36,
      sy: 1.52,
      sz: 0.36,
    });
  });
  b.on('eyeAperture', () => {
    // Machined copper camera-aperture ring framing the eye
    b.add(new THREE.TorusGeometry(4.45, 0.62, 6, 16), COPPER, {
      y: eyeY,
      z: eyeZ + 2.2,
      rx: -0.08,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 + 0.52;
      b.add(new THREE.BoxGeometry(0.85, 0.85, 0.95), METAL, {
        x: Math.cos(a) * 4.55,
        y: eyeY + Math.sin(a) * 4.2,
        z: eyeZ + 2.4,
        rz: a,
      });
    }
  });
  b.on('eyeLid', () => {
    // Subtle dark upper eyelid fold
    b.add(new THREE.SphereGeometry(4.45, 10, 6), BULB, {
      y: eyeY + 2.55,
      z: eyeZ + 0.5,
      sx: 1.15,
      sy: 0.52,
      sz: 0.98,
      rx: 0.25,
    });
  });

  // --- Propped-open hinged armored botanical lid ---
  b.on('lid', () => {
    // Lid dome (sculpted botanical cap + steel plate rim)
    const lidCapProfile = [
      [10.2, 0.0],
      [10.4, 1.0],
      [9.4, 2.5],
      [7.4, 4.4],
      [4.4, 6.2],
      [1.6, 7.2],
      [0.1, 7.5],
    ];
    const lidCenter = lidPoint(0, 0.6, 9.8);
    b.add(
      new THREE.LatheGeometry(
        lidCapProfile.map(([r, y]) => new THREE.Vector2(r, y)),
        18,
      ),
      FLESH,
      { x: lidCenter[0], y: lidCenter[1], z: lidCenter[2], rx: lidAngle },
    );

    // Steel brim & bolted visor lip on the lid
    const lidRimGeo = new THREE.TorusGeometry(10.35, 1.1, 6, 18);
    lidRimGeo.rotateX(Math.PI / 2);
    b.add(lidRimGeo, METAL, {
      x: lidCenter[0],
      y: lidCenter[1],
      z: lidCenter[2],
      rx: lidAngle,
    });

    // Armored brow shield plate bolted to the front of the lid
    const browPos = lidPoint(0, 2.4, 18.6);
    b.add(new THREE.BoxGeometry(10.2, 2.1, 1.4), METAL, {
      x: browPos[0],
      y: browPos[1],
      z: browPos[2],
      rx: lidAngle + 0.3,
    });
    for (const bx of [-3.8, 0, 3.8]) {
      const bp = lidPoint(bx, 2.5, 19.35);
      b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.6, 6), COPPER, {
        x: bp[0],
        y: bp[1],
        z: bp[2],
        rx: Math.PI / 2 + lidAngle + 0.3,
      });
    }
  });

  // Rear heavy hinge knuckle
  b.on('body', () => {
    b.add(new THREE.CylinderGeometry(1.35, 1.35, 6.4, 8), METAL, {
      y: hingeY,
      z: hingeZ - 0.8,
      rz: Math.PI / 2,
    });
    b.add(new THREE.CylinderGeometry(0.65, 0.65, 7.6, 6), COPPER, {
      y: hingeY,
      z: hingeZ - 0.8,
      rz: Math.PI / 2,
    });
  });

  // Twin side hydraulic strut pistons propping the lid ajar
  for (const s of [-1, 1]) {
    const pBase = [s * 8.2, 11.4, 2.2];
    const pTop = lidPoint(s * 8.2, 0.2, 12.2);
    const pMid = [
      (pBase[0] + pTop[0]) * 0.5,
      (pBase[1] + pTop[1]) * 0.5,
      (pBase[2] + pTop[2]) * 0.5,
    ];
    b.on('strutBase', () => addRod(b, pBase, pMid, 0.85, 0.85, METAL, 6));
    b.on('strutRod', () => addRod(b, pMid, pTop, 0.45, 0.45, COPPER, 6));
  }

  // Alien sprout stalk + glowing radar bud growing from the top of the lid
  b.on('sprout', () => {
    b.add(taper([sproutBase, sproutMid, sproutTip], 1.35, 0.45, 10, 6), FLESH);
    b.add(new THREE.OctahedronGeometry(1.1, 1), EYE, {
      x: sproutTip[0],
      y: sproutTip[1],
      z: sproutTip[2],
    });
  });

  // Two curled alien sprout leaves flanking the stalk
  for (const s of [-1, 1]) {
    b.on(s < 0 ? 'leafL' : 'leafR', () => {
      const lf0 = lidPoint(s * 0.8, 9.2, 9.6);
      const lf1 = lidPoint(s * 6.4, 12.2, 10.4);
      const lf2 = lidPoint(s * 10.6, 10.6, 12.2);
      b.add(taper([lf0, lf1, lf2], 1.4, 0.25, 10, 5), FLESH);
      const wireTip = lidPoint(s * 9.8, 12.8, 9.2);
      addRod(b, lf0, wireTip, 0.22, 0.12, COPPER, 5);
      b.add(new THREE.SphereGeometry(0.55, 6, 5), EYE, {
        x: wireTip[0],
        y: wireTip[1],
        z: wireTip[2],
      });
    });
  }

  // --- Front armored chest panel, side port modules & lower root collar ---
  b.on('body', () => {
    b.add(new THREE.BoxGeometry(8.6, 7.6, 2.0), METAL, { y: 1.8, z: 11.7, rx: 0.08 });
    b.add(new THREE.BoxGeometry(6.8, 5.8, 0.6), CABLE, { y: 1.8, z: 12.6, rx: 0.08 });
    // Glowing root slash "/" + node dots
    addRod(b, [-1.5, -0.3, 13.05], [1.5, 3.9, 12.75], 0.35, 0.35, EYE, 5);
    addRod(b, [-2.5, 3.5, 12.8], [-0.4, 3.5, 12.8], 0.24, 0.24, COPPER, 5);
    addRod(b, [0.4, 0.1, 13.05], [2.5, 0.1, 13.05], 0.24, 0.24, COPPER, 5);
    for (const [bx, by] of [
      [-3.6, 4.9],
      [3.6, 4.9],
      [-3.6, -1.3],
      [3.6, -1.3],
    ]) {
      b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.5, 6), COPPER, {
        x: bx,
        y: by,
        z: 12.75,
        rx: Math.PI / 2,
      });
    }

    // Side armored port modules with Ethernet slots & status LEDs
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(2.4, 6.2, 5.4), METAL, {
        x: s * 12.2,
        y: 2.2,
        z: 1.4,
        ry: s * 0.22,
      });
      b.add(new THREE.BoxGeometry(0.6, 2.2, 2.4), CABLE, {
        x: s * 13.3,
        y: 2.8,
        z: 1.6,
        ry: s * 0.22,
      });
      b.add(new THREE.BoxGeometry(0.5, 0.65, 0.65), EYE, {
        x: s * 13.35,
        y: 0.4,
        z: 2.3,
        ry: s * 0.22,
      });
      b.add(new THREE.BoxGeometry(0.5, 0.65, 0.65), COPPER, {
        x: s * 13.35,
        y: 0.4,
        z: 0.9,
        ry: s * 0.22,
      });
    }

    // --- Lower root collar cuff ---
    b.add(new THREE.CylinderGeometry(6.8, 5.2, 3.2, 12), METAL, { y: -11.2 });
  });

  // --- Ten sprawling cable roots with hardware plugs ---
  const roots = [
    // Front-left RJ45
    {
      type: 'rj45',
      pts: [
        [-4.2, -10.8, 4.4],
        [-9.2, -15.6, 9.6],
        [-14.6, -21.8, 12.8],
        [-13.4, -28.0, 14.2],
      ],
      r0: 1.55,
      r1: 0.9,
    },
    // Front-right RJ45
    {
      type: 'rj45',
      pts: [
        [4.2, -10.8, 4.4],
        [8.8, -16.2, 10.2],
        [15.2, -21.2, 11.4],
        [16.0, -27.6, 12.6],
      ],
      r0: 1.55,
      r1: 0.9,
    },
    // Far-left Coax
    {
      type: 'coax',
      pts: [
        [-6.0, -10.2, 0.8],
        [-14.8, -13.6, 3.2],
        [-22.2, -19.8, 4.8],
        [-24.4, -26.8, 3.0],
      ],
      r0: 1.5,
      r1: 0.88,
    },
    // Far-right Coax
    {
      type: 'coax',
      pts: [
        [6.0, -10.2, 0.8],
        [14.4, -14.0, 2.4],
        [22.6, -18.8, 4.2],
        [24.0, -26.2, 2.0],
      ],
      r0: 1.5,
      r1: 0.88,
    },
    // Center-front Forked Rootlet
    {
      type: 'fork',
      pts: [
        [0.0, -11.4, 5.2],
        [-1.8, -17.4, 11.2],
        [1.4, -23.6, 13.6],
        [0.6, -29.0, 15.2],
      ],
      r0: 1.35,
      r1: 0.78,
    },
    // Mid-left Forked Rootlet
    {
      type: 'fork',
      pts: [
        [-4.8, -11.0, -2.4],
        [-12.4, -17.4, -4.8],
        [-18.2, -24.4, -3.2],
        [-17.0, -30.2, -0.4],
      ],
      r0: 1.4,
      r1: 0.78,
    },
    // Mid-right RJ45
    {
      type: 'rj45',
      pts: [
        [4.8, -11.0, -2.4],
        [11.8, -17.6, -5.2],
        [18.0, -23.8, -2.6],
        [16.8, -29.4, 0.2],
      ],
      r0: 1.45,
      r1: 0.88,
    },
    // Back-left Coax
    {
      type: 'coax',
      pts: [
        [-3.2, -11.2, -5.2],
        [-7.8, -17.6, -11.2],
        [-11.2, -23.6, -12.6],
        [-9.4, -28.4, -10.8],
      ],
      r0: 1.35,
      r1: 0.84,
    },
    // Back-right Forked Rootlet
    {
      type: 'fork',
      pts: [
        [3.2, -11.2, -5.2],
        [8.4, -17.4, -10.8],
        [10.8, -23.8, -12.0],
        [8.6, -28.6, -9.8],
      ],
      r0: 1.35,
      r1: 0.76,
    },
    // Deep-center RJ45 anchor cable
    {
      type: 'rj45',
      pts: [
        [0.0, -11.8, -1.0],
        [2.2, -17.8, -2.6],
        [-2.0, -23.4, -1.2],
        [-1.0, -28.2, 1.4],
      ],
      r0: 1.45,
      r1: 0.88,
    },
  ];

  for (let i = 0; i < roots.length; i++) {
    const root = roots[i];
    const cid = 'r' + i + '_';
    b.chain(cid, root.pts, 4, 'body');
    const curve = new THREE.CatmullRomCurve3(root.pts.map((p) => vec(p)));

    // Organic sheath sleeve at the root base
    const basePts = [0, 0.12, 0.24].map((u) => {
      const p = curve.getPointAt(u);
      return [p.x, p.y, p.z];
    });
    b.on(cid + '0', () => b.add(taper(basePts, root.r0 * 1.28, root.r0 * 1.04, 6, 6), FLESH));

    // Main insulated cable body
    b.along(cid, null, () => b.add(taper(root.pts, root.r0, root.r1, 16, 6), CABLE));

    // Metal cable-tie ferrule rings along each root
    for (const u of [0.26, 0.62]) {
      const p = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();
      const rad = root.r0 + (root.r1 - root.r0) * u;
      const band = new THREE.TorusGeometry(rad * 1.08, 0.28, 4, 8);
      orientZ(band, tan);
      b.along(cid, u, () => b.add(band, u < 0.4 ? METAL : COPPER, { x: p.x, y: p.y, z: p.z }));
    }

    const tipPos = curve.getPointAt(1);
    const tipDir = curve.getTangentAt(1).normalize();
    b.along(cid, 1, () => {
      if (root.type === 'rj45') {
        addRj45Plug(b, tipPos, tipDir);
      } else if (root.type === 'coax') {
        addCoaxPlug(b, tipPos, tipDir);
      } else {
        addForkRootlet(b, tipPos, tipDir);
      }
    });
  }
}

export function animate(pose: Pose, t: number, hot: number): void {
  const lunge = hot * (bump(t, 1.5, 1.05) + bump(t, 4.3, 1.05));

  // Bulb breathing and subtle stance shift (volume-preserving to respect tank height)
  const breath = mix(0.022 * osc(t, 1), 0.036 * osc(t, 2) + 0.014 * osc(t, 4), hot);
  pose.size('body', 1 + breath, 1 - 0.45 * breath, 1 + breath);
  pose.move('body', 0, 0.35 * lunge, 1.5 * lunge + 0.5 * hot);
  pose.turn(
    'body',
    mix(0.02 * osc(t, 1, 0.25), 0.03 * lunge + 0.02 * osc(t, 4), hot),
    mix(0.08 * osc(t, 1, 0.1), 0.05 * osc(t, 3), hot),
    mix(0.02 * osc(t, 1), 0.025 * osc(t, 5), hot),
  );

  // Calm: lid lifts to let the hidden eye peek, look around, then shut again.
  // Agitated: lid flies wide open and shudders while the eye rises to glare.
  const peekRaw = bump(t, 3.0, 4.0);
  const peek = peekRaw * (2 - peekRaw);
  const eyeRaw = bump(t, 3.05, 3.4);
  const eyePeek = eyeRaw * (2 - eyeRaw);
  const lidRx = mix(0.22 - 0.42 * peek, -0.52 - 0.12 * lunge - 0.06 * osc(t, 6), hot);
  pose.turn('lid', lidRx, 0, 0);

  // Keep twin hydraulic pistons aligned and telescoping cleanly between rim and lid
  const lidA = LID_REST_ANGLE + lidRx;
  const topY = HINGE_Y + 0.2 * Math.cos(lidA) - 12.2 * Math.sin(lidA);
  const topZ = HINGE_Z + 0.2 * Math.sin(lidA) + 12.2 * Math.cos(lidA);
  const dy = topY - 11.4;
  const dz = topZ - 2.2;
  const pLen = Math.hypot(dy, dz);
  const pTilt = Math.atan2(dz, dy) - STRUT_TILT0;
  pose.turn('strutBase', pTilt, 0, 0);
  pose.turn('strutRod', pTilt - lidRx, 0, 0);
  pose.size('strutRod', 1, Math.max(0.5, (pLen - 2.2) / STRUT_HALF0), 1);

  // Hidden eye: peeks, scans left/right, blinks; agitated rises high and narrows its slit
  const eyeLift = mix(-2.6 + 3.2 * eyePeek, 2.5 + 1.1 * lunge + 0.25 * osc(t, 4), hot);
  const eyeFwd = mix(-1.3 + 1.7 * eyePeek, 1.3 + 1.1 * lunge, hot);
  const lookY = mix(
    0.44 * bump(t, 2.35, 1.2) - 0.46 * bump(t, 3.65, 1.2),
    0.12 * osc(t, 4, 0.1),
    hot,
  );
  const lookX = mix(-0.1 * eyePeek + 0.05 * osc(t, 2), -0.06 * lunge + 0.05 * osc(t, 5), hot);
  pose.move('eyeRig', 0, eyeLift, eyeFwd);
  pose.turn('eyeRig', lookX, lookY, 0);
  const eyeScale = mix(0.95 + 0.07 * eyePeek, 1.09 + 0.08 * lunge, hot);
  pose.size('eyeRig', eyeScale);

  const calmBlink = bump(t, 3.05, 0.34);
  const hotBlink = Math.min(1, bump(t, 1.2, 0.26) + bump(t, 4.7, 0.26));
  const blink = mix(calmBlink, hotBlink, hot);
  pose.size('eyeBlink', 1, 1 - 0.88 * blink, 1);
  pose.move('eyeLid', 0, -1.5 * blink + 0.45 * hot * (1 - blink), 0);
  pose.size('pupil', mix(1, 0.46, hot), mix(1, 1.16, hot), 1);
  pose.turn(
    'eyeAperture',
    0,
    0,
    mix(0.35 * osc(t, 1, 0.2) + 0.4 * eyePeek, 0.85 * osc(t, 3) + 0.4 * osc(t, 5), hot),
  );

  // Sprout stalk & curled leaves sway gently in calm, whip when agitated
  pose.turn(
    'sprout',
    mix(0.08 * osc(t, 1, 0.15), 0.13 * osc(t, 3, 0.1) + 0.06 * osc(t, 5), hot),
    mix(0.08 * osc(t, 1, 0.4), 0.14 * osc(t, 3, 0.3), hot),
    mix(0.11 * osc(t, 1, 0.05), 0.15 * osc(t, 4, 0.2), hot),
  );
  for (const s of [-1, 1]) {
    const ph = s < 0 ? 0.18 : 0.62;
    pose.turn(
      s < 0 ? 'leafL' : 'leafR',
      mix(0.09 * osc(t, 1, ph), 0.18 * osc(t, 3, ph), hot),
      mix(0.1 * osc(t, 2, ph + 0.2), 0.2 * osc(t, 4, ph), hot),
      s * mix(0.12 * osc(t, 1, ph + 0.35), 0.22 * osc(t, 4, ph + 0.15) + 0.08 * lunge, hot),
    );
  }

  // Ten root cables: crawl with travelling waves in calm; lash outward and forward when agitated.
  // Keeping lift >= 0 raises roots slightly off their -34 rest floor so they never leave the tank.
  for (let i = 0; i < ROOT_META.length; i++) {
    const { ux, uz, phase, front } = ROOT_META[i];
    const maxLift = front ? 0.19 : 0.14;
    pose.wave('r' + i + '_', (_, k) => {
      const w1 = osc(t, 1, phase - k * 0.28);
      const w2 = osc(t, 2, phase + 0.17 - k * 0.32);
      const w3 = osc(t, 3, phase - k * 0.36);
      const w5 = osc(t, 5, phase + 0.23 - k * 0.4);
      const gain = 0.45 + 0.55 * k;
      const calmLift = (0.025 + 0.045 * (0.5 + 0.5 * w1)) * gain;
      const hotLift =
        (0.045 + (maxLift - 0.045) * (0.5 + 0.35 * w3 + 0.15 * w5)) * gain +
        (front ? 0.07 * lunge * gain : 0.025 * lunge * gain);
      const lift = mix(calmLift, hotLift, hot);
      const sweep = mix(0.08 * w2, 0.15 * w3 + 0.07 * w5, hot) * gain;
      return [-lift * uz, sweep, lift * ux];
    });
  }
}
