import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropEventBanner, emptyEventSlot, finishEventBanner, offerEventBanner, type EventSkin } from '../src/game/event-banner.ts';

type Banner = { skin: EventSkin; id: number };
const lead = (id: number): Banner => ({ skin: 'lead', id });
const bf = (id: number): Banner => ({ skin: 'black-friday', id });

test('a free slot shows the banner at once', () => {
  assert.deepEqual(offerEventBanner(emptyEventSlot<Banner>(), lead(1)), { shown: lead(1), queued: null });
});

test('a second skin waits behind the one on screen and never stacks on it', () => {
  const slot = offerEventBanner(emptyEventSlot<Banner>(), lead(1));
  assert.deepEqual(offerEventBanner(slot, bf(2)), { shown: lead(1), queued: bf(2) });
});

test('Black Friday waits behind nothing more important, and displaces a waiting lead', () => {
  const slot = { shown: lead(1), queued: lead(2) };
  assert.deepEqual(offerEventBanner(slot, bf(3)), { shown: lead(1), queued: bf(3) });
});

test('a waiting Black Friday is kept when a newer lead replaces the one on screen', () => {
  const slot = { shown: lead(1), queued: bf(2) };
  assert.deepEqual(offerEventBanner(slot, lead(3)), { shown: lead(3), queued: bf(2) });
});

test('a waiting lead is dropped when a newer lead arrives, so a stale one never comes back', () => {
  const slot = { shown: lead(1), queued: lead(2) };
  assert.deepEqual(offerEventBanner(slot, lead(3)), { shown: lead(3), queued: null });
});

test('the same skin on screen is replaced in place, and the wait of another skin is kept', () => {
  const slot = { shown: bf(1), queued: lead(2) };
  assert.deepEqual(offerEventBanner(slot, bf(4)), { shown: bf(4), queued: lead(2) });
});

test('an eruption outranks Black Friday and the lead in the wait, and a waiting one is never displaced by a lower skin', () => {
  const eruption = (id: number): Banner => ({ skin: 'eruption', id });
  const slot = { shown: lead(1), queued: bf(2) };
  assert.deepEqual(offerEventBanner(slot, eruption(3)), { shown: lead(1), queued: eruption(3) });
  assert.deepEqual(offerEventBanner({ shown: lead(1), queued: eruption(3) }, bf(4)), { shown: lead(1), queued: eruption(3) });
});

test('when the shown banner ends, the waiting one takes the screen and nothing is left queued', () => {
  assert.deepEqual(finishEventBanner({ shown: lead(1), queued: bf(2) }), { shown: bf(2), queued: null });
  assert.deepEqual(finishEventBanner({ shown: lead(1), queued: null }), { shown: null, queued: null });
});

test('dropping one skin clears only that skin, and a dropped shown banner gives way to the waiting one', () => {
  assert.deepEqual(dropEventBanner({ shown: lead(1), queued: bf(2) }, 'lead'), { shown: bf(2), queued: null });
  assert.deepEqual(dropEventBanner({ shown: bf(1), queued: lead(2) }, 'black-friday'), { shown: lead(2), queued: null });
  assert.deepEqual(dropEventBanner({ shown: lead(1), queued: bf(2) }, 'black-friday'), { shown: lead(1), queued: null });
  assert.deepEqual(dropEventBanner({ shown: lead(1), queued: null }, 'black-friday'), { shown: lead(1), queued: null });
});
