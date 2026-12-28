import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STORE_BRANDS } from '../src/maps/brands.ts';
import { DECK3 } from '../src/maps/shopping-levels.ts';
import { buildShopping } from '../src/maps/shopping.ts';

test('Brinco Center has one look-only train standing on its display table', () => {
  const map = buildShopping();
  const trains = map.props.filter((p) => p.kind === 'toyTrain');
  assert.equal(trains.length, 1);
  const [train] = trains;
  const shop = map.features.find((p) => p.kind === 'landmark' && p.name === `${STORE_BRANDS['to-de-brinques'].name} (Mirante)`);
  assert.ok(shop);
  assert.ok(Math.abs(train.x - shop.x) < 160 && Math.abs(train.z - shop.z) < 300);
  assert.equal(train.y, DECK3 + 28);

  const table = map.boxes.find((box) => box.mat === 'carpet' && !box.solid && box.max.y === train.y + 2 &&
    box.min.x < train.x && train.x < box.max.x && box.min.z < train.z && train.z < box.max.z);
  assert.ok(table, 'a green table top under the train');
  assert.ok(table.max.x - train.x > train.halfX + 5.5 && table.max.z - train.z > train.halfZ + 5.5, 'the track fits on the table');
});
