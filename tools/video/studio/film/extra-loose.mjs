import { H } from './shots.mjs';
const C = (x, z, dx, dz, h, fov = 62) => [[0, x + dx, h, z + dz, x, 30, z, fov], [9, x + dx * .9, h * .95, z + dz * .9, x, 30, z, fov]];
const S = (from, d, cam, stills) => ({ match: 'h12-forja', from, d, js: H.over, cam, stills });
export default {
  y26a: S(67.4, 4.5, C(424, 304, 290, 260, 300), [1, 2, 3.5]),
  y26b: S(55.5, 6, C(-178, 365, 330, 300, 330), [.6, 3, 5]),
  y26c: S(59.6, 4.5, C(-178, 365, 230, 220, 230), [1, 2.2, 3.5]),
};
