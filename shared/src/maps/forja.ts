import { soundPost } from './sound-post.ts';
import { mirroredBombSites } from '../defuse.ts';
import { BOMB_SITE_RADIUS_UNITS } from '../constants.ts';
import { MapBuilder } from './builder.ts';
import { forgeYard } from './forja-forge.ts';
import type { MapDef } from './types.ts';

/** Height of the Bigorna platform top, where the volcano's cone starts (units). */
const ANVIL_TOP = 96;
/** Four tiers of rock, each this tall: a jump climbs one (units). */
const CONE_TIERS = 4;
const CONE_TIER_UNITS = 24;
/** The bottom tier is 176 wide and every tier steps in by 16 on each side. */
/** Where a speaker's centre stands off the wall it hangs on (units): half the cabinet's depth plus its back plate. */
const SPEAKER_STANDOFF_UNITS = 8;
/** Perimeter speakers hang between the brand banners (x) and above the baseboard wash (y), in units. */
const PERIMETER_SPEAKER_XS = [-1000, -300, 300, 1000] as const;
const PERIMETER_SPEAKER_Y_UNITS = 180;
/** The anvil base's speakers stand either side of the stairs, low on its concrete side (units). */
const ANVIL_SPEAKER_X_UNITS = 152;
const ANVIL_SPEAKER_Y_UNITS = 56;
const CONE_BASE_HALF_UNITS = 88;
const CONE_STEP_IN_UNITS = 16;
/** Lava boxes are this thick, lying on the surface under them (units). */
const LAVA_THICKNESS_UNITS = 4;
const CRATER_HALF_UNITS = 24;
/** Lava pools sit at the four diagonal corners of the platform, 56 units wide, clear of the crates and the stairs. */
const POOL_CENTRE_UNITS = 190;
const POOL_HALF_UNITS = 28;
/** The two lava grates lie flat on the yard in front of the stairs, and one long gutter by the perimeter wall (units). */
const DRAIN_YARD = { x: 0, z: -620, width: 160, depth: 56 } as const;
const DRAIN_GUTTER = { x: 700, z: -1490, width: 200, depth: 40 } as const;

/**
 * The volcano of the Vulcão variant: a stepped cone of dark rock on the anvil, a crater lake on its top tier with a smoke
 * vent above it, and four lava pools on the platform corners. The stairs stay open: the cone sits in the middle of the
 * platform and the pools are in its corners, well away from every stair.
 */
function volcano(b: MapBuilder): void {
  for (let tier = 0; tier < CONE_TIERS; tier++) {
    const half = CONE_BASE_HALF_UNITS - tier * CONE_STEP_IN_UNITS;
    const y = ANVIL_TOP + tier * CONE_TIER_UNITS;
    // Dark rock all the way up: the lighter 'brick' texture read as cream next to the glowing lava.
    b.add(-half, y, -half, half, y + CONE_TIER_UNITS, half, 'basalt', { tint: tier % 2 ? 0xb07a5c : 0xffffff });
  }
  const crater = ANVIL_TOP + CONE_TIERS * CONE_TIER_UNITS;
  b.deco(-CRATER_HALF_UNITS, crater, -CRATER_HALF_UNITS, CRATER_HALF_UNITS, crater + LAVA_THICKNESS_UNITS, CRATER_HALF_UNITS, 'lava');
  b.prop({ kind: 'volcanoSmoke', x: 0, y: crater + LAVA_THICKNESS_UNITS, z: 0, radius: CRATER_HALF_UNITS });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * POOL_CENTRE_UNITS;
      const cz = sz * POOL_CENTRE_UNITS;
      b.deco(cx - POOL_HALF_UNITS, ANVIL_TOP, cz - POOL_HALF_UNITS, cx + POOL_HALF_UNITS, ANVIL_TOP + LAVA_THICKNESS_UNITS, cz + POOL_HALF_UNITS, 'lava');
    }
  }
  // Four quarter-turned copies, so every side of the yard drains the same way.
  b.rotated(() => {
    for (const drain of [DRAIN_YARD, DRAIN_GUTTER]) b.prop({ kind: 'lavaDrain', x: drain.x, y: 0, z: drain.z, width: drain.width, depth: drain.depth });
  });
}

/**
 * FORJA: an open-air forge yard. Square, 4-way rotationally symmetric so every
 * landing spot is equally fair in free-for-all.
 *
 *   - Center "Bigorna" (anvil) platform with stairs on all sides and a glowing core.
 *   - One warehouse per quadrant with doors + windows (roofs are skydive-only perches).
 *   - Shipping container you reach with a crate jump chain.
 *   - Tall sniper perches only reachable by landing on them from the sky.
 */
