import { OUTFITS, PLAYER_COLORS, REALMS, type OutfitId } from '@calindra-strike/shared';

/** The pure rules of the **trajes** view: which figures stand where, in which colour, and its URL. */

/** Who wears the outfits: the two sides of a team match, or free-for-all, where each outfit keeps its own colours. */
export type SheetSides = { readonly kind: 'teams'; readonly realms: readonly [number, number] } | { readonly kind: 'ffa' };

export interface OutfitSheetStart {
  /** One outfit alone, or null for all of them. */
  readonly outfit: OutfitId | null;
  readonly sides: SheetSides;
  readonly vest: boolean;
}

export interface SheetFigure {
  readonly outfit: OutfitId;
  readonly color: string;
  readonly teams: boolean;
  readonly x: number;
  readonly y: number;
}

/** Figures side by side, and the room each one takes (units, tuning values). */
export const SHEET_COLUMNS = 10;
export const SHEET_COLUMN_UNITS = 76;
export const SHEET_ROW_UNITS = 120;

/** Muspelheim and Midgard: far apart in hue, so a costume that hides its team shows at once. */
export const DEFAULT_SHEET_REALMS: readonly [number, number] = [3, 1];

/**
 * A wall of figures, read as a page by a camera in front of them (their front is -z, so the page runs toward -x). In a team match
 * every line of outfits has the first side above and the second side right below it.
 */
export function sheetFigures({ outfit, sides }: Pick<OutfitSheetStart, 'outfit' | 'sides'>): SheetFigure[] {
  const outfits: readonly OutfitId[] = outfit === null ? OUTFITS.map((_, id) => id) : [outfit];
  const teams = sides.kind === 'teams';
  const colours = sides.kind === 'teams' ? sides.realms.map((realm) => REALMS[realm].color) : [null];
  const columns = Math.min(SHEET_COLUMNS, outfits.length);
  const lines = Math.ceil(outfits.length / SHEET_COLUMNS) * colours.length;
  return outfits.flatMap((id, i) => colours.map((colour, side): SheetFigure => ({
    outfit: id,
    color: colour ?? PLAYER_COLORS[i % PLAYER_COLORS.length],
    teams,
    x: ((columns - 1) / 2 - (i % SHEET_COLUMNS)) * SHEET_COLUMN_UNITS,
    y: (lines - 1 - Math.floor(i / SHEET_COLUMNS) * colours.length - side) * SHEET_ROW_UNITS,
  })));
}

/** `outfits=1` opens the view: `outfit=frog` shows one alone, `realms=3,1` picks the sides, `realms=ffa` none, `vest=1` dresses the vest. */
export function parseOutfitSheet(params: URLSearchParams): OutfitSheetStart | null {
  if (params.get('outfits') !== '1') return null;
  const outfit = OUTFITS.findIndex((o) => o.key === params.get('outfit'));
  return { outfit: outfit < 0 ? null : outfit, sides: parseSides(params.get('realms')), vest: params.get('vest') === '1' };
}

function parseSides(value: string | null): SheetSides {
  if (value === 'ffa') return { kind: 'ffa' };
  const [a, b] = (value ?? '').split(',').map((part) => (part.trim() === '' ? NaN : Number(part)));
  const isRealm = (realm: number | undefined): realm is number => realm !== undefined && Number.isInteger(realm) && realm >= 0 && realm < REALMS.length;
  return { kind: 'teams', realms: isRealm(a) && isRealm(b) ? [a, b] : DEFAULT_SHEET_REALMS };
}
