// v13 retakes of the clips that still named the sides Bulldogs and Martelos (old recordings, see realms13.mjs), plus the
// pause menu and two breath shots that replace clips of the earlier cuts.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { media } from '../paths.ts';
import base from './extra-v13c.mjs';
import { H, SHOTS } from './shots.mjs';
// the older shot tables stay in the media archive, two folders above the v13 media root
const table = async name => (await import(pathToFileURL(join(media, '..', '..', name)).href)).default;
const [ars, snipe, end] = await Promise.all(['extra-v7c.mjs', 'extra-v10gs.mjs', 'extra-end8.mjs'].map(table));
const gx = await table('extra-v10gx.mjs');
const realm = shot => ({ ...shot, match: 'v13h-' + shot.match });
const pause = base.v13y22;
export default {
  // shots filmed before the fries sign became a heart, taken again with the same cameras
  v13sh1: SHOTS.s01, v13sh2: SHOTS.s02, v13sh3: SHOTS.e02,
  v13gx1: realm(gx.v10gx1), v13gx2: realm(gx.v10gx2), v13c4: realm(ars.v7c4),
  v13bgin: { d: 4.2, url: '?viewer&map=shopping&mode=ffa', cam: [[0, 384, 300, 700, 384, 230, 1374, 56], [4.2, -200, 260, 700, -200, 230, 1374, 56]] },
  v13ars: realm(ars.v7ars),
  v13c3: realm(ars.v7c3),
  v13gs1: realm(snipe.v10gs1),
  v13gs2: realm(snipe.v10gs2),
  v13g83: realm(end.v8g3),
  v13y07p: { ...pause, d: 2.6, acts: [pause.acts[0], [0.6, pause.acts[1][1]]], stills: [1.0, 2.4] },
  v13bctf: { d: 4.2, match: 'v13X1', from: 20, css: '.markers{display:none!important}', js: H.over, flow: true, cam: [[0, 1016, 105, -60, 872, 100, -533, 50], [4.2, 900, 110, -150, 850, 95, -515, 48]] },
  v13bzpc: { d: 4.2, match: 'v13B', from: 44, js: H.over, flow: true, cam: [[0, 1500, 130, -300, 1180, 40, -440, 56], [4.2, 1450, 120, -250, 1170, 40, -440, 54]] },
};
