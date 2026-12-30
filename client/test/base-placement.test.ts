import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import * as THREE from 'three';
import { AntidoteView } from '../src/game/render/antidote.ts';
import { ALARM_SECONDS } from '../src/game/alarm.ts';
import { buildRoofSirens } from '../src/game/render/base-sirens.ts';
import { EscapePropsView } from '../src/game/render/base-escape-props.ts';
import { SceneryView } from '../src/game/render/base-scenery.ts';
import { buildProps } from '../src/game/render/props.ts';
import { QUALITY } from '../src/game/render/quality.ts';

const maps = getMaps();
const map = maps.find((m) => m.id === 'base')!;
const profile = QUALITY.performance;
const boundsOf = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object, true);
const epsilon = 0.001;

function boxAt(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0): THREE.Box3 {
  const box = new THREE.Box3(new THREE.Vector3(-w / 2, -h / 2, -d / 2), new THREE.Vector3(w / 2, h / 2, d / 2));
  return box.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z));
}

function occupants(bounds: THREE.Box3) {
  return map.boxes.filter(({ visible, solid, min, max }) => (visible || solid)
    && min.x < bounds.max.x - epsilon && max.x > bounds.min.x + epsilon
    && min.y < bounds.max.y - epsilon && max.y > bounds.min.y + epsilon
    && min.z < bounds.max.z - epsilon && max.z > bounds.min.z + epsilon);
}

test('the eight underground beacons touch their wall but stay out of map boxes', () => {
  const beacons = map.props.filter((p) => p.kind === 'alarmBeacon').filter((p) => p.y < 0);
  assert.equal(beacons.length, 8);
  for (const beacon of beacons) {
    const view = buildProps([beacon], () => undefined, profile);
    const bounds = boundsOf(view.group);
    assert.deepEqual(occupants(bounds), [], `beacon at ${beacon.x}, ${beacon.y}, ${beacon.z}`);
    const inWall = boxAt(beacon.x, beacon.y + 5, beacon.z, 22, 18, 0.02);
    assert.ok(occupants(inWall).some((box) => box.solid), 'backplate reaches its support');
    assert.ok(Math.abs(bounds.min.z - beacon.z) < epsilon || Math.abs(bounds.max.z - beacon.z) < epsilon);
  }
  const legacy = maps.find((m) => m.id === 'servidores')!.props.find((p) => p.kind === 'alarmBeacon')!;
  const bounds = boundsOf(buildProps([legacy], () => undefined, profile).group);
  assert.deepEqual(bounds.getSize(new THREE.Vector3()).toArray(), [28, 24, 28]);
});

test('six upright sirens stand on the approved roofs', () => {
  const view = buildProps(map.props.filter((p) => p.kind.startsWith('alarm')), () => undefined, profile);
  const sirens: THREE.Object3D[] = [];
  view.group.traverse((o) => { if (o.name === 'roof-siren') sirens.push(o); });
  assert.equal(sirens.length, 6);
  for (const [x, y, z] of [[-386.4, 176, -352.8], [1142.4, 192, -470.4], [-1142.4, 160, -873.6]]) {
    for (const side of [1, -1]) {
      const siren = sirens.find((o) => o.position.distanceTo(new THREE.Vector3(x * side, y, z * side)) < epsilon);
      assert.ok(siren);
      const bounds = boundsOf(siren);
      assert.ok(Math.abs(bounds.min.y - y) < epsilon);
      assert.ok(occupants(boxAt(x * side, y, z * side, 1, 0.02, 1)).some((b) => b.solid && b.max.y === y));
      assert.deepEqual(occupants(bounds), [], 'roof siren has no positive overlap with solids or scenery boxes');
    }
  }
});

const spawnFrames = map.props.filter((p) => p.kind === 'ductGrille');
for (const [location, mouths, expected] of [
  ['surface', spawnFrames.filter((p) => p.y === 0), 6],
  ['S2 and S4', spawnFrames.filter((p) => p.y === -420 || p.y === -860), 4],
  ['S1 and S3', spawnFrames.filter((p) => p.y === -200 || p.y === -640), 4],
] as const) {
  test(`${location} spawn headers sit below the solid ceiling and leave standing clearance`, () => {
    assert.equal(mouths.length, expected);
    for (const mouth of mouths) {
      const view = buildProps([mouth], () => undefined, profile);
      const top = boundsOf(view.group).max.y;
      assert.ok(top - 8 - mouth.y >= 72);
      const centre = new THREE.Vector3(0, top - 4, -2.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), mouth.yaw);
      const header = boxAt(centre.x + mouth.x, centre.y, centre.z + mouth.z, 112, 8, 5, mouth.yaw);
      assert.deepEqual(occupants(header), [], `header at ${mouth.x}, ${mouth.y}, ${mouth.z}`);
    }
  });
}

test('warning signs have clearance from authored and generated speaker cabinets', () => {
  const speakers = map.props.filter((p) => p.kind === 'speaker');
  const speakerBounds = speakers.map((p) => boundsOf(buildProps([p], () => undefined, profile).group));
  for (const sign of map.scenery!.signs) {
    const { x, y, z, yaw, width } = sign;
    const board = boxAt(x - 0.4 * Math.sin(yaw), y, z - 0.4 * Math.cos(yaw), width + 2.4, width * 0.75 + 2.4, 0.8, yaw);
    assert.ok(!speakerBounds.some((speaker) => speaker.intersectsBox(board)), sign.id);
  }
});

