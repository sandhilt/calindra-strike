import {
  MINE_CLOSE_UNITS, SHORT_TIMING, SPILL_TIMING, hazardChoice, minesNear,
  type BarrierBox, type BaseHazards, type BodyHazard, type DuctKind, type HazardChoice, type HazardEvent, type HazardState, type HazardUser,
  type SealTiming, type Vec3,
} from '@calindra-strike/shared';
import type { NoticeTone } from './escape-texts.ts';
import { secondsLeft } from './hazard-sync.ts';
import type { HazardMeter } from './hazard-sync.ts';

/**
 * The base's hazards in words: the notices of what they did (the owner's hazard rules, verbatim), the
 * countdown to a sealed room, and the prompt of the place USE would act on. The wire carries codes and numbers only; the
 * room names and the duct labels are written here, once. Game text is Portuguese; a key is the viewer's own binding.
 */

/** The room's name as the rules write it in a line, with its article: `no reator`, `na enfermaria`. */
export interface RoomWords {
  readonly name: string;
  readonly on: 'no' | 'na';
}

/** Keyed by the room names the map holds (ASCII), so a map's rooms and the words stay apart. */
const ROOM_WORDS: Readonly<Record<string, RoomWords>> = {
  reator: { name: 'reator', on: 'no' },
  enfermaria: { name: 'enfermaria', on: 'na' },
  armazem: { name: 'armazém', on: 'no' },
  laboratorio: { name: 'laboratório', on: 'no' },
  necroterio: { name: 'necrotério', on: 'no' },
  arsenal: { name: 'arsenal', on: 'no' },
};

export function roomWords(places: BaseHazards, room: number): RoomWords {
  const key = places.rooms[room]?.name ?? '';
  return ROOM_WORDS[key] ?? { name: key, on: 'no' };
}

/** The duct labels of the rules' table (section 8), by kind. */
export const DUCT_LABEL: Readonly<Record<DuctKind, string>> = {
  fire: 'Jato de fogo', steam: 'Vapor fervendo', shock: 'Duto eletrificado', cold: 'Nitrogênio', rad: 'Poeira radioativa',
};

/** A notice a hazard gives the viewer; the sound is chosen apart (`hazardSound`). */
export interface HazardNotice {
  readonly text: string;
  readonly tone: NoticeTone;
}

const note = (text: string, tone: NoticeTone): HazardNotice => ({ text, tone });

/**
 * The notice for one hazard event, or null for the ones the other lines already show. `viewer` is the viewer's game id:
 * only the one who asked hears a refusal, and only the drowned one hears of it.
 */
export function hazardNotice(event: HazardEvent, places: BaseHazards, viewer: number): HazardNotice | null {
  switch (event.kind) {
    case 'seal':
      return sealNotice(event, places);
    case 'shock':
      if (event.phase === 'loose') return note('CABO SOLTO! Saia da poça e desligue a caixa de disjuntores na parede', 'bad');
      return event.phase === 'cut' ? note('Disjuntor desligado. A poça está segura.', 'good') : null;
    case 'flood':
      return event.filling
        ? note('FLOODOUT! Dutos e subsolo estão enchendo de água. Feche a válvula na casa de bombas.', 'bad')
        : note('Válvula fechada. A água está baixando.', 'good');
    case 'quake':
      return event.phase === 'started' ? note('TERREMOTO! Passagem do subsolo desabando.', 'bad') : null;
    case 'lava':
      if (event.phase === 'erupted') return note('A lava está subindo pelas bocas de lobo! Suba numa plataforma ou no elevador.', 'bad');
      return event.phase === 'cooled' ? note('A água endureceu a lava', 'good') : null;
    case 'duct':
      return event.phase === 'started' ? note(`${DUCT_LABEL[event.ductKind]} no duto! Espere o intervalo para passar`, 'warn') : null;
    case 'nitrogen':
      return event.phase === 'leaked' ? note('VAZAMENTO DE NITROGÊNIO no Ring 2! Saia da sala de resfriamento.', 'bad') : null;
    case 'drown':
      return event.target === viewer ? note('Você se afogou', 'bad') : null;
    case 'refused':
      // The wire does not say which hazard refused; these say what the press did not do, in general words.
      return note(event.why === 'busy' ? 'Já há um perigo em andamento' : 'Nada a fazer aqui agora', 'warn');
    case 'drip':
      return event.phase === 'hit' && event.target === viewer ? note('Pingou radiação em você', 'warn') : null;
    case 'rubble': case 'lightning': case 'mine': case 'accident': case 'lamps':
      return null;
  }
}

