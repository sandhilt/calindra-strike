import {
  HELICOPTER_LAST_CALL_TICKS, TICK_RATE,
  type BaseHarmCause, type EscapeEvent, type PartKind, type SatelliteDownReason, type TurretSide,
} from '@calindra-strike/shared';

/**
 * The escape's words and what the viewer hears of it. Game text is Portuguese; the codes come from the wire and are
 * turned into words here, once. Turret, satellite and civilian lines are new (the rules only name the helicopter's).
 */

export const PART_NAME: Readonly<Record<PartKind, string>> = {
  pa: 'pá do rotor', bateria: 'bateria', mangueira: 'mangueira hidráulica', vela: 'vela de ignição',
};

export const SIDE_NAME: Readonly<Record<TurretSide, string>> = { east: 'leste', west: 'oeste' };

const SIDES_ON_WIRE: readonly TurretSide[] = ['east', 'west'];

const SATELLITE_REASON: Readonly<Record<SatelliteDownReason, string>> = {
  storm: 'mau tempo', signal: 'falha no sinal', crash: 'queda', manual: 'desligada',
};

/** The short word and the icon of what hurt a player near the health bar (`harm`). The hazards of the base share the table. */
export type HarmIcon =
  | 'turret' | 'crash' | 'fire' | 'explosion' | 'burn' | 'lava' | 'radiation' | 'shock' | 'lightning' | 'cold' | 'hail' | 'air' | 'cave-in' | 'claw';

export const HARM_CAUSE: Readonly<Record<BaseHarmCause, { readonly word: string; readonly icon: HarmIcon }>> = {
  turret: { word: 'torreta', icon: 'turret' },
  crash: { word: 'queda', icon: 'crash' },
  fire: { word: 'fogo', icon: 'fire' },
  blast: { word: 'explosão', icon: 'explosion' },
  explosion: { word: 'explosão', icon: 'explosion' },
  burn: { word: 'queimadura', icon: 'burn' },
  lava: { word: 'lava', icon: 'lava' },
  radiation: { word: 'radiação', icon: 'radiation' },
  shock: { word: 'choque', icon: 'shock' },
  lightning: { word: 'raio', icon: 'lightning' },
  cold: { word: 'frio', icon: 'cold' },
  hail: { word: 'granizo', icon: 'hail' },
  air: { word: 'afogamento', icon: 'air' },
  'cave-in': { word: 'desabamento', icon: 'cave-in' },
  dog: { word: 'cachorro', icon: 'claw' },
};

/** How long a cause of harm stays beside the health bar, in ms (tuning value). */
export const HARM_SHOW_MS = 1500;

/** A harm on show: its icon, its word, and the server ms it stays until. */
export interface HarmShown {
  readonly icon: HarmIcon;
  readonly word: string;
  readonly until: number;
}

/** The harms still on show at `now`, in the order they first hit: several can show at once, one per icon. */
export function activeHarms(shown: ReadonlyMap<HarmIcon, HarmShown>, now: number): readonly HarmShown[] {
  return [...shown.values()].filter((harm) => now < harm.until);
}

export type NoticeTone = 'info' | 'good' | 'warn' | 'bad';
/** The notice's colour in the HUD, by tone. */
export const NOTICE_COLOUR: Readonly<Record<NoticeTone, string>> = { info: '#cfd6dc', good: '#2fd16a', warn: '#ffb52e', bad: '#ff5b4d' };
/** The sound a notice plays, as the client's `Sfx` names it. */
export type NoticeSound = 'siren' | 'boom' | 'beep' | 'fanfare' | 'denied' | 'click';

export interface EscapeNotice {
  readonly text: string;
  readonly tone: NoticeTone;
  readonly sound: NoticeSound | null;
  /** Where the sound is, for the ones that come from a place (a crash, a blast). */
  readonly at: { readonly x: number; readonly z: number } | null;
}

const quiet = (text: string, tone: NoticeTone): EscapeNotice => ({ text, tone, sound: null, at: null });
const sounding = (text: string, tone: NoticeTone, sound: NoticeSound): EscapeNotice => ({ text, tone, sound, at: null });

/**
 * The notice an escape event gives everybody, or null for the ones the prompts or the sounds already show. `viewer` is the
 * viewer's game id: their own actions say so, the others' name nobody.
 */
