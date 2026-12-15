import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { LunchTargetView } from '../src/game/render/lunch-target.ts';

describe('lunch target beacon', () => {
  it('leaves the scene when it is disposed, so a map change never keeps drawing it', () => {
    const scene = new THREE.Scene();
    const view = new LunchTargetView();
    scene.add(view.group);
    assert.equal(view.group.parent, scene);
    view.dispose();
    assert.equal(view.group.parent, null);
    assert.equal(scene.children.length, 0);
  });

  it('starts hidden and hides again when the mode has no target', () => {
    const view = new LunchTargetView();
    assert.equal(view.group.visible, false);
    view.update(null, 0);
    assert.equal(view.group.visible, false);
  });
});
