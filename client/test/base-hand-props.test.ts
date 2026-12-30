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
