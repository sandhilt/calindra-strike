import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getMaps } from '../src/index.ts';
import type { MapProp } from '../src/maps/types.ts';
import { flatWallPropBoxes } from '../src/maps/speaker-spots.ts';
import { SPEAKER_SPOTS } from '../src/maps/speaker-spots-table.ts';

type Speaker = Extract<MapProp, { kind: 'speaker' }>;

/** The cabinet's size as `buildSpeakers` draws it: width, height and depth (units). */
const WIDTH_UNITS = 22;
const HEIGHT_UNITS = 16;
const DEPTH_UNITS = 12;
/**
 * How far behind its centre the cabinet's rearmost drawn piece reaches (units): the back plate of every station but the Escritório's,
 * which draws the bare cabinet. A wall must stand within that reach, or a gap shows between the two.
 */
const BACK_PLATE_REACH_UNITS = 10;
const BARE_BACK_REACH_UNITS = DEPTH_UNITS / 2;
const MOUNT_PROBE_UNITS = 0.5;
/** Two speakers closer than this are one placed twice (units, tuning value). */
const MIN_SPACING_UNITS = 24;
/** The least gap between two tabled cabinets, and between a tabled one and any other (units, tuning value, `tools/speaker-spots.ts`'s `MIN_GAP_UNITS`). */
const MIN_GAP_UNITS = 160;
/** Materials of pieces laid flat on a wall besides the brand signs: a cabinet over one hides it. */
const FLUSH_MATS: ReadonlySet<string> = new Set(['mirror', 'screen', 'logo', 'eitri']);
/** A speaker that rests on a surface may float this far over it (units, tuning value). */
const REST_SLACK_UNITS = 2;
/**
 * The least speakers each map must have (tuning value, one per map family): the authored ones plus the table of
 * `speaker-spots-table.ts`. How well they cover the floor is `tools/test/speaker-coverage.test.ts`.
 */
const MIN_SPEAKERS: Readonly<Record<string, number>> = { base: 130, servidores: 18, forja: 82, 'forja-vulcao': 82, escritorio: 46, shopping: 108, 'shopping-natal': 102 };

/** Which way the cabinet faces: three's rotation about y turns +z to (sin yaw, cos yaw). */
const facing = (yaw: number) => ({ x: Math.round(Math.sin(yaw)), z: Math.round(Math.cos(yaw)) });

