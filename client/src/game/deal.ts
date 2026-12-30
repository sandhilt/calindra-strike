import { dealRole, type DealEvent, type DealRound } from '@calindra-strike/shared';
import type { BombRole } from './bomb.ts';
import type { RoundBanner } from './round-banner.ts';

export const VIP_BUY_NOTICE = 'O cliente usa kit fixo e não pode comprar.';

const ROLES: Record<ReturnType<typeof dealRole>, BombRole> = {
  vip: { side: 'attack', label: 'cliente VIP', goal: 'chegue à sala de assinatura' },
  escort: { side: 'attack', label: 'escolta', goal: 'proteja o cliente até a sala' },
  rival: { side: 'defend', label: 'rival', goal: 'impeça a assinatura' },
};

export function dealLine(deal: DealRound, viewer: number, team: number): BombRole {
  return ROLES[dealRole(deal, viewer, team)];
}

export function seesVipMarker(deal: DealRound, viewer: number, team: number, spectator: boolean): boolean {
  return spectator || dealRole(deal, viewer, team) === 'escort';
}

const TITLES = {
  signed: 'CONTRATO ASSINADO',
  secured: 'NEGÓCIO GARANTIDO',
  lost: 'PERDEMOS O CLIENTE',
  late: 'O CLIENTE DESISTIU',
  void: 'REUNIÃO REMARCADA',
};

export function dealBanner(event: DealEvent, team: number, winner: string, color: string): RoundBanner | null {
  if (event.what === 'start') return null;
  const title = TITLES[event.what];
  if (event.what === 'void') return { title, subtitle: 'O cliente saiu. Mesmos lados, sem ponto.', tone: 'draw', color: '' };
  const won = team === event.team;
  const subtitle = team < 0 ? `${winner} venceu a rodada` : won ? 'Sua equipe venceu a rodada' : 'Sua equipe perdeu a rodada';
  return { title, subtitle, tone: won ? 'gain' : 'other', color: won ? '' : color };
}
