import type { EscapeState } from './escape-interactions.ts';
import { USE_HEIGHT_UNITS } from './interactions.ts';

/**
 * The base's two-way radio with the support desk. One conversation at a time for the whole map, so everybody hears the
 * same voice: the server runs it (`RadioDeskDirector`) and the wire carries only a script index and a line. The words
 * live here so both sides agree. Lines are the preview's (`base3d.html`, v23), verbatim.
 */

export type DeskSpeaker = 'base' | 'suporte';
export type DeskLine = readonly [speaker: DeskSpeaker, text: string];
export type DeskScript = readonly DeskLine[];

/** The conditions that call the desk when they turn on, in the order the preview lists them. */
export const DESK_ALERT_KEYS = ['black', 'flood', 'quake', 'lava', 'gas', 'fire', 'spill', 'sat', 'heli', 'boom', 'shock'] as const;
export type DeskAlert = (typeof DESK_ALERT_KEYS)[number];

/** Idle calls: a random one, never the same twice in a row. */
export const DESK_CALLS: readonly DeskScript[] = [
  [['base', 'Suporte, aqui é a base. Os zumbis tomaram o pátio, câmbio.'], ['suporte', 'Base, você já tentou desligar e ligar de novo?'], ['base', 'É exatamente isso que eu estou tentando fazer!']],
  [['base', 'Suporte, o cachorro que come branch escapou da jaula.'], ['suporte', 'Entendido. Ele já comeu a main?'], ['base', 'Ainda não. Só as que ninguém revisou.']],
  [['base', 'Suporte, preciso de resgate no heliporto.'], ['suporte', 'Seu chamado é muito importante para nós. Posição na fila: 47.']],
  [['suporte', 'Base, abri um chamado para o seu apocalipse. Qual a prioridade?'], ['base', 'Altíssima! Tem um zumbi na minha porta!'], ['suporte', 'Vou colocar como média.']],
  [['suporte', 'Base, o helicóptero só sai depois que o sistema reiniciar.'], ['base', 'Copiado. Indo para o bunker, câmbio.']],
  [['base', 'Suporte, tem alguém tossindo aqui do meu lado.'], ['suporte', 'Base, afaste-se dessa pessoa. Devagar.']],
  [['base', 'Suporte, na minha máquina os zumbis não aparecem.'], ['suporte', 'Então vamos evacuar a sua máquina.']],
  [['base', 'Suporte, ainda tem processos órfãos no subsolo, câmbio.'], ['suporte', 'Traga todos, base. O helicóptero só decola com a lista completa.']],
];

/** Idle calls while the radio is hit by interference (the preview's `RFI_CALLS`): the words break up on the way. */
export const DESK_RFI_CALLS: readonly DeskScript[] = [
  [['base', 'Suporte, precisamos de um helicóptero agora!'], ['suporte', 'Base, tá cortando… vocês querem um copo d’água?'], ['base', 'HELICÓPTERO! Com hélice!'], ['suporte', 'Anotado: ventilador de teto, prazo 5 dias úteis.']],
  [['base', 'Suporte, o reator tá vazando no setor leste!'], ['suporte', 'Entendido, o roteador tá falhando no oeste.'], ['base', 'Não é o Wi-Fi, é radiação!'], ['suporte', 'Já tentou trocar o canal do Wi-Fi, base?']],
  [['suporte', 'Base, cortou tudo. Vocês estão em quarentena?'], ['base', 'Não, estamos cercados de zumbis!'], ['suporte', 'Cercados de zumba? Que bom que o clima melhorou aí.']],
  [['base', 'Suporte, fecha o portão principal, câmbio!'], ['suporte', 'Chiado forte… ouvi "deixa o botão normal".'], ['base', 'FECHA O PORTÃO! Tem vinte processos entrando!'], ['suporte', 'Abri mais vinte chamados, base. De nada.']],
  [['base', 'Suporte, o cachorro que come branch mordeu o cabo!'], ['suporte', 'Base, você disse que o almoço acabou?'], ['base', 'O CACHORRO! Ele tá no Ring 0!'], ['suporte', 'A gente não entrega marmita no Ring 0, base.']],
  [['suporte', 'Base, confirme: quantos processos órfãos faltam?'], ['base', 'Três! Um no Ring 2 e dois na mina!'], ['suporte', 'Copiado: dezesseis na fila. Boa sorte.'], ['base', 'TRÊS! Não dezesseis! Esse rádio não presta!']],
  [['base', 'Suporte, manda munição perfurante, tá acabando!'], ['suporte', 'Interferência total… ouvi "manda música relaxante".'], ['suporte', 'Coloquei lo-fi nos alto-falantes do pátio.'], ['base', 'Eu vou jogar esse rádio na lava!']],
  [['base', 'Suporte, o terminal pediu senha de administrador!'], ['suporte', 'A senha é "calindra"… kzzzt… tudo minúsculo… kzzzt…'], ['base', 'Cortou bem na senha! Repete!'], ['suporte', 'Por segurança só posso falar uma vez, base.']],
];

