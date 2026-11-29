import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getMaps, PLAYER_RADIUS, STANCE, STANCES, STORE_BRANDS, type Box, type MapDef, type MapProp, type StoreScreenBrand } from '../src/index.ts';
import { SCREEN_BEZEL_TINT } from '../src/maps/room.ts';
import { DECK } from '../src/maps/shopping-levels.ts';
import { STORE_SCREEN_CONTENT, STORE_SCREEN_SPOTS } from '../src/maps/store-screens.ts';

type Screen = Extract<MapProp, { kind: 'storeScreen' }>;

/** Overlaps thinner than this (units) are faces that merely touch. */
const SLACK_UNITS = 0.5;
/** How far in front of a picture nothing may stand, so the customers see it (units). */
const VIEW_UNITS = 12;
/** A screen's bezel is found within this distance of its picture's centre (units). */
const BEZEL_REACH_UNITS = 4;

const shoppingMaps = getMaps().filter((map) => map.id.startsWith('shopping'));

function overlaps(a: Box, b: Box): boolean {
  const reach = (lo: number, hi: number, lo2: number, hi2: number) => Math.min(hi, hi2) - Math.max(lo, lo2) > SLACK_UNITS;
  return reach(a.min.x, a.max.x, b.min.x, b.max.x) && reach(a.min.y, a.max.y, b.min.y, b.max.y) && reach(a.min.z, a.max.z, b.min.z, b.max.z);
}

/** The unit direction the picture faces (its yaw turns local -z). */
function facing(s: Screen): { x: number; z: number } {
  return { x: Math.round(-Math.sin(s.yaw)), z: Math.round(-Math.cos(s.yaw)) };
}

/** The box in front of the picture: from its plane out to `VIEW_UNITS`, the picture's size plus a margin. */
function viewBox(s: Screen): Box {
  const f = facing(s);
  const alongX = f.z !== 0;
  const near = alongX ? s.z : s.x;
  const reach = VIEW_UNITS * (alongX ? f.z : f.x);
  const half = (alongX ? s.width : s.width) / 2 + VIEW_UNITS / 2;
  const lo = Math.min(near, near + reach);
  const hi = Math.max(near, near + reach);
  const across = alongX ? [s.x - half, s.x + half] : [s.z - half, s.z + half];
  return {
    min: { x: alongX ? across[0] : lo, y: s.y - s.height / 2 - VIEW_UNITS / 2, z: alongX ? lo : across[0] },
    max: { x: alongX ? across[1] : hi, y: s.y + s.height / 2 + VIEW_UNITS / 2, z: alongX ? hi : across[1] },
    mat: 'white', solid: false, shootThrough: false, visible: true,
  } as Box;
}

function bezelOf(map: MapDef, s: Screen): Box | undefined {
  return map.boxes.find((b) => b.tint === SCREEN_BEZEL_TINT &&
    Math.abs((b.min.x + b.max.x) / 2 - s.x) < BEZEL_REACH_UNITS + s.width / 2 &&
    Math.abs((b.min.y + b.max.y) / 2 - s.y) < BEZEL_REACH_UNITS + s.height / 2 &&
    Math.abs((b.min.z + b.max.z) / 2 - s.z) < BEZEL_REACH_UNITS + s.width / 2);
}

function label(s: Screen): string {
  return `${s.brand} at (${s.x}, ${s.y}, ${s.z})`;
}

