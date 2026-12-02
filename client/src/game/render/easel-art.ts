import type { SaleBrand } from '@calindra-strike/shared';
import { drawBlackFridayRibbon } from '../laptop/draw.ts';

export const EASEL_FACE_PX = 128;
export const EASEL_RIBBON_PX = 16;

type Context = CanvasRenderingContext2D;
type ProductKind = keyof typeof PRODUCTS;

// Product coordinates are pixels within a 64 × 36 illustration.
const PRODUCTS = {
  shirt(ctx: Context) {
    ctx.fillStyle = '#296d75';
    ctx.beginPath();
    ctx.moveTo(22, 2);
    ctx.lineTo(42, 2);
    ctx.lineTo(58, 10);
    ctx.lineTo(51, 23);
    ctx.lineTo(44, 18);
    ctx.lineTo(44, 35);
    ctx.lineTo(20, 35);
    ctx.lineTo(20, 18);
    ctx.lineTo(13, 23);
    ctx.lineTo(6, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff1d8';
    ctx.fillRect(25, 2, 14, 4);
    ctx.fillRect(35, 14, 6, 5);
  },
  chocolate(ctx: Context) {
    rounded(ctx, 8, 6, 48, 24, '#71372a');
    for (const x of [12, 26, 40]) {
      for (const y of [9, 19]) rounded(ctx, x, y, 12, 8, '#b06745');
    }
  },
  jeans(ctx: Context) {
    ctx.fillStyle = '#314779';
    ctx.beginPath();
    ctx.moveTo(14, 2);
    ctx.lineTo(50, 2);
    ctx.lineTo(52, 35);
    ctx.lineTo(36, 35);
    ctx.lineTo(32, 16);
    ctx.lineTo(28, 35);
    ctx.lineTo(12, 35);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8ca2c4';
    ctx.fillRect(15, 4, 34, 3);
    ctx.fillRect(30, 8, 3, 7);
  },
  earrings(ctx: Context) {
    ctx.strokeStyle = '#a46919';
    ctx.lineWidth = 4;
    for (const x of [21, 43]) {
      ctx.beginPath();
      ctx.arc(x, 16, 8, 0, Math.PI * 2);
      ctx.stroke();
      rounded(ctx, x - 5, 23, 10, 10, '#863767');
    }
  },
  teddy(ctx: Context) {
    ctx.fillStyle = '#a8703f';
    for (const x of [22, 42]) {
      ctx.beginPath();
      ctx.arc(x, 6, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(32, 13, 11, 0, Math.PI * 2);
    ctx.fill();
    rounded(ctx, 20, 22, 24, 13, '#a8703f');
    ctx.fillStyle = '#f0cf9c';
    ctx.beginPath();
    ctx.arc(32, 16, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2416';
    ctx.fillRect(27, 10, 3, 3);
    ctx.fillRect(34, 10, 3, 3);
    ctx.fillRect(31, 14, 3, 2);
    rounded(ctx, 46, 26, 9, 9, '#e4002b');
    rounded(ctx, 8, 26, 9, 9, '#1f6fd1');
  },
  perfume(ctx: Context) {
    rounded(ctx, 17, 10, 30, 25, '#8064a9');
    ctx.fillStyle = '#523967';
    ctx.fillRect(24, 2, 16, 9);
    ctx.fillStyle = '#ffefbe';
    ctx.fillRect(21, 17, 22, 10);
  },
  gift(ctx: Context) {
    rounded(ctx, 13, 13, 38, 22, '#b72f52');
    ctx.fillStyle = '#e58d42';
    ctx.fillRect(10, 9, 44, 6);
    ctx.fillStyle = '#ffca6a';
    ctx.fillRect(29, 9, 6, 26);
    ctx.strokeStyle = '#a65c21';
    ctx.lineWidth = 2;
    for (const x of [26, 38]) {
      ctx.beginPath();
      ctx.ellipse(x, 5, 6, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
  phone(ctx: Context) {
    rounded(ctx, 20, 0, 24, 36, '#222837');
    rounded(ctx, 23, 3, 18, 30, '#5d92d1');
    ctx.fillStyle = '#d9eeff';
    ctx.fillRect(26, 12, 12, 2);
    ctx.fillRect(28, 17, 10, 2);
  },
  laptop(ctx: Context) {
    rounded(ctx, 11, 2, 42, 28, '#292c43');
    rounded(ctx, 14, 5, 36, 22, '#5e87c6');
    ctx.fillStyle = '#d2e4ff';
    ctx.fillRect(18, 9, 13, 2);
    rounded(ctx, 5, 30, 54, 5, '#8189a0');
  },
  fryer(ctx: Context) {
    rounded(ctx, 11, 1, 42, 34, '#bc3342');
    rounded(ctx, 16, 14, 32, 18, '#392b38');
    rounded(ctx, 27, 17, 10, 5, '#eac6ac');
    rounded(ctx, 29, 5, 6, 6, '#fff1d8');
  },
} satisfies Record<string, (ctx: Context) => void>;

export const EASEL_PRODUCTS = {
  zarra: 'shirt',
  'cacau-chou': 'chocolate',
  brenner: 'shirt',
  riachuela: 'jeans',
  pandorgas: 'earrings',
  lucciano: 'perfume',
  lendarium: 'gift',
  'tique-toque': 'gift',
  samsong: 'laptop',
  'to-de-brinques': 'teddy',
  multishop: 'fryer',
  ipera: 'phone',
} satisfies Partial<Record<SaleBrand, ProductKind>>;

function rounded(ctx: Context, x: number, y: number, width: number, height: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 2);
  ctx.fill();
}

export function drawEaselFace(ctx: Context, brand: SaleBrand, percent: number, logo: CanvasImageSource): void {
  const products: Partial<Record<SaleBrand, ProductKind>> = EASEL_PRODUCTS;
  const product = products[brand];
  if (!product) throw new Error(`Missing sale easel product for ${brand}`);

  ctx.save();
  ctx.fillStyle = '#fff1d8';
  ctx.fillRect(0, 0, EASEL_FACE_PX, EASEL_FACE_PX);
  ctx.drawImage(logo, 32, 17, 64, 32);

  ctx.save();
  ctx.translate(32, 51);
  PRODUCTS[product](ctx);
  ctx.restore();

  ctx.fillStyle = '#8d1225';
  ctx.fillRect(0, 89, EASEL_FACE_PX, 39);
  ctx.fillStyle = '#fff1d8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 9px sans-serif';
  ctx.fillText('PROMOÇÃO', 64, 100);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText(`-${percent}%`, 64, 122);
  ctx.restore();
}

export function drawEaselRibbon(ctx: Context): void {
  drawBlackFridayRibbon(ctx, EASEL_FACE_PX, EASEL_RIBBON_PX, 0, 'storefront');
}
