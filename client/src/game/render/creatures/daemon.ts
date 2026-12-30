import { THREE, osc, mix, bump, markTube, vec, type Builder, type Placement, type Pose, type Point } from './rig.ts';

export const name = 'Daemon';

// Palette: dark violet flesh, gunmetal, dark PCB, hot ember accent, crisp cyan LEDs
const FLESH = 0x301f41;
const FLESH_HI = 0x513863;
const VOID = 0x08050d;
const GUNMETAL = 0x4a5363;
const METAL_DK = 0x262c38;
const METAL_HI = 0x7d899a;
const PCB = 0x1b3c34;
const RIBBON = 0x262a31;
const EMBER = 0x753a24;
const EMBER_HI = 0x7b5134;
const EMBER_DIM = 0x522115;
const CYAN = 0x347a7f;
const CYAN_DIM = 0x164952;

type Point2 = readonly [number, number];

/** A feather of the wing's outer blade: a PCB plate plus the lit trace and node on it. */
interface Feather {
  readonly pts: readonly Point2[];
  readonly traceA: Point2;
  readonly traceB: Point2;
  readonly tip: Point2;
  readonly traceCol: THREE.ColorRepresentation;
}

const Y_UP = new THREE.Vector3(0, 1, 0);
const X_AX = new THREE.Vector3(1, 0, 0);

function quatFromY(dir: THREE.Vector3) {
  const n = dir.clone().normalize();
  return n.y < -0.9999
    ? new THREE.Quaternion().setFromAxisAngle(X_AX, Math.PI)
    : new THREE.Quaternion().setFromUnitVectors(Y_UP, n);
}

/** Sculpted lathe with optional organic vertex deformation and recomputed normals. */
function sculptLathe(profile: readonly Point2[], segs: number, deform?: (v: THREE.Vector3) => void): THREE.LatheGeometry {
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(Math.max(0.05, r), y)),
    segs,
  );
  if (deform) {
    const p = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      deform(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    // The first and last columns meet at the front (+z): one shared normal, or a seam runs down the face.
    const n = g.getAttribute('normal'), rows = profile.length, last = segs * rows, w = new THREE.Vector3();
    for (let j = 0; j < rows; j++) {
      v.fromBufferAttribute(n, j).add(w.fromBufferAttribute(n, last + j)).normalize();
      n.setXYZ(j, v.x, v.y, v.z);
      n.setXYZ(last + j, v.x, v.y, v.z);
    }
  }
  return g;
}

/** Custom-profile organic/corrugated tube compatible with b.along(chain, null, ...). */
function sculptTube(points: readonly Point[], rFn: (u: number) => number, segments = 12, sides = 6) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => vec(p)));
  const g = new THREE.TubeGeometry(path, segments, 1, sides);
  const pos = g.getAttribute('position');
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const c = path.getPointAt(u);
    const r = Math.max(0.05, rFn(u));
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      pos.setXYZ(
        k,
        c.x + (pos.getX(k) - c.x) * r,
        c.y + (pos.getY(k) - c.y) * r,
        c.z + (pos.getZ(k) - c.z) * r,
      );
    }
  }
  g.computeVertexNormals();
  return markTube(g, segments, sides);
}

/** Oriented extruded polygon plate centered on Z, winding-safe for mirrored wings. */
function makePlate(pts2d: readonly (readonly [number, number])[], depth: number) {
  let area = 0;
  for (let i = 0; i < pts2d.length; i++) {
    const [x1, y1] = pts2d[i];
    const [x2, y2] = pts2d[(i + 1) % pts2d.length];
    area += x1 * y2 - x2 * y1;
  }
  const ordered = area < 0 ? [...pts2d].reverse() : pts2d;
  const shape = new THREE.Shape();
  shape.moveTo(ordered[0][0], ordered[0][1]);
  for (let i = 1; i < ordered.length; i++) shape.lineTo(ordered[i][0], ordered[i][1]);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 3 });
  g.translate(0, 0, -depth * 0.5);
  return g;
}

function addCone(b: Builder, base: Point, tip: Point, r: number, color: THREE.ColorRepresentation, segs = 5) {
  const a = vec(base);
  const dir = vec(tip).sub(a);
  const len = dir.length();
  const g = new THREE.ConeGeometry(r, len, segs);
  g.translate(0, len * 0.5, 0);
  g.applyQuaternion(quatFromY(dir));
  b.add(g, color, { x: a.x, y: a.y, z: a.z });
}

function addStrut(b: Builder, base: Point, tip: Point, r0: number, r1: number, color: THREE.ColorRepresentation, segs = 6) {
  const a = vec(base);
  const dir = vec(tip).sub(a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, segs);
  g.translate(0, len * 0.5, 0);
  g.applyQuaternion(quatFromY(dir));
  b.add(g, color, { x: a.x, y: a.y, z: a.z });
}

function addBar(b: Builder, base: Point, tip: Point, w: number, d: number, color: THREE.ColorRepresentation) {
  const a = vec(base);
  const dir = vec(tip).sub(a);
  const len = dir.length();
  const g = new THREE.BoxGeometry(w, len, d);
  g.translate(0, len * 0.5, 0);
  g.applyQuaternion(quatFromY(dir));
  b.add(g, color, { x: a.x, y: a.y, z: a.z });
}

/** Transforms local geometry into a shared wing/connector frame matrix before adding. */
function makeFrame(origin: Point, quat: THREE.Quaternion) {
  const mat = new THREE.Matrix4().compose(
    vec(origin),
    quat,
    new THREE.Vector3(1, 1, 1),
  );
  return {
    mat,
    pt(x: number, y: number, z: number) {
      return new THREE.Vector3(x, y, z).applyMatrix4(mat).toArray();
    },
    add(b: Builder, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: Placement = {}) {
      const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = at;
      const local = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz),
      );
      const g = geo.clone().applyMatrix4(local).applyMatrix4(mat);
      b.add(g, color);
    },
    bar(b: Builder, p0: Point, p1: Point, w: number, d: number, color: THREE.ColorRepresentation) {
      const a = vec(p0);
      const dir = vec(p1).sub(a);
      const len = dir.length();
      const g = new THREE.BoxGeometry(w, len, d);
      g.translate(0, len * 0.5, 0);
      g.applyQuaternion(quatFromY(dir));
      g.translate(a.x, a.y, a.z);
      g.applyMatrix4(mat);
      b.add(g, color);
    },
  };
}

type Frame = ReturnType<typeof makeFrame>;

const BLADE_Y = [1.4, -0.4, -2.2, -4.0];
const BLADE_Z = [4.1, 4.4, 4.4, 4.1];

