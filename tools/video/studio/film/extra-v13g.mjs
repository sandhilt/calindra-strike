import base from './extra-v13c.mjs';
import { H } from './shots.mjs';
// v13 retakes after the review pass of the assembled film: players in frame for the realms and the random outfits, the radio
// with the eyes off the floor, and a second warning shot for the eruption.
export default {
  v13realmB: { ...base.v13realmB, from: 63.5, cam: [[0, 120, 420, -420, -200, 20, -940, 58], [6, -40, 380, -470, -200, 20, -920, 56]], stills: [0.5, 2, 3.5, 5] },
  v13bots: { ...base.v13bots, from: 13, cam: [[0, -1180, 150, 130, -1350, 40, 380, 56], [4, -1000, 150, 300, -1190, 40, 450, 56]], stills: [0.3, 1.3, 2.3, 3.5] },
  v13rad: { ...base.v13rad, acts: [[0.1, H.turn(0, 16)], ...base.v13rad.acts], stills: [0.5, 6.5, 13.2, 24] },
  v13e2: { d: 7, skip: 4, show: ['.event-banner'], url: '?viewer&map=forja-vulcao&eruption=cycle', cam: [[0, 430, 250, 430, 150, 60, 150, 50], [7, 340, 200, 340, 160, 70, 160, 46]], stills: [0.3, 2, 4, 5.5] },
};
