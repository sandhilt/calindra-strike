import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { SPECIMEN_NAMES } from '../../shared/src/base/specimens.ts';
import { BASE_REWARDS as places } from '../../shared/src/maps/base/rewards.ts';
import { agitation, easeAgitation, SpecimenView } from '../src/game/render/creatures/specimen-view.ts';
import { installFakeDocument } from './fake-document.ts';

installFakeDocument();

test('agitation is 0 when calm and runs from 0.55 to 1 with the reactor heat when hot', () => {
  assert.equal(agitation(false, 0.9), 0);
  assert.equal(agitation(true, 0), 0.55);
  assert.equal(agitation(true, 1), 1);
  assert.ok(Math.abs(agitation(true, 0.5) - 0.775) < 1e-9);
  assert.equal(agitation(true, 2), 1);
  assert.equal(agitation(true, -1), 0.55);
});

test('the agitation eases to its target within about a second and never overshoots', () => {
  assert.equal(easeAgitation(0.3, 0.3, 1), 0.3);
  assert.equal(easeAgitation(0.3, 1, 0), 0.3);
  const after = easeAgitation(0, 1, 1);
  assert.ok(after > 0.9 && after < 1, String(after));
  let value = 0;
  for (let i = 0; i < 600; i++) value = easeAgitation(value, 0.55, 1 / 60);
  assert.ok(value <= 0.55 && value > 0.549);
});

test('a creature is built once, replaced by the next round and disposed with its geometry', () => {
  const view = new SpecimenView(places.tank);
  assert.equal(view.shown, -1);
  view.show(3);
  const first = view.group.getObjectByName('reward-creature');
  assert.ok(first instanceof THREE.SkinnedMesh);
  assert.equal(view.shown, 3);
  view.show(3);
  assert.equal(view.group.getObjectByName('reward-creature'), first);
  let disposed = 0;
  const geometry = first.geometry;
  const skeleton = first.skeleton;
  let skeletonDisposals = 0;
  const disposeSkeleton = skeleton.dispose.bind(skeleton);
  skeleton.dispose = () => { skeletonDisposals++; disposeSkeleton(); };
  const dispose = geometry.dispose.bind(geometry);
  geometry.dispose = () => {
    disposed++;
    dispose();
  };
  view.show(9);
  assert.equal(disposed, 1);
  assert.equal(skeletonDisposals, 1);
  assert.equal(view.shown, 9);
  assert.notEqual(view.group.getObjectByName('reward-creature'), first);
  view.dispose();
  assert.equal(view.group.getObjectByName('reward-creature'), undefined);
  assert.equal(view.group.parent, null);
});

test('changing halo shells keeps its shared skeleton alive until the creature is released', () => {
  const view = new SpecimenView(places.tank);
  view.show(0);
  const creature = view.group.getObjectByName('reward-creature');
  assert.ok(creature instanceof THREE.SkinnedMesh);
  let disposals = 0;
  const disposeSkeleton = creature.skeleton.dispose.bind(creature.skeleton);
  creature.skeleton.dispose = () => { disposals++; disposeSkeleton(); };
  view.setHalo(3);
  view.setHalo(0);
  assert.equal(disposals, 0);
  view.dispose();
  assert.equal(disposals, 1);
});

test('an unknown index shows the first creature, and the plates name it on both faces', () => {
  const view = new SpecimenView(places.tank);
  view.show(-4);
  assert.equal(view.shown, 0);
  const plates = view.group.children.filter((child) => child.name === 'reward-specimen-plate');
  assert.equal(plates.length, 2);
  assert.deepEqual(plates.map((plate) => plate.rotation.y).sort(), [0, Math.PI]);
  for (const index of [SPECIMEN_NAMES.length - 1, 15]) {
    view.show(index);
    assert.equal(view.shown, index);
  }
  view.dispose();
});

test('the body drifts and the creature animates only while it is updated', () => {
  const view = new SpecimenView(places.tank);
  view.show(0);
  const body = view.group.getObjectByName('reward-specimen-body');
  assert.ok(body);
  const at = body.position.clone();
  view.update(1.5, 0.1, 0);
  assert.ok(body.position.distanceTo(at) > 0);
  view.dispose();
});
