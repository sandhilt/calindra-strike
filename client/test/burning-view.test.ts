import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BURN_CORPSE_SECONDS } from '../src/game/burning.ts';
import { AVATAR_HEAD_Y } from '../src/game/render/avatar-proportions.ts';
import { BURN_LYING_FLAME_MAX_UNITS, BURN_LYING_FLAME_MIN_UNITS, burnFlicker, burnLyingFlameUnits } from '../src/game/render/burning-look.ts';
import { BurnView } from '../src/game/render/burning-view.ts';
import { QUALITY } from '../src/game/render/quality.ts';

/** Smoke and embers are off here: their textures need a canvas, and these tests check the flames only. */
const TIER = { ...QUALITY.high.burning, embers: 0, smoke: 0, screenTongues: 0 };
const FRAME_SECONDS = 1 / 30;
const ON_AXIS_TOLERANCE_UNITS = 1e-6;
/** The flames sit 4 units below the body's line (the flat drop in the view), so the height test allows that much. */
const GROUND_DROP_UNITS = 4;

/** A fallen body, its head along +x (`along = 'x'`) or +z (`'z'`) from its feet at the origin, as `Effects` lays a corpse. */
function lyingBody(along: 'x' | 'z'): THREE.Group {
  const root = new THREE.Group();
  if (along === 'x') root.rotation.z = -Math.PI / 2;
  else root.rotation.x = Math.PI / 2;
  return root;
}

function burnView(): { scene: THREE.Scene; view: BurnView } {
  const scene = new THREE.Scene();
  const view = new BurnView(scene, new THREE.Scene(), new THREE.PerspectiveCamera(), TIER);
  return { scene, view };
}

/** The flames' one mesh: the only mesh in the scene with the per-body attributes. */
function flameMesh(scene: THREE.Scene): THREE.Mesh {
  const mesh = scene.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.geometry.getAttribute('aBase') !== undefined);
  assert.ok(mesh, 'the flames are in the scene');
  return mesh;
}

/** Runs frames of the burn from `from` to `to` seconds, the way the client calls it, and returns the time reached. */
function runBurn(view: BurnView, from: number, to: number): number {
  let t = from;
  while (t < to - 1e-9) {
    t += FRAME_SECONDS;
    view.begin();
    view.end(FRAME_SECONDS, t);
  }
  return t;
}

