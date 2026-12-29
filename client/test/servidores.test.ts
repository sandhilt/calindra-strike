import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import { buildProps } from '../src/game/render/props.ts';
import { QUALITY } from '../src/game/render/quality.ts';

test('the beacon lenses and duct frames share one static mesh with the speakers on every tier', () => {
  const map = getMaps().find(m => m.id === 'servidores')!;
  const props = map.props.filter(p => p.kind === 'alarmBeacon' || p.kind === 'ductGrille' || p.kind === 'speaker');
  for (const profile of Object.values(QUALITY)) {
    const view = buildProps(props, () => undefined, profile);
    assert.equal(view.group.getObjectsByProperty('isMesh', true).length, 1);
    assert.equal(view.group.getObjectsByProperty('isLight', true).length, 0);
  }
});
