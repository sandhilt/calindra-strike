/** Slowest and fastest the debug clock runs, as a share of real time. */
export const MIN_SPEED = 0.05;
export const MAX_SPEED = 2;
/** One **passo**: a frame of the release video (30 fps). */
export const STEP_SECONDS = 1 / 30;

export function clampSpeed(speed: number): number {
  return Number.isFinite(speed) ? Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed)) : 1;
}

/** What one frame of the scene gets: the scene's time in ms and how far it moved, in seconds. */
export interface SceneFrame {
  now: number;
  dt: number;
}

/** The page's frame: `dt` is capped for what is simulated, `elapsed` is the time that really passed, for what must keep pace. */
export interface RealFrame extends SceneFrame {
  elapsed: number;
}

/**
 * The one clock of everything that animates in the debug views (props, weather, guns, effects, the stand-in), so slow motion, pause
 * and step hold them all together. Its time starts at the first tick's real time and then moves by the scaled frame time. The free
 * camera, the camera path and the sounds keep real time.
 */
export class SceneClock {
  speed = 1;
  paused = false;
  private now: number | undefined;
  private elapsed = 0;
  private steps = 0;
  private holdSeconds: number | undefined;

  setSpeed(speed: number): void {
    this.speed = clampSpeed(speed);
  }

  /** Pauses and moves the scene one video frame on the next tick. */
  step(): void {
    this.paused = true;
    this.steps++;
  }

  /** Pauses the scene once it has run this many of its own seconds (`at=` on the URL), so a harness can stop on an exact moment. */
  holdAt(seconds: number): void {
    this.holdSeconds = seconds;
  }

  /** Scene seconds since the clock began. */
  get seconds(): number {
    return this.elapsed;
  }

  tick(realNowMs: number, realDtSeconds: number): SceneFrame {
    this.now ??= realNowMs;
    let dt = this.paused ? this.steps * STEP_SECONDS : realDtSeconds * this.speed;
    this.steps = 0;
    if (this.holdSeconds !== undefined && this.elapsed + dt >= this.holdSeconds) {
      dt = Math.max(0, this.holdSeconds - this.elapsed);
      this.holdSeconds = undefined;
      this.paused = true;
    }
    this.elapsed += dt;
    this.now += dt * 1000;
    return { now: this.now, dt };
  }
}
