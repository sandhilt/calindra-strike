import type { BoutiqueBrand, FoodBrand, ShopBrand, StoreScreenBrand } from './brands.ts';
import type { Room } from './room.ts';

/**
 * The digital screens of the stores. Food court kitchens show their menu, every other store its own promotion. Text is
 * parody copy drawn in code (Portuguese, prices in reais). The client draws each one onto one shared atlas.
 */
export interface MenuItem {
  readonly name: string;
  readonly price: string;
}

export interface MenuScreen {
  readonly kind: 'menu';
  readonly title: string;
  readonly accent: number;
  readonly items: readonly MenuItem[];
}

export interface PromoScreen {
  readonly kind: 'promo';
  readonly title: string;
  readonly accent: number;
  readonly lines: readonly string[];
}

export type ScreenContent = MenuScreen | PromoScreen;

/** One content entry per store: a menu for each food brand, a promotion for each of the others. */
export const STORE_SCREEN_CONTENT: { readonly [B in FoodBrand]: MenuScreen } & { readonly [B in ShopBrand | BoutiqueBrand]: PromoScreen } = {
  kfg: {
    kind: 'menu', title: 'KFG', accent: 0xe4002b,
    items: [
      { name: 'Combo Crocante Duplo', price: 'R$ 32,90' },
      { name: 'Frango Frito 6 pedaços', price: 'R$ 28,90' },
      { name: 'Balde Família', price: 'R$ 79,90' },
      { name: 'Asinha Picante (8)', price: 'R$ 24,90' },
      { name: 'Batata Média', price: 'R$ 11,90' },
      { name: 'Refri Lata', price: 'R$ 6,50' },
    ],
  },
  'burguer-rei': {
    kind: 'menu', title: 'Burguer Rei', accent: 0x8a4a1f,
    items: [
      { name: 'Rei Duplo', price: 'R$ 34,90' },
      { name: 'Clássico', price: 'R$ 22,90' },
      { name: 'Cheddar extra', price: 'R$ 6,00' },
      { name: 'Batata Rei média', price: 'R$ 12,90' },
      { name: 'Milk-shake chocolate', price: 'R$ 15,90' },
      { name: 'Refri Lata', price: 'R$ 6,50' },
    ],
  },
  'mania-picanha': {
    kind: 'menu', title: 'Mania de Picanha', accent: 0xe0261b,
    items: [
      { name: 'Picanha na chapa 300 g', price: 'R$ 58,90' },
      { name: 'Maminha grelhada', price: 'R$ 49,90' },
      { name: 'Arroz de alho', price: 'R$ 12,00' },
      { name: 'Farofa crocante', price: 'R$ 9,00' },
      { name: 'Vinagrete', price: 'R$ 8,00' },
      { name: 'Cerveja long neck', price: 'R$ 14,00' },
    ],
  },
  panturrilha: {
    kind: 'menu', title: 'Panturrilha', accent: 0x5a3a22,
    items: [
      { name: 'Costela no fogo', price: 'R$ 62,90' },
      { name: 'Espetinho de linguiça', price: 'R$ 14,90' },
      { name: 'Chimichurri', price: 'R$ 7,00' },
      { name: 'Pão de alho', price: 'R$ 16,00' },
      { name: 'Salada do Sul', price: 'R$ 19,90' },
      { name: 'Caipirinha', price: 'R$ 18,00' },
    ],
  },
  mequi: {
    kind: 'menu', title: 'Batatas Douradas', accent: 0xf2c200,
    items: [
      { name: 'Batata dourada P', price: 'R$ 13,90' },
      { name: 'Batata dourada G', price: 'R$ 18,90' },
      { name: 'Molho cheddar', price: 'R$ 4,50' },
      { name: 'Molho barbecue', price: 'R$ 4,50' },
      { name: 'Nuggets (6)', price: 'R$ 21,90' },
      { name: 'Refri Lata', price: 'R$ 6,50' },
    ],
  },
  outbaque: {
    kind: 'menu', title: 'Outbaque', accent: 0x1c3a6b,
    items: [
      { name: 'Outbaque clássico', price: 'R$ 27,90' },
      { name: 'Outbaque bacon', price: 'R$ 31,90' },
      { name: 'Combo bacon e batata', price: 'R$ 42,90' },
      { name: 'Onion rings', price: 'R$ 14,90' },
      { name: 'Milk-shake baunilha', price: 'R$ 16,90' },
      { name: 'Refri Lata', price: 'R$ 6,50' },
    ],
  },
  madeira: {
    kind: 'menu', title: 'Madeira', accent: 0x6b4a32,
    items: [
      { name: 'Pizza Madeira grande', price: 'R$ 59,90' },
      { name: 'Pizza calabresa', price: 'R$ 54,90' },
      { name: 'Pizza margherita', price: 'R$ 49,90' },
      { name: 'Borda recheada', price: 'R$ 12,00' },
      { name: 'Refri 1 L', price: 'R$ 9,90' },
    ],
  },
  bobis: {
    kind: 'menu', title: "Bobo's", accent: 0x2f9e44,
    items: [
      { name: 'Pastel de carne', price: 'R$ 12,00' },
      { name: 'Pastel de queijo', price: 'R$ 11,00' },
      { name: 'Caldo de cana 500 ml', price: 'R$ 8,00' },
      { name: 'Coxinha (2)', price: 'R$ 9,00' },
      { name: 'Suco natural', price: 'R$ 10,00' },
    ],
  },
  zarra: { kind: 'promo', title: 'ZORRA', accent: 0xe8e8e8, lines: ['Camisetas a partir de R$ 29,90', 'Leve 3 e pague 2'] },
  siya: { kind: 'promo', title: 'S&iya', accent: 0xc9a227, lines: ['Jeans com 30% off', 'Vestidos da nova coleção'] },
  brenner: { kind: 'promo', title: 'Brenner Inverno', accent: 0x6b4a32, lines: ['Jaquetas em dobro', 'Cadastre-se e ganhe 10%'] },
  sm: { kind: 'promo', title: 'S&M Casa', accent: 0x3b5b7a, lines: ['Lençóis a partir de R$ 89,90', 'Entrega grátis acima de R$ 199'] },
  'cacau-chou': { kind: 'promo', title: 'Espetáculo do Cacau', accent: 0x4a2513, lines: ['Chocolate 70% com desconto', 'Caixa presente com 12 bombons'] },
  americas: { kind: 'promo', title: 'Américas', accent: 0x0d47a1, lines: ['Camisa do time com 20% off', 'Ventilador grátis acima de R$ 500'] },
  riachuela: { kind: 'promo', title: 'Riachuela Verão', accent: 0x1f8a70, lines: ['Sandálias a R$ 19,90', 'Sapatos em 6x sem juros'] },
  'droga-raio': { kind: 'promo', title: 'Droga Raio', accent: 0x1f4fa8, lines: ['Dipirona 20 comprimidos R$ 6,90', 'Fraldas com cashback'] },
  'pague-pouco': { kind: 'promo', title: 'Pague Pouco', accent: 0x2f9e44, lines: ['Vitamina C com 50% off', 'Aferição de pressão grátis'] },
  travessura: { kind: 'promo', title: 'Livraria da Travessura', accent: 0xf2c200, lines: ['Gibis em promoção', 'Clube de leitura às terças'] },
  samsong: { kind: 'promo', title: 'Semsunga Galáxia', accent: 0x1428a0, lines: ['Celular dobrável em 12x sem juros', 'Capinhas e carregadores em oferta'] },
  'ray-bao': { kind: 'promo', title: 'Ray-Bão', accent: 0xd71f26, lines: ['Óculos de sol a partir de R$ 99', 'Teste grátis na hora'] },
  pandorgas: { kind: 'promo', title: 'Pandorgas', accent: 0xe77aa6, lines: ['Bolsas de festa com 30% off', 'Balões e brigadeiros'] },
  sentauro: { kind: 'promo', title: 'Minotauro Esportes', accent: 0xe4002b, lines: ['Tênis de corrida com 25% off', 'Bicicleta ergométrica em 10x'] },
  'to-de-brinques': { kind: 'promo', title: 'Tô de Brinques', accent: 0x1f6fd1, lines: ['Brinquedos a partir de R$ 9,90', 'Pelúcia da semana: leve 2'] },
  lucciano: { kind: 'promo', title: "L'Ucciano", accent: 0x1c3a6b, lines: ['Sabonetes da Provence', 'Kit de mãos com 40% off'] },
  'pe-leve': { kind: 'promo', title: 'Pé Leve', accent: 0x1f3d2b, lines: ['Tênis a partir de R$ 149,90', 'Sapatos sociais em 6x'] },
  essencia: { kind: 'promo', title: 'Essência', accent: 0x7a2f5a, lines: ['Perfume 100 ml, o 2º por R$ 1', 'Amostras grátis na compra'] },
  'linha-fina': { kind: 'promo', title: 'Linha Fina', accent: 0x30544e, lines: ['Canetas e agendas em oferta', 'Papel de presente com 15% off'] },
  'papel-e-cor': { kind: 'promo', title: 'Papel & Cor', accent: 0x7b3d54, lines: ['Cadernos em promoção', 'Cartuchos de tinta com desconto'] },
  lendarium: { kind: 'promo', title: 'Lendárium', accent: 0x0f6e78, lines: ['Presentes a partir de R$ 35', 'Embrulho grátis'] },
  'tique-toque': { kind: 'promo', title: 'Tique & Toque', accent: 0xd9773a, lines: ['Canecas com a sua foto', 'Pelúcias com 20% off'] },
  multishop: { kind: 'promo', title: 'Multishop', accent: 0xd71f26, lines: ['Air fryer 4 L com 15% off', 'Liquidificador em 5x'] },
  ipera: { kind: 'promo', title: 'iPera', accent: 0x9fd3ff, lines: ['Fones sem fio em oferta', 'Relógio com 3 anos de garantia'] },
};