function attributeOf(mesh: THREE.Mesh, name: string, size: number): Float32Array {
  const attribute = mesh.geometry.getAttribute(name) as THREE.InstancedBufferAttribute;
  const count = (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount;
  return attribute.array.slice(0, count * size) as Float32Array;
}

describe('a burning corpse', () => {
  it('keeps its fire for as long as the body lies there, then drops it', () => {
    const { scene, view } = burnView();
    const root = lyingBody('x');
    scene.add(root);
    view.addCorpse(root, BURN_CORPSE_SECONDS);
    const reached = runBurn(view, 0, BURN_CORPSE_SECONDS - 0.2);
    assert.equal(flameMesh(scene).visible, true, 'still burning just before the time is up');
    runBurn(view, reached, BURN_CORPSE_SECONDS + 0.2);
    assert.equal(flameMesh(scene).visible, false, 'out once the time is up');
  });

  it('drops its fire the moment the body leaves the scene, so it cannot burn at the origin', () => {
    const { scene, view } = burnView();
    const root = lyingBody('x');
    scene.add(root);
    view.addCorpse(root, BURN_CORPSE_SECONDS);
    const reached = runBurn(view, 0, 1);
    assert.equal(flameMesh(scene).visible, true);
    root.removeFromParent();
    runBurn(view, reached, reached + FRAME_SECONDS * 2);
    assert.equal(flameMesh(scene).visible, false);
  });

  it('lays its fire along the body as it lies, on both axes', () => {
    for (const along of ['x', 'z'] as const) {
      const { scene, view } = burnView();
      const root = lyingBody(along);
      scene.add(root);
      view.addCorpse(root, BURN_CORPSE_SECONDS);
      runBurn(view, 0, FRAME_SECONDS);
      const mesh = flameMesh(scene);
      const base = attributeOf(mesh, 'aBase', 4);
      assert.ok(base.length > 0, 'the fire has tongues');
      const body = along === 'x' ? 0 : 2;
      const across = along === 'x' ? 2 : 0;
      for (let i = 0; i < base.length; i += 4) {
        // Along the body, from the feet to the head; across it, on the line; and the ground drop only.
        assert.ok(base[i + body] >= -ON_AXIS_TOLERANCE_UNITS && base[i + body] <= AVATAR_HEAD_Y + ON_AXIS_TOLERANCE_UNITS, `along ${along} at ${base[i + body]}`);
        assert.ok(Math.abs(base[i + across]) <= ON_AXIS_TOLERANCE_UNITS, `off the axis by ${base[i + across]} on ${along}`);
        assert.ok(Math.abs(base[i + 1]) <= GROUND_DROP_UNITS + ON_AXIS_TOLERANCE_UNITS, `off the ground at ${base[i + 1]}`);
      }
    }
  });

  it('keeps its tongues low, within the lying band', () => {
    const { scene, view } = burnView();
    const root = lyingBody('x');
    scene.add(root);
    view.addCorpse(root, BURN_CORPSE_SECONDS);
    runBurn(view, 0, FRAME_SECONDS);
    const reach = attributeOf(flameMesh(scene), 'aShape', 4).filter((_, i) => i % 4 === 3);
    const lowest = BURN_LYING_FLAME_MIN_UNITS * (1 - 0.12);
    const highest = BURN_LYING_FLAME_MAX_UNITS * (1 + 0.12);
    assert.ok(reach.length > 0);
    for (const r of reach) assert.ok(r >= lowest - 1e-4 && r <= highest + 1e-4, `reach ${r} outside ${lowest}..${highest}`);
    assert.ok(Math.max(...reach) > BURN_LYING_FLAME_MIN_UNITS, 'the tallest tongue is taller than the shortest band');
  });
});

describe('lying flame height', () => {
  it('maps the shortest standing tongue to the bottom of the band and the tallest to the top', () => {
    assert.equal(burnLyingFlameUnits(23, 23, 69), BURN_LYING_FLAME_MIN_UNITS);
    assert.equal(burnLyingFlameUnits(69, 23, 69), BURN_LYING_FLAME_MAX_UNITS);
  });

  it('keeps the order of the tongues and stays inside the band', () => {
    const heights = [23, 40, 55, 69].map((h) => burnLyingFlameUnits(h, 23, 69));
    assert.deepEqual(heights, [...heights].sort((a, b) => a - b));
    for (const h of heights) assert.ok(h >= BURN_LYING_FLAME_MIN_UNITS && h <= BURN_LYING_FLAME_MAX_UNITS);
    assert.equal(burnLyingFlameUnits(100, 23, 69), BURN_LYING_FLAME_MAX_UNITS, 'clamped above the tallest');
  });

  it('a flicker stays a few per cent around 1', () => {
    for (let t = 0; t < 10; t += 0.37) assert.ok(Math.abs(burnFlicker(t, 1) - 1) <= 0.12 + 1e-9);
  });
});

describe('a tier change', () => {
  it('moves a burning corpse to the new view with the time it has left, and clears the old one', () => {
    const old = burnView();
    const root = lyingBody('x');
    old.scene.add(root);
    old.view.addCorpse(root, BURN_CORPSE_SECONDS);
    runBurn(old.view, 0, 1);
    const next = burnView();
    next.scene.add(root);
    old.view.handOver(next.view);
    old.view.dispose();
    assert.equal(old.scene.children.length, 0, 'the old fire left its scene, and the body moved to the new one');
    const reached = runBurn(next.view, 1, BURN_CORPSE_SECONDS - 0.2);
    assert.equal(flameMesh(next.scene).visible, true, 'still burning just before the first time is up');
    runBurn(next.view, reached, BURN_CORPSE_SECONDS + 0.2);
    assert.equal(flameMesh(next.scene).visible, false, 'the time did not start over');
  });

  it('builds no screen fire, embers or smoke on performance', () => {
    const scene = new THREE.Scene();
    const screen = new THREE.Scene();
    new BurnView(scene, screen, new THREE.PerspectiveCamera(), QUALITY.performance.burning);
    assert.equal(screen.children.length, 0);
    assert.equal(scene.children.length, 1, 'the one flame sheet');
  });
});
