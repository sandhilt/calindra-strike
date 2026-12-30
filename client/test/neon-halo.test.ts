import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { SPECIMEN_NAMES } from '../../shared/src/base/specimens.ts';
import { installFakeDocument } from './fake-document.ts';
import { SpecimenView } from '../src/game/render/creatures/specimen-view.ts';

installFakeDocument();

const BUG = SPECIMEN_NAMES.indexOf('System Bug');
const haloOf = (view: SpecimenView) => view.group.getObjectByName('creature-halo');

function agitated(view: SpecimenView): void {
  for (let frame = 0; frame < 120; frame++) view.update(frame / 30, 1 / 30, 1);
}

test('every creature glows when agitated, and only with shells to draw it', () => {
  const view = new SpecimenView({ x: 0, y: 0, z: 0 });
  view.show(BUG);
  assert.equal(haloOf(view), undefined, 'nothing is built before a tier asks for it');
  view.setHalo(4);
  view.update(0, 1 / 30, 0);
  assert.equal(haloOf(view)?.visible, false, 'calm, it does not glow');
  agitated(view);
  assert.equal(haloOf(view)?.visible, true);
  view.setHalo(0);
  assert.equal(haloOf(view), undefined);
  view.setHalo(4);
  SPECIMEN_NAMES.forEach((name, index) => {
    view.show(index);
    agitated(view);
    assert.equal(haloOf(view)?.visible, true, name);
  });
  view.dispose();
});

test('the halo frees its buffers once when the creature changes', () => {
  const view = new SpecimenView({ x: 0, y: 0, z: 0 });
  view.setHalo(4);
  view.show(BUG);
  const halo = haloOf(view);
  assert.ok(halo instanceof THREE.SkinnedMesh);
  let freed = 0;
  halo.geometry.addEventListener('dispose', () => freed++);
  halo.material.addEventListener('dispose', () => freed++);
  view.show(BUG + 1);
  view.dispose();
  assert.equal(freed, 2);
});
