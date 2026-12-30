import { THREE, taper, osc, mix, bump, LOOP, type Builder, type Pose, type Point } from './rig.ts';

export const name = 'Multithread';

const skin = 0x572f58, ridge = 0x9a466d, ink = 0x100e22;
const gold = 0xb29e5c, metal = 0x9eb0bd, circuit = 0x53a694, fleck = 0xac6d5d;

/** Mantle profile of the octopus as [radius, y] pairs, bottom to top. */
const PROFILE = [[0, -2], [6, 0], [7, 4], [11, 9], [14, 15], [14.4, 20], [13, 24], [10, 27], [6, 29], [0, 30]];
/** Transform of the mantle lathe. Pieces stuck to the mantle use the same one. */
const MANTLE = { y: 2, rx: -0.53 };
/** Arms that became metal cables with a plug at the tip. */
const CABLE_ARMS = [1, 4, 6];
/** Yaw of the camera eye, the same as the eye it replaces. */
const LENS_YAW = 0.45;

/** Radius of the mantle lathe at height y. */
function mantleRadius(y: number) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, y0] = PROFILE[i - 1], [r1, y1] = PROFILE[i];
    if (y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}

/** Moves a piece built flat (normal +z, up +y) onto the mantle at angle phi and height yl. */
function onMantle(geo: THREE.BufferGeometry, phi: number, yl: number) {
  const r = mantleRadius(yl) - 0.2;
  geo.rotateY(phi);
  return geo.translate(Math.sin(phi) * r, yl, Math.cos(phi) * r);
}

/** Rounded steel plate, 2*hw wide and 2*hh tall, lying in the xy plane. */
function plateGeo(hw: number, hh: number, rr: number) {
  const s = new THREE.Shape();
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr);
  s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: false, curveSegments: 4 });
  return g.translate(0, 0, -0.25);
}

/** Rivet head standing on the plate at (u, v). */
function rivetGeo(u: number, v: number) {
  return new THREE.CylinderGeometry(0.42, 0.42, 0.3, 6).rotateX(Math.PI / 2).translate(u, v, 0.4);
}

/** Circuit line that runs around the mantle at height yl, from angle phi over arc radians. */
function ringArc(yl: number, phi: number, arc: number) {
  const g = new THREE.TorusGeometry(mantleRadius(yl) - 0.1, 0.18, 4, 40, arc).rotateX(Math.PI / 2);
  const start = Math.PI / 2 - phi - arc / 2;
  return g.rotateY(-start).translate(0, yl, 0);
}

/** Black sleeve around a cable at arc-length fraction t. */
function collarGeo(path: THREE.Curve<THREE.Vector3>, t: number, radius: number) {
  const p = path.getPointAt(t), dir = path.getTangentAt(t).normalize();
  const g = new THREE.TorusGeometry(radius * 1.05, 0.22, 4, 10);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir));
  return g.translate(p.x, p.y, p.z);
}

/** Plug at the free end of a cable: a dark housing and a metal pin. */
function plugGeos(path: THREE.Curve<THREE.Vector3>): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const end = path.getPointAt(1), dir = path.getTangentAt(1).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const attach = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.applyQuaternion(q).translate(end.x, end.y, end.z);
  return [
    attach(new THREE.CylinderGeometry(1.2, 1.2, 2.4, 8).translate(0, 1.2, 0)),
    attach(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 6).translate(0, 3.1, 0)),
  ];
}

/** Right eye as a camera lens: steel barrel, ring, dark glass and a glint. */
function lens(b: Builder) {
  b.add(new THREE.CylinderGeometry(3.1, 3.3, 2.4, 16).rotateX(Math.PI / 2).rotateY(LENS_YAW).translate(10.6, 3, 12.2), metal);
  b.add(new THREE.TorusGeometry(3.2, 0.45, 6, 16).rotateY(LENS_YAW).translate(10.6, 3, 13.4), metal);
  b.add(new THREE.CylinderGeometry(2.3, 2.3, 0.5, 16).rotateX(Math.PI / 2).rotateY(LENS_YAW).translate(10.6, 3, 13.2), ink);
  b.add(new THREE.SphereGeometry(0.55, 6, 4).translate(9.4, 4.1, 13.7), circuit);
}

