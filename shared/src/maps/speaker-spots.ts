import { SPEAKER_SPOTS } from './speaker-spots-table.ts';
import type { MapDef } from './types.ts';

export type SpeakerFacing = '+z' | '-z' | '+x' | '-x';
/** Centre x, y, z (units) and the way the cabinet faces. */
export type SpeakerSpot = readonly [x: number, y: number, z: number, facing: SpeakerFacing];

/** Three's rotation about y turns +z to (sin yaw, cos yaw). */
const FACING_YAW: Readonly<Record<SpeakerFacing, number>> = { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 };

/**
 * The map with its tabled speakers added to the ones it authors, each with the map's own station. The table is
 * `SPEAKER_SPOTS` (`speaker-spots-table.ts`, written by `tools/speaker-spots.ts`). A map with no table, or no speaker
 * to take a station from, is returned as it is.
 */
export function withSpeakerSpots(map: MapDef): MapDef {
  const spots = SPEAKER_SPOTS[map.id];
  const station = map.props.find((p) => p.kind === 'speaker')?.station;
  if (!spots?.length || !station) return map;
  return {
    ...map,
    props: [...map.props, ...spots.map(([x, y, z, facing]) => ({ kind: 'speaker' as const, x, y, z, yaw: FACING_YAW[facing], station }))],
  };
}