function sealNotice(event: Extract<HazardEvent, { kind: 'seal' }>, places: BaseHazards): HazardNotice {
  const { on, name } = roomWords(places, event.room);
  const fire = event.by === 'short';
  const locked = on === 'na' ? 'lacrada' : 'lacrado';
  switch (event.phase) {
    case 'warned':
      return fire
        ? note(`CURTO-CIRCUITO ${on} ${name}! As portas vão lacrar em ${secondsLeft(SHORT_TIMING.warnTicks)} segundos. Saia já!`, 'warn')
        : note(`VAZAMENTO RADIOATIVO ${on} ${name}! As portas vão lacrar em ${secondsLeft(SPILL_TIMING.warnTicks)} segundos. Saia já!`, 'bad');
    case 'sealed':
      return fire
        ? note(`Contenção de incêndio: ${name} ${locked}. Quem ficou dentro só sai pelos dutos.`, 'warn')
        : note(`Quarentena: ${name} ${locked}. Quem ficou dentro só sai pelos dutos.`, 'warn');
    case 'opened':
      return fire
        ? note('Incêndio controlado. Portas liberadas.', 'good')
        : note('Descontaminação concluída. Portas liberadas.', 'good');
  }
}

/**
 * The one countdown line for a sealed room: the seconds before the doors lock, and the seconds left inside. Null when no
 * room is in its warning or its seal. The fire and the spill never overlap, so the first one running wins.
 */
export function hazardCountdownLine(state: HazardState, places: BaseHazards): string | null {
  const short = state.short;
  if (short.phase !== 'idle') return sealCountdown(short.phase, short.age, short.room, places, SHORT_TIMING, 'fire');
  const spill = state.spill;
  if (spill.phase !== 'idle') return sealCountdown(spill.phase, spill.age, spill.room, places, SPILL_TIMING, 'spill');
  return null;
}

/** The warning of a mine near the viewer's feet, or null when there is none. It names no direction: the player has to look down. */
export function mineWarning(state: HazardState, places: BaseHazards, at: Vec3): string | null {
  const [nearest] = minesNear(places.mines, state.mines, at);
  if (!nearest) return null;
  return nearest.distance < MINE_CLOSE_UNITS ? 'MINA NO SEU PÉ!' : 'Mina por perto. Olhe para o chão.';
}

function sealCountdown(
  phase: 'warning' | 'sealed', age: number, room: number, places: BaseHazards,
  timing: SealTiming, kind: 'fire' | 'spill',
): string {
  const { on, name } = roomWords(places, room);
  if (phase === 'warning') return `Portas lacram em ${secondsLeft(timing.warnTicks - age)} s`;
  const left = secondsLeft(timing.endTicks - age);
  return kind === 'fire' ? `Incêndio ${on} ${name}: ${left} s` : `Vazamento radioativo ${on} ${name}: ${left} s`;
}

/** The sound a hazard event plays for `viewer`; `null` for the silent ones. The client maps each name to an `Sfx` call. */
export type HazardSound =
  | 'beep' | 'denied' | 'click' | 'geiger' | 'boom' | 'arc' | 'rumble' | 'hiss' | 'splash' | 'crackle' | 'thunder' | 'mine-beep' | 'drop' | 'power-down';

export function hazardSound(event: HazardEvent, viewer: number): HazardSound | null {
  switch (event.kind) {
    case 'seal':
      if (event.phase === 'warned') return 'beep';
      return event.phase === 'sealed' ? 'denied' : 'click';
    case 'shock':
      if (event.phase === 'loose') return 'arc';
      return event.phase === 'cut' ? 'click' : null;
    case 'flood':
      return event.filling ? 'splash' : 'click';
    case 'quake':
      return event.phase === 'started' ? 'rumble' : null;
    case 'rubble':
      return event.phase === 'fell' ? 'boom' : null;
    case 'lava':
      return event.phase === 'erupted' || event.phase === 'cooled' ? 'hiss' : null;
    case 'duct':
      return event.phase === 'started' ? 'hiss' : null;
    case 'nitrogen':
      return event.phase === 'leaked' ? 'hiss' : null;
    case 'accident':
      return event.phase === 'started' ? 'crackle' : null;
    case 'mine':
      if (event.phase === 'fused') return 'mine-beep';
      return event.phase === 'blast' ? 'boom' : null;
    case 'lightning':
      return event.phase === 'struck' ? 'thunder' : null;
    case 'drown':
      return event.target === viewer ? 'denied' : null;
    case 'refused':
      return 'denied';
    case 'drip':
      return event.phase === 'landed' ? 'drop' : null;
    case 'lamps':
      return 'power-down';
  }
}