export function build(b: Builder): void {
  const oval = (color: THREE.ColorRepresentation, x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) =>
    b.add(new THREE.SphereGeometry(1, 10, 6), color, { x, y, z, sx, sy, sz, ry });

  b.bone('head', [0,-4,2]);
  b.bone('mantle', [0,2,0], 'head');
  b.bone('lens', [10.6,3,12.2], 'head');
  b.bone('eye', [-10.8,3,10.8], 'head');
  b.on('head', () => {
    b.on('mantle', () => {
      b.add(new THREE.LatheGeometry(PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 24), skin, MANTLE);
    });
    oval(ridge, 0, 1, 0, 8, 6, 8);
    oval(skin, 0, -4, 2, 12, 8, 11);

    b.on('mantle', () => {
      // Riveted plate on the front-left flank, with circuit arcs around the mantle
      const PLATE_PHI = -0.55, PLATE_YL = 18;
      b.add(onMantle(plateGeo(3.2, 3.6, 1.0), PLATE_PHI, PLATE_YL), metal, MANTLE);
      for (const [u, v] of [[-2.6, -2.8], [2.6, -2.8], [-2.6, 2.8], [2.6, 2.8]]) {
        b.add(onMantle(rivetGeo(u, v), PLATE_PHI, PLATE_YL), ink, MANTLE);
      }
      for (const [yl, phi, arc] of [[12.5, 0.75, 1.3], [17, 0.45, 1.0], [21.5, 0.8, 0.9]]) {
        b.add(ringArc(yl, phi, arc), circuit, MANTLE);
      }
    });

    for (const s of [-1, 1]) {
      const yaw = s * 0.45;
      oval(ridge, s * 9, 2, 6, 6, 7, 6);
      oval(ink, s * 10, 3, 9, 5.6, 5, 4, yaw);
      if (s > 0) {
        b.on('lens', () => lens(b));
      } else {
        b.on('eye', () => {
          oval(gold, s * 10.8, 3, 10.8, 4.9, 3.8, 3, yaw);
          oval(ink, s * 12, 3, 13.2, 4, 1.05, 0.85, yaw);
        });
      }
      for (const [x, y, z, r] of [[5, 22, 2, 1.3], [8, 19, 2, 1], [10, 16, 1, 0.75],
        [12, 13, -1, 1.2], [6, -4, 11, 1], [3, -6, 12, 0.6]]) {
        b.on(y > 0 ? 'mantle' : 'head', () => oval(fleck, s * x, y, z, r, r, r));
      }
    }
  });

  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * Math.PI / 4, s = Math.sin(a), c = Math.cos(a);
    const lift = [0, 9, 3, 6, 0, 8, 5, 3][i];
    const bend = s > 0 ? 1 : -1;
    const points = [[5, -6, 0], [11, -13, 0], [13, -22 + lift, 3], [20, -30 + lift, 5],
      [27, -28 + lift, 3], [29, -22 + lift, 0], [25, -20 + lift, -2], [24, -23 + lift, -1]]
      .map(([r, y, d]) => [s * r + c * d * bend, y, 2 + c * r - s * d * bend]);
    const chain = b.chain('arm' + i + '_', points, 6, 'head');
    if (CABLE_ARMS.includes(i)) {
      const cable = taper(points, 1.3, 0.7, 24, 6);
      b.along(chain, null, () => b.add(cable, metal));
      const path = cable.parameters.path;
      for (const t of [0.35, 0.7]) b.along(chain, t, () => b.add(collarGeo(path, t, 1.3 - 0.6 * t), ink));
      const [housing, pin] = plugGeos(path);
      b.along(chain, 1, () => {
        b.add(housing, ink);
        b.add(pin, metal);
      });
      continue;
    }

    const arm = taper(points, 4.6, 0.28, 24, 7);
    b.along(chain, null, () => b.add(arm, skin));
    if (c < 0) continue;
    const path = arm.parameters.path;
    for (let j = 0; j < 7; j++) {
      const t = 0.23 + j * 0.081, radius = 4.6 - 4.32 * t;
      const tangent = path.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 0, 1)).normalize();
      const normal = side.cross(tangent).normalize();
      for (const angle of [-0.44, 0.44]) {
        const axis = normal.clone().applyAxisAngle(tangent, angle);
        const { x, y, z } = path.getPointAt(t).addScaledVector(axis, radius * 0.95);
        const cup = new THREE.TorusGeometry(radius * 0.26, radius * 0.11, 3, 6);
        cup.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis));
        b.along(chain, t, () => b.add(cup, fleck, { x, y, z }));
      }
    }
  }
}

