import type { BarrierDef, BaseEvent, BaseRefusal, CardId, LiftOrder, MapDef } from '@calindra-strike/shared';

/**
 * The base's Portuguese, verbatim from the owner's access, power and defence rules (section 15). Placeholders are filled by
 * the functions below; the wire carries codes and indices, never these words.
 */

/** Each card's name in the text, its colour and its symbol. The colour never stands alone: the name and symbol go with it. */
export const CARD_META: Readonly<Record<CardId, { readonly name: string; readonly colour: string; readonly symbol: string; readonly opens: string }>> = {
  blue: { name: 'azul', colour: '#2f8bff', symbol: '■', opens: 'armazém e arsenal' },
  red: { name: 'vermelho', colour: '#e8352a', symbol: '✚', opens: 'enfermaria' },
  yellow: { name: 'amarelo', colour: '#e0a800', symbol: '▲', opens: 'necrotério e elevador até o Ring 1' },
  master: { name: 'root', colour: '#a35bff', symbol: '★', opens: 'todas as portas e o elevador até o Ring 0' },
  sandbox: { name: 'Sandbox', colour: '#e05cf0', symbol: '◆', opens: 'a sala Sandbox, no Ring 1' },
};

/** The place a card was last seen, from the map's card spots; null while the spot is not known. */
export function spotName(map: MapDef, seen: number | undefined): string | null {
  if (seen === undefined) return null;
  return map.access?.cardSpots[seen]?.name ?? null;
}

/** "Porta do armazém: precisa do cartão azul (visto no armazém)", without the last part while the spot is not known. */
export function missingCardText(doorName: string, card: CardId, spot: string | null): string {
  const seen = spot === null ? '' : ` (visto ${spot})`;
  return `Porta ${doorName}: precisa do cartão ${CARD_META[card].name}${seen}`;
}

/** The refusal of a denied card, to the player who pressed. `what` is the door or the lift that asks. */
export function deniedText(what: string, card: CardId, spot: string | null): string {
  const seen = spot === null ? '' : ` Ele foi visto ${spot}.`;
  return `Acesso negado: ${what} pede o cartão ${CARD_META[card].name}.${seen}`;
}

export const accessGranted = (card: CardId): string => `Acesso liberado: cartão ${CARD_META[card].name}`;
export const cardPicked = (card: CardId): string => `Cartão ${CARD_META[card].name}. Abre: ${CARD_META[card].opens}`;

/**
 * A lift's refusal, to the player who asked. The top stop is the ground, so an up order with nowhere to go says
 * "Já é o térreo" and a down order at the bottom says "Último andar", as the cab's own buttons do.
 */
export function liftRefusalText(why: BaseRefusal, order: LiftOrder): string {
  switch (why) {
    case 'power':
      return 'Elevador sem energia';
    case 'zombie':
      return 'Zumbi não usa elevador: vá pelos dutos';
    case 'busy':
      return 'O elevador está vindo';
    case 'range':
      return 'Chegue à porta do elevador';
    case 'nowhere':
      if (order === 'call') return 'O elevador já está aqui';
      return order === 'up' ? 'Já é o térreo' : 'Último andar';
    case 'sealed':
    case 'doorway':
      return 'Não dá para usar o elevador agora';
  }
}

/** The blackout caption (7 s), the note when the power comes back (3 s) and the countdown on the HUD. */
export const BLACKOUT_CAPTION = 'BLACKOUT! Energia do complexo desligada. Religue num painel de energia.';
export const POWER_BACK_CAPTION = 'Energia religada';
export const blackoutCountdown = (ms: number): string => `Sem energia: ${Math.ceil(ms / 1000)} s`;

/**
 * What a denial names: the door that asks for the card, or the lift stop the card opens (`liftCards`), so the card says
 * which floor was asked for.
 */
export function askingName(map: MapDef, event: Extract<BaseEvent, { k: 'denied' }>): string {
  if (event.lift !== undefined) {
    const floor = map.access?.liftCards.find((rule) => rule.card === event.card)?.floor;
    return floor === undefined ? 'o elevador' : `o elevador para ${stopName(map, floor)}`;
  }
  const def = event.door === undefined ? undefined : map.barriers?.[event.door];
  if (def?.kind === 'gate') return `o portão ${def.name}`;
  return def ? `a porta ${def.name}` : 'a porta';
}

/** What the zombies did to the barrier they clawed down. */
export function brokenText(def: BarrierDef): string {
  if (def.kind === 'gate') return `Os zumbis derrubaram o portão ${def.name}`;
  return `Os zumbis arrombaram a ${def.kind === 'grille' ? 'grade' : 'porta'} ${def.name}`;
}

/** A floor's name as the HUD writes it: "térreo" in lower case, the others as the map names them. */
export function stopName(map: MapDef, floorY: number): string {
  const name = map.floors.find((floor) => floor.y === floorY)?.name ?? 'térreo';
  return name === 'Térreo' ? 'térreo' : name;
}