export function build(b: Builder): void {
  b.group.scale.setScalar(1.08);
  b.group.position.y = -2.4;
  // --- Wing frames & tail curve precomputed so bone pivots sit cleanly at joints ---
  const wingInFrames: Record<number, Frame> = {};
  const wingOutFrames: Record<number, { readonly origin: Point; readonly frame: Frame }> = {};
  for (const s of [-1, 1]) {
    const qIn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, s * 0.36, 0));
    const fIn = makeFrame([s * 4.2, 2.0, -5.6], qIn);
    const knuckle = fIn.pt(s * 7.8, 3.8, 0);
    const qOut = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.06, s * 0.42, 0));
    wingInFrames[s] = fIn;
    wingOutFrames[s] = { origin: knuckle, frame: makeFrame(knuckle, qOut) };
  }

  const tailPts = [
    [0.0, -14.2, -4.6],
    [4.5, -22.0, -6.0],
    [13.0, -25.6, -1.4],
    [20.8, -22.0, 6.4],
    [23.2, -13.6, 12.0],
    [20.2, -6.4, 15.6],
    [17.6, -2.0, 18.8],
  ];
  const tailCurve = new THREE.CatmullRomCurve3(tailPts.map((p) => vec(p)));
  const tailEnd = tailCurve.getPointAt(1);
  const tailDir = tailCurve.getTangentAt(1).normalize();
  // Orient trident crossbar parallel to the view plane so all three tips read clearly
  const forkSide = new THREE.Vector3(0, 0, 1).cross(tailDir).normalize();
  const forkNorm = forkSide.clone().cross(tailDir).normalize();
  const forkMatRot = new THREE.Matrix4().makeBasis(forkSide, tailDir, forkNorm);
  const forkQuat = new THREE.Quaternion().setFromRotationMatrix(forkMatRot);
  const forkFrame = makeFrame(tailEnd.toArray(), forkQuat);

  const hornTips: Record<number, Point> = {};
  const hornCurves: Record<number, { readonly pts: readonly Point[]; readonly curve: THREE.CatmullRomCurve3; readonly tip: THREE.Vector3 }> = {};
  for (const s of [-1, 1]) {
    const hornPts = [
      [s * 4.6, 18.6, 7.6],
      [s * 8.8, 23.2, 6.4],
      [s * 11.8, 26.8, 5.2],
      [s * 11.4, 28.8, 7.2],
      [s * 10.4, 28.8, 8.8],
    ];
    const hCurve = new THREE.CatmullRomCurve3(hornPts.map((p) => vec(p)));
    const tip = hCurve.getPointAt(1);
    const tDir = hCurve.getTangentAt(1).normalize();
    hornCurves[s] = { pts: hornPts, curve: hCurve, tip };
    hornTips[s] = tip.clone().addScaledVector(tDir, 1.1).toArray();
  }

  // --- Skeleton (46 bones total, root never moved/turned in animate) ---
  b.bone('body', [0, -5.0, -1.0], 'root');
  b.bone('chest', [0, -1.8, -1.0], 'body');
  b.bone('pelvis', [0, -9.8, -2.0], 'body');
  b.bone('core', [0, -1.3, 0.5], 'chest');

  for (let i = 0; i < 4; i++) {
    b.bone('blade' + i, [0, BLADE_Y[i], BLADE_Z[i] - 1.4], 'chest');
    b.bone('led' + i, [-2.75, BLADE_Y[i], BLADE_Z[i] + 0.22], 'blade' + i);
  }

  b.bone('neck', [0, 5.2, 0.6], 'chest');
  b.bone('head', [0, 8.8, 3.4], 'neck');
  b.bone('jaw', [0, 8.2, 5.2], 'head');
  b.bone('eyeL', [-3.75, 12.6, 10.58], 'head');
  b.bone('eyeR', [3.75, 12.6, 10.25], 'head');
  b.bone('beaconL', hornTips[-1], 'head');
  b.bone('beaconR', hornTips[1], 'head');

  b.bone('wingL0', [-4.2, 2.0, -5.6], 'chest');
  b.bone('wingL1', wingOutFrames[-1].origin, 'wingL0');
  b.bone('wingR0', [4.2, 2.0, -5.6], 'chest');
  b.bone('wingR1', wingOutFrames[1].origin, 'wingR0');

  b.bone('armL0', [-6.4, 1.4, -0.6], 'chest');
  b.bone('armL1', [-10.6, -4.0, 2.8], 'armL0');
  b.bone('gripA', [-6.0, -2.6, 10.6], 'armL1');
  b.bone('gripB', [-6.0, -2.6, 10.6], 'armL1');

  b.bone('armR0', [6.4, 1.4, -0.6], 'chest');
  b.bone('armR1', [10.6, -4.0, 2.8], 'armR0');
  b.bone('clawsR', [5.8, -2.6, 10.6], 'armR1');

  b.bone('legL0', [-4.8, -11.8, -1.0], 'pelvis');
  b.bone('legL1', [-7.6, -7.8, 7.6], 'legL0');
  b.bone('legR0', [4.8, -11.8, -1.0], 'pelvis');
  b.bone('legR1', [7.6, -7.8, 7.6], 'legR0');

  b.chain('tail', tailPts, 8, 'pelvis');
  b.bone('fork', tailEnd.toArray(), 'tail7');
  b.bone('prongBall', forkFrame.pt(-2.1, 1.35, 0), 'fork');
  b.bone('prongSq', forkFrame.pt(2.1, 1.35, 0), 'fork');

  // --- Sculpted Torso, Open Server-Rack Bay & Ribs (chest) ---
  b.on('chest', () => {
    // Hunched embryonic dorsal torso hollowed in front to house the server rack
    const torsoGeo = sculptLathe(
      [
        [0.06, -6.2],
        [4.8, -5.6],
        [6.8, -3.2],
        [7.4, 0.0],
        [7.2, 3.0],
        [5.6, 5.2],
        [2.8, 6.2],
        [0.06, 6.6],
      ],
      14,
      (v) => {
        if (v.z > 0.2) v.z *= 0.28; // hollow front chest for open rack bay
        if (v.z < 0) v.z -= 1.2 * Math.cos((v.y / 6.6) * 1.2); // hunched back
        v.x *= 1.05;
      },
    );
    b.add(torsoGeo, FLESH, { y: -1.4, z: -1.6 });

    // Server rack chassis recess & vertical rails
    b.box(8.8, 7.6, 1.6, VOID, { y: -1.3, z: -0.2 });
    b.box(9.6, 0.6, 4.4, METAL_DK, { y: 2.55, z: 1.8 });
    b.box(9.6, 0.6, 4.4, METAL_DK, { y: -5.15, z: 1.8 });
    for (const s of [-1, 1]) {
      b.box(0.75, 8.2, 4.8, GUNMETAL, { x: s * 4.75, y: -1.3, z: 1.7 });
      b.box(0.32, 7.8, 0.45, METAL_HI, { x: s * 4.4, y: -1.3, z: 4.15 });
    }

    // 3 pairs of biomechanical ribs gripping the server rack flanks
    for (let r = 0; r < 3; r++) {
      const ry = 1.6 - r * 2.6;
      const spread = 6.9 + (r === 1 ? 0.5 : 0);
      for (const s of [-1, 1]) {
        const ribPts = [
          [s * 1.6, ry + 0.6, -6.2],
          [s * spread, ry + 0.2, -3.0],
          [s * (spread - 0.5), ry - 0.4, 1.4],
          [s * 4.8, ry - 0.5, 3.8],
        ];
        b.add(sculptTube(ribPts, (u) => 0.72 - 0.26 * u, 6, 5), FLESH_HI);
        b.box(0.7, 0.85, 0.85, GUNMETAL, { x: s * 4.9, y: ry - 0.5, z: 3.7 });
      }
    }

    // Upper metallic spine vertebrae (4 dorsal segments)
    const spineUpper = [
      [0, 3.6, -4.6, 0.45],
      [0, 0.8, -6.9, 0.12],
      [0, -2.2, -7.8, -0.05],
      [0, -5.2, -7.8, -0.18],
    ];
    for (const [vx, vy, vz, pitch] of spineUpper) {
      b.cylinder(1.25, 1.35, 1.5, 6, METAL_DK, { x: vx, y: vy, z: vz, rx: pitch });
      b.box(3.4, 0.5, 1.1, GUNMETAL, { x: vx, y: vy, z: vz - 0.3, rx: pitch });
      addCone(b, [vx, vy, vz - 0.7], [vx, vy + 0.4, vz - 3.3], 0.62, METAL_HI, 4);
    }

    // Flat ribbed ribbon cable looping from skull base down along spine into lower rack
    const ribPts = [
      [1.3, 6.0, -2.4],
      [2.1, 2.4, -7.6],
      [2.0, -1.8, -9.2],
      [1.8, -5.6, -9.0],
      [1.2, -8.2, -7.6],
    ];
    const ribCurve = new THREE.CatmullRomCurve3(ribPts.map((p) => vec(p)));
    const ribSegs = 8;
    for (let i = 0; i < ribSegs; i++) {
      const p0 = ribCurve.getPointAt(i / ribSegs);
      const p1 = ribCurve.getPointAt((i + 1) / ribSegs);
      addBar(b, p0.toArray(), p1.toArray(), 1.9, 0.24, RIBBON);
      // Pin-1 ember stripe along the outer edge of the ribbon cable
      const e0 = [p0.x + 0.96, p0.y, p0.z];
      const e1 = [p1.x + 0.96, p1.y, p1.z];
      addBar(b, e0, e1, 0.24, 0.28, EMBER_DIM);
    }
    // IDC ribbon connectors at top & bottom plugs
    b.box(2.5, 0.9, 1.1, METAL_DK, { x: 1.3, y: 6.0, z: -2.4, rx: 0.5 });
    b.box(2.5, 0.9, 1.1, METAL_DK, { x: 1.2, y: -8.2, z: -7.6, rx: -0.35 });
  });

  // --- Dim Ember Core Deep Behind the Server Blades (core) ---
  b.on('core', () => {
    b.add(new THREE.IcosahedronGeometry(2.65, 0), EMBER_DIM, { y: -1.3, z: 0.5, sy: 1.25 });
    b.add(new THREE.IcosahedronGeometry(1.95, 0), EMBER, { y: -1.3, z: 0.85, sy: 1.2 });
    b.add(new THREE.OctahedronGeometry(1.25, 0), EMBER_HI, { y: -1.3, z: 1.25, sy: 1.3 });
    for (const s of [-1, 1]) {
      b.box(0.32, 6.4, 0.35, EMBER_DIM, { x: s * 3.5, y: -1.3, z: 1.2 });
    }
  });

  // --- 4 Sliding Server Blades & Sequential Cyan Status LEDs (blade0..3, led0..3) ---
  for (let i = 0; i < 4; i++) {
    const by = BLADE_Y[i];
    const bz = BLADE_Z[i];
    b.on('blade' + i, () => {
      b.box(8.1, 1.12, 3.3, METAL_DK, { y: by, z: bz - 1.65 });
      b.box(8.3, 0.2, 0.35, GUNMETAL, { y: by + 0.48, z: bz - 0.1 });
      b.box(8.3, 0.2, 0.35, GUNMETAL, { y: by - 0.48, z: bz - 0.1 });
      // Right-side pull latch & dark cooling vent slots
      b.box(0.55, 0.92, 0.45, METAL_HI, { x: 3.7, y: by, z: bz + 0.12 });
      b.box(2.8, 0.52, 0.16, VOID, { x: 1.2, y: by, z: bz + 0.04 });
      // Inner heat-pipe glow revealed when blade slides forward
      b.box(7.4, 0.22, 2.4, EMBER_DIM, { y: by + 0.56, z: bz - 1.8 });
    });
    b.on('led' + i, () => {
      for (const dx of [-0.62, 0, 0.62]) {
        b.box(0.38, 0.38, 0.28, CYAN, { x: -2.75 + dx, y: by, z: bz + 0.18 });
      }
    });
  }

  // --- Lower Curled Pelvis & Lower Spine (pelvis) ---
  b.on('pelvis', () => {
    const pelvisGeo = sculptLathe(
      [
        [0.06, -5.0],
        [3.6, -4.4],
        [5.8, -2.0],
        [6.4, 0.8],
        [5.6, 3.4],
        [3.6, 5.0],
        [0.06, 5.4],
      ],
      12,
      (v) => {
        v.x *= 1.04;
        v.z *= 0.96;
      },
    );
    b.add(pelvisGeo, FLESH, { y: -11.4, z: -2.2 });
    // Lower abdominal fold & sacral metal housing
    b.box(4.8, 2.0, 2.4, METAL_DK, { y: -7.4, z: 1.2, rx: 0.25 });
    for (const [vy, vz, pitch] of [
      [-8.4, -7.2, -0.35],
      [-11.6, -6.2, -0.55],
    ]) {
      b.cylinder(1.2, 1.3, 1.5, 6, METAL_DK, { y: vy, z: vz, rx: pitch });
      b.box(3.0, 0.45, 1.0, GUNMETAL, { y: vy, z: vz - 0.3, rx: pitch });
      addCone(b, [0, vy, vz - 0.6], [0, vy - 0.6, vz - 3.0], 0.56, METAL_HI, 4);
    }
  });

  // --- Neck (neck) ---
  b.on('neck', () => {
    b.add(
      sculptTube(
        [
          [0, 3.2, -0.8],
          [0, 6.2, 1.0],
          [0, 9.2, 3.0],
        ],
        (u) => 2.7 - 0.3 * u,
        6,
        8,
      ),
      FLESH,
    );
    b.cylinder(3.1, 3.3, 1.2, 8, METAL_DK, { y: 5.8, z: 0.9, rx: 0.42 });
    b.cylinder(3.35, 3.35, 0.35, 8, GUNMETAL, { y: 6.3, z: 1.1, rx: 0.42 });
  });

  // --- Big Embryonic Alien-Machine Head, Deep Sockets & Segmented Metal Horns (head) ---
  b.on('head', () => {
    // Sculpted pear/fetal cranium with deeply sunken eye sockets and heavy brow
    const headGeo = sculptLathe(
      [
        [0.06, -6.8],
        [3.6, -5.8],
        [6.4, -3.4],
        [8.4, -0.6],
        [9.4, 2.4],
        [9.2, 5.2],
        [7.6, 7.4],
        [4.8, 8.6],
        [1.8, 9.1],
        [0.06, 9.2],
      ],
      18,
      (v) => {
        // Bulbous fetal back-cranium
        if (v.z < 0) v.z *= 1.14;
        if (v.y > 1.5 && v.z < 0) v.y += -v.z * 0.14;
        // Deep orbital eye hollows on front face
        if (v.z > 2.0) {
          for (const sx of [-3.8, 3.8]) {
            const dx = v.x - sx;
            const dy = v.y + 1.1;
            const d2 = dx * dx * 0.18 + dy * dy * 0.32;
            const hollow = Math.exp(-d2);
            v.z -= 2.0 * hollow;
          }
          // Heavy overhanging sinister V-brow ridge
          const browY = 1.4 + Math.abs(v.x) * 0.16;
          const brow = Math.exp(-Math.pow((v.y - browY) * 0.65, 2) - Math.pow(v.x * 0.15, 2));
          v.z += 1.65 * brow;
          // Gaunt cheekbones under sockets
          for (const sx of [-5.4, 5.4]) {
            const cheek = Math.exp(-Math.pow((v.x - sx) * 0.38, 2) - Math.pow((v.y + 3.4) * 0.45, 2));
            v.z += 1.1 * cheek;
            v.x += Math.sign(sx) * 0.65 * cheek;
          }
          // Tapered narrow snout & recessed mouth cavity under nose
          if (v.y < -3.2) {
            v.x *= 0.8;
            if (v.y < -4.2) v.z -= 0.45;
          }
        }
        v.x *= 1.03;
      },
    );
    b.add(headGeo, FLESH, { y: 13.7, z: 4.0, rx: 0.1 });

    // Pitch-black orbital socket liners seated inside the carved hollows
    for (const s of [-1, 1]) {
      b.add(new THREE.SphereGeometry(1.85, 6, 5), VOID, {
        x: s * 3.75,
        y: 12.6,
        z: 9.45,
        sx: 1.15,
        sy: 0.78,
        sz: 0.42,
      });
    }

    // Machine-side cranial plate & open-ended optic lens barrel on left (-x) face
    b.box(3.4, 4.6, 5.4, METAL_DK, { x: -7.2, y: 15.8, z: 5.2, ry: 0.25, rz: 0.18 });
    b.box(2.4, 1.4, 6.2, GUNMETAL, { x: -7.8, y: 16.2, z: 4.8, ry: 0.25, rz: 0.18 });
    b.box(1.5, 5.2, 1.1, GUNMETAL, { y: 20.6, z: 7.4, rx: -0.45 });
    // Open-ended camera barrel so the terminal cursor inside is never occluded
    b.add(new THREE.CylinderGeometry(1.52, 1.62, 1.4, 10, 1, true), METAL_DK, {
      x: -3.75,
      y: 12.6,
      z: 10.15,
      rx: Math.PI / 2,
      ry: -0.22,
    });
    b.cylinder(1.45, 1.45, 0.3, 10, VOID, { x: -3.75, y: 12.6, z: 9.65, rx: Math.PI / 2, ry: -0.22 });
    b.add(new THREE.TorusGeometry(1.42, 0.18, 4, 10), GUNMETAL, {
      x: -3.75,
      y: 12.6,
      z: 10.85,
      ry: -0.22,
    });
    b.add(new THREE.TorusGeometry(1.2, 0.08, 4, 10), CYAN_DIM, {
      x: -3.75,
      y: 12.6,
      z: 10.88,
      ry: -0.22,
    });

    // Dark inner maw & dim throat ember glow (revealed when jaw opens!)
    b.box(4.4, 2.0, 2.6, VOID, { y: 8.4, z: 8.0 });
    b.add(new THREE.OctahedronGeometry(0.95, 0), EMBER_DIM, { y: 8.4, z: 8.2, sx: 1.35, sy: 0.7 });
    // Upper metallic needle fangs
    for (const sx of [-1.6, -0.65, 0.65, 1.6]) {
      addCone(b, [sx, 9.0, 9.4 - Math.abs(sx) * 0.25], [sx * 0.96, 8.0, 9.6 - Math.abs(sx) * 0.25], 0.24, METAL_HI, 4);
    }

    // Swept pointed alien-receiver ears
    for (const s of [-1, 1]) {
      addCone(b, [s * 8.6, 13.0, 4.2], [s * 17.8, 16.4, -1.2], 2.0, FLESH_HI, 5);
      addBar(b, [s * 8.8, 13.4, 3.6], [s * 18.4, 16.8, -1.6], 0.42, 0.65, GUNMETAL);
      b.box(0.55, 0.55, 0.55, CYAN_DIM, { x: s * 15.6, y: 15.8, z: -0.1 });
    }

    // Segmented metal horns curving high and forward, ending in antenna collars
    for (const s of [-1, 1]) {
      const { pts, curve, tip } = hornCurves[s];
      b.add(sculptTube(pts, (u) => 1.85 - 1.32 * u, 10, 6), METAL_DK);
      for (const [idx, u] of [0.16, 0.34, 0.52, 0.7, 0.86].entries()) {
        const p = curve.getPointAt(u);
        const dir = curve.getTangentAt(u).normalize();
        const r = 1.95 - 1.25 * u;
        const seg = new THREE.CylinderGeometry(r * 0.92, r * 1.06, 1.35, 7);
        seg.applyQuaternion(quatFromY(dir));
        b.add(seg, idx % 2 === 0 ? GUNMETAL : METAL_HI, { x: p.x, y: p.y, z: p.z });
      }
      // Small antenna whip collar at horn tip
      addStrut(b, tip.toArray(), hornTips[s], 0.42, 0.22, METAL_HI, 5);
    }
  });

  // --- Horn Antenna Tip Lights (beaconL, beaconR) ---
  b.on('beaconL', () => {
    const [bx, by, bz] = hornTips[-1];
    b.add(new THREE.OctahedronGeometry(0.75, 0), EMBER, { x: bx, y: by, z: bz });
  });
  b.on('beaconR', () => {
    const [bx, by, bz] = hornTips[1];
    b.add(new THREE.OctahedronGeometry(0.75, 0), EMBER, { x: bx, y: by, z: bz });
  });

  // --- Small Glowing Eyes Deep in the Dark Face (eyeL cursor, eyeR organic slit) ---
  b.on('eyeL', () => {
    // Blinking terminal cursor block recessed inside the left optic lens
    b.box(0.84, 1.2, 0.3, EMBER, { x: -3.75, y: 12.6, z: 10.58, ry: -0.22 });
    b.box(0.52, 0.82, 0.36, EMBER_HI, { x: -3.75, y: 12.6, z: 10.64, ry: -0.22 });
  });
  b.on('eyeR', () => {
    // Small sinister organic ember eye deep in the right dark socket
    b.add(new THREE.SphereGeometry(0.95, 8, 6), EMBER, {
      x: 3.75,
      y: 12.6,
      z: 10.25,
      ry: 0.24,
      rz: 0.26,
      sx: 1.25,
      sy: 0.56,
      sz: 0.48,
    });
    b.add(new THREE.OctahedronGeometry(0.45, 0), EMBER_HI, {
      x: 3.78,
      y: 12.6,
      z: 10.58,
      sx: 0.85,
      sy: 0.55,
      sz: 0.45,
    });
  });

  // --- Hinged Lower Jaw / Cyber-Mandible (jaw) ---
  b.on('jaw', () => {
    const jawGeo = sculptLathe(
      [
        [0.06, -1.8],
        [1.9, -1.2],
        [2.7, 0.0],
        [2.3, 1.2],
        [0.06, 1.6],
      ],
      10,
      (v) => {
        v.z *= 1.35;
        v.x *= 1.12;
      },
    );
    b.add(jawGeo, FLESH, { y: 7.2, z: 8.4, rx: 0.2 });
    // Metal mandible side hinges & lower needle teeth
    for (const s of [-1, 1]) {
      addBar(b, [s * 4.2, 8.8, 5.4], [s * 2.2, 7.2, 9.2], 0.55, 0.65, GUNMETAL);
      addCone(b, [s * 1.15, 7.85, 9.3], [s * 1.1, 8.65, 9.5], 0.22, METAL_HI, 4);
    }
    b.box(2.1, 0.55, 1.1, METAL_DK, { y: 6.5, z: 9.3, rx: 0.2 });
  });

  // --- Circuit-Board & Heat-Sink Fin Wings with Lit Traces (wingL0/1, wingR0/1) ---
  for (const s of [-1, 1]) {
    const fIn = wingInFrames[s];
    const fOut = wingOutFrames[s].frame;
    const w0 = s < 0 ? 'wingL0' : 'wingR0';
    const w1 = s < 0 ? 'wingL1' : 'wingR1';

    b.on(w0, () => {
      // Shoulder servo & main structural spar
      fIn.add(b, new THREE.CylinderGeometry(1.3, 1.4, 1.8, 8), METAL_DK, { rx: Math.PI / 2 });
      fIn.bar(b, [0, 0, 0], [s * 7.8, 3.8, 0], 0.95, 0.85, GUNMETAL);
      // Angular PCB inner plate
      const innerPlate = makePlate(
        [
          [0, 0.6],
          [s * 7.8, 4.1],
          [s * 7.8, -1.6],
          [s * 4.6, -4.4],
          [s * 1.2, -3.2],
          [0, -2.6],
        ],
        0.42,
      );
      fIn.add(b, innerPlate, PCB);
      // Heat-sink fin ribs fanning across inner wing
      for (const [y0, y1] of [
        [-0.4, 2.2],
        [-1.3, 0.5],
        [-2.2, -1.2],
      ]) {
        fIn.bar(b, [s * 0.6, y0, 0], [s * 7.4, y1, 0], 0.24, 0.92, METAL_DK);
      }
      // Lit circuit traces protruding cleanly on both front & back faces (d = 0.56 > 0.42)
      fIn.bar(b, [s * 0.8, 0.1, 0], [s * 7.4, 3.3, 0], 0.26, 0.58, EMBER);
      fIn.bar(b, [s * 1.4, -0.8, 0], [s * 4.2, 0.6, 0], 0.22, 0.56, CYAN);
      fIn.bar(b, [s * 4.2, 0.6, 0], [s * 7.2, 0.6, 0], 0.22, 0.56, CYAN);
      fIn.bar(b, [s * 2.0, -2.0, 0], [s * 4.8, -3.2, 0], 0.22, 0.56, CYAN);
      fIn.add(b, new THREE.BoxGeometry(0.65, 0.65, 0.62), CYAN, { x: s * 4.2, y: 0.6 });
    });

    b.on(w1, () => {
      // Mid-wing knuckle servo drum
      fOut.add(b, new THREE.CylinderGeometry(1.0, 1.0, 1.5, 8), METAL_HI, { rx: Math.PI / 2 });
      // Three staggered PCB / heat-sink blade feathers fanning out
      const feathers: readonly Feather[] = [
        {
          pts: [
            [0, 0.5],
            [s * 13.4, 6.4],
            [s * 12.6, 3.6],
            [s * 4.6, -0.2],
            [0, -0.4],
          ],
          traceA: [s * 1.0, 0.3],
          traceB: [s * 12.2, 5.2],
          tip: [s * 12.6, 5.4],
          traceCol: EMBER,
        },
        {
          pts: [
            [0, -0.1],
            [s * 11.4, 1.2],
            [s * 10.6, -1.5],
            [s * 3.8, -1.8],
            [0, -1.2],
          ],
          traceA: [s * 1.0, -0.5],
          traceB: [s * 10.0, 0.1],
          tip: [s * 10.4, 0.1],
          traceCol: CYAN,
        },
        {
          pts: [
            [0, -0.8],
            [s * 8.2, -3.4],
            [s * 7.2, -5.8],
            [s * 2.2, -3.8],
            [0, -2.0],
          ],
          traceA: [s * 0.8, -1.4],
          traceB: [s * 6.8, -4.1],
          tip: [s * 7.1, -4.3],
          traceCol: CYAN,
        },
      ];
      for (const f of feathers) {
        fOut.add(b, makePlate(f.pts, 0.38), PCB);
        // Brushed metal leading edge spar
        fOut.bar(b, [f.pts[0][0], f.pts[0][1], 0], [f.pts[1][0], f.pts[1][1], 0], 0.34, 0.62, GUNMETAL);
        // Lit circuit trace & glowing terminal node
        fOut.bar(b, [f.traceA[0], f.traceA[1], 0], [f.traceB[0], f.traceB[1], 0], 0.24, 0.54, f.traceCol);
        fOut.add(b, new THREE.BoxGeometry(0.55, 0.55, 0.58), f.traceCol, { x: f.tip[0], y: f.tip[1] });
      }
      // Subtle angled cross-bus connecting the top two fins
      fOut.bar(b, [s * 4.5, 1.8, 0], [s * 5.2, -0.2, 0], 0.22, 0.54, CYAN);
    });
  }

  // --- Left Arm (-x): Mechanical Hydraulic Arm & Articulated Gripper ---
  b.on('armL0', () => {
    // Cybernetic shoulder graft & servo housing
    b.cylinder(2.1, 2.3, 2.2, 8, METAL_DK, { x: -6.4, y: 1.4, z: -0.6, rz: 0.9 });
    b.box(2.6, 1.8, 2.6, GUNMETAL, { x: -7.1, y: 1.8, z: -0.5, rz: 0.4 });
    b.add(new THREE.OctahedronGeometry(0.45, 0), EMBER, { x: -7.8, y: 2.3, z: 0.5 });
    // Twin hydraulic upper-arm pistons & support strut
    addStrut(b, [-6.8, 1.2, -0.4], [-10.4, -3.8, 2.6], 0.68, 0.52, METAL_HI, 6);
    addStrut(b, [-7.2, 0.4, -1.2], [-10.8, -4.2, 2.2], 0.52, 0.42, METAL_DK, 6);
    addBar(b, [-6.6, 1.0, 0.2], [-10.3, -3.6, 3.0], 0.72, 0.55, GUNMETAL);
  });

  b.on('armL1', () => {
    // Elbow servo drum & machined forearm casing
    b.cylinder(1.35, 1.35, 2.0, 8, METAL_DK, { x: -10.6, y: -4.0, z: 2.8, rx: 0.5, rz: 1.2 });
    b.cylinder(0.75, 0.75, 2.3, 6, METAL_HI, { x: -10.6, y: -4.0, z: 2.8, rx: 0.5, rz: 1.2 });
    addBar(b, [-10.4, -4.0, 2.9], [-6.2, -2.7, 10.2], 1.55, 1.35, GUNMETAL);
    addStrut(b, [-10.0, -4.6, 3.4], [-6.4, -3.3, 9.8], 0.42, 0.36, METAL_HI, 5);
    // Rotary wrist cuff & cyan readiness LED
    addStrut(b, [-6.6, -2.8, 9.5], [-5.8, -2.5, 10.9], 1.15, 1.05, METAL_DK, 7);
    b.box(0.45, 0.45, 0.45, CYAN, { x: -6.9, y: -2.0, z: 9.8 });
  });

  b.on('gripA', () => {
    // Twin upper parallel mechanical pincer jaws
    for (const dx of [-0.55, 0.55]) {
      addBar(b, [-6.0 + dx, -2.2, 10.7], [-5.1 + dx, -1.2, 12.6], 0.44, 0.52, METAL_HI);
      addBar(b, [-5.1 + dx, -1.2, 12.6], [-3.8 + dx * 0.7, -1.9, 13.9], 0.36, 0.44, GUNMETAL);
    }
  });

  b.on('gripB', () => {
    // Opposing lower mechanical thumb jaw
    addBar(b, [-6.0, -3.0, 10.7], [-5.0, -4.0, 12.5], 0.58, 0.52, METAL_HI);
    addBar(b, [-5.0, -4.0, 12.5], [-3.7, -3.2, 13.8], 0.48, 0.42, METAL_DK);
  });

  // --- Right Arm (+x): Organic Violet Flesh Arm & Hooked Claws ---
  b.on('armR0', () => {
    b.add(
      sculptTube(
        [
          [5.6, 1.6, -0.6],
          [8.6, -0.8, 1.0],
          [10.6, -4.0, 2.8],
        ],
        (u) => 2.1 - 0.65 * u + 0.25 * Math.sin(u * Math.PI),
        8,
        6,
      ),
      FLESH,
    );
  });

  b.on('armR1', () => {
    b.add(new THREE.SphereGeometry(1.42, 6, 5), FLESH, { x: 10.6, y: -4.0, z: 2.8 });
    b.add(
      sculptTube(
        [
          [10.6, -4.0, 2.8],
          [8.8, -3.6, 7.2],
          [5.8, -2.6, 10.6],
        ],
        (u) => 1.4 - 0.42 * u,
        8,
        6,
      ),
      FLESH,
    );
    // Gaunt organic palm
    const palmGeo = sculptLathe(
      [
        [0.06, -1.2],
        [1.15, -0.6],
        [1.35, 0.3],
        [0.85, 1.1],
        [0.06, 1.4],
      ],
      8,
      (v) => {
        v.x *= 0.82;
        v.z *= 1.18;
      },
    );
    b.add(palmGeo, FLESH_HI, { x: 5.6, y: -2.6, z: 11.1, rx: 1.2, ry: -0.4 });
  });

  b.on('clawsR', () => {
    // 4 sharp curved alien talons (3 fingers + thumb)
    const claws = [
      [[5.6, -1.9, 11.7], [4.5, -1.5, 13.0], [3.2, -2.0, 13.7]],
      [[5.4, -2.5, 11.9], [4.2, -2.4, 13.3], [2.9, -2.9, 13.9]],
      [[5.5, -3.1, 11.7], [4.4, -3.3, 12.9], [3.3, -3.8, 13.4]],
      [[5.0, -2.0, 11.2], [4.0, -1.1, 12.0], [3.4, -1.5, 12.9]],
    ];
    for (const [p0, p1, p2] of claws) {
      addStrut(b, p0, p1, 0.32, 0.22, FLESH_HI, 5);
      addCone(b, p1, p2, 0.22, METAL_HI, 4);
    }
  });

  // --- Curled Embryonic Legs (legL0/1, legR0/1) ---
  for (const s of [-1, 1]) {
    const l0 = s < 0 ? 'legL0' : 'legR0';
    const l1 = s < 0 ? 'legL1' : 'legR1';
    b.on(l0, () => {
      b.add(
        sculptTube(
          [
            [s * 4.4, -12.0, -1.2],
            [s * 6.8, -9.8, 3.6],
            [s * 7.6, -7.8, 7.6],
          ],
          (u) => 2.55 - 0.65 * u + 0.3 * Math.sin(u * Math.PI),
          8,
          6,
        ),
        FLESH,
      );
    });
    b.on(l1, () => {
      b.add(new THREE.SphereGeometry(1.9, 6, 5), FLESH, { x: s * 7.6, y: -7.8, z: 7.6 });
      // Subtle cybernetic knee brace on machine-heavy left leg
      if (s < 0) {
        b.box(1.6, 1.4, 1.4, GUNMETAL, { x: -7.9, y: -7.6, z: 8.4, rx: 0.4 });
      }
      b.add(
        sculptTube(
          [
            [s * 7.6, -7.8, 7.6],
            [s * 6.2, -12.6, 6.6],
            [s * 4.6, -16.8, 5.4],
          ],
          (u) => 1.78 - 0.72 * u,
          8,
          6,
        ),
        FLESH,
      );
      const footGeo = sculptLathe(
        [
          [0.06, -1.4],
          [1.25, -0.7],
          [1.42, 0.2],
          [0.95, 1.2],
          [0.06, 1.8],
        ],
        8,
        (v) => {
          v.x *= 0.85;
          v.z *= 1.15;
        },
      );
      b.add(footGeo, FLESH_HI, { x: s * 4.4, y: -17.6, z: 6.8, rx: 1.35 });
      for (const dx of [-0.6, 0, 0.6]) {
        addCone(
          b,
          [s * (4.4 + dx), -17.9, 8.2],
          [s * (3.9 + dx * 0.9), -19.5, 9.8],
          0.3,
          VOID,
          4,
        );
      }
    });
  }

  // --- Long Corrugated Cable Tail & Three-Pronged Connector (tail, fork, prongBall, prongSq) ---
  b.along('tail', null, () => {
    b.add(
      sculptTube(
        tailPts,
        (u) => (1.42 - 0.72 * u) * (1 + 0.09 * Math.sin(u * 44)),
        24,
        6,
      ),
      METAL_DK,
    );
  });

  // Metallic cable ferrules spaced cleanly along the tail chain
  for (let i = 1; i <= 7; i++) {
    const u = i / 8.2;
    const p = tailCurve.getPointAt(u);
    const dir = tailCurve.getTangentAt(u).normalize();
    const r = 1.5 - 0.68 * u;
    b.along('tail', u, () => {
      const collar = new THREE.CylinderGeometry(r * 0.96, r * 1.06, 1.15, 6);
      collar.applyQuaternion(quatFromY(dir));
      b.add(collar, i % 2 === 0 ? GUNMETAL : METAL_HI, { x: p.x, y: p.y, z: p.z });
    });
  }

  // Three-pronged pitchfork connector: center ARROW, left BALL, right SQUARE
  b.on('fork', () => {
    // Machined strain-relief boot & crossbar manifold
    forkFrame.add(b, new THREE.CylinderGeometry(1.12, 0.88, 1.8, 8), GUNMETAL, { y: 0.4 });
    forkFrame.add(b, new THREE.BoxGeometry(5.1, 0.95, 1.1), METAL_DK, { y: 1.45 });
    forkFrame.add(b, new THREE.BoxGeometry(4.6, 0.32, 1.24), METAL_HI, { y: 1.45 });
    forkFrame.add(b, new THREE.BoxGeometry(0.55, 0.55, 1.32), CYAN, { y: 1.45 });

    // Center prong: ARROW tip
    forkFrame.bar(b, [0, 1.6, 0], [0, 5.2, 0], 0.55, 0.55, METAL_HI);
    const arrowHead = makePlate(
      [
        [0, 8.2],
        [1.45, 4.7],
        [0.45, 5.2],
        [0, 4.3],
        [-0.45, 5.2],
        [-1.45, 4.7],
      ],
      0.56,
    );
    forkFrame.add(b, arrowHead, METAL_HI);
    forkFrame.bar(b, [0, 4.7, 0], [0, 7.6, 0], 0.3, 0.68, EMBER);
  });

  b.on('prongBall', () => {
    // Left prong: BALL tip
    forkFrame.bar(b, [-2.1, 1.35, 0], [-2.75, 4.9, 0], 0.46, 0.46, METAL_HI);
    forkFrame.add(b, new THREE.CylinderGeometry(0.56, 0.56, 0.55, 6), GUNMETAL, { x: -2.65, y: 4.4 });
    forkFrame.add(b, new THREE.SphereGeometry(1.06, 8, 6), METAL_HI, { x: -2.85, y: 5.75 });
    forkFrame.add(b, new THREE.TorusGeometry(1.08, 0.16, 4, 8), EMBER, {
      x: -2.85,
      y: 5.75,
      rx: Math.PI / 2,
    });
  });

  b.on('prongSq', () => {
    // Right prong: SQUARE tip
    forkFrame.bar(b, [2.1, 1.35, 0], [2.75, 4.9, 0], 0.46, 0.46, METAL_HI);
    forkFrame.add(b, new THREE.CylinderGeometry(0.56, 0.56, 0.55, 6), GUNMETAL, { x: 2.65, y: 4.4 });
    forkFrame.add(b, new THREE.BoxGeometry(1.78, 1.78, 1.38), METAL_HI, { x: 2.85, y: 5.75 });
    forkFrame.add(b, new THREE.BoxGeometry(1.02, 1.02, 1.48), VOID, { x: 2.85, y: 5.75 });
    forkFrame.add(b, new THREE.BoxGeometry(0.48, 0.48, 1.54), CYAN, { x: 2.85, y: 5.75 });
  });
}

