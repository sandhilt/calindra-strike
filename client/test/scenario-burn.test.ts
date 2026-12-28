import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STANCE } from '@calindra-strike/shared';
import { BURN_CHOICES, BURN_MOMENTS, burnScene, parseBurn } from '../src/debug/scenario-burn.ts';

describe('scenario burn row', () => {
  it('parses the URL values and rejects others', () => {
    assert.equal(parseBurn('prone'), 'prone');
    assert.equal(parseBurn('none'), 'none');
    assert.equal(parseBurn('fire'), null);
    assert.equal(parseBurn(null), null);
  });

  it('has a row choice for every moment, in order', () => {
    assert.deepEqual(BURN_CHOICES.map((choice) => choice.v), [...BURN_MOMENTS]);
  });

  it('is calm with no fire, and the stand-in burns at the other moments', () => {
    assert.equal(burnScene('none').level, 0);
    for (const moment of BURN_MOMENTS.filter((m) => m !== 'none')) assert.ok(burnScene(moment).level > 0, moment);
  });

  it('lies down for the prone and corpse moments, and only the first person edge shows for yourself', () => {
    assert.equal(burnScene('prone').stance, STANCE.PRONE);
    assert.equal(burnScene('corpse').stance, STANCE.PRONE);
    assert.equal(burnScene('crouch').stance, STANCE.CROUCH);
    assert.equal(burnScene('self').screen, 1);
    assert.equal(burnScene('run').screen, 0);
    assert.ok(burnScene('run').tilt.z > 0, 'a running body leans its fire back');
  });
});
