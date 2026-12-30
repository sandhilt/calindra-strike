import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayerState, getMaps, type BaseHazards, type BaseSnapshot, type HazardRows, type MapDef, type Vec3 } from '../../shared/src/index.ts';
import { describeBaseState } from '../mcp/base.ts';

/**
 * What an agent reads about the base's hazards (get_state base.hazards and base.use): what runs, the room the viewer is sealed
 * in, and the USE order of the three systems (the base's place is the bar, the escape's must be nearer, a hazard's nearer still).
 */

function baseMap(): MapDef & { hazards: BaseHazards } {
  const map = getMaps().find((m) => m.id === 'base');
  if (!map?.hazards) throw new Error('the base map has its hazard places');
  return { ...map, hazards: map.hazards };
}

const describeRelative = (p: { x: number; z: number }) => ({ distance: Math.round(Math.hypot(p.x, p.z)), bearingDeg: 0 });
const BASE_AT_REST: BaseSnapshot = { b: [], l: [], c: [], p: 100 };

/** The base as the viewer at `at` reads it, with the hazard rows of the snapshot. */
function baseSeenFrom(map: MapDef, hazardRows: HazardRows, at: Vec3) {
  const self = Object.assign(createPlayerState(), at);
  const base = describeBaseState(map, BASE_AT_REST, [], self, 0, describeRelative, undefined, hazardRows, 1);
  assert.ok(base && typeof base === 'object', 'the base map describes itself');
  return base as {
    hazards: { running: { hazard: string; where: string | null; secondsLeft: number | null }[]; sealedRoom: unknown; meters: { dose: number | null; airSeconds: number | null } | null; use: { system: string } | null };
    use: { system: string } | null;
  };
}

describe('get_state base.hazards', () => {
  it('lists a short circuit in its warning, with its room and the seconds it has left', () => {
    const map = baseMap();
    const room = map.hazards.rooms.findIndex((r) => r.name === 'reator');
    const base = baseSeenFrom(map, { s: [room, 1, 0] }, { x: 1000, y: 0, z: 0 });
    assert.equal(base.hazards.running.length, 1);
    assert.equal(base.hazards.running[0]?.hazard, 'fire');
    assert.equal(base.hazards.running[0]?.where, 'reator');
    assert.equal(base.hazards.running[0]?.secondsLeft, 6);
    assert.equal(base.hazards.sealedRoom, null, 'a warning does not seal the viewer in yet');
  });

  it('nothing runs on a quiet base, and the viewer meters are empty at rest', () => {
    const base = baseSeenFrom(baseMap(), {}, { x: 1000, y: 0, z: 0 });
    assert.deepEqual(base.hazards.running, []);
    assert.equal(base.hazards.meters?.dose, null);
    assert.equal(base.hazards.meters?.airSeconds, null);
  });
});