describe('store screens', () => {
  for (const map of shoppingMaps) {
    const screens = map.props.filter((p): p is Screen => p.kind === 'storeScreen');

    it(`${map.id}: every food, shop and boutique brand has exactly one screen`, () => {
      const brands = (Object.keys(STORE_BRANDS) as (keyof typeof STORE_BRANDS)[]).filter((b) => STORE_BRANDS[b].kind !== 'floor');
      const counts = brands.map((brand) => [brand, screens.filter((s) => s.brand === brand).length] as const);
      assert.deepEqual(counts.filter(([, n]) => n !== 1), []);
      assert.equal(screens.length, brands.length);
    });

    it(`${map.id}: food stores show a menu and every other store a promotion`, () => {
      const wrong = screens.filter((s) => STORE_SCREEN_CONTENT[s.brand as StoreScreenBrand].kind !== (STORE_BRANDS[s.brand].kind === 'food' ? 'menu' : 'promo'));
      assert.deepEqual(wrong.map(label), []);
    });

    it(`${map.id}: every screen faces its customers, toward its own store`, () => {
      for (const s of screens) {
        const name = STORE_BRANDS[s.brand].name;
        const landmarks = map.features.flatMap((f) => (f.kind === 'landmark' && f.name.startsWith(name) ? [f] : []));
        assert.ok(landmarks.length > 0, `${name} has a landmark`);
        const lm = landmarks.reduce((best, f) => (Math.hypot(f.x - s.x, f.z - s.z) < Math.hypot(best.x - s.x, best.z - s.z) ? f : best));
        const f = facing(s);
        assert.ok(f.x * (lm.x - s.x) + f.z * (lm.z - s.z) > 0, `${label(s)} faces away from its store`);
      }
    });

    it(`${map.id}: each screen hangs flush on its wall, its bezel clear of every other box`, () => {
      for (const s of screens) {
        const bezel = bezelOf(map, s);
        assert.ok(bezel, `${label(s)} has a bezel`);
        const hit = map.boxes.find((b) => b !== bezel && b.visible && b.mat !== 'clip' && overlaps(bezel, b));
        assert.equal(hit, undefined, `${label(s)} bezel inside ${hit?.mat} at ${JSON.stringify(hit?.min)}`);
      }
    });

    it(`${map.id}: nothing stands in front of a screen: no shelf, counter, hood, sign or staff`, () => {
      for (const s of screens) {
        const zone = viewBox(s);
        const hit = map.boxes.find((b) => b.visible && b.mat !== 'clip' && b.tint !== SCREEN_BEZEL_TINT && overlaps(zone, b));
        assert.equal(hit, undefined, `${label(s)} viewed past ${hit?.mat} at ${JSON.stringify(hit?.min)}`);
        const staff = map.props.find((p) => p.kind === 'staff' && p.x > zone.min.x && p.x < zone.max.x && p.z > zone.min.z && p.z < zone.max.z && p.y < zone.max.y && p.y + 90 > zone.min.y);
        assert.equal(staff, undefined, `${label(s)} viewed past a staff member`);
      }
    });
  }
});

/**
 * Distances (units) from a menu's picture out to a standing customer's eye. The nearest is the counter front, about 128
 * units beyond the picture, plus the player's radius: the first place a customer can stand. The rest reach down the food court.
 */
const WINDOW_DISTANCES_UNITS = [144.2, 170, 200];
/** Eyes every 4 units across the window, from the middle of the kitchen (units along its wall). The counter spans 150 units each way. */
const WINDOW_SPAN_UNITS = Array.from({ length: 61 }, (_, i) => -120 + i * 4);
/** The menu is sampled on a grid of this many points each way, corners and title row included. */
const PICTURE_GRID = 9;
/** Materials a sightline passes through: glass and water. Everything else visible hides what is behind it. */
const SEE_THROUGH: readonly Box['mat'][] = ['glass', 'water'];
/** Boxes are shrunk by this much, so a sightline that only grazes a face is not a hit. */
const SIGHT_EPSILON_UNITS = 0.01;
/** A shop figure as a box for sightlines: a mannequin's torso and legs, 24 by 14 units, up to its head at 76 units (prop-models.ts). */
const FIGURE_HALF_UNITS = { x: 12, z: 7 };
const FIGURE_HEIGHT_UNITS = 76;

type Point = { readonly x: number; readonly y: number; readonly z: number };

function sightHits(from: Point, to: Point, b: Box): boolean {
  let enter = 0;
  let exit = 1;
  for (const axis of ['x', 'y', 'z'] as const) {
    const lo = b.min[axis] + SIGHT_EPSILON_UNITS;
    const hi = b.max[axis] - SIGHT_EPSILON_UNITS;
    const d = to[axis] - from[axis];
    if (Math.abs(d) < 1e-9) {
      if (from[axis] < lo || from[axis] > hi) return false;
      continue;
    }
    const t1 = (lo - from[axis]) / d;
    const t2 = (hi - from[axis]) / d;
    enter = Math.max(enter, Math.min(t1, t2));
    exit = Math.min(exit, Math.max(t1, t2));
    if (enter > exit) return false;
  }
  return true;
}

/** Boxes farther than this from a menu (units, each way) are too far off to cut a sightline from the window. */
const SIGHT_REACH_UNITS = 400;
/** Sightlines from the window stay below this height above the deck (units): above it no customer looks. */
const SIGHT_HEIGHT_UNITS = 200;

/** Whether a box lies within the sightline reach of a point on the floor plan. */
function reaches(b: Box, x: number, z: number): boolean {
  return b.max.x > x - SIGHT_REACH_UNITS && b.min.x < x + SIGHT_REACH_UNITS && b.max.z > z - SIGHT_REACH_UNITS && b.min.z < z + SIGHT_REACH_UNITS;
}