/** One call per condition, from the preview's `ALERT` table. */
export const DESK_ALERTS: Readonly<Record<DeskAlert, DeskScript>> = {
  black: [['base', 'Suporte, ficamos sem luz!'], ['suporte', 'Base, religue num painel de energia. E não abra a porta.']],
  flood: [['base', 'Tem água subindo no subsolo, câmbio!'], ['suporte', 'Feche a válvula, base. A válvula!']],
  quake: [['base', 'O teto do subsolo está caindo!'], ['suporte', 'Aqui não caiu nada, base. Pode mandar um print?']],
  lava: [['base', 'Suporte, tem lava saindo do ralo.'], ['suporte', 'Base, isso não está na documentação.']],
  gas: [['base', 'Vazamento de nitrogênio no Ring 2!'], ['suporte', 'Saia daí agora, base. Deixe os zumbis congelarem.']],
  fire: [['base', 'Curto-circuito, as portas vão lacrar!'], ['suporte', 'Quem está dentro, corre. Quem está fora, não abre.']],
  spill: [['base', 'Suporte, tem uma coisa verde escorrendo da parede!'], ['suporte', 'Base, não encoste. E, por favor, não prove.']],
  sat: [['base', 'Suporte, perdemos o satélite!'], ['suporte', 'Base, abra um chamado pelo portal.'], ['base', 'O portal precisa de internet!']],
  heli: [['base', 'Suporte, o helicóptero não liga.'], ['suporte', 'Base, alguém precisa ir lá com uma chave inglesa.']],
  boom: [['base', 'O helicóptero explodiu!'], ['suporte', 'Base, isso não estava coberto pela garantia. Peça outro pelo rádio.']],
  shock: [['base', 'Suporte, tem um cabo solto dando choque aqui!'], ['suporte', 'Base, desligue da tomada e ligue de novo. Com luva, por favor.']],
};

/** A field radio asked for a helicopter again after one blew up. */
export const DESK_HELP: DeskScript = [['base', 'Suporte, o helicóptero explodiu. Mandem outro, câmbio!'], ['suporte', 'De novo, base? Vou abrir um chamado de reposição. Esse já está a caminho.']];
/** The first helicopter of a round, called by Code Red. */
export const DESK_CODE_RED: DeskScript = [['base', 'KERNEL PANIC! Precisamos de resgate!'], ['suporte', 'Helicóptero a caminho, base. Aguentem firme.']];
/** The round opens: a lovely day, before the first zombie. */
export const DESK_START: DeskScript = [['suporte', 'Base, tudo tranquilo por aqui. Que dia lindo!'], ['base', 'Suporte, nunca diga isso.']];

/** Every script the wire can name, by index. Both sides read this same list. */
export const DESK_SCRIPTS: readonly DeskScript[] = [
  ...DESK_CALLS,
  ...DESK_RFI_CALLS,
  ...DESK_ALERT_KEYS.map((key) => DESK_ALERTS[key]),
  DESK_HELP,
  DESK_CODE_RED,
  DESK_START,
];

