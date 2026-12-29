import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Avatar, playerLook } from '../src/game/render/avatar.ts';

const TEAM = '#2f7fd1';
const ENEMY_PANEL = 'rgba(19,19,18,0.78)';
const LIGHT_TEXT = '#f0f0f0';
/** Corner radius of an enemy's dark box, and of a teammate's pill (half its height). */
const BOX_RADIUS = 24;
const PILL_RADIUS = 38;

/** What the stubbed canvas was asked to draw: corner radii, fill colours, text with the colour it was drawn in, chevron moves. */
interface Drawing { radii: number[]; fills: string[]; texts: { text: string; style: string }[]; moves: number }

/** A stub document whose canvas records each drawing call into a fresh `Drawing`, returned. */
function recordCanvas(t: TestContext): Drawing {
  const drawing: Drawing = { radii: [], fills: [], texts: [], moves: 0 };
  const noop = () => {};
  const context = {
    fillStyle: '', font: '', textBaseline: '',
    translate: noop, rotate: noop, beginPath: noop, closePath: noop, arc: noop, fillRect: noop, lineTo: noop,
    createRadialGradient: () => ({ addColorStop: noop }),
    roundRect(_x: number, _y: number, _w: number, _h: number, radius: number) { drawing.radii.push(radius); },
    moveTo() { drawing.moves++; },
    fill() { drawing.fills.push(this.fillStyle); },
    fillText(text: string) { drawing.texts.push({ text, style: this.fillStyle }); },
    measureText: () => ({ width: 20 }),
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ width: 0, height: 0, getContext: () => context }) },
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
  return drawing;
}

/** The brightness of a `#rrggbb` colour, 0 to 1 (a plain average, enough to tell dark text from light). */
function brightness(hex: string): number {
  const channels = [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16) / 255);
  return channels.reduce((sum, c) => sum + c, 0) / 3;
}

function tagSprite(root: THREE.Object3D): THREE.Sprite {
  let found: THREE.Sprite | null = null;
  root.traverse((o) => {
    if (o instanceof THREE.Sprite) found = o;
  });
  if (!found) throw new Error('no name tag');
  return found;
}

test('an enemy tag is the dark box with a colour dot and light text, with no chevron', (t) => {
  const drawing = recordCanvas(t);
  new Avatar('Ana', TEAM, playerLook(0, false, true));
  assert.ok(drawing.radii.includes(BOX_RADIUS), 'the box is drawn');
  assert.ok(!drawing.radii.includes(PILL_RADIUS), 'no pill');
  assert.ok(drawing.fills.includes(ENEMY_PANEL), 'the dark panel');
  assert.equal(drawing.texts.find((d) => d.text === 'Ana')?.style, LIGHT_TEXT, 'light text');
  assert.equal(drawing.moves, 0, 'no chevron');
});

test('a teammate tag is a pill filled with the team colour, dark text and a chevron under it', (t) => {
  recordCanvas(t);
  const avatar = new Avatar('Ana', TEAM, playerLook(0, false, true));
  const drawing = recordCanvas(t);
  avatar.setAlly(true);
  assert.ok(drawing.radii.includes(PILL_RADIUS), 'the pill is drawn');
  assert.ok(!drawing.radii.includes(BOX_RADIUS), 'no box');
  assert.ok(drawing.fills.includes(TEAM), 'the pill is filled with the team colour');
  const text = drawing.texts.find((d) => d.text === 'Ana');
  assert.ok(text, 'the name is drawn');
  assert.ok(brightness(text.style) < 0.25, 'dark text on the pill');
  assert.ok(drawing.moves > 0, 'a chevron is drawn under the pill');
});

test('setAlly redraws only when the relation changes, and disposes the texture it replaces', (t) => {
  recordCanvas(t);
  const avatar = new Avatar('Ana', TEAM);
  const material = tagSprite(avatar.root).material as THREE.SpriteMaterial;
  const enemyMap = material.map as THREE.Texture;
  let disposed = 0;
  const dispose = enemyMap.dispose.bind(enemyMap);
  enemyMap.dispose = () => { disposed++; dispose(); };
  avatar.setAlly(true);
  const allyMap = material.map as THREE.Texture;
  let teammateDisposed = 0;
  const disposeAlly = allyMap.dispose.bind(allyMap);
  allyMap.dispose = () => { teammateDisposed++; disposeAlly(); };
  assert.notEqual(allyMap, enemyMap, 'the tag is redrawn for a teammate');
  assert.equal(disposed, 1, 'the enemy texture is released');
  avatar.setAlly(true);
  assert.equal(material.map, allyMap, 'no redraw when nothing changed');
  avatar.setAlly(false);
  assert.notEqual(material.map, allyMap, 'the enemy tag comes back');
  assert.equal(teammateDisposed, 1, 'the teammate texture is released');
});