export function animate(pose: Pose, t: number, hot: number): void {
  const breath = osc(t, 1, 0);
  const pant = osc(t, 3, 0.1);
  // Brief daemon syscall wake-up during calm sleep (~1s open around t = 2.6)
  const callWake = Math.min(1, bump(t, 2.6, 1.35) * 1.35);

  // --- Body & Ribcage Breathing / Uncurling (never touch root) ---
  pose.turn(
    'body',
    mix(0.08 + 0.05 * breath, -0.09 + 0.07 * pant, hot),
    mix(0.05 * osc(t, 1, 0.25), 0.06 * osc(t, 2, 0), hot),
    mix(0.03 * osc(t, 1, 0.4), 0.05 * osc(t, 3, 0.3), hot),
  );
  pose.move('body', 0, mix(0.65 * breath, 0.85 * pant, hot), mix(0, 1.6, hot));

  const chestS = mix(1 + 0.025 * breath, 1.03 + 0.035 * pant, hot);
  pose.size('chest', chestS, mix(1 + 0.018 * breath, 1.02 + 0.028 * pant, hot), chestS * 1.01);
  pose.turn('chest', mix(0.04 * breath, -0.06 + 0.06 * pant, hot), 0, 0);
  pose.turn('pelvis', mix(-0.04 * breath, 0.07 + 0.06 * pant, hot), 0, 0);

  // --- Dim Ember Core Pulse ---
  const coreCalm = 0.86 + 0.11 * osc(t, 1, -0.1);
  const coreHot = 1.16 + 0.18 * osc(t, 4, 0) + 0.07 * osc(t, 8, 0.2);
  pose.size('core', mix(coreCalm, coreHot, hot));

  // --- Server Blades Push Out One-by-One (Agitated) & Sequential Status LEDs ---
  for (let i = 0; i < 4; i++) {
    const zCalm = 0.1 * osc(t, 1, i * 0.15);
    const wave = 0.5 + 0.5 * osc(t, 2, -i * 0.22);
    const zHot = 0.65 + 2.75 * wave * wave;
    pose.move('blade' + i, 0, 0, mix(zCalm, zHot, hot));

    const seqCalm = Math.min(1, bump(t, 0.6 + i * 0.72, 0.95) + bump(t, 3.6 + i * 0.72, 0.95));
    const ledCalm = 0.22 + 1.18 * seqCalm;
    const ledHot = 0.55 + 1.05 * (0.5 + 0.5 * osc(t, 4, -i * 0.25));
    pose.size('led' + i, mix(ledCalm, ledHot, hot));
  }

  // --- Head, Gaze, Jaw, Small Glowing Eyes & Antenna Beacons ---
  pose.turn('neck', mix(0.04 - 0.05 * callWake, -0.06 + 0.05 * pant, hot), 0, 0);
  pose.turn(
    'head',
    mix(0.02 + 0.05 * breath - 0.08 * callWake, -0.08 + 0.06 * osc(t, 3, 0), hot),
    mix(0.09 * osc(t, 1, 0.15) + 0.09 * callWake, 0.07 * osc(t, 2, 0.1), hot),
    mix(0.04 * osc(t, 1, 0.4), 0.09 * osc(t, 2, 0.2) + 0.04 * osc(t, 5, 0), hot),
  );

  // Jaw sealed in sleep, snaps open to hiss/scream when agitated
  const jawHot = 0.34 + 0.18 * (0.5 + 0.5 * osc(t, 3, 0.25)) + 0.05 * osc(t, 6, 0);
  pose.turn('jaw', mix(0.02 + 0.015 * breath, jawHot, hot), 0, 0);

  // Right eye (organic ember): shut in calm, opens ~1s on syscall, burns wide when agitated
  const burnR = 1.28 + 0.16 * osc(t, 5, 0);
  pose.size(
    'eyeR',
    mix(0.76 + 0.28 * callWake, burnR, hot),
    mix(0.08 + 0.96 * callWake, burnR * 1.08, hot),
    mix(0.85 + 0.15 * callWake, 1.22, hot),
  );

  // Left eye (terminal cursor inside optic lens): rhythmic standby blink in calm, burns when agitated
  const curPulse = 0.5 + 0.5 * osc(t, 3, 0.1);
  const curOpen = Math.max(curPulse * curPulse, callWake);
  const burnL = 1.26 + 0.15 * osc(t, 6, 0.3);
  pose.size(
    'eyeL',
    mix(0.68 + 0.32 * curPulse, burnL, hot),
    mix(0.14 + 0.84 * curOpen, burnL * 1.05, hot),
    mix(0.85 + 0.15 * curPulse, 1.2, hot),
  );

  pose.size('beaconL', mix(0.5 + 0.65 * bump(t, 1.5, 1.0), 0.95 + 0.45 * osc(t, 4, 0), hot));
  pose.size('beaconR', mix(0.5 + 0.65 * bump(t, 4.5, 1.0), 0.95 + 0.45 * osc(t, 4, 0.5), hot));

  // --- Circuit-Board / Heat-Sink Wings: Folded in Calm, Snap Open & Beat in Agitated ---
  const flap = osc(t, 3, 0);
  const flapLag = osc(t, 3, -0.14);
  for (const s of [-1, 1]) {
    const w0 = s < 0 ? 'wingL0' : 'wingR0';
    const w1 = s < 0 ? 'wingL1' : 'wingR1';
    pose.turn(
      w0,
      mix(0.03 * breath, 0.07 * flap, hot),
      s * mix(0.32 + 0.06 * osc(t, 1, -0.15), -0.18 + 0.34 * flap, hot),
      s * mix(-0.04 + 0.04 * breath, 0.12 + 0.15 * flapLag, hot),
    );
    pose.turn(
      w1,
      0,
      s * mix(0.3 + 0.05 * osc(t, 1, -0.25), -0.2 + 0.28 * flapLag, hot),
      s * mix(-0.04, 0.09 + 0.13 * osc(t, 3, -0.2), hot),
    );
  }

  // --- Asymmetric Arms: Mechanical Gripper (-x) & Flesh Claws (+x) ---
  const gripPulse = bump(t, 4.2, 0.75);
  const clamp = 0.5 + 0.5 * osc(t, 3, 0.15);
  pose.turn(
    'armL0',
    mix(0.06 * osc(t, 1, 0.2), -0.28 + 0.14 * osc(t, 2, 0.1), hot),
    mix(0.04 * breath, -0.22, hot),
    mix(-0.04 * breath, -0.16, hot),
  );
  pose.turn(
    'armL1',
    mix(0.05 * osc(t, 1, 0.35), 0.16 + 0.15 * osc(t, 3, 0.2), hot),
    mix(0, 0.14, hot),
    0,
  );
  pose.turn('gripA', mix(-0.05 - 0.18 * gripPulse, -0.22 - 0.28 * clamp, hot), 0, 0);
  pose.turn('gripB', mix(0.05 + 0.18 * gripPulse, 0.22 + 0.28 * clamp, hot), 0, 0);

  pose.turn(
    'armR0',
    mix(0.06 * osc(t, 1, 0.55), -0.32 + 0.16 * osc(t, 2, 0.6), hot),
    mix(-0.04 * breath, 0.22, hot),
    mix(0.04 * breath, 0.18, hot),
  );
  pose.turn(
    'armR1',
    mix(0.05 * osc(t, 1, 0.7), 0.14 + 0.18 * osc(t, 3, 0.7), hot),
    mix(0, -0.14, hot),
    0,
  );
  pose.turn('clawsR', mix(0.08 * osc(t, 1, 0.75), -0.2 + 0.32 * osc(t, 3, 0.8), hot), 0, 0);

  // --- Curled Embryonic Legs ---
  pose.turn('legL0', mix(0.06 * osc(t, 1, 0.1), -0.12 + 0.13 * osc(t, 2, 0.1), hot), 0, 0);
  pose.turn('legL1', mix(-0.05 * osc(t, 1, 0.2), 0.14 + 0.12 * osc(t, 2, 0.25), hot), 0, 0);
  pose.turn('legR0', mix(0.06 * osc(t, 1, 0.6), -0.12 + 0.13 * osc(t, 2, 0.6), hot), 0, 0);
  pose.turn('legR1', mix(-0.05 * osc(t, 1, 0.7), 0.14 + 0.12 * osc(t, 2, 0.75), hot), 0, 0);

  // --- Cable Tail Sway (Calm) & Whipping Prong Strike Towards Glass (Agitated) ---
  const strike = Math.min(1, bump(t, 1.8, 1.25) + bump(t, 4.8, 1.25));
  pose.wave('tail', (_i, k) => [
    mix(
      0.024 * (0.3 + k) * osc(t, 1, -k * 0.35),
      0.065 * (0.35 + k * 0.65) * osc(t, 2, 0.25 - k * 0.5) - 0.02 * strike,
      hot,
    ),
    mix(
      0.032 * (0.2 + k) * osc(t, 1, 0.25 - k * 0.4),
      0.072 * (0.3 + k * 0.7) * osc(t, 2, -k * 0.55) - 0.052 * strike,
      hot,
    ),
    mix(
      0.018 * k * osc(t, 1, 0.5 - k * 0.3),
      0.045 * k * osc(t, 3, -k * 0.45),
      hot,
    ),
  ]);

  pose.turn(
    'fork',
    mix(0.08 * osc(t, 1, 0.1), 0.16 + 0.34 * strike + 0.1 * osc(t, 3, 0), hot),
    mix(0.1 * osc(t, 1, 0.35), -0.18 - 0.26 * strike, hot),
    mix(0.04 * osc(t, 1, 0.6), 0.08 * osc(t, 3, 0.25), hot),
  );
  // Outer connector prongs splay slightly as the pitchfork jabs
  const splay = mix(0.02 * osc(t, 1, 0.2), 0.06 + 0.14 * strike, hot);
  pose.turn('prongBall', 0, 0, splay);
  pose.turn('prongSq', 0, 0, -splay);
}