/** The middle of a box's floor: where a sound of the place comes from. */
export const boxFloorCentre = (box: BarrierBox): Vec3 => ({ x: (box.minX + box.maxX) / 2, y: box.minY, z: (box.minZ + box.maxZ) / 2 });

/** The middle of a room's floor, or null for a room the map does not have. */
export const roomSpot = (places: BaseHazards, room: number): Vec3 | null =>
  places.rooms[room] ? boxFloorCentre(places.rooms[room]) : null;

/** The Geiger counter's clicks a second at a dose (percent): none at zero, then a few more the higher the dose (tuning values). */
const GEIGER_HZ_LOW = 1;
const GEIGER_HZ_HIGH = 12;
export const geigerRate = (dose: number): number =>
  dose > 0 ? GEIGER_HZ_LOW + (GEIGER_HZ_HIGH - GEIGER_HZ_LOW) * Math.min(1, dose / 100) : 0;

/** How often a fire crackles in its sealed room and the flood rushes at its valve, in seconds (tuning values). */
export const FIRE_CRACKLE_SECONDS = 0.8;
export const FLOOD_RUSH_SECONDS = 1.2;

export const HAZARD_METER_COLOUR: Readonly<Record<HazardMeter['key'], string>> = { air: '#6fb7ff', dose: '#ffe14d', cold: '#bfe9ff' };

/** The label of one of the viewer's meters, in the words the notices use. */
export function hazardMeterLabel(key: HazardMeter['key'], body: BodyHazard): string {
  switch (key) {
    case 'air':
      return `Ar: ${secondsLeft(body.air)} s`;
    case 'dose':
      return `Radiação: ${Math.round(body.dose)}%`;
    case 'cold':
      return `Frio: ${Math.round(body.cold)}%`;
  }
}

/** Where a hazard event is heard from, or null for one with no place of its own. */
export function hazardSpot(event: HazardEvent, places: BaseHazards): Vec3 | null {
  switch (event.kind) {
    case 'seal':
      return roomSpot(places, event.room);
    case 'shock':
      return places.cables[event.spot]?.at ?? null;
    case 'flood':
      return places.valve.at;
    case 'rubble':
      return places.rubble[event.site] ? boxFloorCentre(places.rubble[event.site]) : null;
    case 'duct':
      return places.ducts[event.spot] ?? null;
    case 'accident':
      return event.accident === 'wreck' ? places.wrecks[event.spot]?.at ?? null : places.casks[event.spot] ?? null;
    case 'mine':
      return places.mines[event.mine] ?? null;
    case 'lightning':
      return { x: event.x, y: event.y, z: event.z };
    case 'drip':
      return event.phase === 'landed' ? { x: event.x, y: event.y, z: event.z } : null;
    default:
      return null;
  }
}

/** The line of the press at a hazard place, as the viewer reads it. */
export function hazardAnswerLine(choice: HazardChoice, state: HazardState, key: string): string {
  switch (choice.answer.kind) {
    case 'cut':
      return `${key} desliga o disjuntor da poça`;
    case 'valve':
      return state.flood.filling ? `${key} fecha a válvula` : `${key} abre a válvula e inunda tudo`;
    case 'dig':
      return `${key} escava os escombros`;
  }
}

/**
 * The hazard place USE would act on for this person, as `hazardChoice` finds it, with its line. Zombies get none.
 * `rival` is the distance of a nearer USE, as in `hazardChoice`.
 */
export function hazardUseLine(
  places: BaseHazards, state: HazardState, user: HazardUser, key: string, rival = Infinity,
): { readonly distance: number; readonly line: string } | null {
  const choice = hazardChoice(places, state, user, rival);
  if (!choice) return null;
  return { distance: choice.distance, line: hazardAnswerLine(choice, state, key) };
}
