import { SHOTS, H } from './shots.mjs';
// v10m: Eu Entrego (ctf) and Debug defusion (defuse) on the other maps, not only the mall. Moments come from the
// bot matches xmap1 to xmap4 (act-maps.mjs), picked by pick8.mjs and shot by shot with a clear camera. from = the event
// minus the 1.3 s peak, as in extra-end8.mjs. The Eu Entrego shots film the delivery at the stand's drop point.
export default {
  // Eu Entrego on Forja: a bot delivers the rival backpack at the Contêineres Norte drop point
  v10m1: { d: 3, match: 'xmap1', from: 29.7, js: H.over, flow: true, cam: [[0,1016,105,-60,872,100,-533,46],[3,940,105,-120,862,98,-515,46]] },
  // Debug defusion on Forja: Vulcão, a bot plants the laptop bomb at the table
  v10m2: { d: 3, match: 'xmap2', from: 16.7, js: H.over, flow: true, cam: [[0,416,105,183,464,45,537,51],[1.5,266,105,380,502,45,566,51],[3,485,105,269,480,45,524,51]] },
  // Eu Entrego on the office map: a bot delivers the rival backpack at the Lounge Norte drop point
  v10m3: { d: 3, match: 'xmap3', from: 16.9, js: H.over, flow: true, cam: [[0,1010,100,-250,806,82,-395,54],[3,985,92,-275,812,80,-400,52]] },
  // Debug defusion on the office map: a bot at the planted laptop
  v10m4: { d: 3, match: 'xmap4', from: 70.6, js: H.over, flow: true, cam: [[0,-120,96,-20,-262,38,-135,44],[3,-150,88,10,-262,38,-135,42]] },
};
