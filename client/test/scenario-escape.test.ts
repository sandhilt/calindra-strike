import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type CardItem } from '@calindra-strike/shared';
import { ESCAPE_CHOICES, ScenarioEscape, explorerHelicopter, parseEscape, showCardSpots } from '../src/debug/scenario-escape.ts';
import { QUALITY } from '../src/game/render/quality.ts';

const places = getMaps().find((map) => map.id === 'base')?.rescue;

test('every moment of the fuga row builds, runs and cleans up on the performance and high tiers', () => {
  assert.ok(places);
  for (const profile of [QUALITY.performance, QUALITY.high]) {
    for (const { v } of ESCAPE_CHOICES) {
      const scene = new ScenarioEscape(places, v, profile);
      for (let i = 0; i < 5; i++) scene.update(0.5, { x: 0, y: 200, z: 400 });
      assert.ok(scene.group.children.length > 0);
      scene.dispose();
    }
  }
});

test('the helicopter comes down to the pad on KERNEL PANIC and climbs away on decolagem', () => {
  const pad = { x: 0, y: 176, z: 0 };
  const height = (choice: 'red' | 'takeoff', seconds: number): number => explorerHelicopter(choice, pad, seconds).position?.y ?? NaN;
  assert.ok(height('red', 0) > height('red', 6) && height('red', 14) === pad.y);
  assert.ok(height('takeoff', 0) === pad.y && height('takeoff', 12) > height('takeoff', 6));
});

test('only the listed escape choices are read from the URL', () => {
  assert.equal(parseEscape('fire'), 'fire');
  assert.equal(parseEscape('boat'), null);
});

test('the explorer lays one card of each colour on one of its spots', () => {
  const map = getMaps().find((m) => m.id === 'base');
  assert.ok(map);
  const laid: CardItem[] = [];
  showCardSpots({ setLyingCards: (items) => laid.push(...items) }, map);
  assert.deepEqual(laid.map(({ card }) => card).sort(), ['blue', 'master', 'red', 'sandbox', 'yellow']);
});
