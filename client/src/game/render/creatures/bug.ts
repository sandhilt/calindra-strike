import { THREE, taper, osc, mix, bump, vec, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'System Bug';

const SHELL = 0x151923;
const SHELL2 = 0x262e40;
const JOINT = 0x3b475e;
const CIRCUIT = 0x4dff9e;
const EYE = 0xffb833;
const EYE_DARK = 0x5c2e0a;

function addSegmentBeam(b: Builder, p0: Point, p1: Point, w: number, h: number, color: THREE.ColorRepresentation) {
  const a = vec(p0);
  const c = vec(p1);
  const diff = c.clone().sub(a);
  const len = diff.length();
  if (len < 0.01) return;
  const mid = a.clone().addScaledVector(diff, 0.5);
  const g = new THREE.BoxGeometry(w, len, h);
  const dir = diff.normalize();
  const q =
    dir.y < -0.9999
      ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)
      : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.applyQuaternion(q);
  b.add(g, color, { x: mid.x, y: mid.y, z: mid.z });
}

function addTrace(b: Builder, pts: readonly Point[], thickness: number, color: THREE.ColorRepresentation, padStart = false, padEnd = true) {
  for (let i = 0; i < pts.length - 1; i++) {
    addSegmentBeam(b, pts[i], pts[i + 1], thickness, thickness, color);
  }
  if (padStart) {
    const [x, y, z] = pts[0];
    b.add(new THREE.OctahedronGeometry(thickness * 1.45, 1), color, { x, y, z });
  }
  if (padEnd) {
    const [x, y, z] = pts[pts.length - 1];
    b.add(new THREE.OctahedronGeometry(thickness * 1.6, 1), color, { x, y, z });
  }
}

function hoodSurface(ux: number, uy: number, uz: number, offset = 0.5) {
  const v = new THREE.Vector3(ux, uy, uz).normalize();
  return [
    v.x * (14.4 + offset),
    16.6 + v.y * (8.6 + offset),
    4.6 + v.z * (12.0 + offset),
  ];
}

function makeTrilobitePlate(halfW: number, backZ: number, frontZ: number, height: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, frontZ);
  shape.quadraticCurveTo(-halfW * 0.82, backZ * 0.65, -halfW * 0.32, backZ * 0.86);
  shape.quadraticCurveTo(0, backZ * 1.16, halfW * 0.32, backZ * 0.86);
  shape.quadraticCurveTo(halfW * 0.82, backZ * 0.65, halfW, frontZ);
  shape.lineTo(halfW * 0.82, frontZ + 1.2);
  shape.quadraticCurveTo(halfW * 0.45, backZ * 0.38, 0, backZ * 0.52);
  shape.quadraticCurveTo(-halfW * 0.45, backZ * 0.38, -halfW * 0.82, frontZ + 1.2);
  shape.closePath();

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 6,
  });
  g.translate(0, 0, -height * 0.5);
  g.rotateX(Math.PI / 2);
  return g;
}

