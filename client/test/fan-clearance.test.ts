import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type MapProp } from '@calindra-strike/shared';
import {
  BACK_PLATE_DEPTH_UNITS,
  CEILING_HUB_RADIUS,
  CLEARANCE_UNITS,
  SLAT_DEPTH,
  SLAT_HEIGHT,
  SLAT_TILT,
  VENT_BORDER_UNITS,
  boxCorners,
  ceilingBladeInnerRadius,
  rotateXYZ,
  rotorBlades,
  ventLayout,
  ventSlatCentres,
  type Vec3,
} from '../src/game/render/fan-layout.ts';
import { CEILING_BLADE_RADIUS } from '../src/game/render/fan-layout.ts';

const ANGLES = Array.from({ length: 24 }, (_, i) => (i * Math.PI * 2) / 24);
const EPS = 1e-9;

/** The rotor's corners at `angle`, scaled and placed on the hub, in the vent's frame. */
function sweptRotor(scale: number, hubZ: number, angle: number): Vec3[] {
  return rotorBlades().flatMap(boxCorners).map(([x, y, z]) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [(x * c - y * s) * scale, (x * s + y * c) * scale, hubZ + z * scale] as const;
  });
}

const zRange = (points: readonly Vec3[]) => [Math.min(...points.map((p) => p[2])), Math.max(...points.map((p) => p[2]))] as const;

/** Every wall vent of every map, with its size. */
function vents(): { map: string; prop: Extract<MapProp, { kind: 'vent' }> }[] {
  return getMaps().flatMap((map) => map.props.filter((p): p is Extract<MapProp, { kind: 'vent' }> => p.kind === 'vent').map((prop) => ({ map: map.id, prop })));
}

test('the vents of the maps are there to test', () => {
  assert.ok(vents().length > 0);
});

for (const { map, prop } of vents()) {
  test(`the fan of the ${map} vent at (${prop.x}, ${prop.y}, ${prop.z}) spins clear of its grille and back plate at every angle`, () => {
    const layout = ventLayout(prop.width, prop.height);
    const slats = ventSlatCentres(prop.height).map((y) => boxCorners({ x: 0, y, z: layout.slatZ, w: prop.width - 2 * VENT_BORDER_UNITS, h: SLAT_HEIGHT, d: SLAT_DEPTH, rot: [SLAT_TILT, 0, 0] }));
    const slatBack = Math.max(...slats.flat().map((p) => p[2]));
    const plateFront = -BACK_PLATE_DEPTH_UNITS;
    for (const angle of ANGLES) {
      const rotor = sweptRotor(layout.scale, layout.hubZ, angle);
      const [rotorFront, rotorBack] = zRange(rotor);
      // Depth: the rotor sits CLEARANCE_UNITS from the bars in front of it and from the back plate behind it.
      assert.ok(rotorFront - CLEARANCE_UNITS >= slatBack - EPS, `bars: rotor front ${rotorFront} against ${slatBack}`);
      assert.ok(rotorBack + CLEARANCE_UNITS <= plateFront + EPS, `plate: rotor back ${rotorBack} against ${plateFront}`);
      // Radius: the swept disc stays inside the opening, clear of the steel border.
      const radius = Math.max(...rotor.map(([x, y]) => Math.hypot(x, y)));
      assert.ok(radius <= layout.openingRadius + EPS, `border: tip radius ${radius} against ${layout.openingRadius}`);
    }
  });
}

const ceilingFans = getMaps().flatMap((map) => map.props.filter((p): p is Extract<MapProp, { kind: 'ceilingFan' }> => p.kind === 'ceilingFan').map((prop) => ({ map: map.id, prop })));

test('there are ceiling fans on the maps to test', () => {
  assert.ok(ceilingFans.length > 0);
});

for (const { map, prop } of ceilingFans) {
  test(`the blades of the ${map} ceiling fan at (${prop.x}, ${prop.y}, ${prop.z}) clear its hub at every angle`, () => {
    const scale = prop.radius / CEILING_BLADE_RADIUS;
    for (const angle of ANGLES) {
      // The blades turn about the vertical axis: their closest approach to the hub is the same at every angle.
      const inner = ceilingBladeInnerRadius(scale);
      assert.ok(inner > CEILING_HUB_RADIUS * scale + 0.5, `blade root ${inner} against hub ${CEILING_HUB_RADIUS * scale} at ${angle}`);
    }
  });
}

test('the rotation helper matches the three.js XYZ order', () => {
  const [x, y, z] = rotateXYZ([1, 0, 0], [0, Math.PI / 2, 0]);
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(z + 1) < 1e-9 && y === 0);
  const [, yy] = rotateXYZ([0, 1, 0], [Math.PI / 2, 0, 0]);
  assert.ok(Math.abs(yy) < 1e-9);
});
