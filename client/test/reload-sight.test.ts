import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { STANCE, WEAPONS, reloadTotalTicks, type WeaponDef } from '@calindra-strike/shared';
import { ViewModel, type ViewPose } from '../src/game/render/viewmodel.ts';
import { buildSingleWeapon } from '../src/game/render/weapons3d.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

/** What the player sees through a reload: the hands, the forearms and the loose rounds. */

/** Moments of a reload every gun is held to (tuning value, spread evenly over the reload). */
const MOMENTS = 60;
/** A loose round's radius as a share of its gun's bore radius (tuning values). */
const ROUND_RANGE = [0.6, 1.3] as const;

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

function poseAt(reloadElapsed: number): ViewPose {
  return {
    speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, firing: false, onGround: true, dt: 1 / 60,
    lookDX: 0, lookDY: 0, reloadElapsed, reloadShells: 3, deployFrac: -1, aim: 0, hidden: false,
  };
}

const seen = (object: THREE.Object3D): boolean => object.visible && (object.parent === null || seen(object.parent));

/** Every forearm drawn at one moment; each is one hand. */
function forearms(view: ViewModel): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  view.scene.traverse((object) => {
    if (object instanceof THREE.Mesh && object.name === 'sleeve' && seen(object)) found.push(object);
  });
  return found;
}

function everyReload(t: TestContext, check: (def: WeaponDef, moment: number, view: ViewModel) => void): void {
  stubCanvas(t);
  for (const def of WEAPONS) {
    if (!def.reloadTiming) continue;
    const view = new ViewModel('#ffffff', 'high');
    view.setWeapon(def.id);
    const total = reloadTotalTicks(def.reloadTiming, 3);
    for (let moment = 0; moment < MOMENTS; moment++) {
      view.update(poseAt(Math.floor(((moment + 0.5) * total) / MOMENTS)));
      view.scene.updateMatrixWorld(true);
      check(def, moment, view);
    }
  }
}

test('no reload ever shows more than two hands', (t) => {
  everyReload(t, (def, moment, view) => {
    const hands = forearms(view).length;
    assert.ok(hands <= 2, `${def.tag} moment ${moment}: ${hands} hands`);
  });
});

test('a forearm keeps its length and width through the whole reload', (t) => {
  const built = new Map<THREE.Mesh, THREE.Vector3>();
  everyReload(t, (def, moment, view) => {
    for (const arm of forearms(view)) {
      const size = arm.getWorldScale(new THREE.Vector3());
      const first = built.get(arm) ?? size;
      built.set(arm, first);
      assert.ok(size.distanceTo(first) < 1e-6,
        `${def.tag} moment ${moment}: forearm is ${size.toArray().map((n) => n.toFixed(2))}, was ${first.toArray().map((n) => n.toFixed(2))}`);
    }
  });
});

/** The widest cylinder under `object`, as a radius in the gun's own units. */
function radiusOf(object: THREE.Object3D, gun: THREE.Object3D): number {
  gun.updateMatrixWorld(true);
  const gunScale = gun.getWorldScale(new THREE.Vector3()).x;
  let radius = 0;
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !(child.geometry instanceof THREE.CylinderGeometry)) return;
    const { radiusTop, radiusBottom } = child.geometry.parameters;
    radius = Math.max(radius, Math.max(radiusTop, radiusBottom) * child.getWorldScale(new THREE.Vector3()).x / gunScale);
  });
  return radius;
}

/** A box barrel is `[width, height, length, y, z]`, a round one `[radius, length, y, z]`. */
function barrelRadius(geometry: object): number {
  const [first = 0, ...rest] = 'barrel' in geometry ? geometry.barrel as readonly number[] : [];
  return rest.length === 4 ? first / 2 : first;
}

test('every loose round is as thick as its gun\'s bore', () => {
  const checked: string[] = [];
  for (const def of WEAPONS) {
    if (!def.reloadTiming) continue;
    const { rig, group } = buildSingleWeapon(def.id, 10);
    const spec = renderSpec(def.id);
    const geometry = 'geometry' in spec ? spec.geometry : {};
    const rounds = [
      rig.shellPair ? null : rig.shell, ...(rig.shellPair ?? []), rig.clipRounds, rig.casing,
      ...(rig.belt?.links.slice(0, 1) ?? []), ...(rig.drum?.loose ?? []), ...(rig.drum?.loader?.rounds ?? []),
    ].filter((round) => round !== null);
    if (rounds.length === 0) continue;
    // A drum's bore is its chamber; a box barrel's is half its width, a round barrel's its radius.
    const bore = rig.drum
      ? radiusOf(rig.drum.group.children.find((c) => c instanceof THREE.Mesh && c.position.x * c.position.x + c.position.y * c.position.y > 0.01) ?? rig.drum.group, group)
      : barrelRadius(geometry);
    for (const round of rounds) {
      const share = radiusOf(round, group) / bore;
      assert.ok(share >= ROUND_RANGE[0] && share <= ROUND_RANGE[1], `${def.tag}: a round is ${share.toFixed(2)} times its bore`);
    }
    checked.push(def.tag);
  }
  assert.ok(checked.length >= 6, `only ${checked.join(', ')} had rounds to check`);
});
