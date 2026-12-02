import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapProp } from '@calindra-strike/shared';
import * as THREE from 'three';
import { addMannequin } from '../src/game/render/prop-models.ts';
import { Parts } from '../src/game/render/prop-parts.ts';

type Figure = Extract<MapProp, { kind: 'mannequin' }>;
const OUTFIT = { top: 0xff0000, legs: 0x0000ff, trim: 0xffffff, dress: false };

function height(figure: Pick<Figure, 'x' | 'y' | 'z' | 'yaw' | 'outfit' | 'scale'>): number {
  const parts = new Parts();
  addMannequin(parts, figure);
  const geometry = parts.merge();
  assert.ok(geometry);
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox);
  return geometry.boundingBox.max.y - geometry.boundingBox.min.y;
}

test('a child mannequin is the adult model at its scale, arms included, and stands on the same floor', () => {
  const adult = height({ x: 0, y: 0, z: 0, yaw: 0, outfit: OUTFIT });
  const child = height({ x: 0, y: 0, z: 0, yaw: 0, outfit: OUTFIT, scale: 0.5 });
  assert.ok(Math.abs(child - adult / 2) < 0.01, `${child} vs ${adult / 2}`);
  const lifted = new THREE.Box3();
  const parts = new Parts();
  addMannequin(parts, { x: 10, y: 40, z: -5, yaw: 1, outfit: OUTFIT, scale: 0.5 });
  const geometry = parts.merge();
  assert.ok(geometry);
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox);
  lifted.copy(geometry.boundingBox);
  assert.ok(Math.abs(lifted.min.y - 40) < 0.01, 'the base rests at the figure height');
});