/**
 * Where each screen hangs: (x, y, z) is the picture's centre and the wall's face (see `Room.screen`), with the size and
 * the side it faces. Each spot was checked by a scan of the store's own boxes: clear of its shelves, counters, hoods and
 * fascias, and in sight of the doorway or the kitchen window. The food menus are also checked from standing places at the
 * counter (see `shared/test/store-screens.test.ts`), where the hood, the shelves and the sign's lower edge hide a high menu.
 */
export interface ScreenSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly gaze: 'front' | 'left' | 'right';
  readonly width: number;
  readonly height: number;
}

const WIDE = { width: 40, height: 26 } as const;
const SMALL = { width: 30, height: 20 } as const;
const SIDE_HALF = 341.5;

export const STORE_SCREEN_SPOTS: Record<StoreScreenBrand, ScreenSpot> = {
  zarra: { x: -SIDE_HALF, y: 110, z: 148, gaze: 'right', ...WIDE },
  siya: { x: -SIDE_HALF, y: 110, z: 148, gaze: 'right', ...WIDE },
  brenner: { x: -SIDE_HALF, y: 110, z: 148, gaze: 'right', ...WIDE },
  sm: { x: -SIDE_HALF, y: 110, z: 148, gaze: 'right', ...WIDE },
  'cacau-chou': { x: SIDE_HALF, y: 110, z: 148, gaze: 'left', ...WIDE },
  americas: { x: SIDE_HALF, y: 110, z: 148, gaze: 'left', ...WIDE },
  riachuela: { x: -SIDE_HALF, y: 110, z: 148, gaze: 'right', ...WIDE },
  travessura: { x: -181.5, y: 94, z: 2, gaze: 'front', ...WIDE },
  'droga-raio': { x: SIDE_HALF, y: 110, z: 128, gaze: 'left', ...WIDE },
  'pague-pouco': { x: SIDE_HALF, y: 110, z: 128, gaze: 'left', ...WIDE },
  kfg: { x: 56, y: 94, z: 2, gaze: 'front', ...WIDE },
  'burguer-rei': { x: 30, y: 94, z: 2, gaze: 'front', ...WIDE },
  'mania-picanha': { x: 98, y: 94, z: 2, gaze: 'front', ...SMALL },
  panturrilha: { x: 98, y: 94, z: 2, gaze: 'front', ...SMALL },
  mequi: { x: 66, y: 94, z: 2, gaze: 'front', ...WIDE },
  outbaque: { x: 134, y: 94, z: 2, gaze: 'front', ...SMALL },
  madeira: { x: 98, y: 89, z: 2, gaze: 'front', ...SMALL },
  bobis: { x: -2, y: 94, z: 2, gaze: 'front', ...WIDE },
  pandorgas: { x: -73, y: 110, z: 148, gaze: 'right', ...WIDE },
  'pe-leve': { x: -136, y: 110, z: 148, gaze: 'right', ...WIDE },
  'linha-fina': { x: -2, y: 110, z: 4, gaze: 'front', ...WIDE },
  lendarium: { x: -1, y: 114, z: 4, gaze: 'front', ...WIDE },
  'ray-bao': { x: 0, y: 114, z: 4, gaze: 'front', ...WIDE },
  samsong: { x: -144, y: 110, z: 148, gaze: 'right', ...WIDE },
  multishop: { x: 0, y: 110, z: 4, gaze: 'front', ...WIDE },
  lucciano: { x: -1, y: 110, z: 4, gaze: 'front', ...WIDE },
  essencia: { x: 0, y: 110, z: 4, gaze: 'front', ...WIDE },
  'papel-e-cor': { x: -2, y: 110, z: 4, gaze: 'front', ...WIDE },
  'tique-toque': { x: -1, y: 114, z: 4, gaze: 'front', ...WIDE },
  sentauro: { x: -144, y: 110, z: 148, gaze: 'right', ...WIDE },
  'to-de-brinques': { x: -144, y: 110, z: 148, gaze: 'right', ...WIDE },
  ipera: { x: 0, y: 110, z: 4, gaze: 'front', ...WIDE },
};

/** Hangs the brand's screen on the room's wall at its spot. */
export function placeStoreScreen(r: Room, brand: StoreScreenBrand): void {
  const spot = STORE_SCREEN_SPOTS[brand];
  r.screen(spot.x, spot.y, spot.z, spot.width, spot.height, spot.gaze, brand);
}

/** Every store brand with a screen, in the order the client lays out its atlas. */
export const STORE_SCREEN_BRANDS = Object.keys(STORE_SCREEN_SPOTS) as readonly StoreScreenBrand[];