for (const map of getMaps()) {
  describe(`${map.id} speakers`, () => {
    const speakers = map.props.filter((p): p is Speaker => p.kind === 'speaker');
    const solids = map.boxes.filter((box) => box.solid);
    // Painted decoration counts too: a speaker over a banner or a screen hides it.
    const drawn = map.boxes.filter((box) => box.visible);

    it('has enough of them', () => {
      assert.ok(speakers.length >= MIN_SPEAKERS[map.id], `${speakers.length} speakers`);
    });

    it('faces along an axis, so the cabinet stays square to its wall', () => {
      for (const s of speakers) assert.ok(Math.abs(Math.sin(2 * s.yaw)) < 1e-6, `(${s.x}, ${s.z}) yaw ${s.yaw}`);
    });

    it('keeps every tabled cabinet a gap from all the others', () => {
      // getMaps appends the table after the authored speakers, so the tabled ones are the last rows
      const firstTabled = speakers.length - (SPEAKER_SPOTS[map.id]?.length ?? 0);
      speakers.forEach((t, i) => {
        if (i < firstTabled) return;
        speakers.forEach((s, j) => {
          if (j === i) return;
          const apart = Math.hypot(s.x - t.x, s.y - t.y, s.z - t.z);
          assert.ok(apart >= MIN_GAP_UNITS, `(${t.x}, ${t.y}, ${t.z}) is ${apart.toFixed(1)} from (${s.x}, ${s.y}, ${s.z})`);
        });
      });
    });

    it('never places one twice', () => {
      speakers.forEach((a, i) => speakers.slice(i + 1).forEach((b) => {
        const apart = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        assert.ok(apart >= MIN_SPACING_UNITS, `speakers (${a.x}, ${a.y}, ${a.z}) and (${b.x}, ${b.y}, ${b.z}) are ${apart} apart`);
      }));
    });

    it('never hangs over a sign, mirror, screen, ad, ribbon, plaque, grille or banner laid on the wall', () => {
      const flush = [...drawn.filter((b) => !b.solid && (b.mat.startsWith('brand:') || FLUSH_MATS.has(b.mat))), ...flatWallPropBoxes(map)];
      for (const s of speakers) {
        const f = facing(s.yaw);
        for (const b of flush) {
          // the piece lies on the speaker's wall: it stands out of the wall plane the cabinet hangs on, within a few units of it
          const front = f.x > 0 ? b.max.x - s.x : f.x < 0 ? s.x - b.min.x : f.z > 0 ? b.max.z - s.z : s.z - b.min.z;
          const rear = f.x > 0 ? b.min.x - s.x : f.x < 0 ? s.x - b.max.x : f.z > 0 ? b.min.z - s.z : s.z - b.max.z;
          if (front < -DEPTH_UNITS || rear > 0) continue;
          const along = f.x !== 0 ? [b.min.z, b.max.z, s.z] : [b.min.x, b.max.x, s.x];
          const covers = along[1] > along[2] - WIDTH_UNITS / 2 && along[0] < along[2] + WIDTH_UNITS / 2
            && b.max.y > s.y - HEIGHT_UNITS / 2 && b.min.y < s.y + HEIGHT_UNITS / 2;
          assert.equal(covers, false, `speaker (${s.x}, ${s.y}, ${s.z}) hangs over a ${b.mat} panel`);
        }
      }
    });

    it('hangs on a wall or rests on something, and never sits inside a drawn box', () => {
      for (const s of speakers) {
        const f = facing(s.yaw);
        const halfX = f.x !== 0 ? DEPTH_UNITS / 2 : WIDTH_UNITS / 2;
        const halfZ = f.z !== 0 ? DEPTH_UNITS / 2 : WIDTH_UNITS / 2;
        const inside = drawn.find((b) =>
          s.x + halfX > b.min.x + 0.5 && s.x - halfX < b.max.x - 0.5 &&
          s.y + HEIGHT_UNITS / 2 > b.min.y + 0.5 && s.y - HEIGHT_UNITS / 2 < b.max.y - 0.5 &&
          s.z + halfZ > b.min.z + 0.5 && s.z - halfZ < b.max.z - 0.5);
        assert.equal(inside, undefined, `speaker (${s.x}, ${s.y}, ${s.z}) is inside a drawn ${inside?.mat} box`);
        const reach = s.station === 'escritorio' ? BARE_BACK_REACH_UNITS : BACK_PLATE_REACH_UNITS;
        const bx = s.x - f.x * (reach + MOUNT_PROBE_UNITS);
        const bz = s.z - f.z * (reach + MOUNT_PROBE_UNITS);
        const hung = solids.some((b) => bx >= b.min.x && bx <= b.max.x && bz >= b.min.z && bz <= b.max.z && s.y >= b.min.y && s.y <= b.max.y);
        const floor = s.y - HEIGHT_UNITS / 2;
        const rests = solids.some((b) => s.x >= b.min.x && s.x <= b.max.x && s.z >= b.min.z && s.z <= b.max.z && Math.abs(b.max.y - floor) <= REST_SLACK_UNITS);
        assert.ok(hung || rests, `speaker (${s.x}, ${s.y}, ${s.z}) hangs on nothing`);
      }
    });
  });
}

describe('shopping pillar speakers', () => {
  const PILLAR_XS = [-760, -200, 200, 760];
  /** Ground floor, food court deck and Mirante heights, as authored in `shopping.ts` and `shopping-top.ts`. */
  const HEIGHTS = [72, 192 + 96, 384 + 72];
  for (const id of ['shopping', 'shopping-natal']) {
    it(`${id} has exactly one on each pillar's atrium side, per floor and per half`, () => {
      const map = getMaps().find((m) => m.id === id);
      assert.ok(map);
      const speakers = map.props.filter((p): p is Speaker => p.kind === 'speaker');
      for (const x of PILLAR_XS) for (const y of HEIGHTS) for (const half of [1, -1]) {
        const here = speakers.filter((s) => s.x === half * x && s.y === y && s.z === half * -668);
        assert.equal(here.length, 1, `pillar x ${half * x}, height ${y}`);
      }
    });
  }
});

for (const map of getMaps().filter((m) => ['forja', 'forja-vulcao', 'escritorio'].includes(m.id))) {
  it(`${map.id} mounts two opposing cabinets on every solid yard post`, () => {
    const posts = map.boxes.filter((b) => b.solid && b.min.y === 0 && b.max.y === 130
      && b.max.x - b.min.x === 20 && b.max.z - b.min.z === 20);
    assert.equal(posts.length, map.id === 'escritorio' ? 2 : 4);
    for (const post of posts) {
      const x = post.min.x + 10;
      const z = post.min.z + 10;
      const pair = map.props.filter((p): p is Speaker => p.kind === 'speaker' && Math.hypot(p.x - x, p.z - z) <= 20);
      assert.equal(pair.length, 2);
      assert.ok(Math.cos(pair[0].yaw - pair[1].yaw) < -0.999);
      assert.equal(pair[0].x + pair[1].x, 2 * x);
      assert.equal(pair[0].z + pair[1].z, 2 * z);
    }
  });
}
