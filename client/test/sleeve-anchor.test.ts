import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { STANCE, WEAPONS, reloadTotalTicks } from '@calindra-strike/shared';
import { ViewModel, type ViewPose } from '../src/game/render/viewmodel.ts';
import { HAND_CEILING, HAND_KNEE, handDrop, armShare, elbowInView, lowerEdgeY, reloadTurn, sleevePose, type SleeveRest } from '../src/game/render/sleeve-anchor.ts';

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

test('a sleeve keeps the size it was built with, at rest, turning and anchored', () => {
  const built: SleeveRest = { ...REST, width: 3.8, height: 3.6 };
  const out = scratch();
  for (const share of [0, 0.5, 1]) {
    sleevePose(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-20, -30, -30), share, built, out);
    assert.deepEqual(out.scale.toArray(), [3.8, 3.6, REST.depth]);
  }
});

test('a fully anchored sleeve starts at the wrist and points at the elbow', () => {
  const wrist = new THREE.Vector3(1, 2, 3);
  const elbow = new THREE.Vector3(-10, -20, -30);
  const out = scratch();
  sleevePose(wrist, elbow, 1, REST, out);
  const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(out.quaternion);
  assert.ok(direction.distanceTo(elbow.clone().sub(wrist).normalize()) < 1e-9, 'points from the wrist to the elbow');
  const near = out.position.clone().addScaledVector(direction, -REST.depth / 2);
  assert.ok(near.distanceTo(wrist) < 1e-9, 'its near end is on the wrist');
});

test('the elbow anchors sit below the lower edge of the view, on both sides', () => {
  for (const side of [1, -1] as const) {
    const p = elbowInView(side, new THREE.Vector3());
    assert.ok(p.y < lowerEdgeY(-p.z), `side ${side}: elbow at y ${p.y} is inside the view`);
    assert.equal(Math.sign(p.x), side, 'out to its own side');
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
          // A stowed Corvo and its hand are not drawn.
          for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return;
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

test('seen from outside, every gun of WEAPONS keeps both elbows on the player\'s side of their wrists through its reload', (t) => {
  stubCanvas(t);
  for (const def of WEAPONS) {
    if (!def.reloadTiming) continue;
    const view = new ViewModel('#ffffff', 'high');
    // The inspector's mount: its +z is toward the player, the muzzle points down -z.
    const rig = new THREE.Group();
    view.mount(rig);
    view.setWeapon(def.id);
    const total = reloadTotalTicks(def.reloadTiming, 3);
    for (let tick = 0; tick < total; tick++) {
      view.update(poseAt(tick));
      rig.updateMatrixWorld(true);
      rig.traverseVisible((object) => {
        if (!(object instanceof THREE.Mesh) || object.name !== 'sleeve') return;
        const hand = (object.userData.glove as THREE.Object3D).getWorldPosition(new THREE.Vector3());
        const ends = [-0.5, 0.5].map((z) => object.localToWorld(new THREE.Vector3(0, 0, z)));
        const [wrist, elbow] = ends.toSorted((a, b) => a.distanceTo(hand) - b.distanceTo(hand));
        assert.ok(elbow.z > wrist.z, `${def.tag} tick ${tick}: elbow at z ${elbow.z.toFixed(1)} is toward the muzzle from its wrist at ${wrist.z.toFixed(1)}`);
      });
    }
  }
});

test('a hand that climbs too high is lowered under the ceiling, still rising and falling with its reload', () => {
  const depth = 20;
  const edge = -lowerEdgeY(depth);
  const shown = (height: number): number => height - handDrop(height * edge, depth) / edge;
  assert.equal(shown(HAND_KNEE - 0.1), HAND_KNEE - 0.1, 'a low hand stays where it is');
  let before = shown(HAND_KNEE);
  for (let height = HAND_KNEE + 0.05; height < 1; height += 0.05) {
    const now = shown(height);
    assert.ok(now > before && now < HAND_CEILING, `${height.toFixed(2)} shows at ${now.toFixed(3)}`);
    before = now;
  }
});