export const deskScriptIndex = (script: DeskScript): number => DESK_SCRIPTS.indexOf(script);

/** The first idle call comes this long after the desk opens (seconds, tuning). */
export const DESK_FIRST_CALL_SECONDS = 14;
/** After a call the next idle one comes this long later, plus up to the span (seconds, tuning). */
export const DESK_CALL_GAP_SECONDS = 30;
export const DESK_CALL_GAP_SPAN_SECONDS = 30;
/** A condition that turns on waits this long before the desk calls about it, and only if it is still on (seconds, tuning). */
export const DESK_ALERT_WAIT_SECONDS = 3.5;
/** After an alert the next idle call is at least this far off (seconds, tuning). */
export const DESK_ALERT_GAP_SECONDS = 30;
/** Interference above this level may pick an interference call, with this chance (tuning). */
export const DESK_RFI_LEVEL = 0.3;
export const DESK_RFI_CHANCE = 0.5;
/** A line lasts its speech, here `base + per character × length`, then a short gap (seconds, tuning). */
export const DESK_LINE_BASE_SECONDS = 1.2;
export const DESK_LINE_PER_CHAR_SECONDS = 0.055;
export const DESK_LINE_GAP_SECONDS = 0.45;

/** Seconds a line keeps the air, its gap included. */
export const deskLineSeconds = (text: string): number => DESK_LINE_BASE_SECONDS + DESK_LINE_PER_CHAR_SECONDS * text.length + DESK_LINE_GAP_SECONDS;

export interface DeskTalk {
  /** Counts the conversations, so two calls in a row with the same script are still two calls. */
  readonly seq: number;
  readonly script: DeskScript;
  /** The line on the air, -1 before the first one. */
  readonly line: number;
  /** Seconds left of the line on the air. */
  readonly leftSeconds: number;
}

export interface DeskState {
  readonly seq: number;
  readonly talk: DeskTalk | null;
  /** Seconds to the next idle call, counted while nobody talks and somebody can hear. */
  readonly idleSeconds: number;
  /** Index in `DESK_CALLS` of the last idle call, -1 before the first. */
  readonly lastCall: number;
  readonly waiting: { readonly alert: DeskAlert; readonly leftSeconds: number } | null;
  /** The alert conditions as the previous step saw them, so only a turn-on counts. */
  readonly alerts: Readonly<Record<DeskAlert, boolean>>;
}

export const restingDesk = (): DeskState => ({
  seq: 0,
  talk: null,
  idleSeconds: DESK_FIRST_CALL_SECONDS,
  lastCall: -1,
  waiting: null,
  alerts: { black: false, flood: false, quake: false, lava: false, gas: false, fire: false, spill: false, sat: false, heli: false, boom: false, shock: false },
});

/** Starts a conversation now, cutting off any running one. The first line goes on the air at the next step. */
export function interruptDesk(state: DeskState, script: DeskScript): DeskState {
  const seq = state.seq + 1;
  return { ...state, seq, talk: { seq, script, line: -1, leftSeconds: 0 } };
}

/** A random index in `DESK_CALLS` that is not `last`. */
export function pickCall(last: number, random: () => number): number {
  let index: number;
  do index = Math.floor(random() * DESK_CALLS.length); while (index === last && DESK_CALLS.length > 1);
  return index;
}

/** A press on a field radio: a random idle call when the line is free, else nothing. */
export function pressDesk(state: DeskState, random: () => number): DeskState {
  if (state.talk) return state;
  const index = pickCall(state.lastCall, random);
  return { ...interruptDesk(state, DESK_CALLS[index]), lastCall: index };
}

