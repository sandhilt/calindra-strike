import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BASE_HAZARDS } from '../../shared/src/maps/base/hazards.ts';
import { HAZARD_CHOICES, hazardPictures, parseHazard } from '../src/debug/scenario-hazards.ts';
import { HazardsView } from '../src/game/render/base-hazards.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

const EYE = { x: 0, y: 60, z: 0 };
const FRAME = 1 / 60;

type Drawn = THREE.Mesh | THREE.Points | THREE.LineSegments;

/** How much is drawn: one for a mesh, one for each copy of an instanced one. */
const amount = (root: THREE.Object3D): number =>
  drawn(root).reduce((sum, o) => sum + (o instanceof THREE.InstancedMesh ? o.count : 1), 0);

function drawn(root: THREE.Object3D): Drawn[] {
  const found: Drawn[] = [];
  root.traverseVisible((o) => {
    const isDrawn = o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments;
    if (!isDrawn) return;
    if (o instanceof THREE.InstancedMesh && o.count === 0) return;
    if (o.geometry.drawRange.count === 0) return;
    found.push(o);
  });
  return found;
}

test('every hazard shows something more than a base at rest, on every tier', () => {
  for (const tier of QUALITY_TIERS) {
    for (const { v } of HAZARD_CHOICES) {
      if (v === 'none') continue;
      const view = new HazardsView(BASE_HAZARDS, QUALITY[tier]);
      view.update({}, FRAME, EYE);
      const calm = amount(view.group);
      let most = 0;
      for (let s = 0; s < 6; s += FRAME * 6) {
        view.update(hazardPictures(v, BASE_HAZARDS, EYE, s), FRAME * 6, EYE);
        most = Math.max(most, amount(view.group));
      }
      assert.ok(most > calm, `${v} on ${tier}: ${most} against ${calm} at rest`);
      view.dispose();
    }
  }
});

test('no hazard writes a number that is not finite', () => {
  const view = new HazardsView(BASE_HAZARDS, QUALITY.high);
  for (const { v } of HAZARD_CHOICES) {
    for (let s = 0; s < 13; s += 0.25) view.update(hazardPictures(v, BASE_HAZARDS, EYE, s), 0.25, EYE);
    for (const o of drawn(view.group)) {
      assert.ok(Array.from(o.geometry.attributes.position.array).every(Number.isFinite), `${v}: ${o.name}`);
      if (o instanceof THREE.InstancedMesh) assert.ok(Array.from(o.instanceMatrix.array).every(Number.isFinite), `${v}: ${o.name}`);
    }
  }
  view.dispose();
});

test('the hazards add no light and no shadow', () => {
  const view = new HazardsView(BASE_HAZARDS, QUALITY.high);
  view.group.traverse((o) => {
    assert.ok(!(o instanceof THREE.Light));
    assert.equal(o.castShadow, false);
  });
  view.dispose();
});

test('dispose leaves the scene empty and can run twice', () => {
  const scene = new THREE.Scene();
  const view = new HazardsView(BASE_HAZARDS, QUALITY.performance);
  scene.add(view.group);
  view.dispose();
  view.dispose();
  assert.equal(scene.children.length, 0);
});

test('the address takes the hazards of the row and nothing else', () => {
  assert.equal(parseHazard('lava'), 'lava');
  assert.equal(parseHazard('dragon'), null);
  assert.equal(parseHazard(null), null);
});
