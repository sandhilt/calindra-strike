import { DESK_SCRIPTS, type Vec3 } from '@calindra-strike/shared';
import type { Sfx } from '../audio.ts';
import { RadioCaption } from '../../ui/radio-caption.ts';
import { DESK_COLOUR, deskCaption, radioDip, stationDuck } from './radio-desk.ts';
import { RadioStatic } from './radio-static.ts';
import { RadioVoice } from './radio-voice.ts';

/** The static is heard this close to a field radio, in units (preview, tuning). */
export const FIELD_RADIO_STATIC_UNITS = 260;
/** The voice is a little quieter underground (preview). */
const VOICE_VOLUME = { above: 0.44, below: 0.34 } as const;
const UNDERGROUND_Y = -300;

/** The desk's talk as the snapshot carries it: [seq, script, line, untilMs]. */
export type DeskWire = readonly [seq: number, script: number, line: number, untilMs: number];

/**
 * The base's radio on the client: each new line of the desk speaks and shows its caption, once, for everybody; the
 * interference, the static and the station's duck follow the viewer. Only the server decides what is said and when.
 */
export class RadioDeskSync {
  private readonly sfx: Sfx;
  private readonly voice: RadioVoice;
  private readonly hiss: RadioStatic;
  private readonly caption = new RadioCaption();
  private lastSeq = -1;
  private lastLine = -1;
  private talking = false;
  private level = 0;
  private t = 0;
  private volume: number = VOICE_VOLUME.above;

  constructor(sfx: Sfx) {
    this.sfx = sfx;
    this.voice = new RadioVoice(sfx.ctx, sfx.radioBus());
    this.hiss = new RadioStatic(sfx.ctx, sfx.radioBus());
  }

  /** Whether a line is on the air now. */
  get isTalking(): boolean {
    return this.talking;
  }

  /** A snapshot's desk talk and the viewer's interference (0 to 100). A new line speaks; an absent talk ends the caption. */
  onSnapshot(dk: DeskWire | undefined, rf: number | undefined): void {
    this.level = (rf ?? 0) / 100;
    if (!dk) {
      this.talking = false;
      this.caption.hide();
      return;
    }
    this.talking = true;
    const [seq, script, line] = dk;
    if (line < 0 || (seq === this.lastSeq && line === this.lastLine)) return;
    this.lastSeq = seq;
    this.lastLine = line;
    const [speaker, text] = DESK_SCRIPTS[script][line];
    this.voice.talk(text, speaker, this.volume);
    this.caption.show(DESK_COLOUR[speaker], deskCaption(speaker, text, this.level));
  }

  /** Each frame. `active` is true on the base: elsewhere the duck and the set are left open. */
  update(dt: number, listener: Vec3, radios: readonly Vec3[], options: { readonly active: boolean; readonly powered: boolean }): void {
    this.t += dt;
    this.volume = listener.y < UNDERGROUND_Y ? VOICE_VOLUME.below : VOICE_VOLUME.above;
    if (!options.active) {
      this.sfx.setStationDuck(1);
      this.sfx.setRadioGain(1);
      this.hiss.update(dt, this.t, 0, 0);
      return;
    }
    const near = proximity(listener, radios);
    const hear = this.talking ? 1 : near;
    this.hiss.update(dt, this.t, this.level, hear);
    this.sfx.setRadioGain(radioDip(this.level, this.t));
    this.sfx.setStationDuck(stationDuck({ powered: options.powered, talking: this.talking, level: this.level, t: this.t }));
  }

  dispose(): void {
    this.caption.dispose();
  }
}

/** How much of a field radio's static reaches a listener: 0 out of range, 1 at the radio. */
export function proximity(listener: Vec3, radios: readonly Vec3[]): number {
  let best = 0;
  for (const radio of radios) {
    const d = Math.hypot(listener.x - radio.x, listener.y - radio.y, listener.z - radio.z);
    if (d < FIELD_RADIO_STATIC_UNITS) best = Math.max(best, 0.35 + 0.65 * (1 - d / FIELD_RADIO_STATIC_UNITS));
  }
  return best;
}
