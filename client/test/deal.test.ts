import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dealBanner, dealCue, dealLine, seesVipMarker, wearsSuit } from '../src/game/deal.ts';
import type { DealEvent } from '@calindra-strike/shared';
import { keepsModeBrief } from '../src/game/mode-brief.ts';
import { scoreUnit } from '../src/game/bomb.ts';
import { roundBanner } from '../src/game/round-banner.ts';

test('a landed VIP can read the brief and only their escorts and observers get the client marker', () => {
  const round = { escort: 0, vip: 8, exit: 1 } as const;
  assert.ok(keepsModeBrief({ vip: true, spectator: false, dropping: false }));
  assert.equal(scoreUnit('negocio'), 'rodadas');
  assert.equal(dealLine(round, 8, 0).label, 'cliente VIP');
  assert.equal(dealLine(round, 4, 0).label, 'escolta');
  assert.equal(dealLine(round, 3, 1).label, 'rival');
  assert.ok(!seesVipMarker(round, 8, 0, false));
  assert.ok(seesVipMarker(round, 4, 0, false));
  assert.ok(!seesVipMarker(round, 3, 1, false));
  assert.ok(seesVipMarker(round, 9, 1, true));
});

test('one deal banner with the outcome and the viewer’s side, including a neutral reschedule', () => {
  assert.equal(roundBanner({ mode: 'negocio', number: 2, viewer: 0, winner: 0, winnerName: 'A', winnerColor: 'red', matchEnds: false }), null);
  const event = { k: 'deal', by: 8, team: 0 } as const;
  assert.equal(dealBanner({ ...event, what: 'start' }, 0, 'A', 'red'), null);
  for (const [what, title] of [
    ['signed', 'CONTRATO ASSINADO'], ['secured', 'NEGÓCIO GARANTIDO'], ['lost', 'PERDEMOS O CLIENTE'],
    ['late', 'O CLIENTE DESISTIU'], ['void', 'REUNIÃO REMARCADA'],
  ] as const) {
    const won = dealBanner({ ...event, what }, 0, 'A', 'red');
    assert.equal(won?.title, title);
    assert.equal(won?.tone, what === 'void' ? 'draw' : 'gain');
    assert.match(dealBanner({ ...event, what }, 1, 'A', 'red')!.subtitle, what === 'void' ? /sem ponto/ : /perdeu/);
  }
});

test('an outcome the client does not know shows no banner, never one with no title', () => {
  const unknown = { k: 'deal', what: 'bogus', team: 0, by: 8 } as unknown as DealEvent;
  assert.equal(dealBanner(unknown, 0, 'A', 'red'), null);
});

test('the round-end cue follows the viewer: a win, a loss, or a neutral reschedule or spectator', () => {
  const signed = { k: 'deal', what: 'signed', team: 0, by: 8 } as const;
  assert.equal(dealCue(signed, 0), 'win');
  assert.equal(dealCue(signed, 1), 'lose');
  assert.equal(dealCue({ ...signed, what: 'lost', team: 1 }, 1), 'win');
  assert.equal(dealCue({ ...signed, what: 'void' }, 0), 'neutral');
  assert.equal(dealCue(signed, -1), 'neutral');
});

test('only the VIP wears the suit, and nobody while no deal is on', () => {
  const round = { escort: 0, vip: 8, exit: 1 } as const;
  assert.ok(wearsSuit(round, 8));
  assert.ok(!wearsSuit(round, 4));
  assert.ok(!wearsSuit(undefined, 8));
});
