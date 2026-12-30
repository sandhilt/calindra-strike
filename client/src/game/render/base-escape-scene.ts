import {
  AIRCRAFT_FALL_MIN_TICKS, HELICOPTER_LANDING_TICKS, TICK_RATE,
  type AircraftKind, type BaseEscape, type CrashState, type EscapeState, type EscapeView, type Vec3,
} from '@calindra-strike/shared';
import * as THREE from 'three';
import { STANCE } from '@calindra-strike/shared';
import { Avatar, uniformLook } from './avatar.ts';
import { EscapePropsView } from './base-escape-props.ts';
import { CrashWrecksView, FlyoverView, HelicopterView, type HelicopterPose, type HelicopterStatus } from './base-helicopter.ts';
import { TurretsView } from './base-turrets.ts';
import { walkYaw } from './walk-facing.ts';
import { yawBetween } from '../base/escape-sync.ts';
import {
  ALERT_HEIGHT_UNITS, TURN_RATE_PER_SECOND, alertShown, isCrawling, lostPose, turnsToPlayer, yawTowards, type CrawlRoof,
} from './civilian-pose.ts';
import type { QualityProfile } from './quality.ts';

/** The rescue helicopter's climb or descent beside the pad, in units, and the seconds a take-off climbs (tuning values). */
const FLIGHT_HEIGHT_UNITS = 420;
const TAKE_OFF_SECONDS = 12;
/** A civilian's walk shows past this many units per second; below it they stand (tuning value). */
const WALK_MIN_UNITS_PER_SECOND = 4;
/** The alert's size and how fast it bobs, in units and radians per second (tuning values). */
const ALERT_SIZE_UNITS = 15;
const ALERT_BOB_UNITS = 3;
const ALERT_BOB_RATE = 3;
const ALERT_PHASE_STEP = 1.7;
const ALERT_GREEN = '#93d500';

/** The green disc with a dark "!" that marks a civilian waiting for a rescue. Built once and shared by every civilian. */
function alertMaterial(): THREE.SpriteMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = ALERT_GREEN;
    g.beginPath();
    g.arc(32, 32, 28, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#10140a';
    g.font = '700 46px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('!', 32, 35);
  }
  return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), depthWrite: false });
}

