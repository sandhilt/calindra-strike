import type { Lift, LiftDoor } from '../lift.ts';
import type { SupplyPoint } from '../supply.ts';
import { vec3 } from '../math.ts';
import { STORE_BRANDS, type FoodBrand } from './brands.ts';
import type { Box, DeliverySpot, EscalatorTravel, LunchSeat, MapFeature, MapLight, MapProp, Mat } from './types.ts';

/** Top of the invisible columns that keep gliders inside a map, above the drop height (units). */
const CLIP_TOP = 3200;

/**
 * How far a drawn glass pane sits inside its solid (units): past the 0.02 of `coplanar-faces.ts`, and small enough that a shot
 * through the margin still crosses the pane and finds it.
 */
export const GLASS_INSET_UNITS = 0.05;

/** Galvanised steel colour of the air conditioning ducts. */
export const DUCT_TINT = 0xc9ced6;

export interface BoxOpts {
  solid?: boolean;
  shoot?: boolean;
  visible?: boolean;
  tint?: number;
  duct?: boolean;
}

export interface Opening {
  from: number;
  to: number;
  bottom: number;
  top: number;
}

/**
 * Small authoring helper. All coordinates are world units, Y up.
 * `rotated()` replays a block of authoring code four times, rotating it by
 * 90 degrees around the origin each time, which gives fair FFA layouts.
 */
export class MapBuilder {
  readonly boxes: Box[] = [];
  readonly lights: MapLight[] = [];
  readonly props: MapProp[] = [];
  readonly points: { x: number; z: number }[] = [];
  readonly deliveries: DeliverySpot[] = [];
  readonly restaurants: { x: number; y: number; z: number; name: string; brand: FoodBrand }[] = [];
  readonly seats: LunchSeat[] = [];
  readonly lifts: Lift[] = [];
  readonly supplies: SupplyPoint[] = [];
  readonly antidotes: (SupplyPoint & { yaw: number })[] = [];
  readonly interiors: SupplyPoint[] = [];
  private rot = 0;
  private readonly authoredFeatures: MapFeature[] = [];

  get features(): MapFeature[] {
    const counts = new Map<string, number>();
    for (const f of this.authoredFeatures) {
      if (f.kind === 'landmark') counts.set(f.name, (counts.get(f.name) ?? 0) + 1);
    }
    return this.authoredFeatures.map((f) => f.kind === 'landmark' && (counts.get(f.name) ?? 0) > 1
      ? { ...f, name: f.name + ' (' + (f.z < 0 ? 'N' : 'S') + (f.x > 0 ? 'E' : 'O') + ')' } : { ...f });
  }

  landmark(name: string, x: number, z: number, y = 0): void {
    const [ax, az] = this.rotXZ(x, z);
    this.authoredFeatures.push({ kind: 'landmark', name, x: ax, y, z: az });
  }

  /** Marks a doorway whose wall was not built with `wallX` or `wallZ`, so agents still read it. */
  doorway(x: number, z: number, width: number): void {
    const [ax, az] = this.rotXZ(x, z);
    this.authoredFeatures.push({ kind: 'door', x: ax, z: az, width });
  }

  private opening(op: Opening, x: number, z: number): void {
    const [ax, az] = this.rotXZ(x, z);
    this.authoredFeatures.push({ kind: op.bottom === 0 ? 'door' : 'window', x: ax, z: az, width: op.to - op.from });
  }

  private rotXZ(x: number, z: number): [number, number] {
    let ax = x;
    let az = z;
    for (let i = 0; i < this.rot; i++) {
      const nx = 0 - az;
      az = ax;
      ax = nx;
    }
    return [ax, az];
  }

  /**
   * An invisible solid ring just outside a perimeter wall of thickness `wall` around a floor of half sizes `x` and `z`.
   * The floor slab and the clip column over the wall stop there, so without it a glider steered past a wall lands on the
   * strip of floor beyond it, outside the map, or falls into the void.
   */
  sealOutside(x: number, z: number, wall = 32, reach = 256): void {
    const ox = x + wall;
    const oz = z + wall;
    const opts = { visible: false, shoot: true };
    this.add(-ox - reach, -64, -oz - reach, ox + reach, CLIP_TOP, -oz, 'clip', opts);
    this.add(-ox - reach, -64, oz, ox + reach, CLIP_TOP, oz + reach, 'clip', opts);
    this.add(ox, -64, -oz, ox + reach, CLIP_TOP, oz, 'clip', opts);
    this.add(-ox - reach, -64, -oz, -ox, CLIP_TOP, oz, 'clip', opts);
  }

