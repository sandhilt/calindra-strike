import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resetBindings, setBinding } from '../src/game/bindings.ts';
import { JAM_TAUNT, jamNotice, type JamNoticeInput } from '../src/game/jam-notice.ts';

const bindings = resetBindings();
const jammed: JamNoticeInput = { weaponJam: true, alive: true, raps: 6 };

test('a jammed gun in hand shows the raps still needed and the bound fire key', () => {
  assert.equal(jamNotice(bindings, jammed), 'arma enguiçada · bata nela (Mouse 1) x6');
  assert.equal(jamNotice(bindings, { ...jammed, raps: 2 })?.endsWith('x2'), true, 'the count follows the raps left');
});

test('the notice follows a rebound fire key', () => {
  const moved = setBinding(bindings, 'fire', 'KeyJ');
  assert.equal(jamNotice(moved, { ...jammed, raps: 1 }), 'arma enguiçada · bata nela (J) x1');
});

test('the notice is hidden when the gun works, the match has no jams, or the player is out', () => {
  assert.equal(jamNotice(bindings, { ...jammed, raps: 0 }), null);
  assert.equal(jamNotice(bindings, { ...jammed, weaponJam: false }), null, 'WEAPON_JAM off');
  assert.equal(jamNotice(bindings, { ...jammed, alive: false }), null, 'dead or spectating');
});

test('the jam taunt is the line the player shouts when the gun jams', () => {
  assert.equal(JAM_TAUNT, 'quero dar um soco na sua cara!');
});
