import { THREE, taper, vec, osc, mix, bump, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Heisenbug';

const SOLID = 0x1a142b;
const SOLID2 = 0x2c2242;
const METAL = 0x404859;
const WIRE = 0x4d7b82;
const LENS = 0x898566;
const GLOW2 = 0x644578;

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

function addWire(b: Builder, p0: Point, p1: Point, r = 0.28, color = WIRE, segs = 5) {
  const a = vec(p0);
  const c = vec(p1);
  const diff = c.clone().sub(a);
  const len = diff.length();
  if (len < 0.01) return;
  const mid = a.clone().addScaledVector(diff, 0.5);
  const g = new THREE.CylinderGeometry(r, r, len, segs);
  orientY(g, diff);
  b.add(g, color, { x: mid.x, y: mid.y, z: mid.z });
}

function addNode(b: Builder, p: Point, r = 0.55, color = GLOW2): void {
  b.add(new THREE.OctahedronGeometry(r, 0), color, { x: p[0], y: p[1], z: p[2] });
}

function addWirePolyline(b: Builder, pts: readonly Point[], r = 0.3, color = WIRE, nodes = true) {
  for (let i = 0; i < pts.length - 1; i++) {
    addWire(b, pts[i], pts[i + 1], r, color);
  }
  if (nodes) {
    for (let i = 1; i < pts.length - 1; i++) {
      addNode(b, pts[i], r * 1.85, GLOW2);
    }
  }
}

function halfRingPts(y: number, radius: number, zOffset: number, zScale = 1.0, steps = 8): number[][] {
  const pts: number[][] = [];
  // Sweeps right half (x >= 0) from front (+z) through +x to back (-z)
  for (let i = 0; i <= steps; i++) {
    const phi = (i / steps) * Math.PI;
    pts.push([Math.sin(phi) * radius, y, zOffset + Math.cos(phi) * radius * zScale]);
  }
  return pts;
}

function makeLeftForewing(scale = 1.0, depth = 1.05) {
  const s = new THREE.Shape();
  s.moveTo(-2.2, 10.6);
  s.quadraticCurveTo(-15.5 * scale, 22.8 * scale, -33.2 * scale, 25.4 * scale);
  s.quadraticCurveTo(-34.6 * scale, 18.0 * scale, -29.8 * scale, 11.4 * scale);
  s.quadraticCurveTo(-24.8 * scale, 4.4 * scale, -14.2 * scale, 1.4 * scale);
  s.lineTo(-2.4, 2.0);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: false,
    curveSegments: 8,
  });
  g.translate(0, 0, -depth * 0.5);
  return g;
}

function makeLeftHindwing(scale = 1.0, depth = 0.9) {
  const s = new THREE.Shape();
  s.moveTo(-2.4, 2.0);
  s.quadraticCurveTo(-18.2 * scale, 1.2 * scale, -26.4 * scale, -6.2 * scale);
  s.quadraticCurveTo(-23.2 * scale, -14.6 * scale, -18.0 * scale, -19.2 * scale);
  // Graceful luna-moth swallowtail streamer
  s.quadraticCurveTo(-16.8 * scale, -25.4 * scale, -14.2 * scale, -30.2 * scale);
  s.quadraticCurveTo(-11.2 * scale, -24.2 * scale, -10.8 * scale, -17.4 * scale);
  s.quadraticCurveTo(-6.2 * scale, -14.8 * scale, -2.4, -10.4);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: false,
    curveSegments: 8,
  });
  g.translate(0, 0, -depth * 0.5);
  return g;
}

