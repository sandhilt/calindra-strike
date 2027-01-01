import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { STANCE, WEAPONS, reloadTotalTicks, type WeaponDef } from '@calindra-strike/shared';
import { ViewModel, type ViewPose } from '../src/game/render/viewmodel.ts';
import { buildSingleWeapon } from '../src/game/render/weapons3d.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';
import { reloadStyle } from '../src/game/render/reload-style.ts';

/** What the player sees through a reload: the hands, the forearms and the loose rounds. */

/** Moments of a reload every gun is held to (tuning value, spread evenly over the reload). */
const MOMENTS = 60;
/** A loose round's radius as a share of its gun's bore radius (tuning values). */
const ROUND_RANGE = [0.6, 1.3] as const;
/** Nothing of a glove, a magazine or a forearm that is in the view comes nearer the eye than this, in view units (tuning value). */
const NEAREST_UNITS = 9.5;
/** A game window, wide: what is in the view is judged at this shape. */
const ASPECT = 16 / 9;
/** How much of the wrist end of a forearm may lie on the receiver it is holding, in view units (tuning value). */
const WRIST_UNITS = 6;
/** How near the gun the middle of a glove is when the hand is on it, in view units (tuning value: half a glove and a little). */
const ON_GUN_UNITS = 2;
/** No hand climbs past this height on the screen (0 the crosshair, 1 the top edge; tuning value): higher, its arm reads too long. */
const HIGHEST_HAND = 0.1;
/** The most a gun rises in one tick of its reload, in view units (tuning value). */
const HIGHEST_RISE_UNITS = 0.8;
/** Where the glove of the hand that holds a gun is built, in the gun's frame (`GRIP_HAND` in `viewmodel.ts`). */
const GRIP = new THREE.Vector3(0.2, -2, 0.6);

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

function everyReload(t: TestContext, check: (def: WeaponDef, moment: number, view: ViewModel) => void, samplesOf: (total: number) => number = () => MOMENTS): void {
  stubCanvas(t);
  for (const def of WEAPONS) {
    if (!def.reloadTiming) continue;
    const view = new ViewModel('#ffffff', 'high');
    view.camera.aspect = ASPECT;
    view.camera.updateProjectionMatrix();
    view.setWeapon(def.id);
    const total = reloadTotalTicks(def.reloadTiming, 3);
    const samples = samplesOf(total);
    for (let moment = 0; moment < samples; moment++) {
      view.update(poseAt(Math.floor(((moment + 0.5) * total) / samples)));
      view.scene.updateMatrixWorld(true);
      view.camera.updateMatrixWorld(true);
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

const inEye = (view: ViewModel, world: THREE.Vector3): THREE.Vector3 => view.camera.worldToLocal(world);
const onScreen = (view: ViewModel, eye: THREE.Vector3): THREE.Vector3 => eye.clone().applyMatrix4(view.camera.projectionMatrix);

function inView(view: ViewModel, eye: THREE.Vector3): boolean {
  const at = onScreen(view, eye);
  return eye.z < 0 && Math.abs(at.x) < 1 && Math.abs(at.y) < 1;
}

/** How near the eye the drawn, in-view part of `object` comes. */
function nearest(view: ViewModel, object: THREE.Object3D): number {
  let found = Infinity;
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || !seen(child)) return;
    const points = child.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const eye = inEye(view, new THREE.Vector3().fromBufferAttribute(points, i).applyMatrix4(child.matrixWorld));
      if (inView(view, eye)) found = Math.min(found, -eye.z);
    }
  });
  return found;
}

test('no glove, magazine or forearm comes up to the eye', (t) => {
  everyReload(t, (def, moment, view) => {
    const near = forearms(view).flatMap((arm) => [arm, arm.userData.glove as THREE.Object3D]);
    view.scene.traverse((object) => {
      if (object.userData.magazine) near.push(object);
    });
    for (const object of near) {
      const at = nearest(view, object);
      const what = object.userData.magazine ? 'magazine' : object.name || 'glove';
      assert.ok(at >= NEAREST_UNITS, `${def.tag} moment ${moment}: a ${what} is ${at.toFixed(1)} units from the eye`);
    }
  });
});

