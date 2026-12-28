import * as THREE from 'three';
import { EJECT_SECONDS, LOAD_TURN_RAD, chambersFilled, drumLayout, droppedShell, ejectedShell, firingOrder } from './drum-anim.ts';
import type { ReloadPose } from './reload-anim.ts';
import type { ReloadRig } from './weapons3d.ts';

type Drum = NonNullable<ReloadRig['drum']>;

/** Rounds in the drum and what it holds when full. */
export interface DrumRounds {
  mag: number;
  capacity: number;
  reserve?: number;
}

interface Flight {
  t: number;
  fall: boolean;
  start: THREE.Vector3;
  spent: boolean;
}

/** Share of the drum's travel it covers each second when it steps to the next chamber after a shot. */
const STEP_RATE_PER_S = 18;
/** Where in the dump (0..1) the first and the last round start to fall out of the open drum. */
const DUMP_FROM = 0;
const DUMP_SPAN = 0.7;
const FALL_SHARE = 0.3;
/** How far a revolver case is thrown beside its straight drop, in model units (tuning values). */
const CASE_THROW = { sideUnits: 6, backUnits: 6 } as const;
/** How far behind the cylinder the speedloader starts, in model units (tuning value). */
const LOADER_REACH_UNITS = 7;

const here = new THREE.Vector3();

/** Turns the drum, tracks held cases, and animates cartridges leaving the chambers. The magazine supplies the live count. */
export class DrumView {
  private angle = 0;
  private firedShown = 0;
  private pendingEject = false;
  private reloadStage: 'idle' | 'dump' | 'fill' = 'idle';
  private dumpMask: readonly boolean[] = [];
  private dumped: boolean[] = [];
  private occupied: readonly boolean[] = [];
  private lastMag = -1;
  private lastCapacity = -1;
  private flights: (Flight | null)[] = [];

  /** A new model was built: start from a full drum with nothing in the air. */
  reset(): void {
    this.angle = 0;
    this.firedShown = 0;
    this.pendingEject = false;
    this.reloadStage = 'idle';
    this.dumpMask = [];
    this.dumped = [];
    this.occupied = [];
    this.lastMag = -1;
    this.lastCapacity = -1;
    this.flights = [];
  }

  /** The gun fired: the round in the top chamber leaves it on the next update. */
  eject(): void {
    this.pendingEject = true;
  }