export function build(b: Builder): void {
  // Spine branches up and down from central thorax so segments flex without tearing the belly.
  b.bone('thorax', [0, 0, 4]);
  b.bone('seg1', [0, 4.4, 2.2], 'thorax');
  b.bone('seg0', [0, 9.2, 3.4], 'seg1');
  b.bone('head', [0, 12.6, 5.4], 'seg0');
  b.bone('seg3', [0, -5.6, 1.2], 'thorax');
  b.bone('seg4', [0, -10.6, 1.8], 'seg3');
  b.bone('seg5', [0, -15.4, 3.2], 'seg4');
  b.bone('tail', [0, -19.0, 4.6], 'seg5');

  b.bone('cheekL', [-14.2, 13.6, 5.2], 'head');
  b.bone('cheekR', [14.2, 13.6, 5.2], 'head');
  b.bone('hoodCirc', [0, 16.6, 4.6], 'head');
  b.bone('eyeL', [-7.8, 12.6, 14.0], 'head');
  b.bone('eyeR', [7.8, 12.6, 14.0], 'head');
  b.bone('mandL', [-5.2, 8.8, 15.8], 'head');
  b.bone('mandR', [5.2, 8.8, 15.8], 'head');
  b.bone('bellyCirc', [0, -1.8, 11.7], 'thorax');
  b.bone('tailCirc', [0, -21.6, 10.6], 'tail');

  // --- Domed cephalon / pronotum head shield (sculpted lathe carapace) ---
  b.on('head', () => {
    const hoodGeo = new THREE.LatheGeometry(
      [
        [0.05, -0.78],
        [0.72, -0.68],
        [1.0, -0.22],
        [0.98, 0.12],
        [0.86, 0.46],
        [0.58, 0.78],
        [0.05, 0.98],
      ].map(([r, y]) => new THREE.Vector2(r, y)),
      18,
    );
    b.add(hoodGeo, SHELL, {
      y: 16.6,
      z: 4.6,
      sx: 14.4,
      sy: 8.6,
      sz: 12.0,
    });

    // Armored head rim trim & swept genal cheek shields
    b.add(
      taper(
        [
          [-16.4, 11.4, 7.2],
          [-13.8, 14.2, 12.8],
          [-7.5, 16.2, 16.2],
          [0, 16.8, 17.0],
          [7.5, 16.2, 16.2],
          [13.8, 14.2, 12.8],
          [16.4, 11.4, 7.2],
        ],
        1.25,
        1.25,
        16,
        6,
      ),
      SHELL2,
    );

    // Lower face / labrum beneath the hood
    b.add(new THREE.SphereGeometry(7.6, 12, 8), SHELL2, {
      y: 10.6,
      z: 10.8,
      sx: 1.22,
      sy: 0.72,
      sz: 0.94,
    });
  });

  for (const s of [-1, 1]) {
    b.on(s < 0 ? 'cheekL' : 'cheekR', () => {
      b.add(
        taper(
          [
            [s * 14.2, 13.6, 5.2],
            [s * 17.6, 11.0, 5.6],
            [s * 19.0, 7.2, 4.4],
          ],
          2.1,
          0.55,
          8,
          5,
        ),
        SHELL,
      );
    });
  }

  // --- Glowing PCB circuit microchip & traces across the hood ---
  b.on('hoodCirc', () => {
    const chip = [
      hoodSurface(-0.14, 0.78, 0.78, 0.52),
      hoodSurface(0.14, 0.78, 0.78, 0.52),
      hoodSurface(0.14, 0.56, 0.92, 0.52),
      hoodSurface(-0.14, 0.56, 0.92, 0.52),
      hoodSurface(-0.14, 0.78, 0.78, 0.52),
    ];
    addTrace(b, chip, 0.48, CIRCUIT, false, false);
    const chipCenter = hoodSurface(0, 0.67, 0.86, 0.56);
    b.add(new THREE.OctahedronGeometry(0.85, 1), CIRCUIT, {
      x: chipCenter[0],
      y: chipCenter[1],
      z: chipCenter[2],
    });

    // Symmetrical 45-degree PCB traces radiating over the hood
    for (const s of [-1, 1]) {
      addTrace(
        b,
        [
          hoodSurface(s * 0.14, 0.76, 0.78),
          hoodSurface(s * 0.42, 0.78, 0.64),
          hoodSurface(s * 0.66, 0.62, 0.54),
          hoodSurface(s * 0.86, 0.36, 0.42),
        ],
        0.42,
        CIRCUIT,
      );
      addTrace(
        b,
        [
          hoodSurface(s * 0.14, 0.6, 0.88),
          hoodSurface(s * 0.36, 0.44, 0.86),
          hoodSurface(s * 0.62, 0.42, 0.72),
        ],
        0.38,
        CIRCUIT,
      );
      addTrace(
        b,
        [
          hoodSurface(s * 0.08, 0.82, 0.68),
          hoodSurface(s * 0.24, 0.96, 0.34),
          hoodSurface(s * 0.5, 0.9, 0.02),
        ],
        0.38,
        CIRCUIT,
      );
    }
    // Central vertical trace toward brow
    addTrace(
      b,
      [hoodSurface(0, 0.56, 0.92), hoodSurface(0, 0.28, 0.99)],
      0.44,
      CIRCUIT,
    );
  });

  // --- Bulging faceted compound eyes ---
  const facets = [
    [0, 0, 1],
    [0.52, 0, 0.85],
    [-0.52, 0, 0.85],
    [0.26, 0.46, 0.85],
    [-0.26, 0.46, 0.85],
    [0.26, -0.46, 0.85],
    [-0.26, -0.46, 0.85],
    [0.78, 0.32, 0.54],
    [-0.78, 0.32, 0.54],
    [0.78, -0.32, 0.54],
    [-0.78, -0.32, 0.54],
    [0, 0.78, 0.62],
    [0, -0.78, 0.62],
  ];
  for (const s of [-1, 1]) {
    b.on(s < 0 ? 'eyeL' : 'eyeR', () => {
      const ex = s * 7.8;
      const ey = 12.6;
      const ez = 14.0;
      const ry = s * 0.36;
      b.add(new THREE.SphereGeometry(3.35, 10, 8), EYE_DARK, {
        x: ex,
        y: ey,
        z: ez,
        ry,
        sx: 1.04,
        sy: 1.14,
        sz: 0.82,
      });
      const rotY = new THREE.Euler(0, ry, 0);
      for (const [fx, fy, fz] of facets) {
        const p = new THREE.Vector3(fx * 3.1, fy * 3.4, fz * 2.55).applyEuler(rotY);
        b.add(new THREE.OctahedronGeometry(0.82, 1), EYE, {
          x: ex + p.x,
          y: ey + p.y,
          z: ez + p.z,
        });
      }
    });
  }

  // --- Code-bracket mandibles (< >) ---
  for (const s of [-1, 1]) {
    b.on(s < 0 ? 'mandL' : 'mandR', () => {
      b.add(
        taper(
          [
            [s * 5.2, 8.8, 15.8],
            [s * 5.8, 7.2, 19.6],
            [s * 2.4, 6.4, 21.4],
          ],
          1.25,
          0.3,
          8,
          5,
        ),
        JOINT,
      );
    });
  }

  // --- Long segmented antennae with glowing tips ---
  for (const s of [-1, 1]) {
    const ant = s < 0 ? 'antL' : 'antR';
    const antPts = [
      [s * 3.4, 15.6, 15.8],
      [s * 8.6, 22.8, 17.4],
      [s * 16.4, 28.6, 14.2],
      [s * 23.6, 30.2, 8.4],
      [s * 26.8, 27.0, 4.4],
    ];
    b.chain(ant, antPts, 4, 'head');
    b.along(ant, null, () => {
      b.add(taper(antPts, 0.78, 0.22, 14, 5), SHELL2);
    });
    const curve = new THREE.CatmullRomCurve3(antPts.map((p) => vec(p)));
    for (const u of [0.22, 0.44, 0.66, 0.86]) {
      const p = curve.getPointAt(u);
      b.along(ant, u, () => {
        b.add(new THREE.SphereGeometry(0.76 - u * 0.32, 5, 4), JOINT, {
          x: p.x,
          y: p.y,
          z: p.z,
        });
      });
    }
    const tip = curve.getPointAt(1);
    b.along(ant, 1, () => {
      b.add(new THREE.SphereGeometry(0.78, 6, 5), CIRCUIT, { x: tip.x, y: tip.y, z: tip.z });
    });
  }

  // --- Segmented trilobite / beetle shell (6 overlapping curved plates) ---
  const segSpecs = [
    { y: 9.2, z: 3.4, w: 17.6, bz: -11.5, fz: 5.4, h: 4.5, rx: 0.16 },
    { y: 4.4, z: 2.2, w: 18.4, bz: -12.0, fz: 5.8, h: 4.6, rx: 0.08 },
    { y: -0.6, z: 1.4, w: 17.6, bz: -11.4, fz: 5.4, h: 4.6, rx: 0.0 },
    { y: -5.6, z: 1.2, w: 16.0, bz: -10.4, fz: 5.0, h: 4.5, rx: -0.1 },
    { y: -10.6, z: 1.8, w: 13.8, bz: -9.2, fz: 4.6, h: 4.4, rx: -0.22 },
    { y: -15.4, z: 3.2, w: 11.2, bz: -7.8, fz: 4.2, h: 4.2, rx: -0.36 },
  ];
  const segParents = ['seg0', 'seg1', 'thorax', 'seg3', 'seg4', 'seg5'];

  for (let i = 0; i < segSpecs.length; i++) {
    const seg = segSpecs[i];
    const plateName = 'plate' + i;
    const circName = 'plateCirc' + i;
    b.bone(plateName, [0, seg.y + 1.6, seg.z + 3.2], segParents[i]);
    b.bone(circName, [0, seg.y, seg.z + 1.0], plateName);

    b.on(plateName, () => {
      const plate = makeTrilobitePlate(seg.w, seg.bz, seg.fz, seg.h);
      b.add(plate, i % 2 === 0 ? SHELL : SHELL2, { y: seg.y, z: seg.z, rx: seg.rx });

      // Raised dorsal axial ridge knob
      b.add(new THREE.SphereGeometry(3.4 - i * 0.25, 8, 6), i % 2 === 0 ? SHELL2 : SHELL, {
        y: seg.y,
        z: seg.z + seg.bz * 0.96,
        sx: 1.35,
        sy: 0.72,
        sz: 0.65,
      });
    });

    // Glowing PCB circuit traces on the front-visible pleural wing margins
    b.on(circName, () => {
      for (const s of [-1, 1]) {
        const tipX = s * (seg.w - 0.5);
        const midX = s * (seg.w * 0.78);
        const fz = seg.z + seg.fz + 0.35;
        const mz = seg.z + seg.bz * 0.45;
        addTrace(
          b,
          [
            [midX, seg.y + 0.4, mz],
            [tipX, seg.y + 0.2, fz - 1.2],
            [tipX - s * 1.4, seg.y - 0.5, fz + 0.4],
          ],
          0.34,
          CIRCUIT,
          false,
          i % 2 === 0,
        );
      }
    });
  }

  // Curled tail shield (pygidium) with glowing circuit chevron
  b.on('tail', () => {
    b.add(new THREE.SphereGeometry(7.2, 10, 8), SHELL, {
      y: -20.2,
      z: 5.4,
      rx: -0.58,
      sx: 1.28,
      sy: 0.84,
      sz: 0.88,
    });
    b.add(new THREE.SphereGeometry(4.4, 8, 6), SHELL2, {
      y: -24.4,
      z: 8.0,
      rx: -0.78,
      sx: 1.2,
      sy: 0.65,
      sz: 0.75,
    });
  });
  b.on('tailCirc', () => {
    addTrace(
      b,
      [
        [-4.6, -20.6, 10.2],
        [0, -23.6, 11.4],
        [4.6, -20.6, 10.2],
      ],
      0.4,
      CIRCUIT,
      true,
      true,
    );
  });

  // --- Segmented ventral sternum belly & central glowing bus ---
  b.on('thorax', () => {
    b.add(new THREE.SphereGeometry(8.6, 12, 8), SHELL2, {
      y: -2.4,
      z: 6.0,
      sx: 1.12,
      sy: 1.75,
      sz: 0.68,
    });
    for (let i = 0; i < 4; i++) {
      const sy = 5.4 - i * 4.8;
      b.add(new THREE.BoxGeometry(10.5 - i * 1.0, 1.4, 2.2), SHELL, {
        y: sy,
        z: 10.6 - i * 0.2,
      });
    }
  });
  b.on('bellyCirc', () => {
    addTrace(
      b,
      [
        [0, 6.2, 12.1],
        [0, -9.8, 11.3],
      ],
      0.42,
      CIRCUIT,
      true,
      true,
    );
    for (const s of [-1, 1]) {
      addTrace(
        b,
        [
          [0, 2.2, 12.0],
          [s * 3.4, 0.2, 11.8],
          [s * 3.4, -5.2, 11.6],
        ],
        0.34,
        CIRCUIT,
      );
    }
  });

  // --- Six thin articulated insect legs (3 pairs) ---
  const legPairs = [
    [
      [6.6, 5.2, 7.6],
      [18.8, 8.8, 12.2],
      [27.2, 1.6, 14.4],
      [24.8, -5.2, 16.2],
    ],
    [
      [7.2, -2.6, 6.4],
      [21.2, -0.6, 8.8],
      [29.6, -9.2, 9.8],
      [26.8, -16.8, 11.4],
    ],
    [
      [6.2, -10.4, 5.0],
      [19.2, -10.4, 4.4],
      [26.4, -19.8, 5.4],
      [22.4, -27.2, 7.8],
    ],
  ];
  const legParents = ['seg1', 'thorax', 'seg4'];

  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    for (let p = 0; p < legPairs.length; p++) {
      const pts = legPairs[p].map(([x, y, z]) => [s * x, y, z]);
      const hip = `leg${side}${p}Hip`;
      const knee = `leg${side}${p}Knee`;
      const ankle = `leg${side}${p}Ankle`;
      b.bone(hip, pts[0], legParents[p]);
      b.bone(knee, pts[1], hip);
      b.bone(ankle, pts[2], knee);

      // Coxa / femur / tibia / tarsus segments bound to their respective joints
      b.on(hip, () => {
        b.add(taper([pts[0], [pts[0][0] * 0.4 + pts[1][0] * 0.6, pts[0][1] * 0.4 + pts[1][1] * 0.6, pts[0][2] * 0.4 + pts[1][2] * 0.6], pts[1]], 1.15, 0.8, 6, 5), SHELL2);
        b.add(new THREE.SphereGeometry(1.15, 6, 4), JOINT, { x: pts[0][0], y: pts[0][1], z: pts[0][2] });
      });
      b.on(knee, () => {
        b.add(taper([pts[1], [pts[1][0] * 0.5 + pts[2][0] * 0.5, pts[1][1] * 0.5 + pts[2][1] * 0.5, pts[1][2] * 0.5 + pts[2][2] * 0.5], pts[2]], 0.78, 0.48, 6, 5), SHELL);
        b.add(new THREE.SphereGeometry(0.95, 6, 4), JOINT, { x: pts[1][0], y: pts[1][1], z: pts[1][2] });
      });
      b.on(ankle, () => {
        b.add(taper([pts[2], [pts[2][0] * 0.5 + pts[3][0] * 0.5, pts[2][1] * 0.5 + pts[3][1] * 0.5, pts[2][2] * 0.5 + pts[3][2] * 0.5], pts[3]], 0.46, 0.16, 6, 4), JOINT);
        b.add(new THREE.SphereGeometry(0.62, 5, 4), JOINT, { x: pts[2][0], y: pts[2][1], z: pts[2][2] });
      });
    }
  }
}