export function build(b: Builder): void {
  // Skeleton: central body with separate solid (left) and wire (right) halves pivoted on x = 0
  b.bone('body', [0, 5, 2.2]);
  b.bone('solid', [0, 5, 2.2], 'body');
  b.bone('wire', [0, 5, 2.2], 'body');

  // === 1. BODY (x <= 0 SOLID half-lathe | x >= 0 HOLLOW WIRE SKELETON) ===
  const bodyProfile = [
    [0.1, -21.0],
    [2.4, -18.5],
    [4.4, -13.0],
    [5.4, -6.5],
    [5.0, -0.5],
    [6.6, 5.0],
    [6.2, 10.0],
    [4.2, 12.2],
    [4.8, 14.8],
    [4.0, 17.8],
    [0.1, 19.2],
  ];

  // LEFT HALF (x <= 0): solid sculpted moth head, thorax & abdomen
  b.on('solid', () => {
    const leftBodyGeo = new THREE.LatheGeometry(
      bodyProfile.map(([r, y]) => new THREE.Vector2(r, y)),
      12,
      Math.PI,
      Math.PI,
    );
    b.add(leftBodyGeo, SOLID, { z: 2.2, sz: 0.88 });

    // Solid raised half-ring thoracic & abdominal armor ribs on the left half
    const solidBandSpecs = [
      [8.2, 6.6],
      [3.2, 6.4],
      [-2.8, 5.3],
      [-8.2, 5.3],
      [-13.6, 4.4],
    ];
    for (const [by, br] of solidBandSpecs) {
      const halfBand = new THREE.TorusGeometry(br, 0.55, 5, 10, Math.PI);
      halfBand.rotateX(Math.PI / 2);
      halfBand.rotateY(-Math.PI / 2);
      b.add(halfBand, SOLID2, { y: by, z: 2.2, sz: 0.88 });
    }

    // Flat dark midline bulkhead sealing the solid half at x = 0
    const sealShape = new THREE.Shape();
    sealShape.moveTo(0, -20.8);
    for (const [r, y] of bodyProfile) {
      sealShape.lineTo(r * 0.86, y);
    }
    for (let i = bodyProfile.length - 1; i >= 0; i--) {
      const [r, y] = bodyProfile[i];
      sealShape.lineTo(-r * 0.86, y);
    }
    sealShape.closePath();
    const sealGeo = new THREE.ExtrudeGeometry(sealShape, {
      depth: 0.36,
      bevelEnabled: false,
      curveSegments: 4,
    });
    sealGeo.rotateY(Math.PI / 2);
    b.add(sealGeo, SOLID2, { x: -0.36, z: 2.2 });
  });

  // Glowing quantum-boundary midline spine stitches right down x = 0
  b.on('body', () => {
    for (let i = 0; i <= 10; i++) {
      const y = -18 + i * 3.6;
      b.add(new THREE.BoxGeometry(0.45, 1.35, 0.85), i % 2 === 0 ? GLOW2 : METAL, {
        x: 0,
        y,
        z: 7.4 - Math.abs(y - 5) * 0.14,
      });
    }
  });

  // RIGHT HALF (x >= 0): PURE HOLLOW WIREFRAME SKELETON RIBCAGE!
  b.on('wire', () => {
    const wireRings = [
      [17.4, 4.0],
      [14.6, 4.8],
      [10.2, 6.1],
      [5.0, 6.6],
      [-0.5, 5.1],
      [-6.5, 5.4],
      [-13.0, 4.4],
      [-18.2, 2.5],
    ];
    for (let i = 0; i < wireRings.length; i++) {
      const [ry, rr] = wireRings[i];
      b.add(taper(halfRingPts(ry, rr, 2.2, 0.88, 8), 0.28, 0.28, 10, 5), WIRE);
      if (i % 2 === 1) {
        addNode(b, [rr, ry, 2.2], 0.52, GLOW2);
      }
    }
    // 4 longitudinal wireframe meridians spanning head -> thorax -> abdomen tail
    for (const phi of [0.15, Math.PI * 0.35, Math.PI * 0.65, Math.PI - 0.15]) {
      const s = Math.sin(phi);
      const c = Math.cos(phi);
      const meridian = bodyProfile.map(([r, y]) => [s * r, y, 2.2 + c * r * 0.88]);
      b.add(taper(meridian, 0.24, 0.24, 16, 4), WIRE);
    }
  });

  // === 2. EXPRESSIVE CAMERA-LENS EYES (Left SOLID barrel | Right WIREFRAME rings) ===
  const eyeY = 15.0;
  const eyeZ = 6.2;

  // LEFT EYE (x = -3.8): solid gunmetal camera lens + glowing pale-gold glass dome
  b.bone('eyeL', [-3.8, eyeY, eyeZ], 'solid');
  b.bone('irisL', [-4.05, eyeY, eyeZ + 0.95], 'eyeL');
  b.on('eyeL', () => {
    const leftBarrel = new THREE.CylinderGeometry(2.35, 2.55, 2.4, 12);
    leftBarrel.rotateX(Math.PI / 2);
    b.add(leftBarrel, METAL, {
      x: -3.8,
      y: eyeY,
      z: eyeZ,
      ry: -0.24,
    });
    b.add(new THREE.TorusGeometry(2.35, 0.36, 5, 14), SOLID2, {
      x: -4.05,
      y: eyeY,
      z: eyeZ + 1.1,
      ry: -0.24,
    });
  });
  b.on('irisL', () => {
    b.add(new THREE.SphereGeometry(2.0, 12, 8), LENS, {
      x: -4.05,
      y: eyeY,
      z: eyeZ + 0.95,
      ry: -0.24,
      sz: 0.68,
    });
    b.add(new THREE.SphereGeometry(0.85, 8, 6), SOLID, {
      x: -4.3,
      y: eyeY,
      z: eyeZ + 2.15,
      sz: 0.45,
    });
    b.add(new THREE.OctahedronGeometry(0.45, 0), WIRE, {
      x: -4.9,
      y: eyeY + 0.75,
      z: eyeZ + 2.35,
    });
  });

  // RIGHT EYE (x = +3.8): skeletal wireframe floating concentric rings + glowing core!
  const reX = 3.8;
  b.bone('eyeR', [reX, eyeY, eyeZ], 'wire');
  b.bone('irisR', [reX + 0.35, eyeY, eyeZ + 1.25], 'eyeR');
  b.on('eyeR', () => {
    b.add(new THREE.TorusGeometry(2.45, 0.24, 5, 14), WIRE, {
      x: reX,
      y: eyeY,
      z: eyeZ - 0.3,
      ry: 0.24,
    });
    b.add(new THREE.TorusGeometry(2.2, 0.22, 5, 14), WIRE, {
      x: reX + 0.3,
      y: eyeY,
      z: eyeZ + 1.05,
      ry: 0.24,
    });
    // 4 thin wireframe struts connecting the front & rear rings
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const dx = Math.cos(a) * 2.25;
      const dy = Math.sin(a) * 2.25;
      addWire(
        b,
        [reX + dx, eyeY + dy, eyeZ - 0.3],
        [reX + 0.3 + dx * 0.92, eyeY + dy * 0.92, eyeZ + 1.15],
        0.16,
        METAL,
        4,
      );
    }
  });
  b.on('irisR', () => {
    b.add(new THREE.TorusGeometry(1.35, 0.18, 5, 12), LENS, {
      x: reX + 0.45,
      y: eyeY,
      z: eyeZ + 1.75,
      ry: 0.24,
    });
    // Floating wireframe lens core crystal
    b.add(new THREE.OctahedronGeometry(0.95, 0), LENS, {
      x: reX + 0.35,
      y: eyeY,
      z: eyeZ + 1.25,
    });
  });

  // Curled moth proboscis: solid base dissolving into glowing wire spiral
  b.on(b.bone('probL', [-0.3, 12.2, 6.4], 'solid'), () => {
    b.add(
      taper(
        [
          [-0.3, 12.2, 6.4],
          [-0.4, 9.8, 9.8],
          [0.0, 7.6, 11.4],
        ],
        0.68,
        0.38,
        8,
        5,
      ),
      SOLID2,
    );
  });
  b.on(b.bone('probR', [0.0, 7.6, 11.4], 'wire'), () => {
    b.add(
      taper(
        [
          [0.0, 7.6, 11.4],
          [0.3, 5.8, 11.0],
          [0.2, 6.2, 9.2],
          [0.1, 7.6, 9.6],
        ],
        0.3,
        0.16,
        10,
        4,
      ),
      WIRE,
    );
  });

  // === 3. FEATHERY MOTH ANTENNAE (Left SOLID | Right WIREFRAME) ===
  const leftAntPts = [
    [-2.0, 18.2, 5.0],
    [-6.6, 23.6, 6.6],
    [-12.8, 27.2, 5.8],
    [-17.4, 28.4, 3.8],
  ];
  b.chain('antL', leftAntPts, 3, 'solid');
  b.along('antL', null, () => {
    b.add(taper(leftAntPts, 0.72, 0.22, 12, 5), SOLID2);
  });
  const leftAntCurve = new THREE.CatmullRomCurve3(leftAntPts.map((p) => vec(p)));
  for (let i = 1; i <= 6; i++) {
    const u = i * 0.14;
    const p = leftAntCurve.getPointAt(u);
    const len = 3.2 - u * 1.4;
    b.along('antL', u, () => {
      addWire(b, [p.x, p.y, p.z], [p.x - len * 0.6, p.y + len * 0.9, p.z + 0.6], 0.24, i % 2 === 0 ? GLOW2 : SOLID, 4);
    });
  }

  // Right wireframe antenna pivoted at each polyline vertex so wire segments stay locked at joints
  const rightAntPts = leftAntPts.map(([x, y, z]) => [-x, y, z]);
  b.bone('antR0', rightAntPts[0], 'wire');
  b.bone('antR1', rightAntPts[1], 'antR0');
  b.bone('antR2', rightAntPts[2], 'antR1');
  for (let i = 0; i < rightAntPts.length - 1; i++) {
    b.on('antR' + i, () => {
      addWire(b, rightAntPts[i], rightAntPts[i + 1], 0.24, WIRE);
      if (i > 0) addNode(b, rightAntPts[i], 0.24 * 1.85, GLOW2);
    });
  }
  const rightAntCurve = new THREE.CatmullRomCurve3(rightAntPts.map((p) => vec(p)));
  for (let i = 1; i <= 6; i++) {
    const u = i * 0.14;
    const p = rightAntCurve.getPointAt(u);
    const len = 3.2 - u * 1.4;
    const tip = [p.x + len * 0.6, p.y + len * 0.9, p.z + 0.6];
    const seg = u < 0.37 ? 0 : u < 0.74 ? 1 : 2;
    b.on('antR' + seg, () => {
      addWire(b, [p.x, p.y, p.z], tip, 0.16, WIRE, 4);
      addNode(b, tip, 0.36, GLOW2);
    });
  }

  // === 4. LEFT WINGS (SOLID MOTH WINGS WITH EYE-SPOT & CIRCUIT VEINS) ===
  const wingZ = -0.6;
  const wingTilt = 0.2; // Sweep wings slightly backward (-z) toward tips
  const wingPt = (x: number, y: number, zLocal = 0) => [
    x * Math.cos(wingTilt),
    y,
    wingZ - Math.abs(x) * Math.sin(wingTilt) + zLocal,
  ];

  // Solid left forewing (ry = -wingTilt sweeps x < 0 backward into -z)
  b.on(b.bone('wingLF', [-2.4, 6.3, wingZ - 0.4], 'solid'), () => {
    b.add(makeLeftForewing(1.0, 1.05), SOLID, { z: wingZ, ry: -wingTilt });
    b.add(makeLeftForewing(0.86, 1.25), SOLID2, { x: -1.4, y: 1.6, z: wingZ + 0.15, ry: -wingTilt });

    // Armored leading-edge spar on left forewing
    b.add(
      taper(
        [wingPt(-3.0, 10.6, 0.8), wingPt(-16.5, 19.6, 0.8), wingPt(-32.4, 24.8, 0.6)],
        0.85,
        0.32,
        12,
        5,
      ),
      METAL,
    );

    // Hypnotic glowing moth eye-spot on solid left forewing
    const spotL = wingPt(-20.4, 13.8, 0.85);
    const spotOuter = new THREE.CylinderGeometry(2.6, 2.6, 0.45, 14);
    spotOuter.rotateX(Math.PI / 2);
    b.add(spotOuter, GLOW2, { x: spotL[0], y: spotL[1], z: spotL[2], ry: -wingTilt });
    const spotMid = new THREE.CylinderGeometry(1.3, 1.3, 0.58, 12);
    spotMid.rotateX(Math.PI / 2);
    b.add(spotMid, LENS, { x: spotL[0], y: spotL[1], z: spotL[2] + 0.1, ry: -wingTilt });
    const spotCore = new THREE.CylinderGeometry(0.55, 0.55, 0.7, 10);
    spotCore.rotateX(Math.PI / 2);
    b.add(spotCore, SOLID, { x: spotL[0], y: spotL[1], z: spotL[2] + 0.18, ry: -wingTilt });
  });

  // Solid left hindwing
  b.on(b.bone('wingLH', [-2.4, -4.2, wingZ - 0.75], 'solid'), () => {
    b.add(makeLeftHindwing(1.0, 0.92), SOLID, { z: wingZ - 0.35, ry: -wingTilt });
    b.add(makeLeftHindwing(0.82, 1.08), SOLID2, { x: -1.0, y: -1.2, z: wingZ - 0.2, ry: -wingTilt });

    // Glowing crescent marking on solid left hindwing
    const hindSpotL = wingPt(-15.4, -7.8, 0.65);
    b.add(new THREE.TorusGeometry(2.1, 0.45, 5, 12, Math.PI * 1.2), GLOW2, {
      x: hindSpotL[0],
      y: hindSpotL[1],
      z: hindSpotL[2],
      ry: -wingTilt,
      rz: 0.6,
    });
  });

  // === 5. RIGHT WINGS (PURE TRANSPARENT WIREFRAME SKELETON!) ===
  // Mirrored right forewing perimeter vertices
  b.on(b.bone('wingRF', [2.4, 6.3, wingZ - 0.4], 'wire'), () => {
    const rfPerim = [
      wingPt(2.4, 10.6),
      wingPt(15.5, 19.8),
      wingPt(33.0, 25.0),
      wingPt(32.2, 17.6),
      wingPt(29.0, 11.2),
      wingPt(22.4, 5.2),
      wingPt(14.0, 1.4),
      wingPt(2.6, 2.0),
    ];
    addWirePolyline(b, rfPerim, 0.34, WIRE, true);

    // Internal anatomical wireframe wing veins & cross-cell braces
    const rfRootTop = wingPt(2.8, 9.4);
    const rfRootMid = wingPt(3.0, 5.8);
    const rfMidA = wingPt(16.0, 15.2);
    const rfMidB = wingPt(15.2, 9.2);
    const rfMidC = wingPt(12.6, 4.8);
    addWire(b, rfRootTop, rfMidA, 0.26, WIRE);
    addWire(b, rfMidA, rfPerim[2], 0.22, WIRE);
    addWire(b, rfMidA, rfPerim[3], 0.22, WIRE);
    addWire(b, rfRootMid, rfMidB, 0.26, WIRE);
    addWire(b, rfMidB, rfPerim[4], 0.22, WIRE);
    addWire(b, rfMidB, rfPerim[5], 0.22, WIRE);
    addWire(b, rfRootMid, rfMidC, 0.24, WIRE);
    addWire(b, rfMidC, rfPerim[6], 0.2, WIRE);
    // Cross cell struts
    addWire(b, rfPerim[1], rfMidA, 0.2, METAL);
    addWire(b, rfMidA, rfMidB, 0.22, WIRE);
    addWire(b, rfMidB, rfMidC, 0.22, WIRE);
    addNode(b, rfMidA, 0.56, GLOW2);
    addNode(b, rfMidB, 0.56, GLOW2);
    addNode(b, rfMidC, 0.48, GLOW2);

    // Hollow wireframe eye-spot ring mirrored at (+20.4, 13.8)
    const spotR = wingPt(20.4, 13.8, 0.2);
    b.add(new THREE.TorusGeometry(3.35, 0.22, 5, 14), WIRE, {
      x: spotR[0],
      y: spotR[1],
      z: spotR[2],
      ry: wingTilt,
    });
    b.add(new THREE.TorusGeometry(1.85, 0.2, 5, 12), LENS, {
      x: spotR[0],
      y: spotR[1],
      z: spotR[2],
      ry: wingTilt,
    });
    addNode(b, spotR, 0.58, LENS);
  });

  // Mirrored right hindwing wireframe perimeter + luna swallowtail
  b.on(b.bone('wingRH', [2.6, -4.2, wingZ - 0.75], 'wire'), () => {
    const rhPerim = [
      wingPt(2.6, 2.0, -0.35),
      wingPt(16.0, 0.2, -0.35),
      wingPt(26.2, -6.2, -0.35),
      wingPt(21.4, -14.2, -0.35),
      wingPt(17.6, -19.2, -0.35),
      wingPt(14.2, -30.2, -0.35),
      wingPt(10.8, -17.4, -0.35),
      wingPt(6.0, -14.4, -0.35),
      wingPt(2.6, -10.4, -0.35),
    ];
    addWirePolyline(b, rhPerim, 0.3, WIRE, true);
    // Internal hindwing wireframe ribs
    const rhRoot = wingPt(3.0, -3.6, -0.35);
    const rhMid = wingPt(13.2, -8.4, -0.35);
    addWire(b, rhRoot, rhMid, 0.24, WIRE);
    addWire(b, rhMid, rhPerim[1], 0.2, METAL);
    addWire(b, rhMid, rhPerim[2], 0.22, WIRE);
    addWire(b, rhMid, rhPerim[3], 0.22, WIRE);
    addWire(b, rhMid, rhPerim[4], 0.2, WIRE);
    addWire(b, rhMid, rhPerim[6], 0.2, WIRE);
    addWire(b, rhPerim[4], rhPerim[6], 0.18, METAL);
    addNode(b, rhMid, 0.56, GLOW2);
    addNode(b, rhPerim[5], 0.65, LENS);
  });

  // === 6. SIX TUCKED MOTH LEGS (Left SOLID | Right WIREFRAME) ===
  const legBases = [
    [
      [-3.6, 7.6, 6.2],
      [-7.6, 5.2, 9.6],
      [-4.8, 1.8, 11.4],
    ],
    [
      [-4.2, 3.2, 6.4],
      [-8.6, 0.4, 9.8],
      [-5.6, -3.6, 11.2],
    ],
    [
      [-3.4, -1.6, 6.0],
      [-7.4, -5.0, 9.0],
      [-4.4, -9.2, 10.2],
    ],
  ];

  for (let k = 0; k < legBases.length; k++) {
    const pts = legBases[k];
    // Left solid jointed leg
    const mid01 = [
      (pts[0][0] + pts[1][0]) * 0.5,
      (pts[0][1] + pts[1][1]) * 0.5,
      (pts[0][2] + pts[1][2]) * 0.5,
    ];
    const mid12 = [
      (pts[1][0] + pts[2][0]) * 0.5,
      (pts[1][1] + pts[2][1]) * 0.5,
      (pts[1][2] + pts[2][2]) * 0.5,
    ];
    const la = b.bone('legL' + k + 'a', pts[0], 'solid');
    const lb = b.bone('legL' + k + 'b', pts[1], la);
    b.on(la, () => {
      b.add(taper([pts[0], mid01, pts[1]], 0.85, 0.55, 6, 5), SOLID2);
      b.add(new THREE.SphereGeometry(0.72, 6, 4), METAL, { x: pts[1][0], y: pts[1][1], z: pts[1][2] });
    });
    b.on(lb, () => {
      b.add(taper([pts[1], mid12, pts[2]], 0.52, 0.22, 6, 4), METAL);
    });

    // Right pure wireframe leg
    const rPts = pts.map(([x, y, z]) => [-x, y, z]);
    const ra = b.bone('legR' + k + 'a', rPts[0], 'wire');
    const rb = b.bone('legR' + k + 'b', rPts[1], ra);
    b.on(ra, () => {
      addWire(b, rPts[0], rPts[1], 0.2, WIRE, 4);
      addNode(b, rPts[1], 0.44, GLOW2);
    });
    b.on(rb, () => {
      addWire(b, rPts[1], rPts[2], 0.16, WIRE, 4);
      addNode(b, rPts[2], 0.34, WIRE);
    });
  }
}

