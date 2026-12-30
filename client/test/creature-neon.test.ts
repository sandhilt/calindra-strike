import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { SPECIMEN_NAMES } from '../../shared/src/base/specimens.ts';
import { BASE_REWARDS as places } from '../../shared/src/maps/base/rewards.ts';
import { GLASS_RADIUS } from '../src/game/render/base-reward-models.ts';
import { SPECIMENS } from '../src/game/render/creatures/index.ts';
import { NEON, NEON_SPILL, neonLevel, scare } from '../src/game/render/creatures/neon.ts';
import { Builder, LOOP } from '../src/game/render/creatures/rig.ts';
import { SpecimenView } from '../src/game/render/creatures/specimen-view.ts';
import { QUALITY } from '../src/game/render/quality.ts';
import { installFakeDocument } from './fake-document.ts';

installFakeDocument();

test('every light of every creature is a colour that creature really has, and most of the body is not a light', () => {
  assert.deepEqual(Object.keys(NEON).sort(), [...SPECIMEN_NAMES].sort());
  for (const specimen of SPECIMENS) {
    const builder = new Builder();
    specimen.build(builder);
    const { geometry } = builder.finish(new THREE.MeshBasicMaterial(), NEON[specimen.name]).mesh;
    const color = geometry.getAttribute('color'), neon = geometry.getAttribute('neon');
    const at = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => new THREE.Color(a.getX(i), a.getY(i), a.getZ(i)).getHex();
    const seen = new Set<string>();
    let lit = 0;
    for (let i = 0; i < color.count; i++) {
      const pair = NEON[specimen.name].find(([rest]) => rest === at(color, i));
      if (!pair) continue;
      lit++;
      seen.add(String(pair[0]));
      assert.equal(at(neon, i), pair[1], `${specimen.name}: a light glows in its own neon`);
    }
    assert.equal(seen.size, NEON[specimen.name].length, `${specimen.name}: a listed light is on no piece`);
    assert.ok(lit > 0 && lit < color.count * 0.7, `${specimen.name}: ${lit} of ${color.count} vertices are lights`);
  }
});

test('the System Bug keeps a dark body: no light lands on its shell, while others spill', () => {
  const spilled = (name: string) => {
    const builder = new Builder();
    SPECIMENS.find((specimen) => specimen.name === name)?.build(builder);
    const neon = builder.finish(new THREE.MeshBasicMaterial(), NEON[name], NEON_SPILL[name]).mesh.geometry.getAttribute('neon');
    return Array.from({ length: neon.count }, (_, i) => Math.max(neon.getX(i), neon.getY(i), neon.getZ(i))).filter((v) => v > 0 && v < 0.4).length;
  };
  assert.equal(spilled('System Bug'), 0);
  assert.ok(spilled('Crawler') > 0);
});

test('the neon is off when calm, stutters while it catches and is steady at the agitation a hot reactor starts with', () => {
  for (let s = 0; s < LOOP; s += 0.05) {
    assert.equal(neonLevel(0, s), 0);
    assert.equal(neonLevel(0.55, s), 1);
    assert.equal(neonLevel(1, s), 1);
  }
  const catching = Array.from({ length: 60 }, (_, i) => neonLevel(0.3, i / 60));
  assert.ok(Math.max(...catching) > 3 * Math.min(...catching), 'the lights flicker on');
});

test('a scare closes its loop, and an agitated creature lunges at the glass without going through it', () => {
  for (const hot of [0, 1]) assert.deepEqual(scare(0.5, hot), scare(0.5 + LOOP, hot));
  const v = new THREE.Vector3();
  let farthest = 0;
  for (const [index, specimen] of SPECIMENS.entries()) {
    const view = new SpecimenView(places.tank);
    view.show(index);
    for (let i = 0; i < 60; i++) view.update(0, 1, 1);
    const mesh = view.group.getObjectByName('reward-creature');
    assert.ok(mesh instanceof THREE.SkinnedMesh);
    for (let t = 0; t < LOOP; t += 0.1) {
      view.update(t, 0, 1);
      view.group.updateMatrixWorld(true);
      mesh.skeleton.update();
      for (let i = 0; i < mesh.geometry.getAttribute('position').count; i += 7) {
        view.group.worldToLocal(mesh.localToWorld(mesh.getVertexPosition(i, v)));
        const reach = Math.hypot(v.x, v.z);
        farthest = Math.max(farthest, reach);
        assert.ok(reach < GLASS_RADIUS, `${specimen.name} reaches ${reach.toFixed(1)} at ${t.toFixed(1)} s`);
      }
    }
    view.dispose();
  }
  assert.ok(farthest > 40, String(farthest));
});

test('the creature lights up with the reactor and goes dark again', () => {
  const view = new SpecimenView(places.tank);
  view.show(2);
  view.update(1, 0.1, 0);
  assert.equal(view.glow, 0);
  for (let i = 0; i < 40; i++) view.update(1 + i * 0.1, 0.1, 0.55);
  assert.ok(view.glow > 0.95);
  for (let i = 0; i < 60; i++) view.update(5 + i * 0.1, 0.1, 0);
  assert.equal(view.glow, 0);
  view.dispose();
});

test('the performance tier draws the creature without the rot and veins', () => {
  assert.equal(QUALITY.performance.neonWash, false);
});