export function animate(pose: Pose, t: number, hot: number): void {
  const breath = osc(t, 1);
  const quiver = hot * osc(t, 10);

  // Peristaltic body flex by segment; leans forward toward the glass when agitated.
  pose.turn(
    'thorax',
    mix(0.03 * breath, 0.06 + 0.04 * osc(t, 2), hot),
    mix(0.04 * osc(t, 1, 0.2), 0.05 * osc(t, 3), hot),
    mix(0.02 * osc(t, 1, 0.4), 0.025 * osc(t, 4), hot),
  );
  pose.turn(
    'seg1',
    mix(0.04 * osc(t, 1, 0.1), 0.06 + 0.04 * osc(t, 2, 0.1) + 0.015 * quiver, hot),
    mix(0.03 * osc(t, 1, 0.3), 0.04 * osc(t, 3, 0.1), hot),
    0,
  );
  pose.turn(
    'seg0',
    mix(0.045 * osc(t, 1, 0.2), 0.05 + 0.04 * osc(t, 2, 0.2) + 0.015 * quiver, hot),
    mix(0.04 * osc(t, 1, 0.35), 0.05 * osc(t, 3, 0.2), hot),
    0,
  );
  pose.turn(
    'seg3',
    mix(0.05 * osc(t, 1, -0.15), 0.05 + 0.06 * osc(t, 3, -0.12), hot),
    mix(0.04 * osc(t, 1, 0.1), 0.06 * osc(t, 3, 0.05), hot),
    0,
  );
  pose.turn(
    'seg4',
    mix(0.06 * osc(t, 1, -0.3), 0.06 + 0.07 * osc(t, 3, -0.24), hot),
    mix(0.04 * osc(t, 1, -0.05), 0.06 * osc(t, 3, -0.1), hot),
    0,
  );
  pose.turn(
    'seg5',
    mix(0.07 * osc(t, 1, -0.45), 0.07 + 0.08 * osc(t, 3, -0.36), hot),
    mix(0.04 * osc(t, 1, -0.2), 0.06 * osc(t, 3, -0.25), hot),
    0,
  );
  pose.turn(
    'tail',
    mix(0.09 * osc(t, 1, -0.6), 0.08 + 0.11 * osc(t, 3, -0.48), hot),
    mix(0.05 * osc(t, 1, -0.35), 0.08 * osc(t, 3, -0.4), hot),
    0,
  );

  // Head scan, compound eye blinks, and chittering mandibles.
  pose.turn(
    'head',
    mix(0.05 * osc(t, 1, 0.35), -0.04 + 0.06 * osc(t, 4, 0.1), hot),
    mix(0.11 * osc(t, 1, 0.15), 0.07 * osc(t, 4, 0.25), hot),
    mix(0.03 * osc(t, 1, 0.6), 0.035 * osc(t, 5, 0.1), hot),
  );
  const blink = Math.max(bump(t, 2.2, 0.28), bump(t, 5.1, 0.24));
  const eyeY = mix(1 - 0.88 * blink, 1.08 - 0.55 * bump(t, 3.6, 0.18), hot);
  const eyeW = mix(1, 1.06 + 0.04 * osc(t, 6), hot);
  pose.size('eyeL', eyeW, eyeY, 1);
  pose.size('eyeR', eyeW, eyeY, 1);

  const mandOpen = mix(
    0.06 + 0.07 * osc(t, 2, 0.1),
    0.1 + 0.16 * osc(t, 6) + 0.1 * osc(t, 12, 0.2),
    hot,
  );
  pose.turn('mandL', 0, -mandOpen, 0);
  pose.turn('mandR', 0, mandOpen, 0);

  // Shell plates and cheek wing cases breathe open/closed, then snap open and buzz when agitated.
  const snap = Math.max(bump(t, 1.4, 0.8), bump(t, 4.3, 0.8));
  const buzz = osc(t, 18);
  const cheekOpen = mix(0.05 + 0.06 * osc(t, 1, 0.15), 0.22 + 0.2 * snap + 0.08 * buzz, hot);
  pose.turn('cheekL', mix(0, 0.06 * snap, hot), mix(0, 0.12 * snap, hot), -cheekOpen);
  pose.turn('cheekR', mix(0, 0.06 * snap, hot), mix(0, -0.12 * snap, hot), cheekOpen);

  for (let i = 0; i < 6; i++) {
    const ph = i * 0.11;
    const open = mix(
      0.035 + 0.035 * osc(t, 1, ph),
      0.09 + 0.08 * snap + 0.045 * osc(t, 18, ph),
      hot,
    );
    const buzzZ = hot * (0.025 + 0.025 * snap) * osc(t, 18, ph + 0.25);
    pose.turn('plate' + i, open, 0, buzzZ);

    const spread = mix(
      1 + 0.025 * (0.5 + 0.5 * osc(t, 1, ph)),
      1.03 + 0.065 * snap + 0.02 * osc(t, 18, ph),
      hot,
    );
    pose.size('plate' + i, spread, 1, 1 + 0.5 * (spread - 1));

    // Travelling pulse along pleural circuit lines by size.
    const pSeg = mix(
      0.5 + 0.5 * osc(t, 2, -0.1 * (i + 1)),
      0.5 + 0.5 * osc(t, 6, -0.1 * (i + 1)),
      hot,
    );
    const sAmp = mix(0.32, 0.55, hot);
    pose.size(
      'plateCirc' + i,
      1 + 0.025 * (pSeg - 0.3),
      1 + sAmp * (pSeg - 0.3),
      1 + 0.035 * (pSeg - 0.3),
    );
  }

  // Hood, belly, and tail circuit pulses.
  const pHead = mix(0.5 + 0.5 * osc(t, 2, 0), 0.5 + 0.5 * osc(t, 6, 0), hot);
  const hScale = mix(0.985 + 0.032 * pHead, 0.975 + 0.055 * pHead, hot);
  pose.size('hoodCirc', hScale, hScale, hScale);

  const pBelly = mix(0.5 + 0.5 * osc(t, 2, -0.35), 0.5 + 0.5 * osc(t, 6, -0.35), hot);
  pose.size(
    'bellyCirc',
    1 + mix(0.14, 0.28, hot) * (pBelly - 0.3),
    1 + 0.02 * (pBelly - 0.3),
    1 + mix(0.22, 0.42, hot) * (pBelly - 0.3),
  );

  const pTail = mix(0.5 + 0.5 * osc(t, 2, -0.75), 0.5 + 0.5 * osc(t, 6, -0.75), hot);
  pose.size(
    'tailCirc',
    1 + mix(0.08, 0.16, hot) * (pTail - 0.3),
    1 + mix(0.08, 0.16, hot) * (pTail - 0.3),
    1 + mix(0.12, 0.24, hot) * (pTail - 0.3),
  );

  // Antennae sweep in a travelling wave; biased slightly forward/down to stay below the tank lid.
  for (const s of [-1, 1]) {
    const ant = s < 0 ? 'antL' : 'antR';
    const aPh = s < 0 ? 0 : 0.35;
    pose.wave(ant, (_i, k) => {
      const lag = k * 0.22;
      const sweepY = mix(
        0.08 * osc(t, 1, aPh - lag) + 0.04 * osc(t, 2, aPh - lag),
        -s * 0.06 + 0.11 * osc(t, 4, aPh - lag) + 0.05 * osc(t, 8, aPh - lag),
        hot,
      );
      const dipX = mix(
        -0.02 + 0.03 * osc(t, 1, aPh + 0.25 - lag),
        -0.05 + 0.04 * osc(t, 5, aPh - lag),
        hot,
      );
      const swayZ =
        s *
        mix(
          -0.015 + 0.02 * osc(t, 2, aPh + 0.5 - lag),
          -0.03 + 0.025 * osc(t, 6, aPh - lag),
          hot,
        );
      return [dipX, sweepY, swayZ];
    });
  }

  // Six legs: alternating tripod gait underwater, shifting to forward glass-scrabbling when agitated.
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    const sideBit = s > 0 ? 1 : 0;
    for (let p = 0; p < 3; p++) {
      const ph = ((sideBit + p) % 2) * 0.5 + p * 0.04;
      const reachFwd = p === 0 ? 0.36 : p === 1 ? 0.28 : 0.14;
      const fwd = mix(
        0.15 * osc(t, 2, ph),
        reachFwd + 0.18 * osc(t, 6, ph) + 0.07 * osc(t, 10, ph + 0.2),
        hot,
      );
      const lift =
        p < 2
          ? mix(
              0.11 * osc(t, 2, ph + 0.25),
              0.1 + 0.18 * osc(t, 6, ph + 0.25) + 0.06 * osc(t, 10, ph),
              hot,
            )
          : mix(0.04 + 0.09 * osc(t, 2, ph + 0.25), 0.12 + 0.14 * osc(t, 6, ph + 0.25), hot);

      const kneeFwd = mix(
        0.08 * osc(t, 2, ph + 0.12),
        (p < 2 ? 0.18 : 0.08) + 0.15 * osc(t, 6, ph + 0.15),
        hot,
      );
      const kneeCurl = mix(
        0.05 + 0.12 * osc(t, 2, ph + 0.35),
        0.14 + 0.18 * osc(t, 6, ph + 0.35) + 0.07 * osc(t, 10, ph + 0.4),
        hot,
      );
      const ankleCurl = mix(
        0.14 * osc(t, 2, ph + 0.48),
        0.12 + 0.22 * osc(t, 6, ph + 0.48) + 0.1 * osc(t, 10, ph + 0.55),
        hot,
      );

      pose.turn(`leg${side}${p}Hip`, 0, -s * fwd, s * lift);
      pose.turn(`leg${side}${p}Knee`, 0, -s * kneeFwd, -s * kneeCurl);
      pose.turn(`leg${side}${p}Ankle`, 0, 0, -s * ankleCurl);
    }
  }
}
