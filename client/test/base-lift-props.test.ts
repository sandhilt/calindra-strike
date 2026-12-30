import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type MapProp } from '@calindra-strike/shared';
import { calledShaftOf } from '../src/game/render/props.ts';

type LiftProp = Extract<MapProp, { kind: 'lift' }>;

function baseLiftProps(): { map: NonNullable<ReturnType<typeof getMaps>[number]>; props: LiftProp[] } {
  const map = getMaps().find((m) => m.id === 'base');
  if (!map) throw new Error('the base map is not registered');
  const props = map.props.filter((prop): prop is LiftProp => prop.kind === 'lift');
  return { map, props };
}

test('every called lift of the base has exactly one lift prop at its shaft, and no other lift prop pairs with it', () => {
  const { map, props } = baseLiftProps();
  for (const [index, lift] of map.lifts.entries()) {
    if (!lift.called) continue;
    const paired = props.filter((prop) => calledShaftOf(prop, map.lifts) === index);
    assert.equal(paired.length, 1, `called lift ${index} should have one prop at its shaft`);
  }
});

test('a lift prop away from every called shaft pairs with none, and a map without lifts pairs with none', () => {
  const { map, props } = baseLiftProps();
  const [prop] = props;
  if (!prop) throw new Error('the base has no lift prop');
  assert.equal(calledShaftOf({ ...prop, x: 1e6, z: 1e6 }, map.lifts), -1);
  assert.equal(calledShaftOf(prop, []), -1);
});
