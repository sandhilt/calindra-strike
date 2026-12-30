import type { MapBuilder } from '../builder.ts';
import { scale } from './geometry.ts';
import { FLOOR_Y } from './mine.ts';
import { MINE_DRESSING } from './mine-dressing.ts';

/*
 * The scenery pieces a player can reach and that are big enough to stop them: the client draws the models
 * (`base-desert.ts`, `base-yard.ts`, `base-mine-dressing.ts`) and these invisible boxes make them solid, so nobody walks
 * through a guard post or hides inside it. Sizes in game units, for one half of the map; the other half is mirrored.
 */

/** The guard post outside each vehicle gate, against the wall. */
export const GUARD_POST = { minX: 2466, maxX: 2586, minZ: 1340, maxZ: 1460, wallHeight: 130, height: 140 } as const;
/** The foot of the boom barrier beside the gate road. */
export const BOOM_PEDESTAL = { minX: 2504, maxX: 2528, minZ: 1308, maxZ: 1330, height: 50 } as const;
/** The floodlight poles on each side of a gate: a thin square column. */
export const FLOODLIGHT_POLES = { x: 2472, zs: [870, 1495], width: 9, height: 248 } as const;
/** The light pole of the yard. */
export const YARD_POLE = { x: scale(-30), z: scale(-660), width: 14, height: 210 } as const;
/** The posts that carry the long pipes along the yard. */
export const PIPE_POSTS = { x: 1767, zs: [-840, -420, 0, 420, 840], width: 8.4, height: 160 } as const;
/** The four posts of the canopy on the stair block, round their middle. */
export const CANOPY_POSTS = { x: scale(1104), y: 96, z: scale(-816), offset: scale(88), width: 9.8, height: 110 } as const;

/** An ore cart's body, across and along its tunnel, and its height with the rim. */
const CART_SOLID = { across: 48, along: 70, height: 56 } as const;
/** A rock this big stops a player; the rubble and the trench rocks are smaller and stay walkable (radius, a tuning value). */
const SOLID_ROCK_MIN_RADIUS = 21;
/** A boulder's box as a share of its radius: inside the round shape, so no corner of the box sticks out in the air. */
const ROCK_BOX_SHARE = 1.4;
const ROCK_TOP_SHARE = 0.75;

const HIDDEN = { visible: false } as const;

export function addPieceSolids(b: MapBuilder): void {
  b.mirrored(() => {
    for (const box of [GUARD_POST, BOOM_PEDESTAL]) {
      b.add(box.minX, 0, box.minZ, box.maxX, box.height, box.maxZ, 'metal', HIDDEN);
    }
    const posts = [FLOODLIGHT_POLES, PIPE_POSTS].flatMap(({ x, zs, width, height }) => zs.map((z) => ({ x, z, width, height })));
    for (const { x, z, width, height } of [YARD_POLE, ...posts]) b.block(x, z, width, width, height, 'metal', 0, HIDDEN);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
      const { x, y, z, offset, width, height } = CANOPY_POSTS;
      b.block(x + dx * offset, z + dz * offset, width, width, height, 'metal', y, HIDDEN);
    }
  });
  for (const { x, z, alongX } of MINE_DRESSING.carts) {
    const { across, along, height } = CART_SOLID;
    b.block(x, z, alongX ? along : across, alongX ? across : along, height, 'metal', FLOOR_Y, HIDDEN);
  }
  for (const { x, y, z, radius } of MINE_DRESSING.rocks) {
    if (radius < SOLID_ROCK_MIN_RADIUS) continue;
    const width = radius * ROCK_BOX_SHARE;
    b.block(x, z, width, width, y + radius * ROCK_TOP_SHARE - FLOOR_Y, 'concrete', FLOOR_Y, HIDDEN);
  }
}
