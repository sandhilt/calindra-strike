import { THREE, taper, vec, LOOP, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Segfault';

const BODY = 0x181c2b;
const ARMOR = 0x374159;
const INNER = 0x2a1438;
const LIGHT = 0x4df5ff;
const GLITCH = 0xff3d8b;
const EYE = 0xfff078;

const SLICE_REST_X = [4.2, -4.6, 4.8, -3.4, 3.8, -2.6];
const SLICE_PHASE = [0.0, 0.19, 0.37, 0.56, 0.74, 0.89];
const SHARD_DIR = [-1, 1, -1, 1, -1];
const sliceDx = new Float64Array(6);
const sliceDy = new Float64Array(6);
const sliceDz = new Float64Array(6);

/** Flat-topped pulse in 0..1 that snaps up and down over `ease` s (>= 2 frames at 30 fps). */
function glitch(t: number, at: number, hold: number, ease = 0.1): number {
  let d = Math.abs(((t % LOOP) + LOOP) % LOOP - at);
  d = Math.min(d, LOOP - d);
  const half = hold * 0.5;
  if (d <= half) return 1;
  if (d >= half + ease) return 0;
  return 0.5 + 0.5 * Math.cos((Math.PI * (d - half)) / ease);
}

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

function addBeam(
  b: Builder,
  p0: Point,
  p1: Point,
  r0: number,
  r1: number,
  color: THREE.ColorRepresentation,
  segs = 5,
) {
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

function addCutGlow(b: Builder, x: number, y: number, z: number, rx: number, rz: number) {
  // Glowing cyan plasma seam rim + inner dark-violet tissue core + magenta memory core
  b.add(new THREE.CylinderGeometry(1, 1, 0.42, 16), LIGHT, {
    x,
    y,
    z,
    sx: rx * 0.99,
    sz: rz * 0.99,
  });
  b.add(new THREE.CylinderGeometry(1, 1, 0.54, 14), INNER, {
    x,
    y,
    z,
    sx: rx * 0.72,
    sz: rz * 0.72,
  });
  b.add(new THREE.CylinderGeometry(1, 1, 0.66, 10), LIGHT, {
    x,
    y,
    z,
    sx: rx * 0.34,
    sz: rz * 0.34,
  });
}

function addSliceBody(
  b: Builder,
  x: number,
  y: number,
  z: number,
  rxTop: number,
  rzTop: number,
  rxBot: number,
  rzBot: number,
  h: number,
  topGlow: boolean,
  botGlow: boolean,
) {
  const g = new THREE.CylinderGeometry(1, rxBot / rxTop, h, 16);
  b.add(g, BODY, { x, y, z, sx: rxTop, sz: rzTop });
  // Machined side trim band around the slice waist
  b.add(new THREE.CylinderGeometry(1, 1, h * 0.28, 16), ARMOR, {
    x,
    y,
    z,
    sx: (rxTop + rxBot) * 0.52,
    sz: (rzTop + rzBot) * 0.52,
  });
  if (topGlow) addCutGlow(b, x, y + h * 0.5 + 0.16, z, rxTop, rzTop);
  if (botGlow) addCutGlow(b, x, y - h * 0.5 - 0.16, z, rxBot, rzBot);
}

function addLensEye(b: Builder, x: number, y: number, z: number, radius: number, ry: number, eyeBone: string) {
  // Armored camera-socket housing stays rigid on the parent slice while the eye blinks inside it
  const socket = new THREE.CylinderGeometry(radius * 1.18, radius * 1.28, 1.8, 12);
  socket.rotateX(Math.PI / 2);
  b.add(socket, ARMOR, {
    x,
    y,
    z: z - 0.4,
    ry,
  });
  b.on(eyeBone, () => {
    // Glowing golden iris dome
    b.add(new THREE.SphereGeometry(radius, 12, 8), EYE, {
      x,
      y,
      z: z + 0.25,
      ry,
      sz: 0.72,
    });
    // Dark camera pupil
    b.add(new THREE.SphereGeometry(radius * 0.42, 8, 6), BODY, {
      x,
      y,
      z: z + radius * 0.65,
      sz: 0.45,
    });
    // Tiny cyan lens glint
    b.add(new THREE.OctahedronGeometry(radius * 0.22, 0), LIGHT, {
      x: x - radius * 0.32,
      y: y + radius * 0.32,
      z: z + radius * 0.85,
    });
  });
}

function addGapLight(
  b: Builder,
  upperX: number,
  upperZ: number,
  lowerX: number,
  lowerZ: number,
  gapY: number,
  spanX: number,
  idx: number,
) {
  const midX = (upperX + lowerX) * 0.5;
  const midZ = (upperZ + lowerZ) * 0.5;
  const barAX = upperX + (upperX > lowerX ? 3.8 : -3.8);
  const barBX = lowerX + (lowerX > upperX ? 4.2 : -4.2);

  b.bone('gap' + idx, [midX, gapY, midZ + 1.8]);
  b.bone('scan' + idx + 'a', [barAX, gapY + 0.38, upperZ + 3.2]);
  b.bone('scan' + idx + 'b', [barBX, gapY - 0.42, lowerZ + 2.8]);

  b.on('gap' + idx, () => {
    // Floating luminous horizontal plasma-light ribbon hovering in the air gap
    b.add(new THREE.BoxGeometry(spanX * 1.25, 0.32, 3.6), LIGHT, {
      x: midX,
      y: gapY,
      z: midZ + 1.8,
    });
    // Diagonal plasma energy filaments arcing across the displaced cut
    for (const offset of [-0.55, 0, 0.55]) {
      const ux = upperX + offset * spanX * 0.65;
      const lx = lowerX + offset * spanX * 0.65;
      const uz = upperZ + (offset === 0 ? 3.6 : 1.0);
      const lz = lowerZ + (offset === 0 ? 3.6 : 1.0);
      addBeam(
        b,
        [ux, gapY + 1.15, uz],
        [lx, gapY - 1.15, lz],
        0.22,
        0.22,
        offset === 0 ? GLITCH : LIGHT,
        5,
      );
    }
  });

  // Staggered magenta and cyan glitch scanline bars drifting sideways out of the gap
  b.on('scan' + idx + 'a', () => {
    b.add(new THREE.BoxGeometry(spanX * 0.62, 0.42, 1.4), GLITCH, {
      x: barAX,
      y: gapY + 0.38,
      z: upperZ + 3.2,
    });
  });
  b.on('scan' + idx + 'b', () => {
    b.add(new THREE.BoxGeometry(spanX * 0.44, 0.36, 1.2), LIGHT, {
      x: barBX,
      y: gapY - 0.42,
      z: lowerZ + 2.8,
    });
  });
}

export function build(b: Builder): void {
  // === SLICE 1: Domed cranium + Right displaced eye (shifted +X) ===
  const s1x = 4.2;
  const s1z = -0.8;
  b.bone('slice1', [s1x, 24.5, s1z]);
  b.bone('eyeR', [s1x + 3.0, 23.8, s1z + 8.3], 'slice1');

  b.on('slice1', () => {
    const domeProfile = [
      [9.4, 0.0],
      [9.5, 1.4],
      [8.8, 3.6],
      [7.0, 5.8],
      [4.0, 7.2],
      [0.1, 7.6],
    ];
    b.add(
      new THREE.LatheGeometry(
        domeProfile.map(([r, y]) => new THREE.Vector2(r, y)),
        18,
      ),
      BODY,
      { x: s1x, y: 21.6, z: s1z, sz: 0.9 },
    );
    addCutGlow(b, s1x, 21.42, s1z, 9.4, 8.45);

    // Armored cranial crest & twin telemetry antennae
    b.add(new THREE.BoxGeometry(2.6, 5.2, 11.2), ARMOR, {
      x: s1x,
      y: 26.8,
      z: s1z + 0.4,
      rx: 0.14,
    });
    for (const s of [-1, 1]) {
      const aBase = [s1x + s * 6.4, 26.0, s1z + 1.2];
      const aTip = [s1x + s * 9.8, 30.8, s1z + 2.4];
      addBeam(b, aBase, aTip, 0.65, 0.24, ARMOR, 5);
      b.add(new THREE.OctahedronGeometry(0.68, 0), s > 0 ? LIGHT : GLITCH, {
        x: aTip[0],
        y: aTip[1],
        z: aTip[2],
      });
    }

    // Displaced RIGHT EYE perched on Slice 1 (high & right!)
    addLensEye(b, s1x + 3.0, 23.8, s1z + 8.3, 2.35, 0.14, 'eyeR');
    // Slanted armored brow ridge over it
    b.add(new THREE.BoxGeometry(5.6, 1.15, 2.2), ARMOR, {
      x: s1x + 3.0,
      y: 26.2,
      z: s1z + 8.2,
      rz: -0.18,
    });
    // Glowing glitch scar on the empty left brow where the left eye slid away
    b.add(new THREE.BoxGeometry(3.8, 0.75, 0.8), GLITCH, {
      x: s1x - 3.6,
      y: 23.1,
      z: s1z + 8.0,
    });
  });

  // === GAP 1-2 (y = 20.3) ===
  addGapLight(b, s1x, s1z, -4.6, 1.8, 20.25, 11.5, 1);

  // === SLICE 2: Mid-face + Left displaced eye + nasal sensor grille (shifted -X) ===
  const s2x = -4.6;
  const s2y = 16.4;
  const s2z = 1.8;
  b.bone('slice2', [s2x, s2y, s2z]);
  b.bone('eyeL', [s2x - 3.2, s2y + 0.35, s2z + 9.0], 'slice2');

  b.on('slice2', () => {
    addSliceBody(b, s2x, s2y, s2z, 10.6, 9.2, 10.0, 8.8, 5.2, true, true);

    // Displaced LEFT EYE staring straight out from Slice 2 (lower & far left!)
    addLensEye(b, s2x - 3.2, s2y + 0.35, s2z + 9.0, 2.7, -0.16, 'eyeL');
    // Mechanical nasal respirator grille & side ear-sensor pods
    b.add(new THREE.BoxGeometry(2.6, 3.6, 2.4), ARMOR, {
      x: s2x + 0.8,
      y: s2y - 0.4,
      z: s2z + 8.8,
    });
    for (const vy of [-1.2, -0.35, 0.5]) {
      b.add(new THREE.BoxGeometry(1.8, 0.32, 0.4), LIGHT, {
        x: s2x + 0.8,
        y: s2y + vy,
        z: s2z + 10.0,
      });
    }
    // Empty glitched socket notch on right side of Slice 2
    b.add(new THREE.TorusGeometry(1.8, 0.36, 5, 12), GLITCH, {
      x: s2x + 4.8,
      y: s2y + 0.4,
      z: s2z + 8.2,
      ry: 0.35,
    });
    for (const s of [-1, 1]) {
      b.add(new THREE.CylinderGeometry(1.6, 1.6, 2.2, 8), ARMOR, {
        x: s2x + s * 10.8,
        y: s2y,
        z: s2z,
        rz: Math.PI / 2,
      });
      b.add(new THREE.SphereGeometry(0.65, 6, 5), LIGHT, {
        x: s2x + s * 11.9,
        y: s2y,
        z: s2z,
      });
    }
  });

  // === GAP 2-3 (y = 12.4) ===
  addGapLight(b, s2x, s2z, 4.8, 0.6, 12.4, 11.5, 2);

  // === SLICE 3: Displaced lower jaw / grimacing mouth (shifted +X) ===
  const s3x = 4.8;
  const s3y = 8.4;
  const s3z = 0.6;
  b.bone('slice3', [s3x, s3y, s3z]);

  b.on('slice3', () => {
    addSliceBody(b, s3x, s3y, s3z, 9.6, 8.6, 7.8, 7.4, 4.8, true, true);

    // Recessed armored mouth frame & glowing vertical teeth bars
    b.add(new THREE.BoxGeometry(9.2, 3.2, 2.4), ARMOR, {
      x: s3x,
      y: s3y - 0.1,
      z: s3z + 8.0,
    });
    b.add(new THREE.BoxGeometry(7.6, 2.0, 0.9), INNER, {
      x: s3x,
      y: s3y - 0.1,
      z: s3z + 9.05,
    });
    for (const tx of [-2.8, -1.4, 0, 1.4, 2.8]) {
      b.add(new THREE.BoxGeometry(0.58, 1.85, 0.6), EYE, {
        x: s3x + tx,
        y: s3y - 0.1,
        z: s3z + 9.45,
      });
    }
    for (const s of [-1, 1]) {
      b.add(new THREE.CylinderGeometry(0.48, 0.48, 1.0, 6), GLITCH, {
        x: s3x + s * 4.7,
        y: s3y - 0.1,
        z: s3z + 8.8,
        rx: Math.PI / 2,
      });
    }
  });

  // === GAP 3-4 (y = 4.5) ===
  addGapLight(b, s3x, s3z, -3.4, -0.8, 4.5, 13.0, 3);

  // === SLICE 4: Broad armored shoulders + detached sliced upper arms (shifted -X) ===
  const s4x = -3.4;
  const s4y = 0.2;
  const s4z = -0.8;
  b.bone('slice4', [s4x, s4y, s4z]);

  b.on('slice4', () => {
    addSliceBody(b, s4x, s4y, s4z, 13.8, 8.8, 12.2, 8.2, 5.4, true, true);

    // Glowing chest memory-register window
    b.add(new THREE.BoxGeometry(8.6, 3.0, 1.8), ARMOR, {
      x: s4x,
      y: s4y,
      z: s4z + 8.4,
    });
    for (const rx of [-2.6, -0.9, 0.9, 2.6]) {
      b.add(new THREE.BoxGeometry(1.0, 1.6, 0.6), rx > 0 ? LIGHT : GLITCH, {
        x: s4x + rx,
        y: s4y,
        z: s4z + 9.3,
      });
    }

    // Floating detached shoulder pauldrons & upper arm slabs
    for (const s of [-1, 1]) {
      const ax = s4x + s * 17.6;
      const ay = s4y - 0.4;
      const az = s4z + 1.8;
      const armBone = s < 0 ? 'armL' : 'armR';
      b.bone(armBone, [ax, ay, az], 'slice4');
      b.on(armBone, () => {
        b.add(new THREE.CylinderGeometry(3.4, 2.8, 5.0, 10), BODY, { x: ax, y: ay, z: az });
        b.add(new THREE.SphereGeometry(3.6, 10, 6), ARMOR, {
          x: ax,
          y: ay + 2.2,
          z: az,
          sy: 0.55,
        });
        addCutGlow(b, ax, ay - 2.65, az, 2.85, 2.85);
      });
      // Horizontal plasma tether linking shoulder to torso
      addBeam(b, [s4x + s * 13.4, s4y, s4z + 0.8], [ax - s * 3.0, ay, az], 0.28, 0.28, LIGHT, 5);
    }
  });

  // === GAP 4-5 (y = -4.1) ===
  addGapLight(b, s4x, s4z, 3.8, 1.4, -4.1, 13.5, 4);

  // === SLICE 5: Ribcage core + detached floating claw forearms (shifted +X) ===
  const s5x = 3.8;
  const s5y = -8.4;
  const s5z = 1.4;
  b.bone('slice5', [s5x, s5y, s5z]);
  b.bone('core', [s5x, s5y, s5z + 7.2], 'slice5');

  b.on('slice5', () => {
    addSliceBody(b, s5x, s5y, s5z, 11.4, 8.0, 9.4, 7.2, 5.2, true, true);

    // Exposed rib struts & luminous reactor core in chest front
    b.on('core', () => {
      b.add(new THREE.OctahedronGeometry(2.5, 1), LIGHT, {
        x: s5x,
        y: s5y,
        z: s5z + 7.2,
      });
    });
    for (const s of [-1, 1]) {
      for (const ry of [-1.2, 1.1]) {
        b.add(new THREE.BoxGeometry(5.6, 0.85, 1.6), ARMOR, {
          x: s5x + s * 5.2,
          y: s5y + ry,
          z: s5z + 7.4,
          ry: -s * 0.45,
        });
      }
      // Detached sliced forearm & mechanical 2-prong claw floating out of line!
      const fx = s5x + s * 16.2;
      const fy = s5y - 0.8;
      const fz = s5z + 5.8;
      const foreBone = s < 0 ? 'foreL' : 'foreR';
      b.bone(foreBone, [fx, fy, fz], 'slice5');
      b.on(foreBone, () => {
        b.add(new THREE.CylinderGeometry(2.4, 1.9, 4.8, 8), BODY, {
          x: fx,
          y: fy,
          z: fz,
          rx: 0.45,
        });
        addCutGlow(b, fx, fy + 2.35, fz - 1.0, 2.4, 2.4);
        b.add(new THREE.BoxGeometry(3.2, 1.6, 2.6), ARMOR, {
          x: fx,
          y: fy - 2.4,
          z: fz + 1.4,
        });
        for (const cx of [-1.0, 1.0]) {
          const cBase = [fx + cx, fy - 2.8, fz + 2.4];
          const cTip = [fx + cx * 0.55, fy - 4.4, fz + 5.4];
          addBeam(b, cBase, cTip, 0.48, 0.14, ARMOR, 5);
        }
      });
      b.on('gap4', () => {
        addBeam(
          b,
          [s4x + s * 17.6, s4y - 3.2, s4z + 1.8],
          [fx, fy + 2.4, fz - 1.0],
          0.2,
          0.2,
          GLITCH,
          4,
        );
      });
    }
  });

  // === GAP 5-6 (y = -12.4) ===
  addGapLight(b, s5x, s5z, -2.6, -0.6, -12.4, 10.5, 5);

  // === SLICE 6: Tapered lower pelvis & severed cable tendrils (shifted -X) ===
  const s6x = -2.6;
  const s6z = -0.6;
  b.bone('slice6', [s6x, -15.5, s6z]);

  b.on('slice6', () => {
    const lowerProfile = [
      [0.1, -6.2],
      [3.8, -5.2],
      [6.8, -2.6],
      [8.8, 0.0],
    ];
    b.add(
      new THREE.LatheGeometry(
        lowerProfile.map(([r, y]) => new THREE.Vector2(r, y)),
        16,
      ),
      BODY,
      { x: s6x, y: -14.0, z: s6z, sz: 0.85 },
    );
    addCutGlow(b, s6x, -13.84, s6z, 8.8, 7.5);

    // Armored hip fins on Slice 6
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(3.2, 4.2, 1.6), ARMOR, {
        x: s6x + s * 8.6,
        y: -15.8,
        z: s6z,
        rz: s * 0.35,
      });
    }
  });

  // Five dangling biomechanical cable tendrils streaming beneath Slice 6
  const tendrilSpecs = [
    [
      [s6x - 5.0, -18.2, s6z + 2.0],
      [s6x - 8.2, -23.6, s6z + 4.4],
      [s6x - 6.4, -29.8, s6z + 3.2],
    ],
    [
      [s6x - 2.0, -19.2, s6z + 3.2],
      [s6x - 1.2, -25.0, s6z + 5.8],
      [s6x - 3.0, -31.2, s6z + 4.2],
    ],
    [
      [s6x + 0.8, -19.6, s6z - 1.6],
      [s6x + 3.2, -25.4, s6z - 3.2],
      [s6x + 1.4, -31.0, s6z - 1.0],
    ],
    [
      [s6x + 4.4, -18.4, s6z + 1.8],
      [s6x + 8.6, -23.8, s6z + 4.2],
      [s6x + 7.4, -29.6, s6z + 2.8],
    ],
    [
      [s6x - 1.8, -19.0, s6z - 3.4],
      [s6x - 5.4, -24.6, s6z - 5.2],
      [s6x - 4.0, -30.0, s6z - 3.4],
    ],
  ];
  for (let i = 0; i < tendrilSpecs.length; i++) {
    const pts = tendrilSpecs[i];
    const name = 't' + i;
    b.chain(name, pts, 3, 'slice6');
    b.along(name, null, () => {
      b.add(taper(pts, 1.05, 0.28, 12, 5), i % 2 === 0 ? BODY : ARMOR);
    });
    const tip = pts[pts.length - 1];
    b.along(name, 1, () => {
      b.add(new THREE.OctahedronGeometry(0.68, 0), i % 2 === 0 ? LIGHT : GLITCH, {
        x: tip[0],
        y: tip[1],
        z: tip[2],
      });
    });
  }

  // Stray floating corrupted voxel shards around the silhouette
  const shards = [
    [-14.5, 22.8, 5.2, 3.2, 0.55, 1.1, LIGHT],
    [16.2, 14.5, 4.4, 2.8, 0.5, 1.0, GLITCH],
    [-15.8, 8.6, 4.8, 2.4, 0.45, 0.9, LIGHT],
    [15.6, -2.8, 4.6, 3.0, 0.5, 1.1, GLITCH],
    [-12.8, -14.6, 4.2, 2.6, 0.48, 0.9, LIGHT],
  ];
  for (let i = 0; i < shards.length; i++) {
    const [x, y, z, w, h, d, col] = shards[i];
    const name = 'shard' + i;
    b.bone(name, [x, y, z]);
    b.on(name, () => {
      b.add(new THREE.BoxGeometry(w, h, d), col, { x, y, z });
    });
  }
}

