import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STORE_BRANDS } from '../src/maps/brands.ts';
import { DECK3 } from '../src/maps/shopping-levels.ts';
import { buildShopping } from '../src/maps/shopping.ts';

test('Brinco Center has one look-only train centred on its four rail beds', () => {
  const map = buildShopping();
  const trains = map.props.filter((p) => p.kind === 'toyTrain');
  assert.equal(trains.length, 1);
  const [train] = trains;
  const shop = map.features.find((p) => p.kind === 'landmark' && p.name === `${STORE_BRANDS['to-de-brinques'].name} (Mirante)`);
  assert.ok(shop);
  assert.ok(Math.abs(train.x - shop.x) < 160 && Math.abs(train.z - shop.z) < 300);
  assert.equal(train.y, DECK3 + 28);

  for (const [x, z] of [[0, -train.halfZ], [0, train.halfZ], [-train.halfX, 0], [train.halfX, 0]]) {
    const worldX = train.x + x * Math.cos(train.yaw) + z * Math.sin(train.yaw);
    const worldZ = train.z - x * Math.sin(train.yaw) + z * Math.cos(train.yaw);
    assert.ok(map.boxes.some((box) => box.mat === 'wood' && !box.solid &&
      box.min.y === train.y + 2 && box.max.y === train.y + 3 &&
      Math.abs((box.min.x + box.max.x) / 2 - worldX) < 1e-6 &&
      Math.abs((box.min.z + box.max.z) / 2 - worldZ) < 1e-6), `rail bed at ${worldX}, ${worldZ}`);
  }
});