test('antidote cabinet backs meet their walls and the crosses face into the room', (t) => {
  const points = map.antidotes!;
  const view = new AntidoteView(points);
  t.after(() => view.dispose());
  view.group.updateMatrixWorld(true);
  for (const [i, cabinet] of view.group.children.entries()) {
    const { x, z } = points[i];
    const side = z < -1700 ? -1 : 1;
    assert.ok(occupants(boxAt(x, 100, z + side * 7, 20, 2, 0.02)).some((box) => box.solid));
    const cross = boundsOf(cabinet.children[2]).getCenter(new THREE.Vector3());
    assert.ok((cross.z - z) * side < -7);
    assert.deepEqual(occupants(boundsOf(cabinet)), []);
  }
});

test('the satellite feet and cable stay above the floor', (t) => {
  const satellite = map.rescue!.satellite;
  const view = new EscapePropsView({ satellite });
  t.after(() => view.dispose());
  const base = view.group.getObjectByName('satellite-base');
  assert.ok(base);
  const { min } = boundsOf(base);
  assert.ok(min.y >= satellite.y - epsilon, `satellite base reaches y=${min.y}`);
});

test('the fuel trailers mirror their heading', (t) => {
  const { fuelTanks } = map.rescue!;
  const view = new EscapePropsView({ fuelTanks });
  t.after(() => view.dispose());
  const tips = fuelTanks.map((_, i) => {
    const root = view.group.getObjectByName(`fuel-tank-${i}`);
    assert.ok(root);
    return root.localToWorld(new THREE.Vector3(0, 12, 61));
  });
  assert.ok(Math.abs(tips[0].z + tips[1].z) < epsilon, 'drawbars point in opposite directions');
});

test('the mine igniters retain floor under their cases', () => {
  for (const { x, y, z } of map.rescue!.partSpots.vela.filter((p) => p.y === -860)) {
    assert.ok(map.boxes.some((box) => box.solid && box.max.y === y
      && box.min.x <= x - 15 && box.max.x >= x + 15 && box.min.z <= z && box.max.z >= z));
  }
});

test('the S1 hose clears the equipment', (t) => {
  const hose = map.rescue!.partSpots.mangueira.find((p) => p.y === -200 && p.x > 0);
  assert.ok(hose);
  const view = new EscapePropsView({});
  t.after(() => view.dispose());
  const model = view.group.getObjectByName('part-mangueira');
  assert.ok(model);
  model.position.set(hose.x, hose.y, hose.z);
  assert.deepEqual(occupants(boundsOf(model)), []);
});

test('lamp mounts meet their ceilings', () => {
  for (const lamp of map.scenery!.lamps) {
    const view = new SceneryView({ lamps: [lamp] }, profile);
    const housing = view.group.getObjectByName('scenery-lamp-housings');
    assert.ok(housing);
    const top = boundsOf(housing).max.y;
    view.dispose();
    assert.ok(map.boxes.some((box) => box.solid && Math.abs(box.min.y - top) < epsilon
      && box.min.x <= lamp.x && box.max.x >= lamp.x && box.min.z <= lamp.z && box.max.z >= lamp.z), lamp.id);
  }
});

test('the roof siren rotor and beams run only during the alarm, including when switching tiers', () => {
  let now = 1000;
  const view = buildRoofSirens([{ kind: 'alarmSiren', x: 0, y: 0, z: 0 }], profile, () => now);
  assert.ok(view?.startAlarm);
  const rotor = view.object.getObjectByName('siren-rotor');
  assert.ok(rotor);
  assert.equal(rotor.rotation.y, 0);
  assert.equal(rotor.getObjectByName('siren-beams'), undefined);

  view.startAlarm(ALARM_SECONDS);
  now += 250;
  view.update(0.01, 0);
  assert.equal(rotor.rotation.y, 1.75);
  view.setQuality(QUALITY.low);
  const beams = rotor.getObjectByName('siren-beams');
  assert.ok(beams instanceof THREE.Mesh && beams.visible);
  assert.ok(Math.abs(boundsOf(beams).getCenter(new THREE.Vector3()).y - 12) < epsilon);
  const beamSize = boundsOf(beams).getSize(new THREE.Vector3());
  assert.ok(Math.abs(beamSize.y - 68 * Math.sin(3 * Math.PI / 7)) < epsilon);
  view.object.traverse((o) => assert.ok(!(o instanceof THREE.Light)));
  now += (ALARM_SECONDS * 1000) - 250;
  view.update(0.01, 0);
  assert.equal(beams.visible, false);
  const stopped = rotor.rotation.y;
  now += 2000;
  view.update(0.25, 0);
  assert.equal(rotor.rotation.y, stopped);

  view.startAlarm(ALARM_SECONDS);
  assert.equal(beams.visible, true);
  view.setQuality(profile);
  assert.equal(rotor.getObjectByName('siren-beams'), undefined);
});
