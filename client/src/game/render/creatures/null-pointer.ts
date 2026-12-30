import { THREE, taper, vec, osc, mix, bump, type Builder, type Pose, type Point, type Weight } from './rig.ts';

export const name = 'Null Pointer';

const BODY = 0x10151f;
const PLATE = 0x1a2130;
const RING = 0x2e353f;
const CYAN = 0x5c868c;
const AMBER = 0x8a7440;
const CRIMSON = 0x8c2032;

/** Joints of each wing chain. */
const WING_JOINTS = 4;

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

function addBar(b: Builder, p0: Point, p1: Point, r0: number, r1: number, color: THREE.ColorRepresentation, segs = 5) {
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

/** Splits long edges, so the flat plate bends with the wing instead of folding along a few big triangles. */
function subdivide(geo: THREE.BufferGeometry, maxEdge: number) {
  const flat = geo.index ? geo.toNonIndexed() : geo, p = flat.getAttribute('position'), out: number[] = [];
  const at = (i: number): Point => [p.getX(i), p.getY(i), p.getZ(i)];
  const length = (a: Point, c: Point): number => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
  const split = (a: Point, c: Point, d: Point): void => {
    const ab = length(a, c), bc = length(c, d), ca = length(d, a), long = Math.max(ab, bc, ca);
    if (long <= maxEdge) { out.push(...a, ...c, ...d); return; }
    if (long === ab) { const m = a.map((v: number, i: number) => (v + c[i]) / 2); split(a, m, d); split(m, c, d); }
    else if (long === bc) { const m = c.map((v: number, i: number) => (v + d[i]) / 2); split(a, c, m); split(a, m, d); }
    else { const m = d.map((v: number, i: number) => (v + a[i]) / 2); split(a, c, m); split(m, c, d); }
  };
  for (let i = 0; i < p.count; i += 3) split(at(i), at(i + 1), at(i + 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

function makeArrowMantaGeo(scale: number, holeRadius: number, depth: number, holeY = 10.6) {
  const shape = new THREE.Shape();
  // Crisp cursor-arrow apex & swept stealth-manta wings (CCW)
  shape.moveTo(0, 30.5 * scale);
  shape.quadraticCurveTo(-11.5 * scale, 21.5 * scale, -29.5 * scale, 6.2 * scale);
  shape.lineTo(-31.5 * scale, 3.2 * scale);
  shape.quadraticCurveTo(-21.5 * scale, 1.8 * scale, -13.6 * scale, 3.8 * scale);
  shape.quadraticCurveTo(-9.2 * scale, 0.2 * scale, -6.8 * scale, -5.8 * scale);
  shape.lineTo(-4.0 * scale, -11.5 * scale);
  shape.lineTo(0, -13.4 * scale);
  shape.lineTo(4.0 * scale, -11.5 * scale);
  shape.lineTo(6.8 * scale, -5.8 * scale);
  shape.quadraticCurveTo(9.2 * scale, 0.2 * scale, 13.6 * scale, 3.8 * scale);
  shape.quadraticCurveTo(21.5 * scale, 1.8 * scale, 31.5 * scale, 3.2 * scale);
  shape.lineTo(29.5 * scale, 6.2 * scale);
  shape.quadraticCurveTo(11.5 * scale, 21.5 * scale, 0, 30.5 * scale);
  shape.closePath();

  // Genuine open circular void right where the face belongs
  const hole = new THREE.Path();
  hole.absarc(0, holeY, holeRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 10,
  });
  g.translate(0, 0, -depth * 0.5);
  return subdivide(g, 7);
}

export function build(b: Builder): void {
  const ringY = 10.6;
  const ringZ = 1.4;

  // Skeleton: body hub, face ring + 12 chasing lights, root-to-tip wing chains, horns, siphon + 6 tentacles
  b.bone('body', [0, ringY, ringZ]);
  b.bone('ring', [0, ringY, ringZ], 'body');
  for (const s of [-1, 1]) {
    b.chain(
      s < 0 ? 'wingL' : 'wingR',
      [
        [s * 9.0, 11.4, ringZ + 0.6],
        [s * 16.5, 8.8, ringZ + 1.4],
        [s * 24.0, 6.0, ringZ + 2.1],
        [s * 31.6, 3.2, ringZ + 2.4],
      ],
      4,
      'body',
    );
  }
  b.bone('siphon', [0, 0.5, ringZ], 'body');

  const bodyBone = b.boneIndex('body');
  const ringBone = b.boneIndex('ring');
  const wingFirst = { left: b.boneIndex('wingL0'), right: b.boneIndex('wingR0') };
  const wingWeight = (x: number): Weight => {
    const ax = Math.abs(x);
    if (ax <= 9.0) return [bodyBone, bodyBone, 0];
    const first = x < 0 ? wingFirst.left : wingFirst.right;
    const s = Math.min(WING_JOINTS, ((ax - 9.0) / (31.6 - 9.0)) * WING_JOINTS);
    const i = Math.min(WING_JOINTS - 1, Math.floor(s));
    return [i === 0 ? bodyBone : first + i - 1, first + i, s - i];
  };
  // Bind hole rim vertices to 'ring' so the face void widens cleanly with the bezel
  const mantaBind = (yOffset: number) => (geo: THREE.BufferGeometry, vi: number): Weight => {
    const pos = geo.getAttribute('position');
    const x = pos.getX(vi);
    const y = pos.getY(vi) + yOffset;
    if (Math.hypot(x, y - ringY) < 8.0) return [ringBone, ringBone, 0];
    return wingWeight(x);
  };
  const edgeBind = (geo: THREE.BufferGeometry, vi: number): Weight => wingWeight(geo.getAttribute('position').getX(vi));

  // --- Layered sculpted arrow-headed manta body with hollow face void ---
  b.scope(mantaBind(0), () => {
    b.add(makeArrowMantaGeo(1.0, 6.2, 3.8, ringY), BODY, { z: ringZ });
  });
  b.scope(mantaBind(1.4), () => {
    b.add(makeArrowMantaGeo(0.86, 7.5, 5.2, ringY - 1.4), PLATE, { y: 1.4, z: ringZ });
  });

  // Swept curved wing leading edges & organic-cyber wing ribs
  for (const s of [-1, 1]) {
    b.scope(edgeBind, () => {
      b.add(
        taper(
          [
            [0, 30.6, ringZ + 0.6],
            [s * 12.2, 20.6, ringZ + 1.8],
            [s * 24.4, 10.4, ringZ + 2.8],
            [s * 31.6, 3.2, ringZ + 2.4],
          ],
          1.25,
          0.55,
          16,
          6,
        ),
        PLATE,
      );
    });
    // Wingtip glowing nav beacon
    b.scope(() => wingWeight(s * 31.6), () => {
      b.add(new THREE.OctahedronGeometry(0.95, 0), CRIMSON, {
        x: s * 31.6,
        y: 3.2,
        z: ringZ + 2.4,
      });
    });

    // Recessed gill-vent circuit bars across each wing
    for (let i = 0; i < 3; i++) {
      const gx = s * (12.6 + i * 4.4);
      const gy = 11.4 - i * 2.2;
      b.scope(() => wingWeight(gx), () => {
        b.add(new THREE.BoxGeometry(2.6, 0.72, 4.4), RING, {
          x: gx,
          y: gy,
          z: ringZ + 0.6,
          rz: -s * 0.68,
        });
        b.add(new THREE.BoxGeometry(1.9, 0.34, 0.6), CYAN, {
          x: gx,
          y: gy,
          z: ringZ + 2.85,
          rz: -s * 0.68,
        });
      });
    }

    // Manta cephalic horn-fins framing the lower cheeks (+z)
    const hornPts = [
      [s * 10.4, 3.2, ringZ + 1.8],
      [s * 13.8, 1.4, ringZ + 6.4],
      [s * 11.6, -2.4, ringZ + 10.8],
      [s * 8.4, -5.2, ringZ + 11.6],
    ];
    const hornName = b.chain(s < 0 ? 'hornL' : 'hornR', hornPts, 2, 'body');
    b.along(hornName, null, () => {
      b.add(taper(hornPts, 1.45, 0.35, 12, 5), BODY);
    });
    b.along(hornName, 1, () => {
      b.add(new THREE.SphereGeometry(0.58, 6, 5), AMBER, {
        x: s * 8.4,
        y: -5.2,
        z: ringZ + 11.6,
      });
    });
  }

  // --- Pointed cursor-arrow spearhead crest above the empty ring ---
  b.on('body', () => {
    const spear = new THREE.ConeGeometry(3.4, 10.8, 4);
    spear.rotateY(Math.PI / 4);
    b.add(spear, PLATE, { y: 25.4, z: ringZ + 1.2, sz: 0.75 });
    // Glowing double-chevron pointer traces ("^") on the brow apex
    for (const cy of [21.6, 24.4]) {
      const w = cy > 23 ? 2.6 : 4.2;
      addBar(b, [-w, cy - 1.4, ringZ + 3.0], [0, cy + 1.2, ringZ + 3.2], 0.28, 0.28, CYAN, 5);
      addBar(b, [w, cy - 1.4, ringZ + 3.0], [0, cy + 1.2, ringZ + 3.2], 0.28, 0.28, CYAN, 5);
    }
    b.add(new THREE.OctahedronGeometry(0.9, 0), CYAN, { y: 31.0, z: ringZ + 0.8 });
  });

  // --- THE EMPTY FACE RING (NULL VOID) + 12 SMALL LIGHTS AROUND IT ---
  b.on('ring', () => {
    // Heavy machined bezel ring
    b.add(new THREE.TorusGeometry(7.25, 1.38, 8, 24), RING, { y: ringY, z: ringZ });
    // Inner crisp glowing cyan void rim (front & rear)
    b.add(new THREE.TorusGeometry(6.0, 0.34, 5, 24), CYAN, { y: ringY, z: ringZ + 1.25 });
    b.add(new THREE.TorusGeometry(6.0, 0.34, 5, 24), CYAN, { y: ringY, z: ringZ - 1.25 });
    // Outer dark recessed groove ring
    b.add(new THREE.TorusGeometry(8.55, 0.42, 5, 24), BODY, { y: ringY, z: ringZ + 0.5 });

    // 12 small luminous lights encircling the empty face ring
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const lx = Math.cos(a) * 7.35;
      const ly = ringY + Math.sin(a) * 7.35;
      const isCardinal = i % 3 === 0;
      const lightColor = isCardinal ? CRIMSON : i % 2 === 0 ? CYAN : AMBER;

      // Tiny socket housing
      b.add(new THREE.CylinderGeometry(0.82, 0.94, 0.9, 8), BODY, {
        x: lx,
        y: ly,
        z: ringZ + 1.35,
        rx: Math.PI / 2,
      });
      // Glowing sensor pip on its own bone so the ring chase runs by size
      b.on(b.bone('light' + i, [lx, ly, ringZ + 1.82], 'ring'), () => {
        b.add(new THREE.SphereGeometry(isCardinal ? 0.68 : 0.56, 8, 6), lightColor, {
          x: lx,
          y: ly,
          z: ringZ + 1.82,
        });
      });
    }

    // 4 inward-pointing crosshair/null ticks aiming into the empty center
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const dir = new THREE.Vector3(-Math.cos(a), -Math.sin(a), 0);
      const tick = new THREE.ConeGeometry(0.55, 1.8, 4);
      tick.translate(0, 0.9, 0);
      orientY(tick, dir);
      b.add(tick, RING, {
        x: Math.cos(a) * 6.05,
        y: ringY + Math.sin(a) * 6.05,
        z: ringZ + 0.4,
      });
    }

    // 4 mechanical clamp bridges anchoring the ring bezel into the wings
    for (const a of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
      b.add(new THREE.BoxGeometry(2.4, 1.3, 4.6), RING, {
        x: Math.cos(a) * 8.4,
        y: ringY + Math.sin(a) * 8.4,
        z: ringZ,
        rz: a,
      });
    }
  });

  // --- Sculpted squid siphon / tapered propulsion tail below the ring ---
  b.on('siphon', () => {
    const tailProfile = [
      [0.1, -14.8],
      [2.6, -13.6],
      [4.6, -10.4],
      [5.8, -6.2],
      [6.4, -2.4],
      [5.2, 0.0],
      [0.1, 0.5],
    ];
    b.add(
      new THREE.LatheGeometry(
        tailProfile.map(([r, y]) => new THREE.Vector2(r, y)),
        16,
      ),
      BODY,
      { y: 0.4, z: ringZ, sz: 0.78 },
    );
    // Ribbed mechanical vent collars along the squid stem
    for (const ty of [-2.4, -5.8, -9.2]) {
      const tr = ty > -4 ? 5.9 : ty > -7 ? 5.2 : 4.2;
      const band = new THREE.TorusGeometry(tr, 0.42, 4, 14);
      band.rotateX(Math.PI / 2);
      b.add(band, RING, { y: ty, z: ringZ, sz: 0.78 });
    }
    // Small glowing null-address status pips down the stem centerline
    for (const ty of [-1.0, -4.1, -7.5]) {
      b.add(new THREE.BoxGeometry(1.1, 0.5, 0.5), CYAN, { y: ty, z: ringZ + 4.7 });
    }
  });

  // --- Six flowing cyber-squid tentacles streaming downward ---
  const tentacles = [
    // Outer left whip-streamer
    {
      pts: [
        [-5.2, -9.8, ringZ + 0.6],
        [-13.4, -14.8, ringZ + 2.8],
        [-18.8, -22.2, ringZ + 0.4],
        [-14.2, -29.8, ringZ - 2.4],
        [-10.4, -32.4, ringZ - 0.6],
      ],
      r0: 1.55,
      r1: 0.3,
      tip: CYAN,
    },
    // Outer right whip-streamer
    {
      pts: [
        [5.2, -9.8, ringZ + 0.6],
        [13.4, -14.8, ringZ + 2.8],
        [18.8, -22.2, ringZ + 0.4],
        [14.2, -29.8, ringZ - 2.4],
        [10.4, -32.4, ringZ - 0.6],
      ],
      r0: 1.55,
      r1: 0.3,
      tip: CYAN,
    },
    // Mid-left ribbon tentacle
    {
      pts: [
        [-3.0, -12.4, ringZ + 1.8],
        [-7.2, -19.2, ringZ + 5.2],
        [-8.4, -26.4, ringZ + 3.8],
        [-5.2, -31.8, ringZ + 1.6],
      ],
      r0: 1.35,
      r1: 0.28,
      tip: AMBER,
    },
    // Mid-right ribbon tentacle
    {
      pts: [
        [3.0, -12.4, ringZ + 1.8],
        [7.2, -19.2, ringZ + 5.2],
        [8.4, -26.4, ringZ + 3.8],
        [5.2, -31.8, ringZ + 1.6],
      ],
      r0: 1.35,
      r1: 0.28,
      tip: AMBER,
    },
    // Inner rear-left feeler
    {
      pts: [
        [-1.8, -13.2, ringZ - 1.4],
        [-3.8, -20.0, ringZ - 5.0],
        [-1.6, -26.8, ringZ - 4.2],
        [-2.8, -31.2, ringZ - 1.8],
      ],
      r0: 1.15,
      r1: 0.24,
      tip: CRIMSON,
    },
    // Inner rear-right feeler
    {
      pts: [
        [1.8, -13.2, ringZ - 1.4],
        [3.8, -20.0, ringZ - 5.0],
        [1.6, -26.8, ringZ - 4.2],
        [2.8, -31.2, ringZ - 1.8],
      ],
      r0: 1.15,
      r1: 0.24,
      tip: CRIMSON,
    },
  ];

  for (let k = 0; k < tentacles.length; k++) {
    const t = tentacles[k];
    const name = b.chain('tent' + k, t.pts, k < 2 ? 5 : 4, 'siphon');
    b.along(name, null, () => {
      b.add(taper(t.pts, t.r0, t.r1, 18, 6), BODY);
    });
    const curve = new THREE.CatmullRomCurve3(t.pts.map((p) => vec(p)));
    for (const u of [0.32, 0.68]) {
      const p = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();
      const rad = t.r0 + (t.r1 - t.r0) * u;
      const band = new THREE.TorusGeometry(rad * 1.12, 0.22, 4, 8);
      orientZ(band, tan);
      b.along(name, u, () => {
        b.add(band, RING, { x: p.x, y: p.y, z: p.z });
      });
    }
    const end = curve.getPointAt(1);
    b.along(name, 1, () => {
      b.add(new THREE.OctahedronGeometry(0.75, 0), t.tip, { x: end.x, y: end.y, z: end.z });
    });
  }
}

const TENT_PHASE = [0, 0.42, 0.18, 0.64, 0.31, 0.82];

export function animate(pose: Pose, t: number, hot: number): void {
  const strike = hot * (bump(t, 1.75, 1.45) + bump(t, 4.65, 1.25));
  const breath = mix(osc(t, 2), osc(t, 4), hot);

  // Body hover, gaze and surge toward the glass (slight upward bias keeps tentacle tips clear of y = -36)
  pose.move(
    'body',
    mix(0.85, 0.45, hot) * osc(t, 1, 0.15),
    0.8 + mix(0.55, 0.45, hot) * osc(t, 1) + hot * 0.25 * osc(t, 3),
    mix(0.65 * osc(t, 2), 1.9 + 1.3 * strike, hot),
  );
  pose.turn(
    'body',
    mix(0.05 * osc(t, 2), 0.07 + 0.06 * strike, hot),
    mix(0.14 * osc(t, 1, 0.25), 0.05 * osc(t, 3), hot),
    mix(0.025 * osc(t, 1), 0.025 * osc(t, 3), hot),
  );
  pose.size('body', 1 + 0.02 * breath, 1, 1 + 0.08 * breath);

  // Empty face ring widens when agitated and pulses like an open aperture
  const scan = bump(t, 3.1, 0.7);
  const ringScale = mix(1 + 0.03 * osc(t, 2) + 0.035 * scan, 1.15 + 0.05 * osc(t, 4) + 0.05 * strike, hot);
  pose.size('ring', ringScale, ringScale, 1);
  pose.move('ring', 0, 0, hot * (0.45 + 0.35 * strike));

  // 12 ring lights chase in a circle by size (faster strobe when agitated)
  for (let i = 0; i < 12; i++) {
    const w1 = 0.5 + 0.5 * osc(t, 2, -i / 12);
    const w2 = 0.5 + 0.5 * osc(t, 6, -i / 12);
    const pulse = mix(w1 * w1 * w1, Math.max(w1 * w1, w2 * w2 * w2), hot);
    pose.size('light' + i, mix(0.45 + 1.15 * pulse, 0.5 + 1.45 * pulse, hot));
  }

  // Manta wings undulate root-to-tip; beat hard with a higher harmonic when agitated
  for (const s of [-1, 1]) {
    pose.wave(s < 0 ? 'wingL' : 'wingR', (i, k) => {
      const slow = osc(t, 2, -0.14 * i);
      const slowLag = osc(t, 2, -0.14 * i + 0.25);
      const fast = osc(t, 5, -0.12 * i);
      const fastLag = osc(t, 5, -0.12 * i + 0.25);
      const flap =
        mix((0.09 + 0.06 * k) * slow, (0.13 + 0.07 * k) * slow + (0.09 + 0.06 * k) * fast + 0.04, hot);
      const lift =
        mix((0.03 + 0.03 * k) * slowLag, (0.045 + 0.035 * k) * slowLag + (0.035 + 0.03 * k) * fastLag, hot);
      const twist = mix(0.035, 0.07, hot) * osc(t, 2, -0.14 * i + 0.15);
      return [twist, -s * flap, s * lift];
    });

    // Cephalic horn-fins curl gently in calm and flare forward when agitated
    pose.wave(s < 0 ? 'hornL' : 'hornR', (i, k) => {
      const p = -0.15 * i + (s > 0 ? 0.08 : 0);
      const curl = mix((0.07 + 0.06 * k) * osc(t, 2, p), -0.14 - 0.1 * strike + 0.09 * osc(t, 4, p), hot);
      const flare = s * mix(0.06 * osc(t, 2, p + 0.2), -0.12 - 0.08 * strike + 0.07 * osc(t, 5, p), hot);
      return [curl, flare, 0];
    });
  }

  // Squid siphon pumps radially in rhythm with the wings (keep y scale at 1 so tentacles stay clear of -36)
  const pump = mix(0.06 * osc(t, 2, 0.35), 0.11 * osc(t, 4, 0.35), hot);
  pose.size('siphon', 1 + pump, 1, 1 + pump);
  pose.turn(
    'siphon',
    mix(0.04 * osc(t, 2, 0.3), -0.09 - 0.07 * strike, hot),
    mix(0.08 * osc(t, 1, 0.4), 0.06 * osc(t, 3), hot),
    mix(0.02 * osc(t, 1), 0.02 * osc(t, 3), hot),
  );

  // Six tentacles trail loosely in calm; reach and lash forward (+z, negative rx) when agitated
  for (let k = 0; k < 6; k++) {
    const phase = TENT_PHASE[k];
    const side = k % 2 === 0 ? -1 : 1;
    const isOuter = k < 2;
    const reachBias = isOuter ? -0.14 : -0.18;
    const rzScale = isOuter ? 0.55 : 1;
    pose.wave('tent' + k, (i, u) => {
      const lag = phase - 0.16 * i;
      const trail = -0.015 + (0.055 + 0.07 * u) * osc(t, 1, lag);
      const reach =
        reachBias -
        0.07 * strike +
        (0.06 + 0.06 * u) * osc(t, 2, lag) +
        (0.05 + 0.05 * u) * osc(t, 5, lag);
      const swirl =
        side * mix(0.05 + 0.06 * u, 0.08 + 0.07 * u, hot) * osc(t, 2, lag + 0.15);
      const sway =
        rzScale *
        mix(
          (0.04 + 0.05 * u) * osc(t, 2, lag + 0.25),
          side * 0.03 + (0.05 + 0.05 * u) * osc(t, 4, lag + 0.2),
          hot,
        );
      return [mix(trail, reach, hot), swirl, sway];
    });
  }
}
