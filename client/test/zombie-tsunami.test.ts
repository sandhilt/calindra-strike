import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ZombieSnapshot } from '@calindra-strike/shared';
import { ALARM_CAPTION, alarmCaption, alarmTitle } from '../src/game/alarm.ts';
import { tsunamiStatus, zombieRespawnLeft } from '../src/game/zombie.ts';

const round = (over: Partial<ZombieSnapshot> = {}): ZombieSnapshot => ({ phase: 'survive', until: 200_000, tsunami: { hitsAt: 100_000, until: 140_000 }, ...over });

describe('Tsunami de Zumbis texts', () => {
  it('names the event on the banner and tells each side what to do', () => {
    assert.equal(alarmTitle('tsunami'), 'TSUNAMI DE ZUMBIS');
    assert.equal(alarmCaption('tsunami', false), 'Uma onda vem aí · corram para um lugar fechado');
    assert.equal(alarmCaption('tsunami', true), 'Junte-se à onda');
    assert.equal(alarmCaption('round', true), ALARM_CAPTION);
  });

  it('counts down to the hit, then to the end, and then says nothing', () => {
    assert.equal(tsunamiStatus(round(), 95_000), 'Tsunami de Zumbis · chega em 5 s');
    assert.equal(tsunamiStatus(round(), 108_000), 'Tsunami de Zumbis · acaba em 32 s');
    assert.equal(tsunamiStatus(round(), 140_000), null);
    assert.equal(tsunamiStatus(round({ tsunami: undefined }), 95_000), null);
    assert.equal(tsunamiStatus(null, 95_000), null);
  });
});

describe('a dead zombie when a wave hits', () => {
  it('counts to the early return if it died before the hit', () => {
    assert.equal(zombieRespawnLeft(25_000, round(), 5_000, 101_000), 2_000);
    assert.equal(zombieRespawnLeft(1_000, round(), 29_000, 101_000), 1_000, 'never longer than it was');
  });

  it('keeps its own time before the hit, and if it died during the wave', () => {
    assert.equal(zombieRespawnLeft(25_000, round(), 5_000, 99_000), 25_000);
    assert.equal(zombieRespawnLeft(2_500, round(), 500, 120_000), 2_500);
  });
});
