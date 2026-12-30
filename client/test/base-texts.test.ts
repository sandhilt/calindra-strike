import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import { brokenText } from '../src/game/base/texts.ts';

const barriers = getMaps().find((map) => map.id === 'base')!.barriers!;
const broken = (kind: string) => brokenText(barriers.find((def) => def.kind === kind)!);

test('the notice of a clawed barrier names a gate, a grille and a door each by its own word', () => {
  assert.equal(broken('gate'), 'Os zumbis derrubaram o portão leste');
  assert.match(broken('grille'), /^Os zumbis arrombaram a grade d/);
  assert.match(broken('card'), /^Os zumbis arrombaram a porta d/);
});
