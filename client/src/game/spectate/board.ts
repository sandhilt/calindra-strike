import { type SpectatorEntry, type TeamPair } from '@calindra-strike/shared';

/** One spectator as the Tab board draws it. `watching` is the side (0 or 1), -1 while it picks one or watches free-for-all. */
export interface SpectatorRow {
  id: number;
  name: string;
  watching: number;
  me: boolean;
}

export function spectatorRows(entries: readonly SpectatorEntry[], myId: number): SpectatorRow[] {
  return entries.map(([id, name, watching]) => ({ id, name: name || 'espectador', watching, me: id === myId }));
}

export interface BoardTotals {
  players: number;
  bots: number;
  spectators: number;
  total: number;
}

/** Bots are listed among the players on the board, so they count as players here and the label names them. */
export function boardTotals(players: readonly { bot: boolean }[], spectators: number): BoardTotals {
  const bots = players.filter((p) => p.bot).length;
  return { players: players.length, bots, spectators, total: players.length + spectators };
}

export function totalsLabel(t: BoardTotals): string {
  const players = `${t.players} ${t.players === 1 ? 'jogador' : 'jogadores'}`;
  const bots = t.bots > 0 ? ` (${t.bots} ${t.bots === 1 ? 'bot' : 'bots'})` : '';
  const spectators = `${t.spectators} ${t.spectators === 1 ? 'espectador' : 'espectadores'}`;
  return `${players}${bots} · ${spectators} · total ${t.total}`;
}

/** What a spectator is doing, as the board words it: the side it watches, the pick it has yet to make, or free-for-all. */
export function watchingLabel(watching: number, teamMode: boolean, teamName: (team: number) => string): string {
  if (watching === 0 || watching === 1) return `assistindo ${teamName(watching)}`;
  return teamMode ? 'escolhendo lado' : 'assistindo';
}

/** Spectator strip sizes in CSS px (tuning values; `.spectator-chip` in styles.css follows them). A named chip is an icon, a name and padding. */
const CHIP_NAMED_PX = 96;
const STRIP_GAP_PX = 6;
/** The count that opens the strip sits before the first chip, so the first row gives up about this much width (tuning value). */
const STRIP_COUNT_PX = 28;
/** Named chips stay on the board while they fill at most this many rows; past it the strip shows icons and the section keeps the names. */
const STRIP_MAX_NAMED_ROWS = 3;

export interface SpectatorStrip {
  /** Nothing is drawn with no spectators. */
  show: boolean;
  /** The chips carry each name, so the Tab board's spectator section is dropped; otherwise the section lists them. */
  names: boolean;
}

/** Whether the strip can carry the names in `innerWidthPx` of board, given one chip per spectator. */
export function spectatorStrip(count: number, innerWidthPx: number): SpectatorStrip {
  if (count <= 0) return { show: false, names: false };
  const perRow = Math.max(1, Math.floor((innerWidthPx - STRIP_COUNT_PX + STRIP_GAP_PX) / (CHIP_NAMED_PX + STRIP_GAP_PX)));
  return { show: true, names: Math.ceil(count / perRow) <= STRIP_MAX_NAMED_ROWS };
}

/** The colour of a spectator's icon: the side it watches, or neutral while it picks one or watches free-for-all. */
export function watchTint(watching: number, teams: TeamPair): string {
  return watching === 0 || watching === 1 ? teams[watching].color : 'var(--muted)';
}
