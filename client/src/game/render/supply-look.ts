import type { SupplyKind } from '@calindra-strike/shared';

/**
 * How a supply stand looks and announces itself, per box kind. Pure (no three.js), so the tests read it without WebGL.
 * Colours are 0xRRGGBB numbers, except the crate paint, which is CSS for the canvas texture.
 */
export interface SupplyLook {
  /** Crate base colour and the colour of the dots printed on it (CSS). */
  readonly crateCss: string;
  readonly dotCss: string;
  /** Ribbon and bow. */
  readonly ribbon: number;
  /** Beam and lit ring while the stand is full. */
  readonly glow: number;
  /** Banner for the player who takes the box: a title and a detail line. */
  readonly title: string;
  readonly detail: string;
  /** How the feed names the box when someone else takes it. */
  readonly feed: string;
}

export const SUPPLY_LOOKS: Readonly<Record<SupplyKind, SupplyLook>> = {
  standard: {
    crateCss: '#d7255d',
    dotCss: 'rgba(255,255,255,0.28)',
    ribbon: 0xffc933,
    glow: 0x6dff7a,
    title: 'suprimentos do mirante',
    detail: 'vida, colete e munição repostos',
    feed: 'os suprimentos do Mirante',
  },
  blackFriday: {
    crateCss: '#121212',
    dotCss: '#e0a800',
    ribbon: 0xffc933,
    glow: 0xffc933,
    title: 'Black Friday no Mirante',
    detail: '200 de vida e 200 de colete',
    feed: 'a caixa Black Friday do Mirante',
  },
};

/** The ring of a stand that refills. */
export const EMPTY_SUPPLY_COLOR = 0x4a4f57;

/** The kind of a `supply` event: the server sets `bf: 1` on the Black Friday box only. */
export function supplyKindOfEvent(bf: 1 | undefined): SupplyKind {
  return bf === 1 ? 'blackFriday' : 'standard';
}
