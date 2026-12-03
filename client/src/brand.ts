/** Official brand artwork (served from /public/brand). Preloaded before any texture is built. */
export const BRAND = {
  logo: '/brand/logo.png', // Calindra Strike logo, transparent background
  logoSmall: '/brand/logo-256.png',
  eitri: '/brand/eitri-mark.png', // official Eitri mark, transparent background
  eitriDark: '/brand/eitri-mark-dark.png', // same mark in dark ink, for lime surfaces
  eitriSmall: '/brand/eitri-mark-64.png',
  zupoCoin: '/brand/zupocoin.png', // ZupoCoin icon for the ZPC chip: the supplied comic-portrait coin alone, a portrait medallion cut to a circle (128 px, shown at 44), so it reads at chip size
} as const;

const images = new Map<string, HTMLImageElement>();

function load(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      images.set(src, img);
      resolve();
    };
    img.onerror = () => resolve(); // textures fall back to plain surfaces
    img.src = src;
  });
}

let pending: Promise<void> | null = null;

export function loadBrand(): Promise<void> {
  pending ??= Promise.all([load(BRAND.logo), load(BRAND.eitri), load(BRAND.eitriDark)]).then(() => undefined);
  return pending;
}

export function brandImage(key: 'logo' | 'eitri' | 'eitriDark'): HTMLImageElement | null {
  return images.get(BRAND[key]) ?? null;
}
