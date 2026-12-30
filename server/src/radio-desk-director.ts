import {
  deskScriptIndex, interruptDesk, nearestFieldRadio, pressDesk, restingDesk, restingInterference, stepDesk,
  stepInterference, type DeskAlert, type DeskScript, type DeskState, type InterferenceInput, type InterferenceState, type Vec3,
} from '@calindra-strike/shared';

/**
 * The base's two-way radio for one round: the support desk talks to everybody at once, and each survivor has their own
 * radio interference. The server calls `step` once a tick, `press` when a survivor presses a field radio that does not
 * ask for the helicopter, and `interrupt` for a call that cuts in (a helicopter asked for, the round's first line).
 * The rules are pure in shared/; this class only keeps the state and the people's levels.
 */

/** A survivor as the desk sees them this tick. */
export interface DeskPerson {
  readonly id: number;
  /** Standing or walking: not dropping, not falling. */
  readonly onFoot: boolean;
  /** Alive, a survivor, and not coughing: somebody who can hear the desk and answer it. */
  readonly canHear: boolean;
  /** How far below the ground floor the person stands, in units (0 on the ground). */
  readonly depthUnits: number;
  /** Radiation dose, 0 to 1. */
  readonly dose: number;
}

export interface DeskInput {
  readonly seconds: number;
  readonly alerts: Readonly<Record<DeskAlert, boolean>>;
  readonly storm: boolean;
  readonly blackout: boolean;
  readonly satelliteDown: boolean;
  readonly airEvent: boolean;
  readonly people: readonly DeskPerson[];
}

/** The desk's talk as the wire carries it, with the server's clock for the end of the line. */
export interface DeskTalkRow {
  readonly seq: number;
  readonly script: number;
  readonly line: number;
  readonly leftSeconds: number;
}

export class RadioDeskDirector {
  private readonly radios: readonly Vec3[];
  private random: () => number = () => 0;
  private st: DeskState = restingDesk();
  private readonly levels = new Map<number, InterferenceState>();

  constructor(radios: readonly Vec3[]) {
    this.radios = radios;
  }

  /** A new round: the desk is quiet and the interference starts again. The conversation counter keeps going. */
  reset(random: () => number): void {
    this.random = random;
    this.st = { ...restingDesk(), seq: this.st.seq };
    this.levels.clear();
  }

  /** Between rounds: no talk and no interference, so nothing is sent. */
  stop(): void {
    this.st = { ...this.st, talk: null };
    this.levels.clear();
  }

  get state(): DeskState {
    return this.st;
  }

  /** One tick of the conversation timers, the alerts and every survivor's interference. */
  step(input: DeskInput): void {
    const { people, seconds } = input;
    for (const id of [...this.levels.keys()]) {
      if (!people.some((p) => p.id === id)) this.levels.delete(id);
    }
    let interference = 0;
    for (const person of people) {
      const previous = this.levels.get(person.id) ?? restingInterference(this.random);
      const condition: InterferenceInput = {
        storm: input.storm,
        depthUnits: person.depthUnits,
        dose: person.dose,
        blackout: input.blackout,
        satelliteDown: input.satelliteDown,
        airEvent: input.airEvent,
        onFoot: person.onFoot && person.canHear,
      };
      const next = stepInterference(previous, condition, seconds, this.random);
      this.levels.set(person.id, next);
      interference = Math.max(interference, next.level);
    }
    this.st = stepDesk(this.st, {
      seconds,
      alerts: input.alerts,
      canHear: people.some((p) => p.canHear),
      onFoot: people.some((p) => p.canHear && p.onFoot),
      interference,
      random: this.random,
    });
  }

  /** A press on a field radio that talks: an idle call when the line is free. */
  press(): void {
    this.st = pressDesk(this.st, this.random);
  }

  /** A call that cuts in now, as a helicopter request does. */
  interrupt(script: DeskScript): void {
    this.st = interruptDesk(this.st, script);
  }

  /** The distance to the field radio a press would use, or Infinity; `rival` is a nearer USE action's distance. */
  radioDistance(at: Vec3, rival = Infinity): number {
    const distance = nearestFieldRadio(this.radios, at);
    return distance < rival ? distance : Infinity;
  }

  /** A person's interference, 0 to 1. */
  levelOf(id: number): number {
    return this.levels.get(id)?.level ?? 0;
  }

  /** The talk on the air, or null while the line is free. */
  talk(): DeskTalkRow | null {
    const talk = this.st.talk;
    if (!talk) return null;
    return { seq: talk.seq, script: deskScriptIndex(talk.script), line: talk.line, leftSeconds: talk.leftSeconds };
  }
}
