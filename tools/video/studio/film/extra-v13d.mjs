import { H } from './shots.mjs';
// v13 retakes. The vest: an orbit round the explorer's stand-in (160 units ahead of Forja's first tour point), without and
// with the vest. Ice and snow: the walker runs on the frozen fountain and on lying snow, lets go and keeps sliding.
const orbit = (d, from, to, r = 105, h = 66) => Array.from({ length: 13 }, (_, i) => {
  const a = (from + (to - from) * i / 12) * Math.PI / 180;
  return [d * i / 12, r * Math.sin(a), h, -625 + r * Math.cos(a), 0, 40, -625, 50];
});
const run = [[0.2, H.key('KeyW', true)], [0.2, H.key('ShiftLeft', false)], [1.4, H.key('KeyW', false)]];
// Timed with the shared sim: round the corner, hop the basin wall, let go on the ice and slide about 100 units.
const ice = [[0.3, H.key('KeyW', true)], [0.65, H.turn(-90)], [0.85, H.key('Space', true)], [0.95, H.key('Space', false)], [1.55, H.key('KeyW', false)]];
export default {
  v13vest: { d: 7.2, url: '?viewer&map=forja&vest=1', cam: orbit(7.2, 0, 105) },
  v13ice: { d: 5, url: '?viewer&map=shopping-natal&mode=ffa', js: H.walk('Forja R7') + H.turn(90, -8), acts: [...ice, ...Array.from({ length: 16 }, (_, i) => [3 + i * 0.12, H.turn(3)])], stills: [0.1, 0.9, 1.5, 2, 3.5] },
  v13slip: { d: 4, url: '?viewer&map=forja&mode=ffa&weather=snow', js: H.walk('Forja R7'), skip: 60, acts: run, stills: [0.1, 0.9, 1.6, 2.4, 3.6] },
  v13y16: { d: 4.2, url: '?viewer&map=forja-vulcao&mode=ffa', cam: [[0, 230, 96, -330, 150, 52, -234, 50], [4.2, 185, 80, -300, 150, 54, -234, 46]] },
};