const HELICOPTER_STATUS: Readonly<Record<EscapeView['helicopter']['phase'], HelicopterStatus>> = {
  gone: 'gone', called: 'called', landing: 'landing', ok: 'ok', broken: 'broken', critical: 'critical', burning: 'burning', departed: 'takeoff',
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** The helicopter's pose from its phase and the ticks it has been in it, beside the pad. */
export function helicopterPoseOf(view: EscapeView, pad: Vec3): HelicopterPose {
  const { helicopter } = view;
  const status = HELICOPTER_STATUS[helicopter.phase];
  const seconds = helicopter.sinceTick / TICK_RATE;
  switch (helicopter.phase) {
    case 'landing': {
      const f = clamp01(helicopter.sinceTick / HELICOPTER_LANDING_TICKS);
      return { status, position: { ...pad, y: pad.y + FLIGHT_HEIGHT_UNITS * (1 - f) ** 2 } };
    }
    case 'departed': {
      const f = clamp01(seconds / TAKE_OFF_SECONDS);
      return { status, position: { ...pad, y: pad.y + FLIGHT_HEIGHT_UNITS * f ** 2 } };
    }
    case 'critical':
    case 'burning':
      return { status, stateSeconds: seconds };
    default:
      return { status };
  }
}

/** The crash of a wreck as the wreck views draw it: the fall starts where it started, and a wreck with no crash is null. */
function crashStateOf(kind: AircraftKind, view: EscapeView): CrashState | null {
  const crash = view.crashes[kind];
  if (!crash) return null;
  return {
    kind, zone: crash.zone, phase: crash.phase, x: crash.site.x, z: crash.site.z, yaw: 0,
    startX: crash.start.x, startY: crash.start.y, startZ: crash.start.z,
    elapsedTicks: crash.elapsedTicks, fallDurationTicks: crash.fallTicks || AIRCRAFT_FALL_MIN_TICKS,
    warned: true, solid: crash.phase !== 'falling',
  };
}

/**
 * The escape on the Base Militar: turrets, consoles, the helicopter, the satellite, Code Red posts, fuel and parts, the
 * wrecks, and the civilians in lab coats. Built once per map with an escape; the views share the scene's quality profile.
 */
export class EscapeScene {
  readonly group = new THREE.Group();
  private readonly places: BaseEscape;
  private readonly turrets: TurretsView;
  private readonly helicopter: HelicopterView;
  private readonly wrecks: CrashWrecksView;
  private readonly props: EscapePropsView;
  /** The passing aircraft; built only on the tiers with `aircraftFlyovers`. */
  private flyovers: FlyoverView | null = null;
  /** Where the helicopter is now, for its rotor's sound. */
  private rotorAt: Vec3;
  private readonly civilians: Avatar[];
  private readonly civilianAt: THREE.Vector3[];
  private readonly alerts: THREE.Sprite[];
  private readonly alertShared: THREE.SpriteMaterial;
  /** Seconds each lost civilian has been down, for its fall; cleared when it is no longer lost. */
  private readonly lostFor = new Map<number, number>();
  private readonly crawlRoofs: readonly CrawlRoof[];
  private elapsed = 0;
  private disposed = false;

  constructor(places: BaseEscape, profile: QualityProfile, crawlRoofs: readonly CrawlRoof[]) {
    this.places = places;
    this.turrets = new TurretsView(places.turrets, places.consoles, profile);
    this.helicopter = new HelicopterView(places.helicopterPad, profile);
    this.wrecks = new CrashWrecksView(profile);
    this.props = new EscapePropsView(places);
    this.rotorAt = places.helicopterPad;
    this.setFlyovers(profile.aircraftFlyovers);
    this.civilians = places.civilians.map((_, i) => new Avatar(`Processo órfão ${i + 1}`, '#e2e5e0', uniformLook('scientist')));
    this.civilianAt = places.civilians.map((spot) => new THREE.Vector3(spot.x, spot.y, spot.z));
    this.crawlRoofs = crawlRoofs;
    this.alertShared = alertMaterial();
    this.alerts = this.civilians.map((avatar) => {
      const alert = new THREE.Sprite(this.alertShared);
      alert.scale.set(ALERT_SIZE_UNITS, ALERT_SIZE_UNITS, 1);
      alert.position.set(0, ALERT_HEIGHT_UNITS, 0);
      alert.visible = false;
      avatar.root.add(alert);
      return alert;
    });
    this.group.add(this.turrets.group, this.helicopter.group, this.wrecks.group, this.props.group);
    for (const avatar of this.civilians) this.group.add(avatar.root);
    this.group.name = 'base-escape';
  }

  setQuality(profile: QualityProfile): void {
    this.turrets.setQuality(profile);
    this.helicopter.setQuality(profile);
    this.wrecks.setQuality(profile);
    this.setFlyovers(profile.aircraftFlyovers);
  }

  /** Builds the flyovers when the tier has them, and takes them away when it does not. */
  private setFlyovers(on: boolean): void {
    if (on && !this.flyovers) {
      this.flyovers = new FlyoverView();
      this.group.add(this.flyovers.group);
    } else if (!on && this.flyovers) {
      this.flyovers.dispose();
      this.flyovers = null;
    }
  }

  /** The rotor's speed share (0 still, 1 full flight) and the place it turns at, for the rotor's sound. */
  get rotorSound(): { readonly share: number; readonly at: Vec3 } {
    return { share: this.helicopter.rotorSpeedShare, at: this.rotorAt };
  }

  /** One frame of the escape as the snapshots show it, with the rule state beside it for the parts and the satellite. */
  update(view: EscapeView, state: EscapeState, dt: number, eye: Vec3): void {
    if (this.disposed) return;
    this.turrets.update(state.turrets, state.powered, dt, eye);
    const pose = helicopterPoseOf(view, this.places.helicopterPad);
    this.helicopter.update(pose, dt, eye);
    this.rotorAt = pose.position ?? this.places.helicopterPad;
    this.flyovers?.update(view.flyovers, dt);
    this.wrecks.update({ jet: crashStateOf('jet', view), heli: crashStateOf('heli', view) }, dt, eye);
    this.props.update({ satellite: state.satellite, codeRed: state.codeRed, firstZombieRisen: view.active, supplies: state.supplies, eye }, dt);
    this.updateCivilians(view, dt, eye);
  }

  private updateCivilians(view: EscapeView, dt: number, eye: Vec3): void {
    const step = Math.max(dt, 1e-3);
    this.elapsed += dt;
    for (const civilian of view.civilians) {
      const avatar = this.civilians[civilian.id];
      const alert = this.alerts[civilian.id];
      if (!avatar || !alert) continue;
      if (civilian.status === 'lost') {
        this.fall(civilian.id, civilian.at, avatar, alert, dt);
        continue;
      }
      this.lostFor.delete(civilian.id);
      avatar.root.rotation.x = 0;
      const shown = civilian.status === 'wait' || civilian.status === 'follow';
      avatar.root.visible = shown;
      alert.visible = shown && civilian.status === 'wait' && alertShown(civilian.at, eye);
      if (!shown) continue;
      const previous = this.civilianAt[civilian.id];
      const dx = civilian.at.x - previous.x;
      const dz = civilian.at.z - previous.z;
      const speed = Math.hypot(dx, dz) / step;
      const walking = speed > WALK_MIN_UNITS_PER_SECOND;
      if (walking) avatar.root.rotation.y = walkYaw(dx, dz);
      else if (civilian.status === 'wait' && turnsToPlayer(civilian.at, eye)) {
        avatar.root.rotation.y = yawBetween(avatar.root.rotation.y, yawTowards(civilian.at, eye), Math.min(1, dt * TURN_RATE_PER_SECOND));
      }
      avatar.root.position.set(civilian.at.x, civilian.at.y, civilian.at.z);
      previous.set(civilian.at.x, civilian.at.y, civilian.at.z);
      if (alert.visible) alert.position.y = ALERT_HEIGHT_UNITS + Math.sin(this.elapsed * ALERT_BOB_RATE + civilian.id * ALERT_PHASE_STEP) * ALERT_BOB_UNITS;
      avatar.update(dt, {
        speed: walking ? speed : 0, stance: isCrawling(this.crawlRoofs, civilian.at) ? STANCE.PRONE : STANCE.STAND,
        sprinting: false, sliding: false, lean: 0, dropping: false,
        onGround: true, pitch: 0, protect: false, reloading: false,
      });
    }
  }

  /** A lost civilian tips over where it stands, sinks a little, and is hidden after a while. */
  private fall(id: number, at: Vec3, avatar: Avatar, alert: THREE.Sprite, dt: number): void {
    const seconds = (this.lostFor.get(id) ?? 0) + dt;
    this.lostFor.set(id, seconds);
    const pose = lostPose(seconds);
    alert.visible = false;
    avatar.root.visible = pose.visible;
    avatar.root.rotation.x = pose.tilt;
    avatar.root.position.set(at.x, at.y + pose.lift, at.z);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.turrets.dispose();
    this.helicopter.dispose();
    this.wrecks.dispose();
    this.flyovers?.dispose();
    this.props.dispose();
    for (const avatar of this.civilians) avatar.dispose();
    this.alertShared.map?.dispose();
    this.alertShared.dispose();
  }
}
