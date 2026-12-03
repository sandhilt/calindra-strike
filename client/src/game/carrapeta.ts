import { BATATA_DOUBLE_EVERY_SECONDS, carrapetaEnemies, holdDeadlineMs, magCapacity, WEAPON, type CarrapetaEvent, type CarrapetaSnapshot, type PlayerState, type WeaponDef } from '@calindra-strike/shared';
import type { BombRole } from './bomb.ts';

export const CARRAPETA_GOLD = '#ffd54f';
/** The red of Batata Quente, added to the holder's gold aura during the frenzy (tuning value). */
export const BATATA_RED = '#ff3b2f';
export const CARRAPETA_SYMBOL = '◆';

export const CARRAPETA_BANNERS = {
  take: { icon: 'carrapeta', title: 'Está tudo azeitado', text: 'Você tem a Carrapeta Dourada. Só você pode ferir os outros, e todos só ferem você. Use a Azeitadora, fuja e sobreviva para pontuar.', durationMs: 4500 },
  on: { icon: 'batata', title: 'Batata quente!', text: `Todos contra o portador, como já era. A cada ${BATATA_DOUBLE_EVERY_SECONDS} s com a Carrapeta, os pontos por segundo dobram. O pente, a vida e o escudo do portador ficam pela metade.`, durationMs: 4500 },
  off: { icon: 'batata', title: 'Fim da batata quente', text: 'A caça à Carrapeta continua.', durationMs: 2300 },
} as const;

export type CarrapetaBanner = keyof typeof CARRAPETA_BANNERS;

export function carrapetaFeed(what: CarrapetaEvent['what'], holder: string): string {
  return what === 'lose' ? `${holder} · avinagrou` : `${holder} · Está tudo azeitado`;
}

export const FRENZY_TAG = 'Batata Quente';

export function carrapetaRole(state: CarrapetaSnapshot | null, viewerId: number, now: number): BombRole | null {
  if (!state) return null;
  // Asking about the viewer against themselves: the rule is symmetric, so this is whether a player in their position can hurt an ordinary one.
  const role: BombRole = carrapetaEnemies(state, viewerId, viewerId)
    ? { side: 'attack', label: 'pode matar', goal: 'cada um por si' }
    : { side: 'defend', label: 'só o portador', goal: 'o time faz a força' };
  // The tag has no seconds, so the badge only redraws when the event starts or ends.
  return state.frenzyUntilMs > now ? { ...role, event: FRENZY_TAG } : role;
}

function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function carrapetaStatus(state: CarrapetaSnapshot, now: number, holderName: (id: number) => string): string {
  const objective = state.kind === 'held'
    ? `${holderName(state.holder)} · avinagra em ${secondsLeft(holdDeadlineMs(state.sinceMs), now)} s`
    : state.kind === 'dropped' ? `no chão · sorteio em ${secondsLeft(state.rerollAtMs, now)} s`
      : 'aguardando sorteio';
  const frenzy = secondsLeft(state.frenzyUntilMs, now);
  return frenzy > 0 ? `${objective} · Batata quente ${frenzy} s` : objective;
}

export function weaponAmmo(
  state: Pick<PlayerState, 'mag' | 'reserve' | 'halvedAmmo' | 'infiniteMgl'>,
  def: WeaponDef,
  warmup: boolean,
): { mag: number; reserve: number | '∞'; capacity: number | null } {
  const capacity = state.halvedAmmo && def.mag > 0 ? magCapacity(def, true) : null;
  const mag = capacity === null ? state.mag[def.id] : Math.min(state.mag[def.id], capacity);
  return { mag, reserve: warmup || (def.id === WEAPON.MGL && state.infiniteMgl) ? '∞' : state.reserve[def.id], capacity };
}

type RankedScore = { id: number; kills: number; deaths: number; points?: number };

export function compareScoreRows(a: RankedScore, b: RankedScore): number {
  return (b.points ?? 0) - (a.points ?? 0) || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id;
}