export function animate(pose: Pose, t: number, hot: number): void {
  // Four short cosine-eased quantum glitch bursts (>= 4 frames of ease at 30 fps)
  const g1 = bump(t, 0.9, 0.34);
  const g2 = bump(t, 2.35, 0.28);
  const g3 = bump(t, 3.85, 0.36);
  const g4 = bump(t, 5.15, 0.26);
  const glitch = hot * (g1 + g2 + g3 + g4);

  // Body hover and pitch toward the glass when agitated
  pose.move(
    'body',
    mix(0.6 * osc(t, 1, 0.15), 0.35 * osc(t, 3), hot),
    mix(0.6 * osc(t, 2, 0.25), 0.5 * osc(t, 4), hot),
    mix(0.55 * osc(t, 1), 1.0 + 0.45 * osc(t, 3), hot),
  );
  pose.turn(
    'body',
    mix(0.05 * osc(t, 2), 0.08 + 0.05 * osc(t, 4), hot),
    mix(0.11 * osc(t, 1, 0.2), 0.045 * osc(t, 3), hot),
    mix(0.04 * osc(t, 1), 0.035 * osc(t, 3), hot),
  );

  // Solid and wire halves trade prominence; wire half jumps out of phase when agitated
  const swap = mix(osc(t, 1), 0.55 * osc(t, 1) + 0.45 * osc(t, 3), hot);
  const solidScale = 0.96 + 0.09 * swap;
  const wireBase = 0.96 - mix(0.09 * osc(t, 1), 0.06 * osc(t, 3), hot);
  const wireScale = wireBase + hot * (-0.13 * g1 + 0.03 * g2 - 0.15 * g3 + 0.03 * g4);
  pose.size('solid', solidScale);
  pose.size('wire', wireScale);
  pose.move(
    'wire',
    hot * (1.1 * g1 - 0.9 * g2 + 1.3 * g3 - 1.0 * g4),
    hot * (1.0 * g1 - 1.2 * g2 - 0.9 * g3 + 1.1 * g4),
    hot * (1.5 * g1 - 1.3 * g2 + 1.7 * g3 - 1.1 * g4),
  );
  pose.turn(
    'wire',
    hot * (0.06 * g1 - 0.07 * g2 + 0.05 * g3 - 0.06 * g4),
    hot * (0.14 * g1 - 0.15 * g2 + 0.12 * g3 - 0.14 * g4),
    hot * (-0.05 * g1 + 0.06 * g2 - 0.05 * g3 + 0.05 * g4),
  );

  // Wings beat slowly in calm; fast flutter + wire wing jumping out of phase when agitated
  const flapLF = mix(0.42 * osc(t, 2), 0.24 * osc(t, 2) + 0.38 * osc(t, 7), hot);
  const flapLH = mix(0.36 * osc(t, 2, -0.09), 0.2 * osc(t, 2, -0.09) + 0.32 * osc(t, 7, -0.08), hot);
  const wireJump = hot * 0.42 * (g1 - g2 + g3 - g4);
  const flapRF =
    mix(0.42 * osc(t, 2, 0.03), 0.24 * osc(t, 2, 0.18) + 0.38 * osc(t, 7, 0.36), hot) + wireJump;
  const flapRH =
    mix(0.36 * osc(t, 2, -0.06), 0.2 * osc(t, 2, 0.08) + 0.32 * osc(t, 7, 0.28), hot) + 0.85 * wireJump;

  const pitchL = mix(0.06 * osc(t, 2, 0.25), 0.08 * osc(t, 7, 0.25), hot);
  const pitchR = mix(0.06 * osc(t, 2, 0.28), 0.08 * osc(t, 7, 0.61), hot);
  pose.turn('wingLF', pitchL, flapLF, -0.04 * osc(t, 2, 0.25));
  pose.turn('wingLH', pitchL * 0.8, flapLH, -0.03 * osc(t, 2, 0.16));
  pose.turn('wingRF', pitchR, -flapRF, 0.04 * osc(t, 2, 0.28));
  pose.turn('wingRH', pitchR * 0.8, -flapRH, 0.03 * osc(t, 2, 0.19));

  // Antennae tremble continuously; wider frantic twitch and glitch snaps when agitated
  pose.wave('antL', (i, k) => {
    const sway = (0.04 + 0.03 * k) * osc(t, 2, -0.14 * i);
    const tremble =
      mix(0.025 + 0.02 * k, 0.045 + 0.035 * k, hot) * osc(t, 8, 0.17 * i) +
      mix(0.015, 0.03, hot) * osc(t, 11, -0.23 * i);
    return [sway + tremble, mix(0.04, 0.08, hot) * osc(t, 3, -0.1 * i), 0.025 * osc(t, 2, 0.2 - 0.1 * i)];
  });
  for (let i = 0; i < 3; i++) {
    const k = i / 2;
    const sway = (0.04 + 0.03 * k) * osc(t, 2, 0.12 - 0.14 * i);
    const tremble =
      mix(0.025 + 0.02 * k, 0.05 + 0.035 * k, hot) * osc(t, 9, 0.31 + 0.19 * i) +
      mix(0.015, 0.03, hot) * osc(t, 12, 0.11 - 0.21 * i);
    const snap = hot * 0.12 * (g1 - g2 + g3 - g4);
    pose.turn(
      'antR' + i,
      sway + tremble + snap,
      -mix(0.04, 0.09, hot) * osc(t, 3, 0.2 - 0.1 * i) - snap * 0.6,
      -0.025 * osc(t, 2, 0.3 - 0.1 * i),
    );
  }

  // Camera-lens eyes scan and blink slightly out of step; wire crystal spins and glitches
  const gazeY = mix(0.14 * osc(t, 1, 0.15), 0.05 * osc(t, 3), hot);
  const gazeX = mix(0.07 * osc(t, 2, 0.3), 0.05 * osc(t, 4), hot);
  pose.turn('eyeL', gazeX, gazeY, 0);
  pose.turn('eyeR', gazeX + hot * 0.1 * (g2 - g4), gazeY + hot * 0.14 * (g1 - g3), 0);

  const blinkL = Math.min(1, bump(t, 2.0, 0.32) + bump(t, 4.9, 0.3));
  const blinkR = Math.min(1, bump(t, 2.16, 0.32) + bump(t, 5.05, 0.3) + 0.85 * glitch);
  pose.size('irisL', 1, 1 - 0.88 * blinkL, 1);
  pose.size('irisR', 1 + 0.15 * glitch, 1 - 0.82 * blinkR, 1);
  pose.turn('irisR', 0, 0, 0.7 * osc(t, 2) + hot * 1.4 * osc(t, 5));

  // Proboscis uncurls and twitches
  pose.turn('probL', mix(0.08 * osc(t, 2), 0.16 * osc(t, 4), hot), 0.05 * osc(t, 1), 0);
  pose.turn('probR', mix(0.1 * osc(t, 2, 0.15), 0.22 * osc(t, 5, 0.3), hot) + 0.25 * glitch, 0, 0);

  // Six tucked moth legs knead in alternating phases; splay toward the glass when agitated
  for (let k = 0; k < 3; k++) {
    const p = k * 0.27;
    const hipL = mix(0.1 * osc(t, 2, p), -0.14 + 0.18 * osc(t, 5, p), hot);
    const kneeL = mix(0.14 * osc(t, 2, p - 0.15), -0.12 + 0.22 * osc(t, 5, p - 0.15), hot);
    pose.turn('legL' + k + 'a', hipL, mix(0.06, 0.14, hot) * osc(t, 2, p + 0.2), 0);
    pose.turn('legL' + k + 'b', kneeL, 0, 0);

    const pR = p + 0.45;
    const hipR = mix(0.1 * osc(t, 2, pR), -0.14 + 0.18 * osc(t, 5, pR + 0.25), hot) + 0.18 * glitch;
    const kneeR = mix(0.14 * osc(t, 2, pR - 0.15), -0.12 + 0.22 * osc(t, 5, pR + 0.1), hot) - 0.15 * glitch;
    pose.turn('legR' + k + 'a', hipR, -mix(0.06, 0.14, hot) * osc(t, 2, pR + 0.2), 0);
    pose.turn('legR' + k + 'b', kneeR, 0, 0);
  }
}
