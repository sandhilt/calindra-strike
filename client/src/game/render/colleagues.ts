import { STANCE, type Box, type LunchSeat, type Stance } from '@calindra-strike/shared';
import * as THREE from 'three';
import type { ColleagueView } from '../lunch.ts';
import { headingTo, pickLunchSeat, turnToward } from '../lunch-seats.ts';
import { Avatar, COLLEAGUE_LOOK, FESTIVE_COLLEAGUE_LOOK, type AvatarLook, type AvatarPose } from './avatar.ts';

const COLLEAGUE_COLOR = '#f4f4f0';
/** How fast the drawn colleague catches up with the snapshot position (1/s). */
const FOLLOW_RATE = 12;
/** How fast a colleague glides to its seat (1/s): it settles in about half a second. */
const SEAT_GLIDE_RATE = 6;
/** How fast it turns to face its table (1/s). */
const TURN_RATE = 8;
/** Within this many units of its seat a colleague turns to face the table instead of the way it walks (units). */
const SEAT_FACING_UNITS = 8;
/** A jump this big is a new round placing the colleagues at the other base: snap there instead of gliding through walls. */
const TELEPORT_UNITS = 160;

/** The food court a colleague can sit down in: its seats and the solid boxes its walk must keep clear of. */
export interface LunchSeating {
  readonly seats: readonly LunchSeat[];
  readonly boxes: readonly Box[];
}

/** A colleague drawn where a scene puts it this frame (`ColleaguesView.place`). */
export interface PlacedColleague {
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  seated: boolean;
}

function standingPose(speed: number, stance: Stance, seated: boolean): AvatarPose {
  return { speed, stance, sprinting: false, sliding: false, lean: 0, dropping: false, onGround: true, pitch: 0, protect: false, reloading: false, seated };
}

export class ColleaguesView {
  readonly group = new THREE.Group();
  private readonly avatars: Avatar[] = [];
  private readonly look: AvatarLook;
  private readonly seating: LunchSeating | null;
  /**
   * Per colleague, the index of the seat it took this round: null when no seat is near (it sits where it stands), undefined
   * while it is not seated. A colleague that stands up again gives its seat back.
   */
  private readonly seatOf: (number | null | undefined)[] = [];

  /** `festive` dresses each colleague in a Christmas kit picked from their name (the Natal map). `seating` lets them walk to the food court's seats. */
  constructor(festive = false, seating: LunchSeating | null = null) {
    this.look = festive ? FESTIVE_COLLEAGUE_LOOK : COLLEAGUE_LOOK;
    this.seating = seating;
  }

  /** Follows the snapshot: each colleague walks to a free seat once it is seated, and otherwise catches up with its position. */
  update(colleagues: readonly ColleagueView[], dt: number): void {
    this.trim(colleagues.length);
    colleagues.forEach((c, i) => {
      const { avatar, fresh } = this.avatarFor(i, c.name);
      const root = avatar.root;
      if (fresh) root.position.set(c.x, c.y, c.z);
      const before = root.position.clone();
      const seat = this.seatFor(i, c.kind === 'seated', before);
      if (!seat) {
        const at = new THREE.Vector3(c.x, c.y, c.z);
        if (before.distanceTo(at) > TELEPORT_UNITS) root.position.copy(at);
        else root.position.lerp(at, Math.min(1, dt * FOLLOW_RATE));
        root.rotation.y = c.yaw;
        const speed = dt > 0 ? before.distanceTo(root.position) / dt : 0;
        avatar.update(dt, standingPose(speed, c.kind === 'seated' ? STANCE.CROUCH : STANCE.STAND, false));
        return;
      }
      // A seat is within reach of the counter, so the colleague always glides there rather than teleporting.
      const at = new THREE.Vector3(seat.x, seat.y, seat.z);
      root.position.lerp(at, Math.min(1, dt * SEAT_GLIDE_RATE));
      const left = root.position.distanceTo(at);
      const facing = left > SEAT_FACING_UNITS ? headingTo(root.position, at) : seat.yaw;
      root.rotation.y = turnToward(root.rotation.y, facing, TURN_RATE, dt);
      const speed = dt > 0 ? before.distanceTo(root.position) / dt : 0;
      // It walks upright until it is at the seat, then sits down.
      avatar.update(dt, standingPose(speed, STANCE.STAND, left <= SEAT_FACING_UNITS));
    });
  }

  /** Draws colleagues where a scene puts them this frame, with no snapshot to follow: no glide, just the pose. */
  place(poses: readonly PlacedColleague[], dt: number): void {
    this.trim(poses.length);
    poses.forEach((p, i) => {
      const { avatar, fresh } = this.avatarFor(i, p.name);
      const root = avatar.root;
      const before = fresh ? new THREE.Vector3(p.x, p.y, p.z) : root.position.clone();
      root.position.set(p.x, p.y, p.z);
      root.rotation.y = p.yaw;
      const speed = dt > 0 ? before.distanceTo(root.position) / dt : 0;
      avatar.update(dt, standingPose(speed, STANCE.STAND, p.seated));
    });
  }

  /** The seat of a seated colleague, picked once per seating from where it is; null when it sits in place. */
  private seatFor(i: number, seated: boolean, from: THREE.Vector3): LunchSeat | null {
    if (!seated) {
      this.seatOf[i] = undefined;
      return null;
    }
    if (this.seatOf[i] === undefined) {
      const taken: number[] = [];
      this.seatOf.forEach((s, j) => { if (j !== i && typeof s === 'number') taken.push(s); });
      this.seatOf[i] = this.seating ? pickLunchSeat(from, this.seating.seats, taken, this.seating.boxes) : null;
    }
    const pick = this.seatOf[i];
    if (pick === null || pick === undefined || !this.seating) return null;
    return this.seating.seats[pick];
  }

  private avatarFor(i: number, name: string): { avatar: Avatar; fresh: boolean } {
    const current = this.avatars[i];
    if (current && current.name === name) return { avatar: current, fresh: false };
    if (current) {
      this.group.remove(current.root);
      current.dispose();
    }
    this.seatOf[i] = undefined;
    const avatar = new Avatar(name, COLLEAGUE_COLOR, this.look);
    avatar.showTag(true);
    this.avatars[i] = avatar;
    this.group.add(avatar.root);
    return { avatar, fresh: true };
  }

  private trim(count: number): void {
    while (this.avatars.length > count) {
      const gone = this.avatars.pop();
      if (!gone) break;
      this.group.remove(gone.root);
      gone.dispose();
    }
    this.seatOf.length = count;
  }

  dispose(): void {
    for (const avatar of this.avatars) avatar.dispose();
    this.avatars.length = 0;
    this.seatOf.length = 0;
    this.group.clear();
  }
}
