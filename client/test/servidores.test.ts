import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import { buildProps } from '../src/game/render/props.ts';
import { QUALITY } from '../src/game/render/quality.ts';

test('the beacon mounts and duct frames share one static mesh with the speakers, and all the turning lamps are three draws at most, without a light', () => {
  const map = getMaps().find(m => m.id === 'servidores')!;
  const props = map.props.filter(p => p.kind === 'alarmBeacon' || p.kind === 'ductGrille' || p.kind === 'speaker');
  for (const profile of Object.values(QUALITY)) {
    const view = buildProps(props, () => undefined, profile);
    const lamps = view.group.getObjectsByProperty('isInstancedMesh', true).length;
    assert.equal(lamps, profile.fx.sirenBeams ? 3 : 2);
    assert.equal(view.group.getObjectsByProperty('isMesh', true).length, 1 + lamps);
    assert.equal(view.group.getObjectsByProperty('isLight', true).length, 0);
  }
});
