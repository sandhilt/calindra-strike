import { WEAPONS, type BaseRewards, type RewardEvent, type RewardState, type Vec3 } from '@calindra-strike/shared';
import { itemName } from './reward-prompts.ts';
import type { RewardHudData } from './reward-sync.ts';

export interface RewardNotice {
  readonly text: string;
  readonly tone: 'info' | 'good' | 'warn' | 'bad';
}

/** Portuguese notice for a reward event, or null when it belongs to another player. `specimen` names the reactor's creature. */
export function rewardNotice(event: RewardEvent, viewer: number, specimen: string): RewardNotice | null {
  switch (event.kind) {
    case 'armed':
      return event.target === viewer ? notice(`Arma: ${WEAPONS[event.weapon].name}`, 'good') : null;
    case 'cache': {
      if (event.target !== viewer) return null;
      switch (event.reward) {
        case 'ammo': return notice('Munição perfurante: dano dobrado', 'good');
        case 'serum': return notice('Soro experimental: imune à infecção', 'good');
        case 'kit': return notice('Equipado: fuzil e colete, metade do dano', 'good');
      }
    }
    case 'boon': {
      if (event.phase === 'appeared') return notice('Algo apareceu em um canto da base.', 'info');
      if (event.phase === 'expired') return notice('O achado desapareceu.', 'info');
      if (event.phase !== 'found') return null;
      if (event.target !== viewer) return null;
      switch (event.reward) {
        case 'ammo': return notice('Munição perfurante: dano dobrado', 'good');
        case 'serum': return notice('Soro experimental: imune à infecção', 'good');
        case 'spring': return notice('Nascente limpa: vida cheia e radiação lavada', 'good');
        case 'crystal': return notice('Cristal azul: você corre mais', 'good');
        case 'dog': return notice('O cachorro que come branch virou seu amigo', 'good');
      }
    }
    case 'dog-left':
      return event.target === viewer ? notice('O cachorro farejou outra branch e foi embora', 'warn') : null;
    case 'reactor':
      return event.phase === 'hot'
        ? notice(`${specimen} acordou no reator! Pegue boro e reagente. Agitado, ele traz desastres mais rápidos.`, 'warn')
        : notice('O reator passou do limite! Blackout e vazamento radioativo.', 'bad');
    case 'reactor-item':
      return event.target === viewer ? notice(`Você pegou: ${itemName(event.item)}`, 'good') : null;
    case 'reactor-game':
      if (event.target !== viewer) return null;
      switch (event.phase) {
        case 'started': return notice(event.station === 'tank' ? `Injete no ritmo de ${specimen}` : 'Desça as barras de controle', 'info');
        case 'hit': return notice('Acertou o ritmo do reator.', 'good');
        case 'miss': return notice('O ponteiro passou do verde. O reator esquentou.', 'warn');
        case 'sample': return notice(`${specimen} se acalmou. Leve a amostra e o boro ao reator.`, 'good');
        case 'stable': return notice('Reator estável! OOM Killer sem superaquecer por 120 s e você imune por 60 s. Os desastres voltam ao ritmo normal.', 'good');
      }
    case 'sandbox':
      return sandboxNotice(event.phase, event.target === viewer, specimen);
    default:
      return assertNever(event);
  }
}

/** The Escalonador: everybody hears how it ended, only the player how it goes. */
function sandboxNotice(phase: Extract<RewardEvent, { kind: 'sandbox' }>['phase'], own: boolean, specimen: string): RewardNotice | null {
  switch (phase) {
    case 'won': return notice(own
      ? `Sandbox em sono profundo e ${specimen} se acalmou no reator. Você está imune por 60 s, com munição perfurante.`
      : `A Sandbox dorme fundo e ${specimen} se acalmou no reator.`, 'good');
    case 'lost': return notice(`Os processos da Sandbox acordaram! ${specimen} se agitou no reator.`, 'bad');
    case 'started': return own ? notice('Escalonador: aperte na lâmpada sobre quem está acordando', 'info') : null;
    case 'hit': return own ? notice('Voltou a dormir. Outro está acordando e a lâmpada acelerou.', 'good') : null;
    case 'miss': return own ? notice('Errou o processo. No terceiro erro todos acordam.', 'warn') : null;
  }
}

function notice(text: string, tone: RewardNotice['tone']): RewardNotice {
  return { text, tone };
}

function assertNever(value: never): never {
  throw new Error(`Unhandled reward event: ${JSON.stringify(value)}`);
}

