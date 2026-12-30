import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { EliminationRound, GameMode } from '@calindra-strike/shared';
import { roundBanner, roundEndsMatch, roundJustEnded, type RoundMoment } from '../src/game/round-banner.ts';
import { dropEventBanner, emptyEventSlot, offerEventBanner, type EventSkin } from '../src/game/event-banner.ts';

const playing = (number: number, endsAt = 90_000): EliminationRound => ({ kind: 'playing', number, endsAt });
const pause = (number: number, winner: number | null): EliminationRound => ({ kind: 'pause', number, winner, nextAt: 4_000 });

test('the round-end banner is announced once, on the first pause of a round', () => {
  assert.equal(roundJustEnded(playing(3), pause(3, 1)), 3);
  assert.equal(roundJustEnded(playing(3), pause(3, null)), 3, 'a draw ends the round too');
  assert.equal(roundJustEnded(pause(3, 1), pause(3, 1)), null, 'a resent pause never repeats it');
  assert.equal(roundJustEnded(pause(3, 1), playing(4)), null, 'the next round starting is not a round end');
  assert.equal(roundJustEnded(playing(3), playing(3)), null);
  assert.equal(roundJustEnded(undefined, pause(3, 1)), null, 'a late joiner gets no banner for a round it did not see end');
  assert.equal(roundJustEnded(playing(3), { kind: 'waiting', number: 3 }), null);
});

test('the round ends the match by time when it was capped at the match end, or by score at the win limit', () => {
  assert.equal(roundEndsMatch(120_000, 120_000, 0, 5), true, 'the last round by time');
  assert.equal(roundEndsMatch(90_000, 120_000, 0, 5), false);
  assert.equal(roundEndsMatch(90_000, 120_000, 5, 5), true, 'the fifth round win ends the match');
  assert.equal(roundEndsMatch(90_000, 120_000, 4, 5), false);
});

const base: RoundMoment = {
  mode: 'lms', number: 3, winner: 9, viewer: 2, winnerName: 'Fulano', winnerColor: '#ffd23f', matchEnds: false,
};

test('only the elimination modes get the round-end banner', () => {
  for (const mode of ['ffa', 'tdm', 'ctf', 'defuse', 'almoco', 'carrapeta'] as const satisfies readonly GameMode[]) {
    assert.equal(roundBanner({ ...base, mode }), null, mode);
  }
});

test('an LMS round names the winning player, in their colour', () => {
  assert.deepEqual(roundBanner(base), { title: 'Fulano venceu', subtitle: 'Rodada 3', tone: 'other', color: '#ffd23f' });
});

test('the viewer winning their round is their own tone, with no colour override', () => {
  const won = roundBanner({ ...base, winner: 2, viewer: 2 });
  assert.deepEqual(won, { title: 'Você venceu', subtitle: 'Rodada 3', tone: 'gain', color: '' });
});

test('a Gincana round names the winning team, the viewer\'s own team too', () => {
  const team = { ...base, mode: 'gincana' as const, winnerName: 'Martelos', winnerColor: '#4a9dff' };
  assert.deepEqual(roundBanner({ ...team, winner: 1, viewer: 0 }), { title: 'Martelos venceu', subtitle: 'Rodada 3', tone: 'other', color: '#4a9dff' });
  assert.deepEqual(roundBanner({ ...team, winner: 1, viewer: 1 }), { title: 'Martelos venceu', subtitle: 'Rodada 3 · sua equipe', tone: 'gain', color: '#4a9dff' });
});

test('a draw is neutral in both modes, whoever the viewer is', () => {
  for (const mode of ['lms', 'gincana'] as const) {
    assert.deepEqual(roundBanner({ ...base, mode, winner: null, viewer: 2 }), { title: 'Empate', subtitle: 'Rodada 3', tone: 'draw', color: '' });
  }
});

test('a spectator sees the winner\'s name, never a "you" line', () => {
  assert.equal(roundBanner({ ...base, viewer: -1, winner: 2 })?.title, 'Fulano venceu');
  assert.equal(roundBanner({ ...base, mode: 'gincana', viewer: -1, winner: 0, winnerName: 'Bulldogs' })?.tone, 'other');
});

test('a round that ends the match gets no banner, the podium follows', () => {
  assert.equal(roundBanner({ ...base, matchEnds: true }), null);
});

test('the round-end banner waits behind Black Friday and shares the lead\'s rank', () => {
  type Banner = { skin: EventSkin; id: number };
  const round = (id: number): Banner => ({ skin: 'round', id });
  const lead = (id: number): Banner => ({ skin: 'lead', id });
  const bf = (id: number): Banner => ({ skin: 'black-friday', id });
  // Black Friday keeps priority over a waiting round.
  assert.deepEqual(offerEventBanner({ shown: lead(1), queued: bf(2) }, round(3)), { shown: lead(1), queued: bf(2) });
  // A round offered while Black Friday is on screen waits behind it.
  assert.deepEqual(offerEventBanner({ shown: bf(1), queued: null }, round(2)), { shown: bf(1), queued: round(2) });
  // Same rank as a lead: the newest waits.
  assert.deepEqual(offerEventBanner({ shown: lead(1), queued: null }, round(2)), { shown: lead(1), queued: round(2) });
  assert.deepEqual(offerEventBanner({ shown: lead(1), queued: lead(2) }, round(3)), { shown: lead(1), queued: round(3) });
  // The next round starting takes the round banner down, shown or waiting, and leaves a lead alone.
  assert.deepEqual(dropEventBanner({ shown: round(1), queued: lead(2) }, 'round'), { shown: lead(2), queued: null });
  assert.deepEqual(dropEventBanner({ shown: lead(1), queued: round(2) }, 'round'), { shown: lead(1), queued: null });
});

test('a processo zumbi round nobody won was void, not a draw', () => {
  const moment = (mode: GameMode): RoundMoment => ({ mode, number: 2, winner: null, viewer: 0, winnerName: '', winnerColor: '', matchEnds: false });
  assert.equal(roundBanner(moment('zumbi'))?.title, 'Rodada anulada', 'no zombie was connected, so the round counted for nobody');
  assert.equal(roundBanner(moment('lms'))?.title, 'Empate');
});

test('the round-end banner takes the screen from the eruption, which comes back after it', () => {
  type Banner = { skin: EventSkin; id: number };
  const eruption: Banner = { skin: 'eruption', id: 1 };
  const round: Banner = { skin: 'round', id: 2 };
  const slot = offerEventBanner({ shown: eruption, queued: null }, round);
  assert.deepEqual(slot, { shown: round, queued: eruption });
  assert.deepEqual(dropEventBanner(slot, 'round'), { shown: eruption, queued: null });
});