  update(drum: Drum, pose: ReloadPose, rounds: DrumRounds, dt: number): void {
    const count = drum.chambers.length;
    const { mag, capacity } = rounds;
    const order = firingOrder(count);
    const layout = drumLayout(mag, capacity, count);
    if (this.flights.length !== count) this.flights = drum.chambers.map(() => null);
    if (drum.ejectOnFire) this.occupied = layout.loaded;
    else if (this.lastCapacity !== capacity) this.occupied = drumLayout(capacity, capacity, count).loaded;
    else if (mag > this.lastMag) this.occupied = layout.loaded;
    this.lastMag = mag;
    this.lastCapacity = capacity;
    const filling = pose.drumFill >= 0;
    const dumping = pose.drumDump >= 0;
    const starting = this.reloadStage === 'idle' && (filling || dumping);
    const looping = !drum.ejectOnFire && this.reloadStage === 'fill' && dumping;
    if (starting || looping) {
      this.dumpMask = this.occupied;
      this.dumped = this.dumpMask.map(() => false);
    }
    this.reloadStage = filling ? 'fill' : dumping ? 'dump' : 'idle';

    const reloadMag = drum.ejectOnFire ? capacity : Math.min(capacity, mag + (rounds.reserve ?? capacity));
    const reloadLayout = drumLayout(reloadMag, capacity, count);
    if (filling) this.angle = pose.drumTurn * (LOAD_TURN_RAD + reloadLayout.angle);
    else {
      this.angle %= LOAD_TURN_RAD;
      const toward = this.angle > layout.angle ? layout.angle + LOAD_TURN_RAD : layout.angle;
      this.angle += (toward - this.angle) * Math.min(1, dt * STEP_RATE_PER_S);
    }
    drum.group.rotation.z = -this.angle;
    drum.group.updateWorldMatrix(true, false);
    const { loader } = drum;
    if (loader) {
      loader.group.visible = pose.spareVisible;
      loader.group.position.z = pose.spareLift * LOADER_REACH_UNITS;
      // It carries only the rounds this reload loads, and once they are in the chambers it comes back out empty.
      loader.rounds.forEach((round, k) => { round.visible = reloadLayout.loaded[k] && pose.drumFill < 1; });
    }

    if (this.pendingEject) {
      this.pendingEject = false;
      if (drum.ejectOnFire) this.launch(drum, order[this.firedShown % count], false, false);
    }
    if (!filling && !dumping) this.firedShown = Math.max(0, rounds.capacity - rounds.mag);

    const filled = order.filter((k) => reloadLayout.loaded[k]).slice(0, chambersFilled(pose.drumFill, reloadMag, count));
    if (dumping && !drum.ejectOnFire) this.dumpRounds(drum, pose.drumDump, layout.loaded);
    drum.rounds.forEach((round, k) => {
      if (filling) round.visible = filled.includes(k);
      else if (dumping) round.visible = (this.dumpMask[k] ?? false) && !this.dumped[k];
      else round.visible = this.occupied[k] && !this.isFlying(k);
      const tip = drum.tips[k];
      if (tip) tip.visible = filling || layout.loaded[k];
    });
    if (dumping && drum.ejectOnFire) this.dumpRounds(drum, pose.drumDump, layout.loaded);
    const lit = drum.rounds.filter((round) => round.visible).length;
    drum.pips.meshes.forEach((pip, i) => {
      pip.visible = i < Math.min(rounds.capacity);
      pip.material = i < lit ? drum.pips.on : drum.pips.off;
    });

    this.flights.forEach((flight, slot) => {
      const shell = drum.loose[slot];
      if (!flight) {
        shell.visible = false;
        return;
      }
      flight.t += dt / (flight.fall ? EJECT_SECONDS * FALL_SHARE * 3 : EJECT_SECONDS);
      const flightPose = flight.fall ? droppedShell(flight.t) : ejectedShell(flight.t);
      shell.visible = flightPose.visible;
      const tip = drum.looseTips[slot];
      if (tip) tip.visible = !flight.spent;
      if (!flightPose.visible) {
        this.flights[slot] = null;
        return;
      }
      // The revolver's cases are shaken out to the side and toward the shooter, clear of the gloves under the cylinder.
      const thrown = drum.loader && flight.fall ? Math.min(1, flight.t) : 0;
      shell.position.set(
        flight.start.x + flightPose.x - thrown * CASE_THROW.sideUnits,
        flight.start.y + flightPose.y,
        flight.start.z + flightPose.z + thrown * CASE_THROW.backUnits,
      );
      shell.rotation.set(0, 0, flightPose.spin);
    });
  }

  private isFlying(chamber: number): boolean {
    return this.flights.some((flight, slot) => flight !== null && slot === chamber && !flight.fall);
  }

  /** The loaded chambers let go one after another while the drum is open. */
  private dumpRounds(drum: Drum, dump: number, loaded: readonly boolean[]): void {
    const rank = this.dumpMask.flatMap((loaded, k) => (loaded ? [k] : []));
    rank.forEach((chamber, order) => {
      const startsAt = DUMP_FROM + (DUMP_SPAN * order) / Math.max(1, rank.length);
      if (dump < startsAt || this.dumped[chamber]) return;
      this.dumped[chamber] = true;
      this.launch(drum, chamber, true, !loaded[chamber]);
    });
  }

  /** Starts a round flying from `chamber`, at wherever that chamber is now. */
  private launch(drum: Drum, chamber: number, fall: boolean, spent: boolean): void {
    const spot = drum.chambers[chamber];
    const parent = drum.loose[0].parent;
    if (!spot || !parent) return;
    here.copy(spot);
    drum.group.localToWorld(here);
    parent.worldToLocal(here);
    const slot = this.flights.findIndex((flight) => flight === null);
    if (slot < 0) return;
    this.flights[slot] = { t: 0, fall, spent, start: here.clone() };
  }
}