  add(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, mat: Mat, o: BoxOpts = {}): void {
    const [ax1, az1] = this.rotXZ(x1, z1);
    const [ax2, az2] = this.rotXZ(x2, z2);
    this.boxes.push({
      min: vec3(Math.min(ax1, ax2), Math.min(y1, y2), Math.min(az1, az2)),
      max: vec3(Math.max(ax1, ax2), Math.max(y1, y2), Math.max(az1, az2)),
      mat,
      solid: o.solid ?? true,
      shootThrough: o.shoot ?? false,
      visible: o.visible ?? true,
      ...(o.tint === undefined ? {} : { tint: o.tint }),
      ...(o.duct ? { duct: true as const } : {}),
    });
  }

  /** Box by footprint centre and size, standing on y0. */
  block(cx: number, cz: number, w: number, d: number, h: number, mat: Mat, y0 = 0, o?: BoxOpts): void {
    this.add(cx - w / 2, y0, cz - d / 2, cx + w / 2, y0 + h, cz + d / 2, mat, o);
  }

  crate(cx: number, cz: number, s: number, y0 = 0, mat: Mat = 'crate'): void {
    this.block(cx, cz, s, s, s, mat, y0);
  }

  /** Sheet metal air conditioning duct: walked through like scenery, but it stops bullets and rings as metal. */
  duct(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void {
    this.add(x1, y1, z1, x2, y2, z2, 'metal', { solid: false, tint: DUCT_TINT, duct: true });
  }

  /**
   * Glass that stops the player: the solid keeps its exact box but is not drawn, and the pane is drawn `GLASS_INSET_UNITS` inside
   * it on every side. `shoot` says bullets pass through (rails do, the lift shaft does not), as `BoxOpts.shoot` does. A drawn pane then never shares a plane with the slab, roof or column it meets, which z-fights (the
   * flicker of coplanar faces, see docs/maps.md).
   */
  glassWall(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, shoot: boolean): void {
    this.add(x1, y1, z1, x2, y2, z2, 'glass', { shoot, visible: false });
    const i = GLASS_INSET_UNITS;
    this.add(x1 + i, y1 + i, z1 + i, x2 - i, y2 - i, z2 - i, 'glass', { solid: false, shoot });
  }

  /** Non-solid decorative strip (neon trims etc). */
  deco(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, mat: Mat = 'lime', tint?: number): void {
    this.add(x1, y1, z1, x2, y2, z2, mat, { solid: false, shoot: true, tint });
  }

  /** Places a prop, turning it with the block being replayed like every other authored thing. */
  prop(p: MapProp): void {
    this.props.push(this.rotateProp(p));
  }

  private rotateProp(p: MapProp): MapProp {
    const [x, z] = this.rotXZ(p.x, p.z);
    const turn = (this.rot * Math.PI) / 2;
    switch (p.kind) {
      case 'twinkleLights': {
        const [x2, z2] = this.rotXZ(p.x2, p.z2);
        return { ...p, x, z, x2, z2 };
      }
      case 'alarmBeacon':
        return p.yaw === undefined ? { ...p, x, z } : { ...p, x, z, yaw: p.yaw - turn };
      case 'alarmSiren':
      case 'ceilingFan':
      case 'fountain':
        return { ...p, x, z };
      case 'ductGrille':
      case 'speaker':
      case 'securityCamera':
      case 'santa':
      case 'snowman':
      case 'toyTrain':
      case 'mannequin':
      case 'staff':
      case 'fryer':
      case 'clothesRack':
      case 'vent':
      case 'lift':
      case 'adScreen':
      case 'neonWash':
      case 'saleEasel':
      case 'saleRibbon':
      case 'recycleBin':
      case 'storeScreen':
      case 'plaque':
        return { ...p, x, z, yaw: p.yaw - turn };
      case 'flame':
      case 'steam':
      case 'volcanoSmoke':
      case 'chimneySmoke':
      case 'cook':
        return { ...p, x, z };
      case 'lavaDrain': {
        // A quarter turn of the block swaps the grate's width and depth, as it swaps the footprint of any box.
        const [width, depth] = this.rot % 2 ? [p.depth, p.width] : [p.width, p.depth];
        return { ...p, x, z, width, depth };
      }
      case 'escalator': {
        const [dirX, dirZ] = this.rotXZ(p.dirX, p.dirZ);
        return { ...p, x, z, dirX, dirZ };
      }
    }
  }

  /**
   * A solid staircase that is drawn as a moving escalator. The step boxes stay for collision and navigation
   * but are not drawn: the client animates its own steps over them.
   */
  escalator(x1: number, x2: number, z1: number, z2: number, dir: '+x' | '-x' | '+z' | '-z', height: number, travel: EscalatorTravel, mat: Mat = 'metal', y0 = 0): void {
    const first = this.boxes.length;
    this.stairs(x1, x2, z1, z2, dir, height, mat, y0);
    for (const box of this.boxes.slice(first)) box.visible = false;
    const alongX = dir === '+x' || dir === '-x';
    const sign = dir === '+x' || dir === '+z' ? 1 : -1;
    const foot = alongX
      ? { x: sign > 0 ? x1 : x2, z: (z1 + z2) / 2 }
      : { x: (x1 + x2) / 2, z: sign > 0 ? z1 : z2 };
    this.prop({
      kind: 'escalator',
      travel,
      y: y0,
      x: foot.x,
      z: foot.z,
      dirX: alongX ? sign : 0,
      dirZ: alongX ? 0 : sign,
      width: alongX ? z2 - z1 : x2 - x1,
      length: alongX ? x2 - x1 : z2 - z1,
      height,
    });
  }

  light(x: number, y: number, z: number, color = '#b6ff4a'): void {
    const [ax, az] = this.rotXZ(x, z);
    this.lights.push({ x: ax, y, z: az, color });
  }

  delivery(x: number, y: number, z: number, name: string): void {
    const [ax, az] = this.rotXZ(x, z);
    this.deliveries.push({ x: ax, y, z: az, name });
  }

  /** A food court counter; the brand gives the name the HUD shows and the logo of the round banner. */
  restaurant(x: number, y: number, z: number, brand: FoodBrand): void {
    const [ax, az] = this.rotXZ(x, z);
    this.restaurants.push({ x: ax, y, z: az, name: STORE_BRANDS[brand].name, brand });
  }

  /** A Hora de almoçar seat, its floor at `y`, turned to face the table centred on (tx, tz), as the rotated half sees it. */
  seat(x: number, y: number, z: number, tx: number, tz: number, height: number): void {
    const [ax, az] = this.rotXZ(x, z);
    const [bx, bz] = this.rotXZ(tx, tz);
    this.seats.push({ x: ax, y, z: az, height, yaw: Math.atan2(-(bx - ax), -(bz - az)) });
  }

  /** A lift shaft's inner footprint, the floors it serves and the wall slab of each doorway, turned with the half being replayed. */
  lift(minX: number, minZ: number, maxX: number, maxZ: number, stops: readonly number[], doors: readonly LiftDoor[], options: Pick<Lift, 'called'> = {}): void {
    const [ax1, az1] = this.rotXZ(minX, minZ);
    const [ax2, az2] = this.rotXZ(maxX, maxZ);
    this.lifts.push({
      ...options,
      minX: Math.min(ax1, ax2), maxX: Math.max(ax1, ax2), minZ: Math.min(az1, az2), maxZ: Math.max(az1, az2), stops,
      doors: doors.map((d) => {
        const [dx1, dz1] = this.rotXZ(d.minX, d.minZ);
        const [dx2, dz2] = this.rotXZ(d.maxX, d.maxZ);
        return { y: d.y, minX: Math.min(dx1, dx2), maxX: Math.max(dx1, dx2), minZ: Math.min(dz1, dz2), maxZ: Math.max(dz1, dz2) };
      }),
    });
  }

  /** A place inside a room that roaming bots visit, standing on a floor at `y`. */
  interior(x: number, y: number, z: number): void {
    const [ax, az] = this.rotXZ(x, z);
    this.interiors.push({ x: ax, y, z: az });
  }

  /** A supply stand with its floor at `y`. */
  supply(x: number, y: number, z: number): void {
    const [ax, az] = this.rotXZ(x, z);
    this.supplies.push({ x: ax, y, z: az });
  }

  /** An antidote cabinet of zombie process, hanging on a wall with its doors facing `yaw`, its floor at `y`. */
  antidote(x: number, y: number, z: number, yaw: number): void {
    const [ax, az] = this.rotXZ(x, z);
    this.antidotes.push({ x: ax, y, z: az, yaw: yaw - (this.rot * Math.PI) / 2 });
  }

  point(x: number, z: number): void {
    const [ax, az] = this.rotXZ(x, z);
    this.points.push({ x: ax, z: az });
  }

  /** Wall running along X (from x1 to x2) centred on z, with openings measured along X. */
  wallX(x1: number, x2: number, z: number, thick: number, h: number, mat: Mat, openings: Opening[] = [], y0 = 0): void {
    for (const op of openings) this.opening(op, (op.from + op.to) / 2, z);
    this.wallSpan(x1, x2, h, openings, y0, (a, b, lo, hi) =>
      this.add(a, lo, z - thick / 2, b, hi, z + thick / 2, mat),
    );
  }

  /** Wall running along Z (from z1 to z2) centred on x, with openings measured along Z. */
  wallZ(z1: number, z2: number, x: number, thick: number, h: number, mat: Mat, openings: Opening[] = [], y0 = 0): void {
    for (const op of openings) this.opening(op, x, (op.from + op.to) / 2);
    this.wallSpan(z1, z2, h, openings, y0, (a, b, lo, hi) =>
      this.add(x - thick / 2, lo, a, x + thick / 2, hi, b, mat),
    );
  }

  private wallSpan(
    a: number,
    b: number,
    h: number,
    openings: Opening[],
    y0: number,
    emit: (a: number, b: number, lo: number, hi: number) => void,
  ): void {
    const ops = openings.toSorted((p, q) => p.from - q.from);
    let cursor = a;
    for (const op of ops) {
      if (op.from > cursor) emit(cursor, op.from, y0, y0 + h);
      if (op.bottom > 0) emit(op.from, op.to, y0, y0 + op.bottom);
      if (op.top < h) emit(op.from, op.to, y0 + op.top, y0 + h);
      cursor = op.to;
    }
    if (cursor < b) emit(cursor, b, y0, y0 + h);
  }

  /** Solid staircase filling a rectangle, rising toward `dir`. Steps never exceed 16 units. */
  stairs(x1: number, x2: number, z1: number, z2: number, dir: '+x' | '-x' | '+z' | '-z', height: number, mat: Mat, y0 = 0): void {
    const [x, z] = this.rotXZ((x1 + x2) / 2, (z1 + z2) / 2);
    this.authoredFeatures.push({ kind: 'stairs', x, z, width: Math.max(x2 - x1, z2 - z1), height });
    const firstStep = this.boxes.length;
    const n = Math.ceil(height / 16);
    const stepH = height / n;
    for (let i = 0; i < n; i++) {
      const top = y0 + stepH * (i + 1);
      const t0 = i / n;
      const t1 = (i + 1) / n;
      // Each step is its own solid column from y0, so nothing can wedge underneath
      // and no faces overlap (no z-fighting on the sides).
      switch (dir) {
        case '+x':
          this.add(x1 + (x2 - x1) * t0, y0, z1, x1 + (x2 - x1) * t1, top, z2, mat);
          break;
        case '-x':
          this.add(x2 - (x2 - x1) * t1, y0, z1, x2 - (x2 - x1) * t0, top, z2, mat);
          break;
        case '+z':
          this.add(x1, y0, z1 + (z2 - z1) * t0, x2, top, z1 + (z2 - z1) * t1, mat);
          break;
        case '-z':
          this.add(x1, y0, z2 - (z2 - z1) * t1, x2, top, z2 - (z2 - z1) * t0, mat);
          break;
      }
    }
    for (const box of this.boxes.slice(firstStep)) box.stair = true;
  }

  /** Replays the block twice: as authored and rotated 180 degrees. */
  mirrored(fn: () => void): void {
    this.rot = 0;
    fn();
    this.rot = 2;
    fn();
    this.rot = 0;
  }

  rotated(fn: () => void): void {
    for (let r = 0; r < 4; r++) {
      this.rot = r;
      fn();
    }
    this.rot = 0;
  }
}
