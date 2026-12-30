import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dealBanner, dealLine, seesVipMarker } from '../src/game/deal.ts';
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
