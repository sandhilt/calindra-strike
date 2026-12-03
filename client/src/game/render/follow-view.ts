import { RF_AIM, RF_DROP, RF_SLIDE, RF_ZOOM, stanceFromFlags, TICK_MS, type WeaponId, weaponDef } from '@calindra-strike/shared';
import { gunHidden } from './ads-view.ts';
import type { ViewPose } from './viewmodel.ts';

/** What a snapshot says about the followed player's hands. */
export interface FollowedFrame {
  weapon: WeaponId;
  flags: number;
  speed: number;
  onGround: boolean;
  /** The run pose to hold: the RF_SPRINT flag for a player, visualSprint for a bot. */
  sprinting: boolean;
  /** Ticks since their reload began and the rounds it loads, timed locally from the reload flag (-1 when not reloading). */
  reloadElapsed: number;
  reloadShells: number;
  /** Linear 0..1 blend of the followed player's aim, eased by the caller each frame. */
  aimBlend: number;
}

/**
 * Snapshots carry no reload or deploy progress, so the spectator view times
 * the deploy locally from the moment the weapon changes. The reload clock
 * lives with the player's reload sounds and arrives in the frame.
 */
export class FollowedViewTracker {
  private targetId = -1;
  private weapon: WeaponId | -1 = -1;
  private weaponSince = 0;

  /** Pose for the viewmodel, with the weapon to hold. Resets when the target changes. */
  pose(id: number, f: FollowedFrame, nowMs: number, dt: number): ViewPose & { weapon: WeaponId } {
    const def = weaponDef(f.weapon);
    const switched = id !== this.targetId;
    if (switched) {
      this.targetId = id;
      this.weapon = f.weapon;
      this.weaponSince = -Infinity;
    } else if (f.weapon !== this.weapon) {
      this.weapon = f.weapon;
      this.weaponSince = nowMs;
    }

    const deploy = def.deployTicks > 0 ? Math.min(1, (nowMs - this.weaponSince) / (def.deployTicks * TICK_MS)) : -1;
    return {
      weapon: f.weapon,
      dt,
      speed: f.speed,
      stance: stanceFromFlags(f.flags),
      sprinting: f.sprinting,
      sliding: (f.flags & RF_SLIDE) !== 0,
      firing: false,
      onGround: f.onGround,
      lookDX: 0,
      lookDY: 0,
      reloadElapsed: f.reloadElapsed,
      reloadShells: f.reloadShells,
      deployFrac: deploy >= 1 ? -1 : deploy,
      aim: f.aimBlend,
      hidden: gunHidden(def, { zoom: f.flags & RF_ZOOM ? 1 : 0, aiming: (f.flags & RF_AIM) !== 0, blend: f.aimBlend }, (f.flags & RF_DROP) !== 0),
    };
  }
}
