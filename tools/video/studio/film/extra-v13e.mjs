// v13 unit E: the four clips left by unit C (v13y29 golden buy, v13loot lms bag), plus the Vulcao shots (v13e5, v13e6a, v13e6b).
import { H } from './shots.mjs';
const press = (code, at) => [[at, H.key(code, true)], [at + 0.1, H.key(code, false)]];
// the golden buy: match Y (record13e.mjs Y) has the player buy the golden Forja R7 at 13.4 s, the film's Enter at 3.4 s from 10 s
// the loot bag of match L: bag 4 (730.6, 0, -387.4) first seen at 6.364 s and gone at 21.364 s (15 s lifetime), so the camera starts 2 s before it goes
const BAG = { x: 730.6, y: 0, z: -387.4 };
// the first flood on match E (91.7 to 107.4 s): bots 5 and 7 stand on two crates at 40 units, the lava at 20 under them (bots 5 at 594,-191; 7 at 637,-206)
const CR = { x: 615, y: 38, z: -198 };
export default {
  v13y29: { d: 7.3, match: 'v13Y', player: true, from: 10, js: '', acts: [...press('KeyB', 0.3), ...press('Digit4', 1.0), ...press('KeyG', 2.2), ...press('Enter', 3.4)], stills: [0.6, 1.6, 2.6, 3.8, 6.5] },
  v13loot: { d: 4.5, match: 'v13L', from: 19.364, js: H.over, flow: true, acts: [], cam: [[0, BAG.x + 55, 75, BAG.z + 60, BAG.x, 6, BAG.z, 56], [4.5, BAG.x + 42, 62, BAG.z + 46, BAG.x, 5, BAG.z, 54]], stills: [0.3, 1.2, 1.8, 2.2, 3.4] },
  v13e5: { d: 5, match: 'v13E', from: 96, js: H.over, flow: true, acts: [], cam: [[0, CR.x + 150, 135, CR.z - 140, CR.x, CR.y, CR.z, 56], [5, CR.x + 128, 124, CR.z - 160, CR.x, CR.y, CR.z, 54]], stills: [0.3, 2.0, 4.5] },
  v13e6a: { d: 3, url: '?viewer&map=forja-vulcao&eruption=flood&floodAt=6', js: H.walk('Forja R7') + H.turn(0, -10), acts: [[0.4, H.mouse(true)], [2.7, H.mouse(false)]], stills: [0.6, 1.4, 2.4] },
  v13e6b: { d: 3.5, url: '?viewer&map=forja-vulcao&eruption=flood&floodAt=6&burn=run', acts: [], stills: [0.4, 1.6, 3.2] },
};