/** Loop cycles per 6 s of each arm's travelling wave, so the eight arms run at different speeds. */
const ARM_CYCLES = [1, 2, 1, 3, 2, 1, 2, 3];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Target of servo step i: a fixed sequence that repeats every LOOP. */
function servoTarget(i: number, rate: number) {
  const n = LOOP * rate, k = ((i % n) + n) % n;
  return Math.sin((2 * Math.PI * 3 * k) / n);
}

/** Stepped servo in -1..1: the target jumps `rate` times a second, holds for the first 55% of each step, then glides to the next one. */
function servo(t: number, rate: number, shift = 0) {
  const f = t * rate, i = Math.floor(f), e = clamp01((f - i - 0.55) / 0.45), glide = e * e * (3 - 2 * e);
  return mix(servoTarget(i - 1 + shift, rate), servoTarget(i + shift, rate), glide);
}

export function animate(pose: Pose, t: number, hot: number): void {
  // Mantle breath: slow and heavy when calm, deeper and quicker when agitated.
  const breath = mix(osc(t, 1), osc(t, 2), hot);
  pose.size('mantle', 1 + 0.01 * breath, 1 + mix(0.02, 0.05, hot) * breath, 1 + 0.01 * breath);

  // Head: calm, the gaze wanders; agitated, it rises and faces the glass.
  pose.move('head', 0, mix(0, 1.5, hot), 0);
  pose.turn('head',
    mix(0.05 * osc(t, 2), 0.06 + 0.03 * osc(t, 3), hot),
    mix(0.14 * osc(t, 1, 0.2), 0.04 * osc(t, 2), hot),
    mix(0.04 * osc(t, 2, 0.5), 0.1 * osc(t, 3), hot));

  // Arms: each is its own thread, a wave running from base to tip at its own speed.
  // The metal cable arms (CABLE_ARMS) step in small servo moves instead.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4, sin = Math.sin(a), cos = Math.cos(a);
    const cable = CABLE_ARMS.includes(i), n = ARM_CYCLES[i];
    pose.wave('arm' + i + '_', (j, k) => {
      const travel = -0.55 * k + 0.13 * i;
      const lift = cable ? mix(0.08, 0.16, hot) * servo(t, 3, j) : mix(0.1, 0.16, hot) * osc(t, n, travel);
      const curl = cable ? 0.05 * servo(t, 3, j + 2) : mix(0.08, 0.14, hot) * osc(t, n + 1, travel + 0.25);
      const lash = cable ? 0.08 * hot * servo(t, 6, j) : 0.1 * hot * osc(t, n + 2, travel);
      const bend = lift - 0.08 * hot; // agitated, the arms flare open
      return [bend * cos - lash, curl, -bend * sin];
    });
  }

  // Organic eye: blinks twice a loop and looks around; agitated, it stays on the glass.
  const blink = Math.min(1, bump(t, 2.4, 0.3) + bump(t, 4.9, 0.3));
  pose.size('eye', 1, 1 - 0.9 * blink, 1);
  pose.turn('eye', 0, mix(0.35 * osc(t, 1, 0.3), 0, hot), 0.08 * osc(t, 2));

  // Lens: twists around its barrel and refocuses in stepped moves; agitated, it spins faster.
  const spin = mix(0.5 * osc(t, 1, 0.5), 1.1 * osc(t, 2), hot);
  pose.bone('lens').setRotationFromAxisAngle(new THREE.Vector3(Math.sin(LENS_YAW), 0, Math.cos(LENS_YAW)), spin);
  pose.move('lens', 0, 0, mix(0.25, 0.4, hot) * servo(t, 2));
}
