import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ANTIDOTE_RADIUS_UNITS, antidoteAt, curableInfection, HEALTHY, inAntidoteReach, takesAntidote, type AntidoteTaker, type Infection,
} from '../src/index.ts';

const cabinet = { x: 100, y: 0, z: 0 };
const taker = (over: Partial<AntidoteTaker> = {}): AntidoteTaker =>
  ({ x: 100, y: 0, z: 0, alive: true, zombie: false, fallen: false, onGround: true, ...over });

describe('antidote cabinet', () => {
  it('reaches a player beside it on the same floor only', () => {
    assert.equal(inAntidoteReach({ x: 100, y: 0, z: 60 }, cabinet), true);
    assert.equal(inAntidoteReach({ x: 100, y: 0, z: ANTIDOTE_RADIUS_UNITS }, cabinet), false);
    assert.equal(inAntidoteReach({ x: 100, y: 96, z: 0 }, cabinet), false);
  });

  it('answers the nearest cabinet in reach, or -1', () => {
    const points = [cabinet, { x: 140, y: 0, z: 0 }];
    assert.equal(antidoteAt(points, { x: 136, y: 0, z: 0 }), 1);
    assert.equal(antidoteAt(points, { x: 104, y: 0, z: 0 }), 0);
    assert.equal(antidoteAt(points, { x: 600, y: 0, z: 0 }), -1);
    assert.equal(antidoteAt([], { x: 100, y: 0, z: 0 }), -1);
  });

  it('cures a meter that has started and nothing else', () => {
    assert.equal(curableInfection(HEALTHY), false);
    assert.equal(curableInfection({ kind: 'meter', percent: 18 }), true);
    assert.equal(curableInfection({ kind: 'cough', by: 1, endsAtTick: 10 }), false);
    assert.equal(curableInfection({ kind: 'fallen', by: 1, risesAtTick: 10 }), false);
  });

  it('serves a standing survivor with a dose in the cabinet, and nobody else', () => {
    const infection: Infection = { kind: 'meter', percent: 36 };
    assert.equal(takesAntidote(taker(), infection, true), true);
    assert.equal(takesAntidote(taker(), infection, false), false, 'a cabinet still mixing gives nothing');
    assert.equal(takesAntidote(taker({ zombie: true }), infection, true), false, 'a zombie never doses');
    assert.equal(takesAntidote(taker({ alive: false }), infection, true), false);
    assert.equal(takesAntidote(taker({ fallen: true }), infection, true), false);
    assert.equal(takesAntidote(taker({ onGround: false }), infection, true), false);
    assert.equal(takesAntidote(taker(), HEALTHY, true), false, 'a clean meter wastes no dose');
    assert.equal(takesAntidote(taker(), { kind: 'cough', by: 1, endsAtTick: 10 }, true), false, 'the cough is past curing');
  });
});