export function escapeNotice(event: EscapeEvent, viewer: number): EscapeNotice | null {
  switch (event.k) {
    case 'code-red': {
      const tail = event.helicopter === 'calling' ? ', helicóptero a caminho.'
        : event.helicopter === 'waitingForSatellite' ? '. O resgate espera o satélite: alinhe a antena no pátio.' : '.';
      return sounding(`KERNEL PANIC! Dutos fechados, OOM Killer armando${tail}`, 'warn', 'siren');
    }
    case 'side-armed':
      return quiet(`OOM Killer ${SIDE_NAME[SIDES_ON_WIRE[event.side]]} armado`, 'info');
    case 'console':
      return quiet(`Console ${SIDE_NAME[SIDES_ON_WIRE[event.side]]}: OOM Killer ${event.wanted ? 'ligado' : 'desligado'}`, 'info');
    case 'turret-overheated':
      return quiet('Torreta do OOM Killer superaquecida: reinicie-a no painel', 'warn');
    case 'turret-jam-ready':
      return quiet('Torreta do OOM Killer pronta para reiniciar', 'info');
    case 'satellite-down':
      return sounding(`Satélite fora do ar (${SATELLITE_REASON[event.reason]}). Alinhe a antena no pátio.`, 'warn', 'beep');
    case 'satellite-restored':
      return sounding('Sinal do satélite restabelecido.', 'good', 'beep');
    case 'satellite-axis':
      return event.locked && event.axis === 1 ? quiet('Primeiro eixo travado. Alinhe o segundo.', 'info') : null;
    case 'part-fitted':
      return quiet(`Peça instalada: ${PART_NAME[event.part]}`, 'good');
    case 'fuel-poured':
      return quiet(`Combustível do helicóptero: ${event.percent}%`, 'info');
    case 'fuel-filled':
      return event.by === viewer ? quiet('Galão cheio. Leve-o ao helicóptero.', 'info') : null;
    case 'repair-cancelled':
      return event.by === viewer ? quiet('Conserto interrompido: você se afastou', 'warn') : null;
    case 'heli-called':
      return sounding(event.firstCall ? 'Helicóptero a caminho, base. Aguentem firme.' : 'De novo, base? Esse já está a caminho.', 'good', 'siren');
    case 'heli-landing':
      return quiet('O resgate está chegando ao heliporto', 'info');
    case 'heli-landed':
      return sounding('O helicóptero novo pousou', 'good', 'beep');
    case 'heli-landing-crashed':
      return sounding('O resgate caiu no pouso!', 'bad', 'boom');
    case 'heli-broke':
      return sounding(`O helicóptero quebrou! Falta a peça: ${PART_NAME[event.part]}`, 'bad', 'denied');
    case 'heli-critical':
      return sounding('O helicóptero vai explodir! Saia do heliporto!', 'bad', 'siren');
    case 'heli-exploded':
      return sounding('O helicóptero explodiu!', 'bad', 'boom');
    case 'heli-wreck-gone':
      return quiet('Restou só a fumaça. Peça outro helicóptero pelo rádio.', 'warn');
    case 'heli-repaired':
      return sounding('Helicóptero consertado', 'good', 'fanfare');
    case 'last-call':
      return sounding(`Último chamado: decolagem em ${HELICOPTER_LAST_CALL_TICKS / TICK_RATE} s`, 'good', 'siren');
    case 'last-call-cancelled':
      return quiet('Decolagem cancelada', 'warn');
    case 'escape':
      return sounding('O helicóptero decolou com os sobreviventes', 'good', 'fanfare');
    case 'civilian-called':
      return event.by === viewer ? quiet('Processo órfão: "Estou com você!" Leve ao heliporto.', 'good') : null;
    case 'civilian-boarded':
      return quiet('Processo órfão a bordo.', 'good');
    case 'civilian-bitten':
      return quiet('Um zumbi está atacando um processo órfão!', 'warn');
    case 'civilian-lost':
      return sounding('Um processo órfão morreu.', 'bad', 'denied');
    case 'crash-started':
      return quiet(`Aeronave atingida. Vai cair ${event.zone === 'base' ? 'dentro da base' : 'no deserto'}!`, 'warn');
    case 'crash-impact':
      return { ...sounding(`Caiu um ${event.kind === 'jet' ? 'caça' : 'helicóptero'}.`, 'bad', 'boom'), at: { x: event.x, z: event.z } };
    default:
      return null;
  }
}

/** The crowd rule: a sound from the escape plays at most this often for each kind, and it is quieter with distance. */
export const CROWD_GAP_MS = 250;
/** Beyond this many units a sound from the escape is at its quietest share (tuning values). */
export const CROWD_FAR_UNITS = 1400;
export const CROWD_QUIETEST_SHARE = 0.25;

/** Keeps a kind of sound from stacking: one per `CROWD_GAP_MS` for each name. Pure, the clock is passed in. */
export class CrowdGate {
  private readonly last = new Map<string, number>();

  /** Whether a sound of this kind may play at `now` (ms); when it may, the gap starts. */
  allow(kind: string, now: number): boolean {
    const previous = this.last.get(kind);
    if (previous !== undefined && now - previous < CROWD_GAP_MS) return false;
    this.last.set(kind, now);
    return true;
  }
}

/** How loud a sound `units` away plays, as a share of its own level. */
export function crowdShare(units: number): number {
  const near = 1 - Math.min(1, Math.max(0, units / CROWD_FAR_UNITS));
  return CROWD_QUIETEST_SHARE + (1 - CROWD_QUIETEST_SHARE) * near;
}
