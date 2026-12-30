import { SPEAKER_SPOTS } from './speaker-spots-table.ts';
import type { Box, MapDef, MapProp } from './types.ts';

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

/** Props drawn flat on a wall: screens, sale ribbons, plaques and grilles. A speaker never hangs over one. */
const FLAT_WALL_PROPS: ReadonlySet<MapProp['kind']> = new Set(['adScreen', 'storeScreen', 'saleRibbon', 'plaque', 'vent']);
/** Half the depth given to a flat prop's stand-in box, around its plane (units). */
const FLAT_PROP_HALF_DEPTH_UNITS = 1;

/** A warning sign's height over its width. */
const SIGN_HEIGHT_SHARE = 0.75;

/**
 * The flat wall props and the warning signs of a map as thin look-only boxes over their faces, so the speaker generator and its test can treat a
 * screen, ribbon, plaque or grille like a sign laid on the wall. A prop faces local -z turned by its yaw, so one with a yaw
 * near 0 or 180 degrees lies along x.
 */
export function flatWallPropBoxes(map: MapDef): Box[] {
  const boxes: Box[] = [];
  for (const p of map.props) {
    if (!FLAT_WALL_PROPS.has(p.kind) || !('width' in p) || !('height' in p) || !('yaw' in p) || !('y' in p)) continue;
    const alongX = Math.abs(Math.cos(p.yaw)) > Math.SQRT1_2;
    const halfX = alongX ? p.width / 2 : FLAT_PROP_HALF_DEPTH_UNITS;
    const halfZ = alongX ? FLAT_PROP_HALF_DEPTH_UNITS : p.width / 2;
    boxes.push({
      min: { x: p.x - halfX, y: p.y - p.height / 2, z: p.z - halfZ },
      max: { x: p.x + halfX, y: p.y + p.height / 2, z: p.z + halfZ },
      mat: 'screen', solid: false, shootThrough: true, visible: true,
    });
  }
  for (const { x, y, z, yaw, width, onStakes } of map.scenery?.signs ?? []) {
    if (onStakes) continue;
    const alongX = Math.abs(Math.cos(yaw)) > Math.SQRT1_2;
    const halfX = alongX ? width / 2 : FLAT_PROP_HALF_DEPTH_UNITS;
    const halfZ = alongX ? FLAT_PROP_HALF_DEPTH_UNITS : width / 2;
    const halfY = width * SIGN_HEIGHT_SHARE / 2;
    boxes.push({ min: { x: x - halfX, y: y - halfY, z: z - halfZ }, max: { x: x + halfX, y: y + halfY, z: z + halfZ }, mat: 'screen', solid: false, shootThrough: true, visible: true });
  }
  return boxes;
}