/** How near the hidden find must be, horizontally, before its soft chime sounds (units), the preview's ear range. */
export const FIND_CHIME_UNITS = 900;
/** The chime repeats this often while the viewer is near (seconds), the preview's ping (tuning value). */
export const FIND_CHIME_REPEAT_SECONDS = 2.6;
/** A find on another floor does not chime: the floors of the base are farther apart than this (units, the preview's rule). */
const FIND_CHIME_FLOOR_UNITS = 110;

export interface SandboxBanner {
  readonly title: string;
  readonly subtitle: string;
  /** A win, or the loss that everybody pays. */
  readonly tone: 'gain' | 'other';
}

/** The big banner for how the Escalonador ended, or null for every other reward event. */
export function sandboxBanner(event: RewardEvent, specimen: string): SandboxBanner | null {
  if (event.kind !== 'sandbox') return null;
  if (event.phase === 'won') return { title: 'Processos em suspensão', subtitle: `Sandbox em sono profundo, ${specimen} se acalmou`, tone: 'gain' };
  if (event.phase === 'lost') return { title: 'A Sandbox acordou', subtitle: `${specimen} se agitou no reator`, tone: 'other' };
  return null;
}

/** Sounds the rewards make, as the client's `Sfx` plays them. */
export type RewardSound = 'deploy' | 'loot' | 'pickup' | 'rumble' | 'boom' | 'beep' | 'denied' | 'click' | 'fanfare';

const SANDBOX_SOUND: Record<Extract<RewardEvent, { kind: 'sandbox' }>['phase'], RewardSound> = {
  started: 'click', hit: 'beep', miss: 'denied', won: 'fanfare', lost: 'boom',
};

/** The sound an event makes for everybody near it, or null for the events that only write a notice. */
export function rewardSound(event: RewardEvent): RewardSound | null {
  switch (event.kind) {
    case 'armed': return 'deploy';
    case 'cache': return 'loot';
    case 'boon': return event.phase === 'found' ? 'loot' : null;
    case 'dog-left': return null;
    case 'reactor': return event.phase === 'hot' ? 'rumble' : 'boom';
    case 'reactor-item': return 'pickup';
    case 'sandbox': return SANDBOX_SOUND[event.phase];
    case 'reactor-game':
      switch (event.phase) {
        case 'started': return 'click';
        case 'hit': return 'beep';
        case 'miss': return 'denied';
        case 'sample': return 'click';
        case 'stable': return 'fanfare';
      }
  }
}

/** Where a reward's sound is placed in the world, or null to play it at the viewer. */
export function rewardSpot(event: RewardEvent, places: BaseRewards): Vec3 | null {
  switch (event.kind) {
    case 'armed': return places.lockers[event.locker]?.at ?? null;
    case 'cache': return places.caches[event.cache]?.at ?? null;
    case 'reactor': return places.core;
    case 'reactor-game': return places[event.station];
    case 'sandbox': return places.sandbox.console;
    default: return null;
  }
}

/**
 * Where the hidden find's chime sounds: its nook, when the viewer is near it on the same floor. A find that is gone, or
 * one out of reach, gives null. The client repeats the chime on its timer, so this only decides whether it may sound.
 */
export function findChime(state: RewardState, places: BaseRewards, at: Vec3): { readonly spot: Vec3 } | null {
  const boon = state.boon;
  if (!boon) return null;
  const spot = places.nooks[boon.nook];
  if (Math.abs(at.y - spot.y) >= FIND_CHIME_FLOOR_UNITS || Math.hypot(at.x - spot.x, at.z - spot.z) >= FIND_CHIME_UNITS) return null;
  return { spot };
}

const BUFF_NAME: Record<RewardHudData['buffs'][number]['kind'], string> = {
  ammo: 'Munição perfurante', immune: 'Imune à infecção', vest: 'Colete', pace: 'Passo rápido',
};

/** The HUD chips of the viewer's rewards: each buff with its seconds left, the dog while it follows, the heat while hot, and the items carried. */
export function rewardChips(hud: RewardHudData): readonly string[] {
  return [
    ...hud.buffs.map(({ kind, seconds }) => `${BUFF_NAME[kind]} ${seconds} s`),
    ...(hud.dog === null ? [] : [`Cachorro com você: ${hud.dog} s`]),
    ...(hud.heat === null ? [] : [`Calor do reator ${Math.round(hud.heat)}%`]),
    ...hud.carrying.map((item) => `Carregando: ${itemName(item)}`),
  ];
}

/** The survivor's objective until a gun is in hand or the first zombie rises: get armed in the barracks. */
export function armingLine(input: { readonly survivor: boolean; readonly pistolOnly: boolean; readonly active: boolean }): string | null {
  return input.survivor && input.pistolOnly && !input.active ? 'Equipe-se no alojamento' : null;
}