test('no hand climbs over the middle of the view, whatever its reload does', (t) => {
  everyReload(t, (def, moment, view) => {
    for (const arm of forearms(view)) {
      const at = onScreen(view, inEye(view, (arm.userData.glove as THREE.Object3D).getWorldPosition(new THREE.Vector3())));
      assert.ok(at.y <= HIGHEST_HAND, `${def.tag} moment ${moment}: a hand is at ${at.y.toFixed(2)}`);
    }
  });
});

test('a gun lowered for a high hand does not bounce back when the hand drops away', (t) => {
  const last = new Map<string, number>();
  everyReload(t, (def, moment, view) => {
    if (def.tag !== 'CORVOS') return;
    const height = view['holder'].position.y;
    const rise = height - (last.get(def.tag) ?? height);
    assert.ok(rise <= HIGHEST_RISE_UNITS, `${def.tag} tick ${moment}: the gun rises ${rise.toFixed(2)} units at once`);
    last.set(def.tag, height);
  }, (total) => total);
  assert.ok(last.has('CORVOS'));
});

test('a hand stays on the gun, in the view, through the whole reload', (t) => {
  everyReload(t, (def, moment, view) => {
    // The gun itself: everything drawn that is not a hand, a forearm or a magazine.
    const gun: THREE.Box3[] = [];
    const hands = new Set<THREE.Object3D>(forearms(view).flatMap((arm) => [arm, arm.userData.glove as THREE.Object3D]));
    view.scene.traverse((object) => {
      if (object instanceof THREE.Mesh && seen(object) && !hands.has(object) && !object.parent?.userData.magazine) gun.push(new THREE.Box3().setFromObject(object));
    });
    const holding = forearms(view).some((arm) => {
      const glove = arm.userData.glove as THREE.Object3D;
      const at = glove.getWorldPosition(new THREE.Vector3());
      if (!inView(view, inEye(view, at.clone()))) return false;
      return glove.position.equals(GRIP) || gun.some((box) => box.distanceToPoint(at) <= ON_GUN_UNITS);
    });
    assert.ok(holding, `${def.tag} moment ${moment}: no hand holds the gun`);
  });
});

/** The convex outline of points on the screen, counter-clockwise. */
function outline(points: readonly THREE.Vector3[]): THREE.Vector3[] {
  const turn = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const sorted = points.toSorted((a, b) => a.x - b.x || a.y - b.y);
  const chain = (from: readonly THREE.Vector3[]): THREE.Vector3[] => {
    const kept: THREE.Vector3[] = [];
    for (const point of from) {
      while (kept.length > 1 && turn(kept.at(-2) ?? point, kept.at(-1) ?? point, point) <= 0) kept.pop();
      kept.push(point);
    }
    return kept.slice(0, -1);
  };
  return [...chain(sorted), ...chain(sorted.toReversed())];
}

const UNIT = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5));

/**
 * Samples of the forearm's axis that lie on the receiver on screen. `overOnly` counts just those drawn over it: the arm of the hand
 * on the grip runs down behind its own gun, which the gun hides.
 */
function onReceiver(view: ViewModel, arm: THREE.Mesh, receiver: THREE.Mesh, overOnly: boolean): number {
  const corners = [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z) =>
    onScreen(view, inEye(view, receiver.localToWorld(new THREE.Vector3(x, y, z)))))));
  const shape = outline(corners);
  const wrist = inEye(view, arm.localToWorld(new THREE.Vector3(0, 0, -0.5)));
  const toBox = receiver.matrixWorld.clone().invert();
  const eyeInBox = view.camera.getWorldPosition(new THREE.Vector3()).applyMatrix4(toBox);
  let count = 0;
  for (let step = 0; step <= 48; step++) {
    const world = arm.localToWorld(new THREE.Vector3(0, 0, -0.5 + step / 48));
    const eye = inEye(view, world.clone());
    if (eye.z >= 0 || eye.distanceTo(wrist) < WRIST_UNITS) continue;
    const at = onScreen(view, eye);
    const inside = shape.every((a, i) => {
      const b = shape[(i + 1) % shape.length] ?? a;
      return (b.x - a.x) * (at.y - a.y) - (b.y - a.y) * (at.x - a.x) >= 0;
    });
    if (!inside || !inView(view, eye)) continue;
    const point = world.applyMatrix4(toBox);
    const hit = new THREE.Ray(eyeInBox, point.clone().sub(eyeInBox).normalize()).intersectBox(UNIT, new THREE.Vector3());
    if (overOnly && !(hit && hit.distanceTo(eyeInBox) > point.distanceTo(eyeInBox))) continue;
    count++;
  }
  return count;
}

