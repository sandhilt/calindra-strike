import {
  BTN, JAM_RAP_MIN_TICKS, SLIDE_MIN_SPEED, SLIDE_STAMINA_COST, STAMINA_MAX, TICK_MS, WEAPON, canRaiseShieldWith, holdsShield, shieldRaised, slotWeapon, weaponDef,
  type Cmd, type PlayerState, type WeaponId,
} from '../../shared/src/index.ts';

export const WEAPON_SLOT_REQUEST = { primary: 1, secondary: 2, pistol: 2, hammer: 3, last: 4 } as const;
export type WeaponSlot = keyof typeof WEAPON_SLOT_REQUEST;
type WeaponRequest = (typeof WEAPON_SLOT_REQUEST)[WeaponSlot];

export function weaponSlots(self: PlayerState): {
  primary: WeaponId; secondary: WeaponId; hammer: WeaponId; last: WeaponId | null;
} {
  const last = self.lastWeapon;
  return {
    primary: self.primary,
    secondary: self.secondary,
    hammer: WEAPON.HAMMER,
    last: last !== self.weapon && (last === WEAPON.HAMMER || last === self.secondary || last === self.primary)
      ? last : null,
  };
}

/**
 * The scope request a held level keeps when the gun in hand changes. A scope takes it only up to its top level,
 * so a level the new gun cannot reach is clamped instead of pressed again and again. A gun with no scope keeps it,
 * so a sniper's manual level survives a swap to a pistol and back.
 */
export function scopeRequestOn(zoom: number | null, weapon: WeaponId): number | null {
  if (zoom === null) return null;
  const levels = weaponDef(weapon).zoomFov.length;
  return levels === 0 ? zoom : Math.min(zoom, levels);
}

const LEAN_BUTTON = { left: BTN.LEAN_LEFT, right: BTN.LEAN_RIGHT, off: 0 } as const;
export type LeanSide = keyof typeof LEAN_BUTTON;
export const LEAN_SIDES: readonly LeanSide[] = Object.keys(LEAN_BUTTON) as LeanSide[];

/** What the agent has asked for, echoed by every action tool and by get_state `you.actions`. */
export interface ActionEcho {
  crouch: boolean;
  walk: boolean;
  /** Requested ADS or scope level. Null leaves automatic scoping in control. */
  zoom: number | null;
  sprint: boolean;
  lean: LeanSide;
  prone: boolean;
}

export const NO_ACTIONS: ActionEcho = { crouch: false, walk: false, zoom: null, sprint: false, lean: 'off', prone: false };

/**
 * Agent-controlled keys on top of the bot brain's cmd: latched crouch, walk, sprint, lean and prone,
 * one-shot jump, slide, reload and weapon switch, held ADS, manual AWP scope, and free aim with timed fire.
 */
export class ActionOverlay {
  private wantUse = false;
  /** Ending a hold forgets its press, so a hold that starts again presses fresh even with no command in between. */
  get use(): boolean {
    return this.wantUse;
  }
  set use(on: boolean) {
    this.wantUse = on;
    if (!on) this.usePressed = false;
  }
  crouch = false;
  walk = false;
  sprint = false;
  lean: LeanSide = 'off';
  prone = false;
  /** null leaves the bot's auto-scope alone, 0 forces it off, 1..n is the wanted level. */
  zoom: number | null = null;
  adsZoom: 0 | 1 | null = null;
  /** A one-shot request to set the shield pose, compared against the acknowledged state. */
  shieldZoom: 0 | 1 | null = null;
  private shieldPressSeq = 0;
  private attack2Sent = false;
  /** Where the agent holds the crosshair, in radians; replaces the view the brain wanted until cleared. */
  aim: { yaw: number; pitch: number } | null = null;
  private fireTicks = 0;
  /** Burst triggers need an up command between pulls, including after the pilot was firing. */
  private attackSent = false;
  /** Commands since the trigger last tapped on a jammed gun: a tap needs JAM_RAP_MIN_TICKS of them, so each one is fresh. */
  private jamGap = 0;
  /** The pending trigger hold is the melee alt attack: the right button, and only on a weapon that has one. */
  private heavy = false;
  /** Last cmd seq the server reports as processed (snapshot `ack`). */
  ack = 0;
  private jumpPending = false;
  /** The USE bit of the last command this overlay built, so a new hold can tell a fresh press from one kept down. */
  private useSent = false;
  /** This hold has pressed USE; later commands keep it down. */
  private usePressed = false;
  private slidePending = false;
  private reloadPending = false;
  private weaponPending: WeaponRequest | null = null;
  /** Seq of the last scope press; the snapshot only shows its effect once `ack` reaches it. */
  private pressSeq = 0;
  private weaponSeq = 0;
  private adsSwitchSeq = 0;
  private awaySeq = 0;

