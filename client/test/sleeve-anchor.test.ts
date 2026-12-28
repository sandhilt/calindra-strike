import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { STANCE, WEAPONS, reloadTotalTicks } from '@calindra-strike/shared';
import { ViewModel, type ViewPose } from '../src/game/render/viewmodel.ts';
import { ANCHORED_SLEEVE_WIDTH, armShare, elbowInView, lowerEdgeY, reloadTurn, sleevePose, type SleeveRest } from '../src/game/render/sleeve-anchor.ts';

/** Moments of a reload every gun is held to (tuning value, spread evenly over the reload). */
const MOMENTS = 40;

function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const context = {
    translate: noop, createRadialGradient: () => ({ addColorStop: noop }),
    rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, fill: noop, arc: noop,
    roundRect: noop, fillText: noop, fillRect: noop, measureText: () => ({ width: 20 }),
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
}

function poseAt(elapsed: number): ViewPose {
  return {
    speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, firing: false, onGround: true, dt: 1 / 60,
    lookDX: 0, lookDY: 0, reloadElapsed: elapsed, reloadShells: 3, deployFrac: -1, aim: 0, hidden: false,
  };
}

function scratch(): { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 } {
  return { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), scale: new THREE.Vector3(1, 1, 1) };
}

const REST: SleeveRest = {
  position: new THREE.Vector3(2.6, -7, 7.5),
  quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.62, 0.3, 0)),
  depth: 17,
};

test('a sleeve with no reload turn is put back on its rest pose exactly', () => {
  const out = scratch();
  sleevePose(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-20, -30, -30), 0, REST, out);
  assert.deepEqual(out.position.toArray(), REST.position.toArray());
  assert.deepEqual(out.quaternion.toArray(), REST.quaternion.toArray());
  assert.equal(out.scale.z, REST.depth);
  assert.deepEqual(out.scale.toArray(), [1, 1, REST.depth], 'one unit thick when the rest names no width');
});

test('a sleeve keeps the thickness it was built with, at rest and anchored', () => {
  const built: SleeveRest = { ...REST, width: 4.4, height: 4.2 };
  const out = scratch();
  sleevePose(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-20, -30, -30), 0, built, out);
  assert.deepEqual(out.scale.toArray(), [4.4, 4.2, REST.depth]);
  sleevePose(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-20, -30, -30), 1, built, out);
  assert.equal(out.scale.x, 4.4 * ANCHORED_SLEEVE_WIDTH);
  assert.equal(out.scale.y, 4.2 * ANCHORED_SLEEVE_WIDTH);
});

test('a fully anchored sleeve runs from the wrist to the elbow', () => {
  const wrist = new THREE.Vector3(1, 2, 3);
  const elbow = new THREE.Vector3(-10, -20, -30);
  const out = scratch();
  sleevePose(wrist, elbow, 1, REST, out);
  const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(out.quaternion);
  const span = elbow.clone().sub(wrist);
  assert.ok(out.position.distanceTo(wrist.clone().add(elbow).multiplyScalar(0.5)) < 1e-9, 'centred between the ends');
  assert.ok(direction.distanceTo(span.normalize()) < 1e-9, 'points from the wrist to the elbow');
  assert.ok(Math.abs(out.scale.z - wrist.distanceTo(elbow)) < 1e-9, 'as long as the arm');
  assert.equal(out.scale.x, ANCHORED_SLEEVE_WIDTH, 'narrowed to its anchored width');
  assert.equal(out.scale.y, ANCHORED_SLEEVE_WIDTH);
});

test('the elbow anchors sit below the lower edge of the view, on both sides', () => {
  for (const side of [1, -1] as const) {
    const p = elbowInView(side, new THREE.Vector3());
    assert.ok(p.y < lowerEdgeY(-p.z), `side ${side}: elbow at y ${p.y} is inside the view`);
    assert.equal(Math.sign(p.x), side);
  }
});

test('the turn of the gun sets how far a forearm follows the view', () => {
  assert.equal(armShare(0), 0);
  assert.equal(armShare(1), 1);
  assert.ok(armShare(0.01) > 0 && armShare(0.01) < 1);
  const still = { tilt: 0, gunPitch: 0, gunYaw: 0, gunRoll: 0 };
  assert.equal(reloadTurn(still, 0.2), 0);
  assert.equal(reloadTurn({ ...still, gunRoll: -1.5 }, 0.2), 1.5, 'a track roll that turns the gun upside down counts');
  assert.equal(reloadTurn({ ...still, tilt: -1 }, 0.2), 0.2, 'the tilt counts by its magnitude');
});

test('every gun of WEAPONS keeps both elbows below the lower edge through its reload, for both handedness settings', (t) => {
  stubCanvas(t);
  for (const def of WEAPONS) {
    if (!def.reloadTiming) continue;
    const total = reloadTotalTicks(def.reloadTiming, 3);
    for (const leftHanded of [false, true]) {
      const view = new ViewModel('#ffffff', 'high');
      view.setLeftHanded(leftHanded);
      view.setWeapon(def.id);
      for (let m = 0; m < MOMENTS; m++) {
        view.update(poseAt(Math.floor(((m + 0.5) * total) / MOMENTS)));
        view.scene.updateMatrixWorld(true);
        let sleeves = 0;
        view.scene.traverse((object) => {
          if (!(object instanceof THREE.Mesh) || object.name !== 'sleeve') return;
          sleeves++;
          const glove = object.userData.glove as THREE.Object3D;
          const hand = view.camera.worldToLocal(glove.getWorldPosition(new THREE.Vector3()));
          const ends = [-0.5, 0.5].map((z) => view.camera.worldToLocal(object.localToWorld(new THREE.Vector3(0, 0, z))));
          const elbow = ends.reduce((far, end) => (end.distanceTo(hand) > far.distanceTo(hand) ? end : far));
          assert.ok(elbow.y < lowerEdgeY(-elbow.z),
            `${def.tag} left=${leftHanded} moment ${m}: elbow at y ${elbow.y.toFixed(2)} is inside the view`);
        });
        assert.ok(sleeves > 0, `${def.tag}: no forearm to check`);
      }
    }
  }
});
