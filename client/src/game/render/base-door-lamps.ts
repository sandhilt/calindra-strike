import type { BarrierDef, BarrierState } from '@calindra-strike/shared';
import * as THREE from 'three';

/**
 * Colours for the small status lamp on each Base Militar door panel (preview `base3d.html` line 8184).
 * Green when open, red when shut or waiting for a card, red/dark-red blink while refused or fire-sealed,
 * amber when zombies broke the door open, and dark during a blackout or power-stutter dip.
 */
export const DOOR_LAMP_COLORS = {
  open: 0x58ff8a,
  shut: 0xff3426,
  blinkDark: 0x330000,
  broken: 0xffb020,
  off: 0x222211,
} as const;

/** Duration of the red refusal blink after a denied door press (`d.no = 0.9` in preview line 8843). */
export const REFUSED_BLINK_SECONDS = 0.9;
/** Angular frequency of the refusal blink (`Math.sin(t * 30)` in preview line 8184). */
export const REFUSED_BLINK_RAD_PER_SEC = 30;
/** Angular frequency of the fire-seal containment blink (`Math.sin(t * 12)` in preview line 8184). */
export const SEALED_BLINK_RAD_PER_SEC = 12;

export interface DoorLampInput {
  readonly open: boolean;
  readonly sealed: boolean;
  readonly health: number;
}

/**
 * Pure status colour for one door panel light at `seconds`.
 * Blackout turns every panel light off; sealed and refused doors blink bright/dark red;
 * zombie-broken doors glow amber; open doors glow green; shut or card-gated doors glow red.
 */
export function doorPanelLampColor(
  state: DoorLampInput,
  powered: boolean,
  seconds: number,
  refusedUntilSeconds = 0,
  broken = false,
): number {
  if (!powered) return DOOR_LAMP_COLORS.off;
  if (state.sealed) {
    return Math.sin(seconds * SEALED_BLINK_RAD_PER_SEC) > 0
      ? DOOR_LAMP_COLORS.shut
      : DOOR_LAMP_COLORS.blinkDark;
  }
  if (seconds < refusedUntilSeconds) {
    return Math.sin(seconds * REFUSED_BLINK_RAD_PER_SEC) < 0
      ? DOOR_LAMP_COLORS.blinkDark
      : DOOR_LAMP_COLORS.shut;
  }
  if (broken || state.health <= 0) return DOOR_LAMP_COLORS.broken;
  if (state.open) return DOOR_LAMP_COLORS.open;
  return DOOR_LAMP_COLORS.shut;
}

function findLampMaterial(root: THREE.Object3D | undefined): THREE.MeshBasicMaterial | null {
  if (!root) return null;
  const lamp = root.getObjectByName('lamp');
  if (!(lamp instanceof THREE.Mesh)) return null;
  return lamp.material instanceof THREE.MeshBasicMaterial ? lamp.material : null;
}

/**
 * Drives the existing `'lamp'` materials built by `BarrierView` so every door panel shows
 * green (open), red (shut or card needed), blinking red (refused or sealed), amber (broken),
 * or dark (blackout / power stutter dip). Adds zero meshes, zero draw calls and zero lights,
 * and never disposes `BarrierView`'s materials.
 */
export class DoorPanelLamps {
  private readonly lamps: (THREE.MeshBasicMaterial | null)[];
  private readonly refusedUntil: Float64Array;
  private readonly brokenFlags: Uint8Array;
  private disposed = false;

  constructor(defs: readonly BarrierDef[], barrierGroup: THREE.Object3D) {
    this.lamps = defs.map((def, index) => {
      const named = barrierGroup.getObjectByName(`barrier-${def.kind}-${index}`);
      return findLampMaterial(named ?? barrierGroup.children[index]);
    });
    this.refusedUntil = new Float64Array(defs.length);
    this.brokenFlags = new Uint8Array(defs.length);
  }

  /** Number of barrier panel lamps bound to `BarrierView`'s meshes. */
  get boundCount(): number {
    let count = 0;
    for (let i = 0; i < this.lamps.length; i++) {
      if (this.lamps[i] !== null) count++;
    }
    return count;
  }

  /** Starts the 0.9 s red refusal blink on barrier `index` (e.g. from `BaseEvent { k: 'denied', door }`). */
  refuse(index: number, seconds: number): void {
    if (this.disposed || index < 0 || index >= this.refusedUntil.length) return;
    this.refusedUntil[index] = seconds + REFUSED_BLINK_SECONDS;
  }

  /** Marks barrier `index` as forced open by zombies (`BaseEvent { k: 'door', index }`). Clears once shut again. */
  markBroken(index: number): void {
    if (this.disposed || index < 0 || index >= this.brokenFlags.length) return;
    this.brokenFlags[index] = 1;
  }

  /** Returns whether barrier `index` is currently inside a refusal blink window at `seconds`. */
  isRefused(index: number, seconds: number): boolean {
    if (index < 0 || index >= this.refusedUntil.length) return false;
    return seconds < this.refusedUntil[index];
  }

  /** Reads the live hex colour of barrier `index`'s bound lamp material, or null if unbound. */
  colorAt(index: number): number | null {
    const mat = this.lamps[index];
    return mat ? mat.color.getHex() : null;
  }

  /**
   * Syncs every bound door panel lamp material in place. Call immediately after `BarrierView.update(...)`
   * so shut/refused/sealed colours override `BarrierView`'s static ready/locked mapping with zero allocations.
   */
  update(states: readonly BarrierState[], seconds: number, powered: boolean): void {
    if (this.disposed) return;
    for (let i = 0; i < this.lamps.length; i++) {
      const mat = this.lamps[i];
      const state = states[i];
      if (!mat || !state) continue;
      if (!state.open && this.brokenFlags[i] !== 0) this.brokenFlags[i] = 0;
      const hex = doorPanelLampColor(
        state,
        powered,
        seconds,
        this.refusedUntil[i],
        this.brokenFlags[i] !== 0,
      );
      if (mat.color.getHex() !== hex) mat.color.setHex(hex);
    }
  }

  /** Clears refusal blink timers and broken flags (e.g. on round start). */
  reset(): void {
    this.refusedUntil.fill(0);
    this.brokenFlags.fill(0);
  }

  /** Releases references without disposing `BarrierView`'s owned materials (idempotent). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.lamps.fill(null);
    this.refusedUntil.fill(0);
    this.brokenFlags.fill(0);
  }
}