export function animate(pose: Pose, t: number, hot: number): void {
  // Non-overlapping glitch snaps inside 0..6 (3-frame cosine ease): tear apart, eerie realign, reverse tear, stutter
  const gTear1 = glitch(t, 1.0, 0.22, 0.1);
  const gAlign = glitch(t, 2.35, 0.3, 0.1);
  const gTear2 = glitch(t, 3.65, 0.2, 0.1);
  const gStutter = glitch(t, 4.95, 0.14, 0.09) - glitch(t, 5.35, 0.14, 0.09);
  const gAny = Math.max(gTear1, gAlign, gTear2, Math.abs(gStutter));

  // Slices: slow out-of-phase sideways drift when calm -> violent jumps, twists and sudden realignments when agitated
  for (let i = 0; i < 6; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const ph = SLICE_PHASE[i];
    const restX = SLICE_REST_X[i];

    const calmX = osc(t, 1, ph) * 2.5 + osc(t, 2, ph + 0.2) * 0.65;
    const hotX =
      sign * 3.8 * gTear1 -
      restX * 0.9 * gAlign -
      restX * 1.45 * gTear2 +
      sign * 3.2 * gStutter +
      osc(t, 6, ph) * 0.85 +
      osc(t, 4, ph + 0.15) * 0.55;
    const dx = mix(calmX, hotX, hot);

    // Subtle breathing separation between slices
    const breathY = (2.5 - i) * 0.14 * osc(t, 1, 0.1);
    const dy =
      breathY +
      mix(
        osc(t, 1, ph + 0.3) * 0.38,
        osc(t, 3, ph + 0.25) * 0.48 + sign * (gTear1 - gTear2) * 0.55,
        hot,
      );
    const dz = mix(
      osc(t, 1, ph + 0.6) * 0.55,
      gAlign * 2.4 + sign * (gTear1 - gTear2) * 1.1 + osc(t, 4, ph + 0.4) * 0.55,
      hot,
    );

    const ry = mix(
      osc(t, 1, ph + 0.15) * 0.08,
      sign * (gTear1 * 0.3 - gTear2 * 0.28 + gStutter * 0.22) + osc(t, 5, ph) * 0.06,
      hot,
    );
    const rz = mix(
      osc(t, 1, ph + 0.45) * 0.035,
      sign * (gTear1 * 0.09 - gTear2 * 0.1 + gStutter * 0.07) + osc(t, 6, ph + 0.3) * 0.03,
      hot,
    );
    const rx = mix(osc(t, 1, ph + 0.7) * 0.025, (gAlign * 0.06 + osc(t, 4, ph) * 0.04) * sign, hot);

    sliceDx[i] = dx;
    sliceDy[i] = dy;
    sliceDz[i] = dz;
    pose.move('slice' + (i + 1), dx, dy, dz);
    pose.turn('slice' + (i + 1), rx, ry, rz);
  }

  // Displaced eyes blink slightly out of sync, as if fed by a split video signal
  const blinkL = Math.max(
    bump(t, 1.6, mix(0.3, 0.2, hot)),
    bump(t, 4.4, mix(0.26, 0.18, hot)),
    bump(t, 2.95, 0.18) * hot,
  );
  const blinkR = Math.max(
    bump(t, 1.72, mix(0.3, 0.2, hot)),
    bump(t, 4.52, mix(0.26, 0.18, hot)),
    bump(t, 3.07, 0.18) * hot,
  );
  const stare = 1 + 0.08 * hot;
  pose.size('eyeL', stare, stare * (1 - blinkL * 0.88), 1);
  pose.size('eyeR', stare, stare * (1 - blinkR * 0.88), 1);

  // Gap light ribbons track the slices and pulse; scanline bars drift calmly or shoot sideways when agitated
  for (let i = 0; i < 5; i++) {
    const idx = i + 1;
    pose.move(
      'gap' + idx,
      (sliceDx[i] + sliceDx[i + 1]) * 0.5,
      (sliceDy[i] + sliceDy[i + 1]) * 0.5,
      (sliceDz[i] + sliceDz[i + 1]) * 0.5,
    );
    const pulse =
      osc(t, 2, i * 0.21) * mix(0.3, 0.35, hot) +
      osc(t, 5, i * 0.17) * 0.22 * hot +
      gAny * 0.72 * hot;
    pose.size('gap' + idx, 1 + pulse * 0.22, Math.max(0.4, 1 + pulse * 0.85), 1 + pulse * 0.25);

    const dir = i % 2 === 0 ? 1 : -1;
    const burstA = Math.max(bump(t, 0.55 + i * 1.12, 0.34), gTear1 * 0.85, gTear2 * 0.85);
    const burstB = Math.max(bump(t, 0.95 + i * 1.05, 0.32), gTear2 * 0.85, Math.abs(gStutter) * 0.9);
    const scanAx = mix(
      osc(t, 1, i * 0.23) * 2.0 + osc(t, 2, i * 0.31) * 0.65,
      dir * (burstA * 11.0 + gStutter * 3.0) + osc(t, 4, i * 0.2) * 1.5,
      hot,
    );
    const scanBx = mix(
      -osc(t, 1, i * 0.27 + 0.4) * 2.0 + osc(t, 2, i * 0.19) * 0.65,
      -dir * (burstB * 11.0 - gStutter * 3.0) + osc(t, 5, i * 0.3) * 1.5,
      hot,
    );
    pose.move('scan' + idx + 'a', scanAx, (sliceDy[i] + sliceDy[i + 1]) * 0.5, sliceDz[i] * 0.5);
    pose.move('scan' + idx + 'b', scanBx, (sliceDy[i] + sliceDy[i + 1]) * 0.5, sliceDz[i + 1] * 0.5);
    pose.size(
      'scan' + idx + 'a',
      1 + (burstA * 0.65 + gAny * 0.2) * hot,
      Math.max(0.45, 1 + osc(t, 6, i * 0.2) * 0.35 * hot),
      1,
    );
    pose.size(
      'scan' + idx + 'b',
      1 + (burstB * 0.65 + gAny * 0.2) * hot,
      Math.max(0.45, 1 + osc(t, 6, i * 0.2 + 0.5) * 0.35 * hot),
      1,
    );
  }

  // Reactor core pulses inside Slice 5's ribcage
  const corePulse = 1 + osc(t, 2, 0.1) * mix(0.14, 0.2, hot) + gAny * 0.24 * hot;
  pose.size('core', corePulse, corePulse, corePulse);
  pose.turn('core', 0, osc(t, 1) * mix(0.35, 0.8, hot), 0);

  // Detached upper arms hover beside Slice 4; sliced claw forearms reach forward toward the glass when agitated
  for (let s = 0; s < 2; s++) {
    const side = s === 0 ? 'L' : 'R';
    const dir = s === 0 ? -1 : 1;
    const ph = s * 0.45;
    pose.move(
      'arm' + side,
      dir * mix(osc(t, 1, ph) * 0.5, 0.8 + gTear1 * 0.8 + osc(t, 4, ph) * 0.5, hot),
      mix(osc(t, 1, ph + 0.25) * 0.7, osc(t, 3, ph) * 1.1, hot),
      mix(osc(t, 1, ph + 0.5) * 0.5, 1.0 + osc(t, 3, ph + 0.3) * 0.7, hot),
    );
    pose.turn('arm' + side, 0, 0, dir * mix(osc(t, 1, ph) * 0.08, 0.14 + osc(t, 4, ph) * 0.12, hot));

    pose.move(
      'fore' + side,
      dir * mix(osc(t, 1, ph + 0.2) * 0.7, -0.5 + osc(t, 4, ph + 0.1) * 1.0, hot),
      mix(osc(t, 1, ph + 0.55) * 0.9, 0.9 + osc(t, 3, ph + 0.4) * 1.2, hot),
      mix(osc(t, 1, ph + 0.1) * 0.8, 2.8 + osc(t, 3, ph) * 1.1, hot),
    );
    pose.turn(
      'fore' + side,
      mix(osc(t, 1, ph + 0.3) * 0.12, -0.28 + osc(t, 4, ph) * 0.2, hot),
      dir * mix(osc(t, 1, ph) * 0.1, -0.22 + osc(t, 3, ph + 0.2) * 0.16, hot),
      dir * mix(osc(t, 1, ph + 0.6) * 0.08, osc(t, 5, ph) * 0.14, hot),
    );
  }

  // Five dangling cable tendrils wave smoothly beneath Slice 6, whipping harder when agitated
  for (let i = 0; i < 5; i++) {
    const ph = i * 0.19;
    pose.wave('t' + i, (j, k) => {
      const amp = mix(0.08 + k * 0.12, 0.14 + k * 0.22, hot);
      return [
        osc(t, 1, ph + 0.25 - k * 0.24) * amp * 0.75 + osc(t, 3, ph - k * 0.28) * 0.12 * k * hot,
        0,
        osc(t, 1, ph - k * 0.26) * amp + osc(t, 4, ph + 0.1 - k * 0.3) * 0.14 * k * hot,
      ];
    });
  }

  // Stray corrupted voxel shards hover calmly and dart sideways in agitated glitches
  for (let i = 0; i < 5; i++) {
    const dir = SHARD_DIR[i];
    const burst = Math.max(bump(t, 0.75 + i * 1.05, 0.32), gTear1 * 0.75, gTear2 * 0.75);
    const dx = mix(
      osc(t, 1, i * 0.21) * 1.4,
      dir * (burst * 8.5 + gStutter * 2.5) + osc(t, 5, i * 0.25) * 1.2,
      hot,
    );
    const dy = mix(osc(t, 1, i * 0.21 + 0.35) * 0.9, osc(t, 4, i * 0.3) * 1.3, hot);
    pose.move('shard' + i, dx, dy, osc(t, 2, i * 0.17) * mix(0.4, 1.0, hot));
    pose.size('shard' + i, 1 + burst * 0.45 * hot, 1, 1);
  }
}
