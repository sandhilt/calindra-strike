import { soundPost } from './sound-post.ts';
import { mirroredBombSites } from '../defuse.ts';
import { MapBuilder } from './builder.ts';
import type { MapDef } from './types.ts';

const OFFICE_SITE_RADIUS_UNITS = 136;
/** Where a speaker's centre stands off the wall it hangs on (units): half the cabinet's depth, since this station draws no back plate. */
const SPEAKER_STANDOFF_UNITS = 6;
/** Wall speakers hang this high on the 224 unit perimeter (units), over the lockers and desks. */
const WALL_SPEAKER_Y_UNITS = 170;
/** Along the north wall (x) and the west wall (z), clear of the Eitri banner at z 170 to 330; the mirror repeats both on the opposite walls. */
const NORTH_WALL_SPEAKER_XS = [-400, 300, 1000] as const;
const WEST_WALL_SPEAKER_ZS = [-300, -40] as const;

/**
 * ESCRITÓRIO: the Calindra office, "open space" taken literally: no roof.
 * North half authored once and mirrored 180 degrees for fairness.
 */
export function buildEscritorio(): MapDef {
  const b = new MapBuilder();
  const X = 1280;
  const Z = 1024;
  const WALL = 224;
  const PARTITION_HEIGHT_UNITS = 208;

  b.add(-X - 64, -32, -Z - 64, X + 64, 0, Z + 64, 'carpet');

  // perimeter
  b.add(-X - 32, 0, -Z - 32, X, WALL, -Z, 'white');
  b.add(X, 0, -Z - 32, X + 32, WALL, Z, 'white');
  b.add(-X, 0, Z, X + 32, WALL, Z + 32, 'white');
  b.add(-X - 32, 0, -Z, -X, WALL, Z + 32, 'white');
  b.add(-X - 32, WALL, -Z - 32, X + 32, 3200, -Z, 'clip', { visible: false, shoot: true });
  b.add(-X - 32, WALL, Z, X + 32, 3200, Z + 32, 'clip', { visible: false, shoot: true });
  b.add(X, WALL, -Z, X + 32, 3200, Z, 'clip', { visible: false, shoot: true });
  b.add(-X - 32, WALL, -Z, -X, 3200, Z, 'clip', { visible: false, shoot: true });
  b.sealOutside(X, Z);
  // Lime baseboards; their light spills up the wall and over the floor as a wash (look only), not as round halos.
  const neonTint = 0xa5fa00;
  const baseboardHeight = 6;
  const baseboardDepth = 3;
  b.mirrored(() => {
    b.deco(-X, 0, -Z, X, baseboardHeight, -Z + baseboardDepth, 'glow', neonTint);
    b.deco(-X, 0, -Z, -X + baseboardDepth, baseboardHeight, Z, 'glow', neonTint);
    b.prop({ kind: 'neonWash', x: 0, y: 0, z: -Z, yaw: Math.PI, width: 2 * X, color: neonTint });
    b.prop({ kind: 'neonWash', x: -X, y: 0, z: 0, yaw: -Math.PI / 2, width: 2 * Z, color: neonTint });
  });

  // center: kitchen island ("copa") + coffee machine
  b.add(-192, 0, -56, 192, 40, 56, 'tile');
  b.add(-24, 40, -20, 24, 100, 20, 'charcoal');
  b.deco(-26, 70, -22, 26, 76, 22);
  b.point(0, -300);
  b.point(0, 300);

  b.landmark('Copa', 0, 0);
  // speakers on the perimeter walls of every side, between the desks' screens and doors
  b.mirrored(() => {
    soundPost(b, -672, 224, 'escritorio', SPEAKER_STANDOFF_UNITS);
    for (const x of NORTH_WALL_SPEAKER_XS) b.prop({ kind: 'speaker', x, y: WALL_SPEAKER_Y_UNITS, z: -Z + SPEAKER_STANDOFF_UNITS, yaw: 0, station: 'escritorio' });
    for (const z of WEST_WALL_SPEAKER_ZS) b.prop({ kind: 'speaker', x: -X + SPEAKER_STANDOFF_UNITS, y: WALL_SPEAKER_Y_UNITS, z, yaw: Math.PI / 2, station: 'escritorio' });
  });
  b.mirrored(() => {
    b.landmark('Mezanino', -900, -940, 128);
    b.landmark('Sala Mjölnir', 480, -860);
    b.landmark('Sala de servidores', 1090, -850);
    b.landmark('Lounge', 720, -420);
    b.landmark('Ping-pong', 400, -245);
    b.landmark('Armários', -1256, -580);
    b.landmark('Mesas A', -830, -576);
    b.landmark('Mesas B', -168, -576);

    // Mezzanine (NW) with stairs + glass railing
    b.add(-X, 0, -Z, -560, 128, -864, 'concrete');
    b.stairs(-560, -368, -Z, -944, '-x', 128, 'concrete');
    b.add(-X, 128, -868, -560, 168, -864, 'glass', { shoot: true });
    b.add(-564, 128, -944, -560, 168, -868, 'glass', { shoot: true });
    b.deco(-X, 122, -864, -560, 128, -861);
    b.add(-1100, 128, -1000, -988, 158, -936, 'desk');
    b.add(-1080, 158, -980, -1040, 184, -976, 'screen', { solid: false });
    b.deco(-1000, 150, -Z, -700, 214, -Z + 4, 'screen');
    b.point(-900, -940);

    b.add(-1000, 0, -350, 100, PARTITION_HEIGHT_UNITS, -326, 'white');
    // Desk cluster A (two facing rows) + monitors
    b.add(-1000, 0, -640, -664, 30, -512, 'desk');
    b.prop({ kind: 'speaker', x: -884, y: 38, z: -534, yaw: 0, station: 'escritorio' });
    b.deco(-1000, 30, -578, -664, 52, -574, 'glass');
    for (const cx of [-944, -832, -720]) {
      b.add(cx - 20, 30, -604, cx + 20, 56, -600, 'screen', { solid: false });
      b.add(cx - 20, 30, -552, cx + 20, 56, -548, 'screen', { solid: false });
    }
    // Desk cluster B
    b.add(-336, 0, -640, 0, 30, -512, 'desk');
    b.deco(-336, 30, -578, 0, 52, -574, 'glass');
    for (const cx of [-280, -168, -56]) {
      b.add(cx - 20, 30, -604, cx + 20, 56, -600, 'screen', { solid: false });
      b.add(cx - 20, 30, -552, cx + 20, 56, -548, 'screen', { solid: false });
    }

    // Meeting room "Sala Mjölnir": glass walls, table, screen
    b.add(240, 0, -712, 440, 160, -704, 'glass', { shoot: true });
    b.add(536, 0, -712, 720, 160, -704, 'glass', { shoot: true });
    b.add(240, 0, -Z, 248, 160, -712, 'glass', { shoot: true });
    b.add(712, 0, -Z, 720, 160, -712, 'glass', { shoot: true });
    b.add(440, 128, -712, 536, 160, -704, 'glass', { shoot: true });
    // Inset from the glass ends at x 240 and 720: the strip's ends would share the glass walls' end planes.
    b.deco(240.05, 156, -716, 719.95, 162, -700);
    b.add(360, 0, -920, 600, 30, -824, 'desk');
    b.deco(380, 60, -Z, 580, 150, -Z + 4, 'screen');

    // Server room (NE corner)
    b.wallX(900, X, -648, 16, WALL, 'charcoal', [{ from: 1000, to: 1096, bottom: 0, top: 128 }]);
    b.wallZ(-Z, -656, 908, 16, WALL, 'charcoal');
    b.add(980, 0, -940, 1200, 176, -900, 'metal');
    b.add(980, 0, -800, 1200, 176, -760, 'metal');
    b.deco(980, 20, -900, 1200, 24, -897);
    b.deco(980, 60, -900, 1200, 64, -897);
    b.deco(980, 100, -760, 1200, 104, -757);
    b.deco(980, 140, -760, 1200, 144, -757);
    b.light(1090, 200, -850);

    // Pillars
    for (const [px, pz] of [
      [-560, -300],
      [560, -300],
      [0, -760],
    ] as const) {
      b.block(px, pz, 48, 48, WALL, 'white');
      b.deco(px - 26, 96, pz - 26, px + 26, 104, pz + 26);
    }

    // Lounge: sofa + coffee table
    b.add(600, 0, -480, 840, 34, -432, 'sofa');
    b.add(600, 34, -480, 840, 62, -464, 'sofa');
    b.add(660, 0, -400, 780, 18, -352, 'wood');
    b.point(800, -250);

    // Ping-pong table
    b.add(300, 0, -300, 500, 30, -190, 'lime');
    b.add(398, 30, -300, 402, 38, -190, 'white', { solid: false, shoot: true });

    // Lockers against the west wall
    b.add(-X, 0, -700, -1232, 96, -460, 'metal');

    // Plants
    for (const [px, pz] of [
      [-1200, -320],
      [180, -420],
      [1200, -560],
    ] as const) {
      b.block(px, pz, 32, 32, 36, 'charcoal');
      b.block(px, pz, 60, 60, 64, 'plant', 36, { solid: false, shoot: true });
    }

    b.point(-800, -300);

    // brand walls
    b.deco(X - 2, 50, -330, X, 210, -170, 'eitri');
    b.deco(-200, 40, -Z, -40, 200, -Z + 2, 'logo');
  });

  // Extra cover for close-range fights.
  b.add(680, 0, 160, 800, 30, 200, 'desk');
  b.add(960, 0, 180, 1100, 56, 212, 'metal');
  b.crate(1020, 390, 56);
  b.crate(-1040, 200, 48);
  b.add(-1110, 0, 300, -990, 56, 332, 'metal');

  for (const [sign, side] of [[1, 'Norte'], [-1, 'Sul']] as const) {
    b.delivery(0, 0, -132 * sign, `Copa ${side}`);
    b.delivery(-820 * sign, 0, -750 * sign, `Mesas ${side}`);
    b.delivery(488 * sign, 0, -770 * sign, `Sala Mjölnir ${side}`);
    b.delivery(856 * sign, 0, -424 * sign, `Lounge ${side}`);
  }

  return {
    id: 'escritorio',
    name: 'Escritório',
    subtitle: 'open space, literalmente',
    bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
    dropArea: { minX: -1200, maxX: 1200, minZ: -950, maxZ: 950 },
    // West and east flanks: the widest open floor, instead of the cramped strip behind the pillar.
    flagBases: [{ x: -920, z: -240 }, { x: 920, z: 240 }],
    defuseSites: mirroredBombSites([
      { x: -380, y: 0, z: -120, radius: OFFICE_SITE_RADIUS_UNITS, label: 'A' },
      { x: -440, y: 0, z: 480, radius: OFFICE_SITE_RADIUS_UNITS, label: 'B' },
    ]),
    dropHeight: 1000,
    airdropPoints: b.points,
    restaurants: [],
    seats: [],
    deliveries: b.deliveries,
    floors: [],
    lifts: [],
    // The open space is open to the sky: the same clock as the Forja, but an office's pool of climates (no forge embers).
    weather: 'office',
    supplies: b.supplies,
    interiors: [],
    boxes: b.boxes,
    features: b.features,
    lights: b.lights,
    props: b.props,
    theme: {
      skyTop: '#3d7fd6',
      skyHorizon: '#cfe5ff',
      skyBottom: '#eef5ff',
      fog: '#dcebff',
      fogNear: 1800,
      fogFar: 6500,
      sun: '#fff1dc',
      sunIntensity: 2.8,
      sunDir: { x: 0.45, y: 0.8, z: 0.3 },
      hemiSky: '#eaf3ff',
      hemiGround: '#7d766a',
      hemiIntensity: 1.4,
    },
  };
}
