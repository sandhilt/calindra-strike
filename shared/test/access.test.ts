import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CARD_IDS, cardShownFor, dealCards, dropCards, getMaps, heldBy, liftCardFor, takeCard, type BaseAccess, type CardItem,
} from '../src/index.ts';

const always = (): boolean => true;

const BASE_ACCESS: BaseAccess = (() => {
  const access = getMaps().find((m) => m.id === 'base')?.access;
  assert.ok(access, 'the base map has its access places');
  return access;
})();

test('dealing puts one card of each kind on one of its own spots, picked from the random source', () => {
  const cards = dealCards(BASE_ACCESS, () => 0.5, always);
  assert.deepEqual(cards.map((c) => c.card), CARD_IDS);
  for (const item of cards) {
    const spot = BASE_ACCESS.cardSpots[item.seen];
    assert.equal(spot.card, item.card, `${item.card} is dealt on its own spot`);
    assert.deepEqual(item.at, { x: spot.x, y: spot.y, z: spot.z }, 'a clear spot keeps its card on the floor under it');
    assert.equal(item.holder, null);
  }
  assert.equal(cards.find((c) => c.card === 'blue')?.seen, 1, 'the random source picks the second of two spots');
});

test('the base has the spots of the rules: two blue, two red, four yellow and three master', () => {
  const count = (card: string) => BASE_ACCESS.cardSpots.filter((s) => s.card === card).length;
  assert.deepEqual(['blue', 'red', 'yellow', 'master'].map(count), [2, 2, 4, 3]);
  assert.equal(BASE_ACCESS.powerPanels.length, 2);
  assert.deepEqual(BASE_ACCESS.liftCards, [{ floor: -640, card: 'yellow' }, { floor: -860, card: 'master' }]);
});

test('a loose card at 50 units moves to the first free point of the spiral, and a clear spot keeps it', () => {
  const access: BaseAccess = {
    cardSpots: [{ card: 'red', name: 'teste', x: 100, y: 0, z: 100, h: 50 }],
    liftCards: [], powerPanels: [],
  };
  const spotTaken = (x: number, _y: number, z: number) => x === 100 && z === 100;
  const [moved] = dealCards(access, () => 0, (x, y, z) => !spotTaken(x, y, z));
  assert.ok(moved.at && (moved.at.x !== 100 || moved.at.z !== 100), 'the spot was taken, so the card moved');
  assert.equal(moved.at?.y, 0, 'it still lies on the floor');
  const [kept] = dealCards(access, () => 0, always);
  assert.deepEqual(kept.at, { x: 100, y: 0, z: 100 });
});

test('a kind with no spot on the map is not dealt', () => {
  const access: BaseAccess = { cardSpots: [{ card: 'blue', name: 'x', x: 0, y: 0, z: 0, h: 58 }], liftCards: [], powerPanels: [] };
  assert.deepEqual(dealCards(access, () => 0, always).map((c) => c.card), ['blue']);
});

test('a card is carried by one holder, then falls where its holder stood', () => {
  const cards: CardItem[] = dealCards(BASE_ACCESS, () => 0, always);
  const taken = takeCard(cards, 'red', 7);
  assert.deepEqual(heldBy(taken, 7), ['red']);
  assert.equal(taken.find((c) => c.card === 'red')?.at, null, 'a carried card lies nowhere');
  const fell = dropCards(taken, 7, { x: 1, y: 2, z: 3 });
  assert.deepEqual(heldBy(fell, 7), []);
  assert.deepEqual(fell.find((c) => c.card === 'red')?.at, { x: 1, y: 2, z: 3 });
});

test('the master card opens every need, and a need is met only by its own card or the master', () => {
  assert.equal(cardShownFor(new Set(['red']), 'red'), 'red');
  assert.equal(cardShownFor(new Set(['master']), 'yellow'), 'master');
  assert.equal(cardShownFor(new Set(['blue']), 'red'), null);
});

test('a ride down into S3 asks for yellow and into S4 for the master card; up and free stops ask for nothing', () => {
  const rules = BASE_ACCESS.liftCards;
  assert.equal(liftCardFor(rules, 0, -640), 'yellow');
  assert.equal(liftCardFor(rules, -420, -860), 'master');
  assert.equal(liftCardFor(rules, -640, -420), null, 'up needs nothing');
  assert.equal(liftCardFor(rules, 0, -200), null, 'S1 is free');
  assert.equal(liftCardFor(rules, -860, -640), null, 'going up out of S4 is free');
});
