import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getMaps } from '../src/index.ts';
import type { MapProp } from '../src/maps/types.ts';

type Speaker = Extract<MapProp, { kind: 'speaker' }>;

/** The cabinet's size as `buildSpeakers` draws it: width, height and depth (units). */
const WIDTH_UNITS = 22;
const HEIGHT_UNITS = 16;
const DEPTH_UNITS = 12;
/** How far behind its centre a speaker's mount face stands, and how far past it the mount must reach (units). */
const MOUNT_DISTANCE_UNITS = 8;
const MOUNT_PROBE_UNITS = 1;
/** A speaker that rests on a surface may float this far over it (units, tuning value). */
const REST_SLACK_UNITS = 2;
/** The least speakers each map must have, so music is never far from a player (tuning value, one per map family). */
const MIN_SPEAKERS: Readonly<Record<string, number>> = { forja: 28, 'forja-vulcao': 28, escritorio: 12, shopping: 26, 'shopping-natal': 26 };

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
        const bx = s.x - f.x * (MOUNT_DISTANCE_UNITS + MOUNT_PROBE_UNITS);
        const bz = s.z - f.z * (MOUNT_DISTANCE_UNITS + MOUNT_PROBE_UNITS);
        const hung = solids.some((b) => bx >= b.min.x && bx <= b.max.x && bz >= b.min.z && bz <= b.max.z && s.y >= b.min.y && s.y <= b.max.y);
        const floor = s.y - HEIGHT_UNITS / 2;
        const rests = solids.some((b) => s.x >= b.min.x && s.x <= b.max.x && s.z >= b.min.z && s.z <= b.max.z && Math.abs(b.max.y - floor) <= REST_SLACK_UNITS);
        assert.ok(hung || rests, `speaker (${s.x}, ${s.y}, ${s.z}) hangs on nothing`);
      }
    });
  });
}
