import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BaseHandProps, SWIPE_SECONDS } from '../src/game/render/base-hand-props.ts';

const shown = (props: BaseHandProps) => props.group.children.filter((o) => o.visible).map((o) => o.name);

test('a swiped card crosses the view from left to right and is put away', (t) => {
  const props = new BaseHandProps();
  t.after(() => props.dispose());
  assert.deepEqual(shown(props), []);
  props.swipeCard('blue');
  const card = props.group.getObjectByName('hand-card-blue')!;
  const from = card.position.x;
  props.update(SWIPE_SECONDS / 2);
  assert.deepEqual(shown(props), ['hand-card-blue']);
  assert.ok(card.position.x > from);
  props.update(SWIPE_SECONDS);
  assert.deepEqual(shown(props), []);
});

test('a second swipe replaces the first, and clear puts the card away', (t) => {
  const props = new BaseHandProps();
  t.after(() => props.dispose());
  props.swipeCard('blue');
  props.swipeCard('red');
  assert.deepEqual(shown(props), ['hand-card-red']);
  props.clear();
  assert.deepEqual(shown(props), []);
  props.swipeCard('blue');
  props.swipeCard('blue');
  assert.equal(props.group.children.length, 2, 'each card is built once');
});

test('the fuel can hangs away from the gun while it is carried', (t) => {
  const props = new BaseHandProps();
  t.after(() => props.dispose());
  props.holdCan(false, 1.6, 1);
  assert.equal(props.group.children.length, 0, 'not built before it is carried');
  props.holdCan(true, 1.6, 1);
  const can = props.group.getObjectByName('hand-fuel-can')!;
  assert.ok(can.visible && can.position.x < 0);
  props.holdCan(true, 1.6, -1);
  assert.ok(can.position.x > 0, 'on the other side for a left-handed player');
  props.holdCan(false, 1.6, 1);
  assert.deepEqual(shown(props), []);
  props.holdCan(true, 1.6, 1);
  props.clear();
  assert.deepEqual(shown(props), []);
});
