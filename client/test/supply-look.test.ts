import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_SUPPLY_COLOR, SUPPLY_LOOKS, supplyKindOfEvent } from '../src/game/render/supply-look.ts';

describe('supply stand look', () => {
  it('keeps the usual box pink with a green beam and the Black Friday box black with a gold one', () => {
    assert.equal(SUPPLY_LOOKS.standard.crateCss, '#d7255d');
    assert.equal(SUPPLY_LOOKS.standard.glow, 0x6dff7a);
    assert.equal(SUPPLY_LOOKS.blackFriday.crateCss, '#121212');
    assert.equal(SUPPLY_LOOKS.blackFriday.glow, 0xffc933);
    assert.equal(SUPPLY_LOOKS.blackFriday.ribbon, 0xffc933, 'the ribbon is gold on both boxes');
  });

  it('gives each kind its own announcement and feed line', () => {
    assert.equal(SUPPLY_LOOKS.standard.title, 'suprimentos do mirante');
    assert.equal(SUPPLY_LOOKS.blackFriday.title, 'Black Friday no Mirante');
    assert.match(SUPPLY_LOOKS.blackFriday.detail, /200 de vida e 200 de colete/);
    assert.notEqual(SUPPLY_LOOKS.standard.feed, SUPPLY_LOOKS.blackFriday.feed);
  });

  it('reads the bf flag of a supply event: only 1 is the Black Friday box', () => {
    assert.equal(supplyKindOfEvent(1), 'blackFriday');
    assert.equal(supplyKindOfEvent(undefined), 'standard');
  });

  it('keeps the refill ring grey, apart from both glows', () => {
    assert.notEqual(EMPTY_SUPPLY_COLOR, SUPPLY_LOOKS.standard.glow);
    assert.notEqual(EMPTY_SUPPLY_COLOR, SUPPLY_LOOKS.blackFriday.glow);
  });
});
