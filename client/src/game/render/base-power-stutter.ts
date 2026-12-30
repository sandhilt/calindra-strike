import { BLACKOUT_AMBIENT_SHARE, BLACKOUT_LIGHT_SHARE } from '../base/blackout.ts';

/** Stutter duration when a blackout starts (`stut = 1.3`, preview `base3d.html` line 8179; regras 4.1). */
export const POWER_DOWN_STUTTER_SECONDS = 1.3;
/** Stutter duration when power is restored (`stut = 0.8`, preview `base3d.html` line 8179; regras 4.1). */
export const POWER_UP_STUTTER_SECONDS = 0.8;
/** Low power floor during a stutter dip (`power = 0.1`, preview line 8180). */
export const STUTTER_DIP_POWER = 0.1;
/** Power threshold below which doors, panels and emergency lamps treat mains as off (`power < 0.5`, regras 4.1). */
export const POWER_ON_THRESHOLD = 0.5;
/** Dual sine angular frequencies producing the irregular mains flicker (`sin(41t) * sin(17t)`, preview line 8180). */
export const STUTTER_WAVE_A_RAD_PER_SEC = 41;
export const STUTTER_WAVE_B_RAD_PER_SEC = 17;


/** Per-frame power & lighting state returned by `PowerStutter.update` (reused in place to avoid allocations). */
export interface PowerStutterFrame {
  /** Instantaneous mains power level: `1` (on), `0.1` (stutter dip), or `0` (settled blackout). */
  readonly power: number;
  /** True while `power >= 0.5`; pass to `SceneryView.update`, `BarrierView.update`, `DoorPanelLamps.update`, `VehiclesView.update`. */
  readonly powered: boolean;
  /** Share of ordinary lamps, emissives and non-emergency halos (`0.05 + 0.95 * power`: `1`, `0.145`, or `0.05`). */
  readonly lightShare: number;
  /** Share of ambient hemisphere light (`0.35 + 0.65 * power`: `1`, `0.415`, or `0.35`). */
  readonly ambientShare: number;
  /** True while the power-down or power-up stutter timer is running. */
  readonly stuttering: boolean;
  /** Remaining stutter duration in seconds (`0` when settled). */
  readonly remaining: number;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/** Instantaneous stutter power level (`1` or `0.1`) at `seconds`, matching `base3d.html` line 8180. */
export function stutterPowerAt(seconds: number): number {
  return Math.sin(seconds * STUTTER_WAVE_A_RAD_PER_SEC) * Math.sin(seconds * STUTTER_WAVE_B_RAD_PER_SEC) > 0
    ? 1
    : STUTTER_DIP_POWER;
}

/** Ordinary lamp and emissive share for `power` in `[0, 1]` (`0.05 + 0.95 * power`, preview line 8180). */
export function powerLightShare(power: number): number {
  return BLACKOUT_LIGHT_SHARE + (1 - BLACKOUT_LIGHT_SHARE) * clamp01(power);
}

/** Ambient light share for `power` in `[0, 1]`, matching `blackout.ts` at the endpoints `0` and `1`. */
export function powerAmbientShare(power: number): number {
  return BLACKOUT_AMBIENT_SHARE + (1 - BLACKOUT_AMBIENT_SHARE) * clamp01(power);
}

/** Builds a `PowerStutterFrame` snapshot from a power level and remaining stutter duration. */
export function powerFrameOf(power: number, remaining: number): PowerStutterFrame {
  const clampedPower = clamp01(power);
  const clampedRemaining = Math.max(0, remaining);
  return {
    power: clampedPower,
    powered: clampedPower >= POWER_ON_THRESHOLD,
    lightShare: powerLightShare(clampedPower),
    ambientShare: powerAmbientShare(clampedPower),
    stuttering: clampedRemaining > 0,
    remaining: clampedRemaining,
  };
}

interface MutablePowerStutterFrame {
  power: number;
  powered: boolean;
  lightShare: number;
  ambientShare: number;
  stuttering: boolean;
  remaining: number;
}

/**
 * Tracks Base Militar blackout transitions and runs the preview's lamp stutter (`1.3 s` when power fails,
 * `0.8 s` when power returns, alternating `power` between `1` and `0.1` via `sin(41t) * sin(17t)`).
 * Silent on the first snapshot so late joiners do not trigger a phantom stutter. Zero per-frame allocations.
 */
export class PowerStutter {
  private initialized = false;
  private blackout = false;
  private remaining = 0;
  private readonly frame: MutablePowerStutterFrame = {
    power: 1,
    powered: true,
    lightShare: 1,
    ambientShare: 1,
    stuttering: false,
    remaining: 0,
  };

  /**
   * Advances the stutter timer by `dt` seconds from the snapshot's `blackoutMs` and returns the current frame.
   * Detects blackout transitions even if no `BaseEvent { k: 'power' }` preceded the snapshot.
   */
  update(blackoutMs: number, dt: number, seconds: number): PowerStutterFrame {
    const nextBlackout = blackoutMs > 0;
    if (!this.initialized) {
      this.initialized = true;
      this.blackout = nextBlackout;
      this.remaining = 0;
    } else if (nextBlackout !== this.blackout) {
      this.blackout = nextBlackout;
      this.remaining = nextBlackout ? POWER_DOWN_STUTTER_SECONDS : POWER_UP_STUTTER_SECONDS;
    }

    const step = dt > 0 ? dt : 0;
    if (this.remaining > 0) {
      this.remaining = Math.max(0, this.remaining - step);
    }

    const power = this.remaining > 0
      ? stutterPowerAt(seconds)
      : (this.blackout ? 0 : 1);

    this.frame.power = power;
    this.frame.powered = power >= POWER_ON_THRESHOLD;
    this.frame.lightShare = powerLightShare(power);
    this.frame.ambientShare = powerAmbientShare(power);
    this.frame.stuttering = this.remaining > 0;
    this.frame.remaining = this.remaining;
    return this.frame;
  }

  /** Resets cleanly for a new round or map load with no active stutter. */
  reset(powered = true): void {
    this.initialized = true;
    this.blackout = !powered;
    this.remaining = 0;
    const power = powered ? 1 : 0;
    this.frame.power = power;
    this.frame.powered = powered;
    this.frame.lightShare = powerLightShare(power);
    this.frame.ambientShare = powerAmbientShare(power);
    this.frame.stuttering = false;
    this.frame.remaining = 0;
  }
}