/** A standing customer's body is clear of every solid box (counter, wall, shelf) with the player's radius around it. */
function canStandAt(eye: Point, solids: readonly Box[]): boolean {
  const feet = eye.y - STANCES[STANCE.STAND].eye;
  const head = feet + STANCES[STANCE.STAND].height;
  return !solids.some((b) =>
    eye.x > b.min.x - PLAYER_RADIUS && eye.x < b.max.x + PLAYER_RADIUS &&
    eye.z > b.min.z - PLAYER_RADIUS && eye.z < b.max.z + PLAYER_RADIUS &&
    b.min.y < head && b.max.y > feet);
}

describe('food menus from the serving window', () => {
  for (const map of shoppingMaps) {
    const menus = map.props.filter((p): p is Screen => p.kind === 'storeScreen' && STORE_SCREEN_CONTENT[p.brand as StoreScreenBrand].kind === 'menu');
    const solids = map.boxes.filter((b) => b.solid);
    const nearSolids = (x: number, z: number) => solids.filter((b) => reaches(b, x, z));
    const hiders: Box[] = map.boxes.filter((b) => b.visible && b.mat !== 'clip' && !SEE_THROUGH.includes(b.mat));
    for (const p of map.props) {
      if (p.kind !== 'staff') continue;
      // Turned by the prop's yaw, the footprint's extent along each world axis.
      const c = Math.abs(Math.cos(p.yaw));
      const sn = Math.abs(Math.sin(p.yaw));
      const hx = FIGURE_HALF_UNITS.x * c + FIGURE_HALF_UNITS.z * sn;
      const hz = FIGURE_HALF_UNITS.x * sn + FIGURE_HALF_UNITS.z * c;
      hiders.push({ min: { x: p.x - hx, y: p.y, z: p.z - hz }, max: { x: p.x + hx, y: p.y + FIGURE_HEIGHT_UNITS, z: p.z + hz }, mat: 'white', solid: false, shootThrough: false, visible: true });
    }

    it(`${map.id}: every menu is fully visible from a standing customer at the window, title included`, () => {
      const failures: string[] = [];
      for (const s of menus) {
        const spot = STORE_SCREEN_SPOTS[s.brand as StoreScreenBrand];
        const v = facing(s);
        const u = { x: v.z, z: -v.x };
        // The point on the picture's plane that is room x = 0, the kitchen's middle along its wall.
        const origin = { x: s.x - spot.x * u.x, z: s.z - spot.x * u.z };
        // A room point (across the wall, height above the kitchen floor line) at distance `dist` out from the picture's plane.
        const roomPoint = (across: number, y: number, dist: number, eyeHeight: number | null): Point => ({
          x: origin.x + across * u.x + dist * v.x,
          y: eyeHeight ?? s.y + y,
          z: origin.z + across * u.z + dist * v.z,
        });
        const picture: Point[] = [];
        for (let i = 0; i < PICTURE_GRID; i++) {
          for (let j = 0; j < PICTURE_GRID; j++) {
            picture.push(roomPoint(spot.x + (i / (PICTURE_GRID - 1) - 0.5) * spot.width, (j / (PICTURE_GRID - 1) - 0.5) * spot.height, 0, null));
          }
        }
        // Only what stands between the window and this kitchen can be in a sightline: a box within reach of the menu, at standing height.
        const near = hiders.filter((b) => reaches(b, s.x, s.z) && b.max.y > DECK && b.min.y < DECK + SIGHT_HEIGHT_UNITS);
        for (const dist of WINDOW_DISTANCES_UNITS) {
          const standing = nearSolids(s.x, s.z);
          const eyes = WINDOW_SPAN_UNITS.map((x) => roomPoint(x, 0, dist, DECK + STANCES[STANCE.STAND].eye)).filter((e) => canStandAt(e, standing));
          assert.ok(eyes.length > 0, `${label(s)}: no standing place ${dist} units out`);
          for (const eye of eyes) {
            const hidden = picture.filter((p) => near.some((b) => sightHits(eye, p, b)));
            const across = Math.round((eye.x - origin.x) * u.x + (eye.z - origin.z) * u.z);
            if (hidden.length > 0) failures.push(`${label(s)} hidden from the eye at ${across} across (${dist} out) at ${hidden.length} of ${picture.length} points`);
          }
        }
      }
      assert.deepEqual(failures, []);
    });
  }
});
