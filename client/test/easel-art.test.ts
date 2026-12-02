import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLACK_FRIDAY_DISCOUNT_PERCENT, SALE_EASELS } from '@calindra-strike/shared';
import { drawEaselFace, drawEaselRibbon, EASEL_PRODUCTS } from '../src/game/render/easel-art.ts';

test('every sale easel draws its logo, product and discount, with ribbon art in a separate pass', () => {
  assert.deepEqual(Object.keys(EASEL_PRODUCTS).sort(), Object.keys(SALE_EASELS).sort());
  const labels: string[] = [];
  const images: CanvasImageSource[] = [];
  let paths = 0;
  const noop = () => {};
  const ctx = {
    save: noop, restore: noop, translate: noop, scale: noop, fillRect: noop,
    moveTo: noop, lineTo: noop, closePath: noop, roundRect: noop, arc: noop, ellipse: noop,
    fill: noop, stroke: noop,
    beginPath: () => paths++,
    fillText: (value: string) => labels.push(value),
    drawImage: (image: CanvasImageSource) => images.push(image),
  } as unknown as CanvasRenderingContext2D;
  for (const brand in EASEL_PRODUCTS) {
    const easelBrand = brand as keyof typeof EASEL_PRODUCTS;
    const percent = SALE_EASELS[easelBrand];
    assert.ok(percent);
    const logo = {} as HTMLCanvasElement;
    labels.length = 0;
    images.length = 0;
    paths = 0;
    drawEaselFace(ctx, easelBrand, percent, logo);
    assert.deepEqual(labels, ['PROMOÇÃO', `-${percent}%`]);
    assert.deepEqual(images, [logo]);
    assert.ok(paths > 0, brand);
  }
  labels.length = 0;
  drawEaselRibbon(ctx);
  assert.deepEqual(labels, ['BLACK FRIDAY', `${BLACK_FRIDAY_DISCOUNT_PERCENT}% OFF`]);
});
