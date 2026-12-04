import { it } from 'node:test';
import assert from 'node:assert/strict';
import { EXPRESS_BANNER, expressStatus, expressTag } from '../src/game/express.ts';

it('announces doubled captures and shows whole seconds until the server deadline', () => {
  assert.deepEqual(EXPRESS_BANNER, { title: 'ENTREGA EXPRESSA', subtitle: 'captura vale 2 pontos' });
  assert.equal(expressStatus(41000, 1000), 'Entrega Expressa · 40 s');
  assert.equal(expressStatus(41000, 40999), 'Entrega Expressa · 1 s');
  assert.equal(expressStatus(41000, 41000), null);
  assert.equal(expressStatus(0, 0), null);
});

it('the left tag stays for the whole event with no clock in it, and is gone at the deadline', () => {
  assert.deepEqual(expressTag(41000, 1000), EXPRESS_BANNER);
  assert.deepEqual(expressTag(41000, 1000), expressTag(41000, 40000));
  assert.deepEqual(expressTag(41000, 40999), EXPRESS_BANNER);
  assert.equal(expressTag(41000, 41000), null);
  assert.equal(expressTag(41000, 50000), null);
  assert.equal(expressTag(0, 0), null);
});
