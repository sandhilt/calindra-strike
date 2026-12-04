import { it } from 'node:test';
import assert from 'node:assert/strict';
import { EXPRESS_BANNER, expressStatus } from '../src/game/express.ts';

it('announces doubled captures and shows whole seconds until the server deadline', () => {
  assert.deepEqual(EXPRESS_BANNER, { title: 'ENTREGA EXPRESSA', subtitle: 'captura vale 2 pontos' });
  assert.equal(expressStatus(41000, 1000), 'Entrega Expressa · 40 s');
  assert.equal(expressStatus(41000, 40999), 'Entrega Expressa · 1 s');
  assert.equal(expressStatus(41000, 41000), null);
  assert.equal(expressStatus(0, 0), null);
});