  /** A switch to another slot is queued or not yet acknowledged, so a snapshot may still show the hammer. */
  leavingHammer(): boolean {
    const queued = this.weaponPending !== null && this.weaponPending !== WEAPON_SLOT_REQUEST.hammer;
    return queued || this.ack < this.awaySeq;
  }

  get manualWeaponControl(): boolean {
    return this.use || this.shieldZoom !== null || this.ack < this.shieldPressSeq || this.reloadPending || this.fireTicks > 0
      || this.weaponPending !== null || this.ack < this.weaponSeq;
  }

  requestJump(): void {
    this.jumpPending = true;
  }

  requestSlide(): void {
    this.slidePending = true;
  }

  /**
   * Why a slide would not start now, or null when it would. Mirrors `tryStartSlide` in the sim, which a test pins:
   * the sim starts one on the tick DUCK is pressed (an edge), so a latched crouch hides the press.
   */
  slideBlocker(self: PlayerState): string | null {
    if (this.crouch) return 'Crouch is latched on, so DUCK is already held and a slide needs a fresh press; call crouch(false) first';
    if (this.prone) return 'Prone is latched on, and a prone player cannot sprint; call prone(false) first';
    if (self.dropping) return 'Player is dropping';
    if (!self.onGround) return 'Not on the ground';
    if (self.slide > 0) return 'Already sliding';
    if (!self.sprinting) return 'Not sprinting; call sprint(true) and move forward (get_state you.sprinting shows it)';
    const speed = Math.hypot(self.vx, self.vz);
    if (speed < SLIDE_MIN_SPEED) return `Too slow: ${Math.round(speed)} units/s, a slide needs ${SLIDE_MIN_SPEED}`;
    if (self.stamina < SLIDE_STAMINA_COST) return `Not enough stamina: ${self.stamina / STAMINA_MAX} of 1, a slide costs ${SLIDE_STAMINA_COST / STAMINA_MAX}`;
    return null;
  }

  /** The latched actions that stop a sprint right now; sprint has no effect until they are off. */
  sprintBlockers(weapon: WeaponId): string[] {
    return [
      this.walk ? 'walk' : '',
      this.crouch ? 'crouch' : '',
      this.prone ? 'prone' : '',
      weaponDef(weapon).ads && this.adsZoom === 1 ? 'zoom' : '',
    ].filter(Boolean);
  }

  echo(weapon?: WeaponId): ActionEcho {
    const zoom = weapon !== undefined && weaponDef(weapon).ads ? this.adsZoom : this.zoom;
    return { crouch: this.crouch, walk: this.walk, zoom, sprint: this.sprint, lean: this.lean, prone: this.prone };
  }

  requestReload(): void {
    this.reloadPending = true;
  }

  /**
   * Holds the trigger for `ms`, rounded up to whole commands so even a short burst presses at least once.
   * `heavy` holds the right button instead, the hammer's heavy swing.
   */
  requestFire(ms: number, heavy = false): void {
    this.fireTicks = Math.max(1, Math.ceil(ms / TICK_MS));
    this.heavy = heavy;
  }

  requestWeapon(request: WeaponRequest): void {
    this.weaponPending = request;
  }

  reset(): void {
    this.use = false;
    this.walk = false;
    this.aim = null;
    this.fireTicks = 0;
    this.attackSent = false;
    this.jamGap = 0;
    this.heavy = false;
    this.reloadPending = false;
    this.weaponPending = null;
    this.crouch = false;
    this.sprint = false;
    this.lean = 'off';
    this.prone = false;
    this.zoom = null;
    this.adsZoom = null;
    this.shieldZoom = null;
    this.shieldPressSeq = 0;
    this.attack2Sent = false;
    this.jumpPending = false;
    this.slidePending = false;
    this.pressSeq = 0;
    this.weaponSeq = 0;
    this.adsSwitchSeq = 0;
    this.awaySeq = 0;
    this.ack = 0;
  }