export interface DeskStepInput {
  readonly seconds: number;
  /** The alert conditions as they are now. */
  readonly alerts: Readonly<Record<DeskAlert, boolean>>;
  /** Somebody who is standing and not ill can hear the desk (idle calls wait for them). */
  readonly canHear: boolean;
  /** Somebody who can hear is on foot (alerts start only then). */
  readonly onFoot: boolean;
  /** The worst interference among the survivors, 0 to 1 (picks the interference calls). */
  readonly interference: number;
  readonly random: () => number;
}

/** One step of the alerts, the idle calls and the lines on the air, in the preview's order. */
export function stepDesk(state: DeskState, input: DeskStepInput): DeskState {
  const { seconds, random } = input;
  let s: DeskState = { ...state, alerts: input.alerts };
  for (const key of DESK_ALERT_KEYS) {
    if (input.alerts[key] && !state.alerts[key] && input.onFoot) s = { ...s, waiting: { alert: key, leftSeconds: DESK_ALERT_WAIT_SECONDS } };
  }
  if (s.waiting) {
    const { alert } = s.waiting;
    const leftSeconds = s.waiting.leftSeconds - seconds;
    // A call waits for the line to be free; a condition that has ended by then is dropped.
    if (leftSeconds > 0 || s.talk) {
      s = { ...s, waiting: { alert, leftSeconds } };
    } else {
      s = { ...s, waiting: null };
      if (input.alerts[alert]) s = interruptDesk(s, DESK_ALERTS[alert]);
    }
  }
  if (!s.talk && input.canHear) {
    const idleSeconds = s.idleSeconds - seconds;
    if (idleSeconds > 0) {
      s = { ...s, idleSeconds };
    } else {
      const index = pickCall(s.lastCall, random);
      const interference = input.interference > DESK_RFI_LEVEL && random() < DESK_RFI_CHANCE;
      const script = interference ? DESK_RFI_CALLS[Math.floor(random() * DESK_RFI_CALLS.length)] : DESK_CALLS[index];
      s = { ...interruptDesk(s, script), lastCall: index };
    }
  }
  return advanceTalk(s, seconds, random);
}

/** Moves the line on the air along, and ends the call after its last line. */
function advanceTalk(state: DeskState, seconds: number, random: () => number): DeskState {
  const talk = state.talk;
  if (!talk) return state;
  const leftSeconds = talk.leftSeconds - seconds;
  if (leftSeconds > 0) return { ...state, talk: { ...talk, leftSeconds } };
  const line = talk.line + 1;
  if (line >= talk.script.length) {
    return { ...state, talk: null, idleSeconds: DESK_CALL_GAP_SECONDS + random() * DESK_CALL_GAP_SPAN_SECONDS };
  }
  return { ...state, talk: { ...talk, line, leftSeconds: deskLineSeconds(talk.script[line][1]) } };
}

/** A field radio asks for a helicopter when the pad is empty and it is not the round's first (the preview's `heliUse`). */
export function radioWantsHelicopter(escape: Pick<EscapeState, 'helicopter'>): boolean {
  return escape.helicopter.phase === 'gone' && !escape.helicopter.firstCall;
}

/** The call goes through the satellite: while the dish is down the request is refused (the preview's `satBlocks`). */
export function radioCallAllowed(escape: Pick<EscapeState, 'helicopter' | 'satellite'>): boolean {
  return radioWantsHelicopter(escape) && escape.satellite.status === 'ok';
}

/** A field radio is used from this far on the ground, across (units, preview's reach). */
export const FIELD_RADIO_REACH_UNITS = 85;

/** The distance to the nearest field radio a person at `at` can press, or Infinity when none is in reach. */
export function nearestFieldRadio(radios: readonly { readonly x: number; readonly y: number; readonly z: number }[], at: { readonly x: number; readonly y: number; readonly z: number }): number {
  let nearest = Infinity;
  for (const radio of radios) {
    if (Math.abs(at.y - radio.y) >= USE_HEIGHT_UNITS) continue;
    const distance = Math.hypot(at.x - radio.x, at.z - radio.z);
    if (distance < FIELD_RADIO_REACH_UNITS && distance < nearest) nearest = distance;
  }
  return nearest;
}