test('a forearm never crosses the receiver of its gun', (t) => {
  everyReload(t, (def, moment, view) => {
    const spec = renderSpec(def.id);
    const size = 'geometry' in spec && 'receiver' in spec.geometry ? spec.geometry.receiver : null;
    if (!size) return;
    const receivers: THREE.Mesh[] = [];
    view.scene.traverse((object) => {
      if (object instanceof THREE.Mesh && seen(object) && object.scale.x === size[0] && object.scale.y === size[1] && object.scale.z === size[2]) receivers.push(object);
    });
    assert.ok(receivers.length > 0, `${def.tag}: no receiver to check`);
    for (const arm of forearms(view)) {
      const holds = (arm.userData.glove as THREE.Object3D).position.equals(GRIP);
      for (const receiver of receivers) {
        const samples = onReceiver(view, arm, receiver, holds);
        assert.ok(samples <= 2, `${def.tag} moment ${moment} (${samples}): the ${holds ? 'gun' : 'loading'} hand's forearm is across the receiver`);
      }
    }
  });
});

type Point = { x: number; y: number };

/**
 * A forearm's two ends on the screen (normalised, -1 to 1 across the view). An end behind the eye is not drawn, so the forearm is
 * cut where it passes the eye's plane; a projection of a point behind the eye would land in the wrong place.
 */
function screenEnds(arm: THREE.Mesh, camera: THREE.PerspectiveCamera): [Point, Point] | null {
  arm.geometry.computeBoundingBox();
  const box = arm.geometry.boundingBox;
  if (!box) return null;
  const eyePlane = -camera.near;
  const cam = [box.min.z, box.max.z].map((z) =>
    new THREE.Vector3(0, 0, z).applyMatrix4(arm.matrixWorld).applyMatrix4(camera.matrixWorldInverse));
  const [a, b] = cam;
  if (a.z > eyePlane && b.z > eyePlane) return null;
  for (const [near, far] of [[a, b], [b, a]] as const) {
    if (near.z > eyePlane) near.lerp(far, (near.z - eyePlane) / (near.z - far.z));
  }
  return [a, b].map((p) => {
    const ndc = p.clone().applyMatrix4(camera.projectionMatrix);
    return { x: ndc.x, y: ndc.y };
  }) as [Point, Point];
}

/** The part of segment `a`-`b` inside the view square (Liang-Barsky), or null when none of it is. */
function clipToView(a: Point, b: Point): [Point, Point] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const edges: [number, number][] = [[-dx, a.x + 1], [dx, 1 - a.x], [-dy, a.y + 1], [dy, 1 - a.y]];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      t0 = Math.max(t0, r);
    } else {
      if (r < t0) return null;
      t1 = Math.min(t1, r);
    }
  }
  return [
    { x: a.x + t0 * dx, y: a.y + t0 * dy },
    { x: a.x + t1 * dx, y: a.y + t1 * dy },
  ];
}

const turnSign = (p: Point, q: Point, r: Point): number =>
  Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));

/** True when the two segments cross each other on the screen (a touch at an end does not count). */
function crosses(a: [Point, Point], b: [Point, Point]): boolean {
  return turnSign(a[0], a[1], b[0]) * turnSign(a[0], a[1], b[1]) < 0
    && turnSign(b[0], b[1], a[0]) * turnSign(b[0], b[1], a[1]) < 0;
}

/** The two forearms of a reload that cross where they are drawn, at each moment (`tag moment`). */
function crossingArms(t: TestContext): string[] {
  const found = new Set<string>();
  // Every tick of the reload, not a sample of it: a crossing for one tick is still a crossing.
  everyReload(t, (def, moment, view) => {
    if (reloadStyle(renderSpec(def.id).reload).kind !== 'magazine') return;
    const arms = forearms(view);
    if (arms.length !== 2) return;
    const [first, second] = arms.map((arm) => screenEnds(arm, view.camera));
    if (!first || !second) return;
    const a = clipToView(first[0], first[1]);
    const b = clipToView(second[0], second[1]);
    if (a && b && crosses(a, b)) found.add(def.tag);
  }, (total) => total);
  return [...found].sort();
}

test('the two forearms of a magazine reload never cross on screen', (t) => {
  assert.deepEqual(crossingArms(t), []);
});