  apply(cmd: Cmd, self: PlayerState | null): Cmd {
    let buttons = cmd.buttons;
    if (this.walk) buttons |= BTN.WALK;
    if (this.reloadPending) {
      buttons |= BTN.RELOAD;
      this.reloadPending = false;
    }
    let weapon = this.ack < this.weaponSeq ? 0 : cmd.weapon;
    if (this.weaponPending !== null) {
      weapon = this.weaponPending;
      this.weaponSeq = cmd.seq;
      if (this.weaponPending !== WEAPON_SLOT_REQUEST.hammer) this.awaySeq = cmd.seq;
      this.weaponPending = null;
    }
    if (this.crouch) buttons |= BTN.DUCK;
    if (this.sprint) buttons |= BTN.SPRINT;
    buttons |= LEAN_BUTTON[this.lean];
    if (this.prone) buttons |= BTN.PRONE;
    if (this.slidePending) {
      this.slidePending = false;
      // One command only: the sim needs DUCK to go from released to pressed while sprinting.
      if (self && !(buttons & BTN.DUCK) && this.slideBlocker(self) === null) buttons |= BTN.DUCK;
    }
    if (this.jumpPending) {
      this.jumpPending = false;
      if (self?.onGround) buttons |= BTN.JUMP;
    }
    const target = self ? slotWeapon(self, weapon) : -1;
    const shieldControls = self && holdsShield(self) && canRaiseShieldWith(target === -1 ? self.weapon : target);
    if (self && !shieldControls) this.shieldZoom = null;
    if (self && shieldControls) {
      buttons &= ~BTN.ATTACK2;
      if (!this.use && this.shieldZoom !== null && this.ack >= this.shieldPressSeq && this.ack >= this.weaponSeq
          && canRaiseShieldWith(self.weapon) && self.reload === 0 && !(buttons & BTN.RELOAD)) {
        if (shieldRaised(self) === (this.shieldZoom === 1)) this.shieldZoom = null;
        else if (!this.attack2Sent && !self.attack2Held) {
          buttons |= BTN.ATTACK2;
          this.shieldPressSeq = cmd.seq;
          this.shieldZoom = null;
        }
      }
    } else if (self && weaponDef(self.weapon).ads) {
      if (target !== -1 && target !== self.weapon) {
        this.adsZoom = null;
        this.adsSwitchSeq = cmd.seq;
      }
      if (this.adsZoom !== null) {
        buttons &= ~BTN.ATTACK2;
        // A stale snapshot can show ADS while the server already has the hammer equipped.
        if (this.adsZoom === 1 && this.ack >= this.adsSwitchSeq) buttons |= BTN.ATTACK2;
      }
    } else if (this.zoom !== null) {
      buttons &= ~BTN.ATTACK2;
      if (self && this.ack >= this.pressSeq && this.needsScopePress(self, this.zoom)) {
        buttons |= BTN.ATTACK2;
        this.pressSeq = cmd.seq;
      }
    }
    // On any other weapon the right button would aim or scope, so leaving the hammer cancels the swing.
    if (this.heavy && self) {
      const target = slotWeapon(self, weapon);
      const switching = this.leavingHammer() || (target !== -1 && target !== self.weapon);
      if (switching || !weaponDef(self.weapon).heavy) this.fireTicks = 0;
    }
    if (this.fireTicks > 0 && self && self.health > 0 && !self.dropping) {
      // The sim only swings heavy when ATTACK is up, so the pilot's trigger is dropped.
      buttons = this.heavy ? (buttons & ~BTN.ATTACK) | BTN.ATTACK2 : buttons | BTN.ATTACK;
      this.fireTicks--;
      if (!this.heavy && self.jam[self.weapon] > 0) buttons = this.rapPress(buttons);
      else if (!this.heavy && weaponDef(self.weapon).burst && this.attackSent) buttons &= ~BTN.ATTACK;
    }
    if (!(self && self.jam[self.weapon] > 0)) this.jamGap = 0;
    if (this.use && self && self.health > 0 && !self.dropping) {
      buttons &= ~(BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT | BTN.JUMP | BTN.ATTACK | BTN.ATTACK2);
      // The server takes a loot bag on a fresh press, so a hold that starts while USE is still down releases it for one command first.
      if (this.usePressed) buttons |= BTN.USE;
      else if (!this.useSent) {
        buttons |= BTN.USE;
        this.usePressed = true;
      }
    } else {
      this.usePressed = false;
    }
    this.useSent = (buttons & BTN.USE) !== 0;
    this.attackSent = (buttons & BTN.ATTACK) !== 0;
    this.attack2Sent = (buttons & BTN.ATTACK2) !== 0;
    return this.aim ? { ...cmd, buttons, weapon, yaw: this.aim.yaw, pitch: this.aim.pitch } : { ...cmd, buttons, weapon };
  }

  /**
   * A jammed gun clears only on fresh ATTACK presses JAM_RAP_MIN_TICKS apart. Holding the trigger
   * rapses nothing, so the pilot taps it once in every JAM_RAP_MIN_TICKS commands and releases it between.
   */
  private rapPress(buttons: number): number {
    this.jamGap++;
    const tap = this.jamGap >= JAM_RAP_MIN_TICKS;
    if (tap) this.jamGap = 0;
    return tap ? buttons | BTN.ATTACK : buttons & ~BTN.ATTACK;
  }

  private needsScopePress(self: PlayerState, wanted: number): boolean {
    if (weaponDef(self.weapon).zoomFov.length === 0) return false;
    // AWP bolt cycle: the scope returns by itself, a press only cancels that.
    if (self.resumeZoom > 0) return wanted === 0;
    return self.zoom !== wanted;
  }
}
