import { THREE, taper, vec, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Deadlock';

const EEL_A = 0x1b1730;
const EEL_B = 0x331628;
const STEEL = 0x4b5668;
const BRASS = 0xd49b35;
const EYE = 0xffe44d;
const ALERT = 0xff4638;

const CHAIN_JOINTS = 16;
// Joint indices along each 16-bone chain matching the arc-length position of each padlock collar.
const NECK_A_IDX = 12;
const NECK_B_IDX = 11;

function orientZ(geo: THREE.BufferGeometry, dir: THREE.Vector3) {
  const n = dir.clone().normalize();
  if (n.lengthSq() < 1e-8) return geo;
  const q =
    n.z < -0.9999
      ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
      : new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  geo.applyQuaternion(q);
  return geo;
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

function addOriented(
  b: Builder,
  geo: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  origin: THREE.Vector3,
  right: THREE.Vector3,
  up: THREE.Vector3,
  fwd: THREE.Vector3,
  lx: number,
  ly: number,
  lz: number,
) {
  const mat = new THREE.Matrix4().makeBasis(right, up, fwd);
  const q = new THREE.Quaternion().setFromRotationMatrix(mat);
  geo.applyQuaternion(q);
  const p = origin
    .clone()
    .addScaledVector(right, lx)
    .addScaledVector(up, ly)
    .addScaledVector(fwd, lz);
  b.add(geo, color, { x: p.x, y: p.y, z: p.z });
}

function addPadlockCollar(
  b: Builder,
  neckBone: string,
  lockBone: string,
  neckPos: Point,
  neckTan: Point,
  lockPos: Point,
  shackleDir: Point,
): void {
  const nPos = vec(neckPos);
  const nTan = vec(neckTan).normalize();
  const lPos = vec(lockPos);
  const sDir = vec(shackleDir).normalize();

  b.bone(lockBone, lockPos, neckBone);

  b.on(neckBone, () => {
    // Heavy bolted steel collar encircling the eel's neck
    const collar = new THREE.TorusGeometry(3.65, 1.15, 6, 14);
    orientZ(collar, nTan);
    b.add(collar, STEEL, { x: nPos.x, y: nPos.y, z: nPos.z });

    const brassRim = new THREE.TorusGeometry(4.3, 0.36, 4, 14);
    orientZ(brassRim, nTan);
    b.add(brassRim, BRASS, { x: nPos.x, y: nPos.y, z: nPos.z });

    // Heavy link bar connecting the neck collar to the padlock body
    const linkDiff = lPos.clone().sub(nPos);
    const linkLen = linkDiff.length();
    const linkMid = nPos.clone().addScaledVector(linkDiff, 0.5);
    const linkGeo = new THREE.CylinderGeometry(0.85, 0.85, linkLen, 6);
    orientY(linkGeo, linkDiff);
    b.add(linkGeo, STEEL, { x: linkMid.x, y: linkMid.y, z: linkMid.z });
  });

  // Padlock local frame: fwd = toward front (+z), right = shackleDir (pointing toward biting head)
  const fwd = new THREE.Vector3(0, 0, 1);
  const up = new THREE.Vector3().crossVectors(fwd, sDir).normalize();
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize();

  b.on(lockBone, () => {
    // Chunky brass padlock body
    addOriented(b, new THREE.BoxGeometry(4.2, 4.8, 2.7), BRASS, lPos, right, up, fwd, 0, 0, 0);
    // Steel reinforcement band across padlock waist
    addOriented(b, new THREE.BoxGeometry(4.45, 1.1, 2.95), STEEL, lPos, right, up, fwd, 0, -1.0, 0);
    // Corner rivets
    for (const rx of [-1.45, 1.45]) {
      for (const ry of [-1.75, 1.75]) {
        addOriented(
          b,
          new THREE.CylinderGeometry(0.32, 0.32, 2.9, 6),
          STEEL,
          lPos,
          right,
          up,
          fwd,
          rx,
          ry,
          0,
        );
      }
    }
    // Recessed dark keyhole + glowing LOCKED LED on front face (+z)
    const keyholeCircle = new THREE.CylinderGeometry(0.58, 0.58, 0.4, 8);
    keyholeCircle.rotateX(Math.PI / 2);
    addOriented(b, keyholeCircle, EEL_A, lPos, right, up, fwd, 0, 0.65, 1.32);
    addOriented(b, new THREE.BoxGeometry(0.48, 1.35, 0.4), EEL_A, lPos, right, up, fwd, 0, -0.25, 1.32);
    addOriented(b, new THREE.SphereGeometry(0.55, 6, 5), ALERT, lPos, right, up, fwd, 1.25, 1.55, 1.42);

    // Heavy steel U-shackle protruding toward the opposing eel's jaws!
    const shacklePts = [
      lPos.clone().addScaledVector(right, 1.6).addScaledVector(up, 1.15),
      lPos.clone().addScaledVector(right, 4.0).addScaledVector(up, 1.35),
      lPos.clone().addScaledVector(right, 5.15),
      lPos.clone().addScaledVector(right, 4.0).addScaledVector(up, -1.35),
      lPos.clone().addScaledVector(right, 1.6).addScaledVector(up, -1.15),
    ].map((p) => [p.x, p.y, p.z]);
    b.add(taper(shacklePts, 0.68, 0.68, 14, 6), STEEL);
  });
}

function addEelHead(
  b: Builder,
  parentBone: string,
  tag: string,
  headPos: Point,
  biteTarget: Point,
  bodyColor: THREE.ColorRepresentation,
) {
  const origin = vec(headPos);
  const target = vec(biteTarget);
  const fwd = target.clone().sub(origin).normalize();
  // Keep head upright with dorsal side roughly +y
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, fwd).normalize();
  const up = new THREE.Vector3().crossVectors(fwd, right).normalize();

  const headBone = b.bone('head' + tag, headPos, parentBone);
  const jawBone = b.bone('jaw' + tag, headPos, headBone);
  const whiskBone = b.bone('whisk' + tag, headPos, headBone);

  b.on(headBone, () => {
    // Cranium base & armored brow dome
    const skull = new THREE.SphereGeometry(3.4, 10, 8);
    skull.scale(1.05, 0.92, 1.25);
    addOriented(b, skull, bodyColor, origin, right, up, fwd, 0, 0.45, -0.6);

    // Armored metallic brow plate bolted over forehead
    const brow = new THREE.BoxGeometry(4.6, 1.45, 4.2);
    addOriented(b, brow, STEEL, origin, right, up, fwd, 0, 2.35, 0.45);
    for (const sx of [-1.6, 1.6]) {
      addOriented(
        b,
        new THREE.CylinderGeometry(0.36, 0.36, 0.55, 6),
        BRASS,
        origin,
        right,
        up,
        fwd,
        sx,
        3.15,
        0.8,
      );
    }

    // Upper jaw angled slightly up, clamping down onto shackle
    const uJaw = new THREE.BoxGeometry(4.2, 1.8, 5.2);
    uJaw.rotateX(-0.22);
    addOriented(b, uJaw, bodyColor, origin, right, up, fwd, 0, 1.35, 2.8);
    const uSnout = new THREE.BoxGeometry(3.5, 0.95, 3.4);
    uSnout.rotateX(-0.22);
    addOriented(b, uSnout, STEEL, origin, right, up, fwd, 0, 2.15, 3.8);

    // Glowing inner mouth core (angry biomechanical glow)
    addOriented(
      b,
      new THREE.SphereGeometry(1.55, 8, 6),
      ALERT,
      origin,
      right,
      up,
      fwd,
      0,
      -0.15,
      1.8,
    );

    // Upper metallic serrated fangs clamping onto the padlock shackle
    for (const sx of [-1.45, -0.5, 0.5, 1.45]) {
      const upperTooth = new THREE.ConeGeometry(0.38, 1.45, 5);
      upperTooth.rotateX(Math.PI);
      addOriented(b, upperTooth, STEEL, origin, right, up, fwd, sx, 0.55, 4.4 - Math.abs(sx) * 0.45);
    }
  });

  b.on(jawBone, () => {
    // Lower jaw hinged open, clamping up under shackle
    const lJaw = new THREE.BoxGeometry(3.9, 1.5, 5.0);
    lJaw.rotateX(0.28);
    addOriented(b, lJaw, bodyColor, origin, right, up, fwd, 0, -1.75, 2.65);
    const lChin = new THREE.BoxGeometry(3.1, 0.75, 2.8);
    lChin.rotateX(0.28);
    addOriented(b, lChin, STEEL, origin, right, up, fwd, 0, -2.4, 3.6);

    for (const sx of [-1.45, -0.5, 0.5, 1.45]) {
      const lowerTooth = new THREE.ConeGeometry(0.36, 1.35, 5);
      addOriented(b, lowerTooth, STEEL, origin, right, up, fwd, sx, -0.95, 4.2 - Math.abs(sx) * 0.45);
    }
  });

  // Luminous twin camera-lens eyes (both sides, angled slightly forward for fierce read)
  for (const sx of [-1, 1]) {
    const eyeCenter = origin
      .clone()
      .addScaledVector(right, sx * 3.35)
      .addScaledVector(up, 1.55)
      .addScaledVector(fwd, 1.25);
    const eyeBone = b.bone('eye' + tag + (sx < 0 ? '_L' : '_R'), eyeCenter.toArray(), headBone);

    b.on(headBone, () => {
      // Eye bezel housing
      const bezel = new THREE.CylinderGeometry(1.5, 1.65, 1.1, 10);
      bezel.rotateZ(Math.PI / 2);
      addOriented(b, bezel, STEEL, origin, right, up, fwd, sx * 2.95, 1.55, 1.15);

      // Secondary smaller red sensor eye behind main eye
      addOriented(
        b,
        new THREE.SphereGeometry(0.58, 6, 5),
        ALERT,
        origin,
        right,
        up,
        fwd,
        sx * 3.1,
        0.55,
        -0.85,
      );
    });

    b.on(eyeBone, () => {
      // Glowing yellow eye dome
      const eyeBall = new THREE.SphereGeometry(1.22, 10, 8);
      addOriented(b, eyeBall, EYE, origin, right, up, fwd, sx * 3.35, 1.55, 1.25);

      // Sharp vertical slit pupil
      const pupil = new THREE.SphereGeometry(0.55, 6, 5);
      pupil.scale(0.5, 1.35, 0.35);
      addOriented(b, pupil, EEL_A, origin, right, up, fwd, sx * 4.25, 1.55, 1.5);
    });

    b.on(whiskBone, () => {
      // Trailing whisker-cable feeler behind jaw
      const w0 = origin.clone().addScaledVector(right, sx * 3.0).addScaledVector(up, -1.1).addScaledVector(fwd, 0.2);
      const w1 = origin.clone().addScaledVector(right, sx * 5.2).addScaledVector(up, -2.8).addScaledVector(fwd, -2.2);
      const w2 = origin.clone().addScaledVector(right, sx * 4.6).addScaledVector(up, -4.4).addScaledVector(fwd, -4.8);
      b.add(taper([[w0.x, w0.y, w0.z], [w1.x, w1.y, w1.z], [w2.x, w2.y, w2.z]], 0.38, 0.14, 8, 4), BRASS);
    });
  }
}

function addEelBodyDetails(
  b: Builder,
  chainName: string,
  curve: THREE.Curve<THREE.Vector3>,
  rStart: number,
  rEnd: number,
) {
  // Riveted pressure bands & dorsal mechanical-organic spines along the body
  const bands = [0.16, 0.28, 0.4, 0.52, 0.64, 0.78, 0.88];
  for (let i = 0; i < bands.length; i++) {
    const u = bands[i];
    const p = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    const rad = rStart + (rEnd - rStart) * u;
    const ring = new THREE.TorusGeometry(rad * 1.04, 0.34, 4, 10);
    orientZ(ring, tan);
    b.along(chainName, u, () => b.add(ring, i % 2 === 0 ? STEEL : BRASS, { x: p.x, y: p.y, z: p.z }));
  }

  // Glowing dorsal fin spines along outer silhouette curves
  for (let i = 0; i < 14; i++) {
    const u = 0.08 + i * 0.058;
    const p = curve.getPointAt(u);
    const tan = curve.getTangentAt(u).normalize();
    // Point spines roughly outward from the y-axis
    const out = new THREE.Vector3(p.x, 0.35, p.z);
    if (out.lengthSq() < 1) out.set(0, 1, 0);
    // Make perpendicular to tangent
    out.addScaledVector(tan, -out.dot(tan)).normalize();
    const rad = rStart + (rEnd - rStart) * u;
    const spineLen = 2.0 + Math.sin(u * Math.PI) * 1.4;
    const base = p.clone().addScaledVector(out, rad * 0.85);
    const tip = base.clone().addScaledVector(out, spineLen).addScaledVector(tan, -0.6);
    const diff = tip.clone().sub(base);
    const g = new THREE.ConeGeometry(0.58, diff.length(), 4);
    g.translate(0, diff.length() * 0.5, 0);
    orientY(g, diff);
    b.along(chainName, u, () => b.add(g, i % 3 === 0 ? ALERT : STEEL, { x: base.x, y: base.y, z: base.z }));
  }
}

export function build(b: Builder): void {
  // --- Eel A: midnight indigo, braided in lower knot, neck at top-left, biting bottom-right padlock ---
  const eelAPts = [
    [-13.5, -17.0, -5.0],
    [-4.0, -25.5, -6.5],
    [10.5, -27.5, -1.5],
    [14.5, -20.0, 5.5],
    [4.0, -13.0, 8.0],
    [-10.5, -7.5, 3.5],
    [-15.5, 1.5, -2.5],
    [-13.2, 10.5, 1.8],
    [-11.2, 14.5, 6.2],
    [-15.2, 13.4, 11.4],
    [-12.2, 7.6, 13.2],
    [-5.8, 5.0, 12.6],
    [-1.4, 4.2, 11.8],
  ];
  const curveA = new THREE.CatmullRomCurve3(eelAPts.map((p) => vec(p)));
  b.chain('a', eelAPts, CHAIN_JOINTS);
  b.along('a', null, () => b.add(taper(eelAPts, 0.9, 3.05, 42, 8), EEL_A));
  addEelBodyDetails(b, 'a', curveA, 0.9, 3.05);

  // --- Eel B: deep plum-crimson, braided in lower knot, neck at mid-right, biting top-left padlock ---
  const eelBPts = [
    [13.5, -22.0, -5.5],
    [2.5, -28.5, 3.0],
    [-11.5, -24.5, 6.5],
    [-12.5, -15.5, -1.5],
    [-2.0, -12.5, -5.5],
    [11.0, -9.5, -2.0],
    [15.0, -2.5, 3.5],
    [11.2, 3.5, 6.2],
    [15.8, 9.6, 8.8],
    [15.0, 18.4, 8.6],
    [8.2, 22.0, 10.6],
    [3.8, 17.8, 12.2],
    [1.4, 15.2, 11.8],
  ];
  const curveB = new THREE.CatmullRomCurve3(eelBPts.map((p) => vec(p)));
  b.chain('b', eelBPts, CHAIN_JOINTS);
  b.along('b', null, () => b.add(taper(eelBPts, 0.9, 3.05, 42, 8), EEL_B));
  addEelBodyDetails(b, 'b', curveB, 0.9, 3.05);

  // Tail plug tips (mechanical electrode plugs at each eel's tail end)
  const tails: readonly (readonly [string, THREE.Curve<THREE.Vector3>])[] = [
    ['a', curveA],
    ['b', curveB],
  ];
  for (const [chainName, curve] of tails) {
    const tPos = curve.getPointAt(0);
    const tDir = curve.getTangentAt(0).normalize().negate();
    const tailTip = new THREE.ConeGeometry(1.15, 3.2, 6);
    orientY(tailTip, tDir);
    b.along(chainName, 0, () =>
      b.add(tailTip, BRASS, {
        x: tPos.x + tDir.x * 1.4,
        y: tPos.y + tDir.y * 1.4,
        z: tPos.z + tDir.z * 1.4,
      }),
    );
  }

  // --- Padlock Collar A (on Eel A's upper-left neck, shackle pointing right into Eel B's jaws) ---
  const neckATan = curveA.getTangentAt(0.67).normalize();
  addPadlockCollar(
    b,
    'a' + NECK_A_IDX,
    'lockA',
    [-11.2, 14.5, 6.2],
    [neckATan.x, neckATan.y, neckATan.z],
    [-6.6, 14.5, 10.6],
    [1.0, 0.1, 0.15],
  );

  // --- Padlock Collar B (on Eel B's mid-right neck, shackle pointing left into Eel A's jaws) ---
  const neckBTan = curveB.getTangentAt(0.58).normalize();
  addPadlockCollar(
    b,
    'b' + NECK_B_IDX,
    'lockB',
    [11.2, 3.5, 6.2],
    [neckBTan.x, neckBTan.y, neckBTan.z],
    [6.6, 3.5, 10.6],
    [-1.0, 0.1, 0.15],
  );

  // --- Eel A's head (left-bottom) biting Eel B's padlock shackle ---
  addEelHead(b, 'a' + (CHAIN_JOINTS - 1), 'A', [-1.4, 4.2, 11.8], [3.6, 3.7, 11.0], EEL_A);

  // --- Eel B's head (right-top) biting Eel A's padlock shackle ---
  addEelHead(b, 'b' + (CHAIN_JOINTS - 1), 'B', [1.4, 15.2, 11.8], [-3.6, 14.7, 11.0], EEL_B);

  // --- Central deadlock warning core node nestled inside the lower knot ---
  b.bone('coreRing', [0, -15.5, 1.5]);
  b.bone('coreGem', [0, -15.5, 1.5], 'coreRing');
  b.on('coreRing', () => b.add(new THREE.TorusGeometry(3.4, 0.45, 5, 12), BRASS, { y: -15.5, z: 1.5 }));
  b.on('coreGem', () => b.add(new THREE.OctahedronGeometry(1.5, 0), ALERT, { y: -15.5, z: 1.5 }));
}

// Displace a chain by exact world offsets using translation differences so its neck and head
// stay pinned to the opposing eel's head and padlock (the two loops never let go).
function deformEel(
  pose: Pose,
  prefix: string,
  neckIdx: number,
  nx: number,
  ny: number,
  nz: number,
  hx: number,
  hy: number,
  hz: number,
  side: number,
  t: number,
  hot: number,
  yank: number,
  tug: number,
) {
  let prevX = 0;
  let prevY = 0;
  let prevZ = 0;
  const ph = side < 0 ? 0 : 0.5;
  const last = CHAIN_JOINTS - 1;

  for (let i = 0; i < CHAIN_JOINTS; i++) {
    let dx: number;
    let dy: number;
    let dz: number;
    if (i <= neckIdx) {
      const s = i / neckIdx;
      const anchor = s * s;
      const env = 1 - anchor;
      const tailW = (1 - s) * (1 - s);
      const wSlow = osc(t, 1, ph - s * 0.75);
      const wMid = osc(t, 2, ph + 0.2 - s * 0.9);
      const wFast = osc(t, 4, ph - s * 1.15);
      const wTrem = osc(t, 6, ph + 0.15 - s * 1.4);

      dx =
        anchor * nx +
        env *
          mix(
            2.2 * wSlow + 0.9 * wMid - side * 0.8 * tug,
            2.2 * wFast + 1.0 * wTrem + side * 2.0 * yank,
            hot,
          ) +
        tailW * mix(1.4 * wMid, 2.0 * wFast, hot);
      dy =
        anchor * ny +
        env *
          mix(
            1.1 * osc(t, 1, ph + 0.25 - s * 0.8),
            1.3 * osc(t, 4, ph + 0.3 - s * 1.1) + 0.65 * wTrem,
            hot,
          );
      dz =
        anchor * nz +
        env *
          mix(
            1.6 * osc(t, 1, ph + 0.4 - s * 0.85),
            1.8 * osc(t, 3, ph - s * 1.1) + 0.8 * wTrem + 1.2 * yank,
            hot,
          );
    } else {
      const f = (i - neckIdx) / (last - neckIdx);
      const bow = Math.sin(Math.PI * f);
      dx =
        nx +
        (hx - nx) * f +
        bow * side * mix(1.1 * osc(t, 1, ph + 0.1), 1.8 * yank + 0.9 * osc(t, 5, ph), hot);
      dy =
        ny +
        (hy - ny) * f +
        bow * mix(0.6 * osc(t, 2, ph), 1.1 * yank + 0.7 * osc(t, 6, ph), hot);
      dz =
        nz +
        (hz - nz) * f +
        bow * mix(0.7 * osc(t, 1, ph + 0.3), 1.5 * yank + 0.6 * osc(t, 5, ph + 0.2), hot);
    }
    pose.move(prefix + i, dx - prevX, dy - prevY, dz - prevZ);
    prevX = dx;
    prevY = dy;
    prevZ = dz;
  }
}

export function animate(pose: Pose, t: number, hot: number): void {
  const yank = hot * (bump(t, 1.4, 1.1) + bump(t, 4.2, 1.1));
  const tug = osc(t, 1);
  const slide = osc(t, 2, 0.15);
  const struggle = osc(t, 3);
  const shakeA = osc(t, 6);
  const shakeB = osc(t, 6, 0.35);

  // Shared displacements for the two locked bite pairs:
  // top = Neck A + Lock A + Head B; bot = Neck B + Lock B + Head A.
  const topX = mix(-2.6 * tug - 0.8 * slide, -2.4 * yank - 2.0 * struggle + 0.75 * shakeA, hot);
  const topY = mix(0.85 * tug + 0.55 * osc(t, 1, 0.25), 2.1 * yank + 0.8 * osc(t, 4) + 0.55 * shakeB, hot);
  const topZ = mix(0.6 * osc(t, 1, 0.3) + 0.4 * slide, 1.6 + 3.2 * yank + 0.65 * osc(t, 5), hot);

  const botX = mix(-2.2 * tug + 0.9 * slide, 2.4 * yank + 2.0 * struggle + 0.75 * shakeB, hot);
  const botY = mix(-0.75 * tug - 0.5 * osc(t, 1, 0.25), -1.6 * yank - 0.75 * osc(t, 4) + 0.55 * shakeA, hot);
  const botZ = mix(-0.6 * osc(t, 1, 0.3) - 0.4 * slide, 1.6 + 3.2 * yank - 0.65 * osc(t, 5), hot);

  deformEel(pose, 'a', NECK_A_IDX, topX, topY, topZ, botX, botY, botZ, -1, t, hot, yank, tug);
  deformEel(pose, 'b', NECK_B_IDX, botX, botY, botZ, topX, topY, topZ, 1, t, hot, yank, tug);

  // Padlocks creak under calm tug-of-war and rattle violently when agitated
  pose.turn(
    'lockA',
    mix(0.06 * tug + 0.04 * osc(t, 2), 0.25 * shakeA + 0.12 * osc(t, 5), hot),
    mix(0.03 * osc(t, 1, 0.2), 0.08 * osc(t, 4, 0.1), hot),
    mix(0.03 * slide, 0.08 * shakeB, hot),
  );
  pose.turn(
    'lockB',
    mix(-0.06 * tug - 0.04 * osc(t, 2, 0.3), 0.25 * shakeB - 0.12 * osc(t, 5, 0.25), hot),
    mix(-0.03 * osc(t, 1, 0.7), 0.08 * osc(t, 4, 0.6), hot),
    mix(-0.03 * slide, 0.08 * shakeA, hot),
  );

  // Heads strain and roll around the shackle axis without losing their grip; jaws clench tightly
  pose.turn(
    'headA',
    mix(0.06 * osc(t, 1, 0.1), 0.18 * shakeA + 0.08 * yank, hot),
    mix(0.04 * tug, 0.06 * struggle, hot),
    mix(0.03 * osc(t, 2), 0.06 * osc(t, 4), hot),
  );
  pose.turn(
    'headB',
    mix(-0.06 * osc(t, 1, 0.6), 0.18 * shakeB - 0.08 * yank, hot),
    mix(0.04 * tug, -0.06 * struggle, hot),
    mix(-0.03 * osc(t, 2, 0.4), 0.06 * osc(t, 4, 0.5), hot),
  );
  pose.turn('jawA', 0, 0, mix(0.035 * (0.5 + 0.5 * osc(t, 2)), 0.065 * (0.5 + 0.5 * osc(t, 5)), hot));
  pose.turn('jawB', 0, 0, -mix(0.035 * (0.5 + 0.5 * osc(t, 2, 0.5)), 0.065 * (0.5 + 0.5 * osc(t, 5, 0.4)), hot));

  // Independent blinks per eel + agitated eye glare
  const blinkA = Math.min(1, bump(t, 1.8, 0.34) + bump(t, 4.9, 0.34));
  const blinkB = Math.min(1, bump(t, 0.7, 0.36) + bump(t, 3.5, 0.36));
  const flare = 1 + 0.16 * hot + 0.08 * yank;
  for (const side of ['_L', '_R']) {
    pose.size('eyeA' + side, 1, flare * (1 - 0.88 * blinkA), flare);
    pose.size('eyeB' + side, 1, flare * (1 - 0.88 * blinkB), flare);
  }

  // Trailing whisker-cable feelers flutter in the current
  pose.turn(
    'whiskA',
    mix(0.08 * osc(t, 2), 0.18 * osc(t, 5), hot),
    mix(0.1 * osc(t, 1, 0.3), 0.22 * osc(t, 4), hot),
    0,
  );
  pose.turn(
    'whiskB',
    mix(0.08 * osc(t, 2, 0.5), 0.18 * osc(t, 5, 0.4), hot),
    mix(0.1 * osc(t, 1, 0.8), 0.22 * osc(t, 4, 0.5), hot),
    0,
  );

  // Central deadlock warning core drifts with the knot and flashes faster when agitated
  pose.move('coreRing', 0.35 * (topX + botX), 0.18 * (topY + botY), 0.25 * (topZ + botZ));
  pose.turn(
    'coreRing',
    mix(0.2 * osc(t, 1), 0.45 * osc(t, 3), hot),
    mix(0.35 * osc(t, 1, 0.25), 0.8 * osc(t, 4), hot),
    mix(0.25 * osc(t, 2), 0.65 * osc(t, 5), hot),
  );
  const pulse = mix(1 + 0.16 * osc(t, 2), 1.08 + 0.34 * osc(t, 4) + 0.15 * yank, hot);
  pose.size('coreGem', pulse);
  pose.turn('coreGem', 0, mix(0.6 * osc(t, 1), 1.4 * osc(t, 3), hot), 0);
}