export const FORJA_NEON_LIME = 0xa5fa00;

/** `neon` colours the perimeter baseboards and their wash; the base map is lime. */
export function buildForja({ volcano: withVolcano = false, neon: neonTint = FORJA_NEON_LIME }: { volcano?: boolean; neon?: number } = {}): MapDef {
  const b = new MapBuilder();
  const H = 1536;

  // ground
  b.add(-H - 64, -32, -H - 64, H + 64, 0, H + 64, 'ground');
  b.sealOutside(H, H);

  const baseboardHeight = 6;
  const baseboardDepth = 3;

  // perimeter, tiled so the four copies never overlap
  b.rotated(() => {
    b.add(-H - 32, 0, -H - 32, H, 288, -H, 'concrete');
    b.add(-H - 32, 288, -H - 32, H, 3200, -H, 'clip', { visible: false, shoot: true });
    b.deco(-H, 268, -H, H, 276, -H + 3);
    // Leave the last corner to the next wall's baseboard.
    b.deco(-H, 0, -H, H - baseboardDepth, baseboardHeight, -H + baseboardDepth, 'glow', neonTint);
    b.prop({ kind: 'neonWash', x: 0, y: 0, z: -H, yaw: Math.PI, width: 2 * H - baseboardDepth, color: neonTint });
    // big brand banners on every perimeter wall: Eitri mark flanked by the game logo
    b.deco(-90, 60, -H, 90, 240, -H + 2, 'eitri');
    b.deco(-620, 70, -H, -460, 230, -H + 2, 'logo');
    b.deco(460, 70, -H, 620, 230, -H + 2, 'logo');
    soundPost(b, -96, -816, 'forja', SPEAKER_STANDOFF_UNITS);
    // speakers on every perimeter wall, between the banners
    for (const x of PERIMETER_SPEAKER_XS) b.prop({ kind: 'speaker', x, y: PERIMETER_SPEAKER_Y_UNITS, z: -H + SPEAKER_STANDOFF_UNITS, yaw: 0, station: 'forja' });
  });

  // The core stands on the centre: the floor beside it is the anvil's platform step.
  b.landmark('Bigorna', 0, 0, 96);
  // the anvil's base carries a speaker either side of each stair
  b.rotated(() => {
    for (const x of [-ANVIL_SPEAKER_X_UNITS, ANVIL_SPEAKER_X_UNITS]) b.prop({ kind: 'speaker', x, y: ANVIL_SPEAKER_Y_UNITS, z: -224 - SPEAKER_STANDOFF_UNITS, yaw: Math.PI, station: 'forja' });
  });

  // --- center: the anvil ---
  b.add(-224, 0, -224, 224, 96, 224, 'charcoal');
  // The base has a glowing core; the Vulcão variant puts its volcano in the same place.
  if (withVolcano) volcano(b);
  else b.block(0, 0, 48, 48, 112, 'lime', 96);
  b.light(0, 240, 0);
  b.point(0, -160);

  b.rotated(() => {
    b.stairs(-80, 80, -416, -224, '+z', 96, 'concrete');
    b.deco(-224, 90, -227, -80, 96, -224);
    b.deco(80, 90, -227, 224, 96, -224);
    b.block(128, -128, 56, 56, 40, 'crate', 96);
    b.crate(352, -352, 64);
    b.crate(408, -312, 40);
  });

  // --- one quadrant, replayed 4x ---
  b.rotated(() => {
    b.landmark('Armazém', 960, -992);
    b.landmark('Contêiner', 1040, -512);
    b.landmark('Poleiro', 288, -1312, 232);
    // Warehouse
    const x1 = 704;
    const x2 = 1216;
    const z1 = -1216;
    const z2 = -768;
    const h = 200;
    const t = 16;
    b.wallX(x1, x2, z1 + t / 2, t, h, 'charcoal');
    b.prop({ kind: 'speaker', x: 960, y: 96, z: z1 + t + 8, yaw: 0, station: 'forja' });
    b.wallX(x1, x2, z2 - t / 2, t, h, 'charcoal', [
      { from: 880, to: 976, bottom: 0, top: 128 },
      { from: 1056, to: 1152, bottom: 64, top: 112 },
    ]);
    b.wallZ(z1 + t, z2 - t, x1 + t / 2, t, h, 'charcoal', [
      { from: -1072, to: -976, bottom: 0, top: 128 },
      { from: -912, to: -848, bottom: 64, top: 112 },
    ]);
    b.wallZ(z1 + t, z2 - t, x2 - t / 2, t, h, 'charcoal', [{ from: -1040, to: -944, bottom: 64, top: 112 }]);
    b.add(x1, h, z1, x2, h + 16, z2, 'metal');
    b.deco(x1, h + 6, z2, x2, h + 14, z2 + 3);
    b.deco(x1 - 3, h + 6, z1, x1, h + 14, z2);
    // door frames glow so they read from far away
    b.deco(880, 128, z2, 976, 134, z2 + 3);
    b.deco(x1 - 3, 128, -1072, x1, 134, -976);
    // warehouse branding facing the yard
    b.deco(722, 36, z2, 862, 176, z2 + 2, 'eitri');
    // interior cover
    b.crate(800, -1120, 56);
    b.crate(1120, -880, 64);
    b.crate(1120, -880, 32, 64);
    b.block(960, -1000, 160, 24, 44, 'metal');

    // Container + crate jump chain (40 -> 72 -> 104)
    b.add(880, 0, -560, 1200, 104, -464, 'container');
    b.block(820, -532, 40, 40, 40, 'crate');
    b.block(860, -528, 40, 48, 72, 'crate');

    // the forge's furniture: furnace, anvil, coal, ingots, smokestack and workbench
    forgeYard(b);

    // yard crates by the center lane
    b.crate(540, -260, 64);
    b.crate(604, -212, 40);

    // outer corridor cover
    b.add(1290, 0, -568, H, 40, -552, 'concrete');
    b.crate(1460, -1460, 64);
    b.crate(1400, -1470, 40);
    b.crate(1300, -300, 56);
    b.crate(900, -1400, 56);

    // Sniper perch: only reachable by skydiving onto it
    b.add(224, 0, -1376, 352, 232, -1248, 'charcoal');
    b.add(224, 232, -1376, 352, 256, -1368, 'metal');
    b.add(224, 232, -1256, 352, 256, -1248, 'metal');
    b.add(224, 232, -1368, 232, 256, -1256, 'metal');
    b.add(344, 232, -1368, 352, 256, -1256, 'metal');
    b.deco(221, 200, -1379, 355, 208, -1245);
    b.light(288, 290, -1312);

    // lane cover
    b.add(160, 0, -728, 400, 48, -712, 'concrete');
    b.crate(560, -1000, 64);
    b.crate(560, -1060, 40);
    b.crate(120, -1000, 48);

    b.point(960, -320);
    b.point(1376, -1000);
    b.point(400, -960);
  });

  // Extra cover for close-range fights.
  b.crate(880, 240, 56);
  b.crate(1140, 220, 48);
  b.add(1060, 0, 440, 1180, 40, 456, 'concrete');
  b.crate(-860, 220, 56);
  b.crate(-1120, 380, 48);
  b.add(-1180, 0, 180, -1060, 40, 196, 'concrete');

  for (const [sign, side] of [[1, 'Norte'], [-1, 'Sul']] as const) {
    b.delivery(920 * sign, 0, -1100 * sign, `Galpão ${side}`);
    b.delivery(960 * sign, 0, -320 * sign, `Contêineres ${side}`);
    b.delivery(1376 * sign, 0, -1000 * sign, `Corredor externo ${side}`);
    b.delivery(400 * sign, 0, -960 * sign, `Pátio da forja ${side}`);
  }

  return {
    id: 'forja',
    name: 'Forja',
    subtitle: 'pátio da forja do Eitri',
    bounds: { minX: -H, maxX: H, minZ: -H, maxZ: H },
    dropArea: { minX: -1450, maxX: 1450, minZ: -1450, maxZ: 1450 },
    flagBases: [{ x: 0, z: -1400 }, { x: 0, z: 1400 }],
    defuseSites: mirroredBombSites([
      { x: -480, y: 0, z: -540, radius: BOMB_SITE_RADIUS_UNITS, label: 'A' },
      { x: 480, y: 0, z: -540, radius: BOMB_SITE_RADIUS_UNITS, label: 'B' },
    ]),
    dropHeight: 1150,
    airdropPoints: b.points,
    restaurants: [],
    seats: [],
    deliveries: b.deliveries,
    floors: [],
    lifts: [],
    weather: 'forge',
    supplies: b.supplies,
    interiors: [],
    boxes: b.boxes,
    features: b.features,
    lights: b.lights,
    props: b.props,
    theme: {
      skyTop: '#1f2b47',
      skyHorizon: '#f2b27a',
      skyBottom: '#c98a5a',
      fog: '#e2b48a',
      fogNear: 1800,
      fogFar: 7800,
      sun: '#ffd6a0',
      sunIntensity: 3.2,
      sunDir: { x: -0.55, y: 0.55, z: -0.35 },
      hemiSky: '#c4d2ff',
      hemiGround: '#6a5643',
      hemiIntensity: 1.35,
    },
  };
}
