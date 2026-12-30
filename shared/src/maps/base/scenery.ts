import { scale } from './geometry.ts';

/** Vehicle archetype placed on the Base Militar yard. */
export type BaseVehicleKind = 'tank' | 'jeep' | 'truck';

/** Body configuration for the 6x6 army trucks (matches the approved preview's vehicles). */
export type BaseTruckVariant = 'canvas' | 'tank' | 'cargo' | 'radar';

/** Camouflage palette names matching the owner's v19/v21 preview palettes. */
export type BaseVehicleCamo = 'verde' | 'floresta' | 'deserto' | 'branco' | 'azul';

/** World-space vehicle placement over one of the solid cover boxes in `shell.ts`. */
export interface BaseVehicleDef {
  readonly id: string;
  readonly kind: BaseVehicleKind;
  readonly variant?: BaseTruckVariant;
  readonly camo: BaseVehicleCamo;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Heading around Y in radians (tank & jeep face +x at yaw=0; trucks face -z at yaw=0). */
  readonly yaw: number;
  /** Solid cover box dimensions (world units) this vehicle replaces visually. */
  readonly footprint: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
  };
}

/** Warning sign emblem categories across the base. */
export type BaseSignKind = 'radiation' | 'biohazard' | 'shock' | 'restricted' | 'minefield' | 'dog';

/** Warning sign in world units, on a wall unless `onStakes` (`PlaneGeometry` facing +z before `yaw`). */
export interface BaseSignDef {
  readonly id: string;
  readonly kind: BaseSignKind;
  readonly title: string;
  readonly subtitle: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Facing angle around Y in radians; normal is `(sin(yaw), 0, cos(yaw))`. */
  readonly yaw: number;
  /** Sign width in world units; height is `width * 0.75` (4:3). */
  readonly width: number;
  /** Stands outside the walls on two stakes, which the client's base dressing draws. */
  readonly onStakes?: true;
}

/** Structural zone where a ceiling lamp hangs. */
export type BaseLampArea = 'corridor' | 'vent' | 'room' | 'underground' | 'mine';

/** Physical housing shape of a ceiling lamp. */
export type BaseLampFixture = 'tube' | 'bulkhead' | 'lantern';

/**
 * Powered illumination pattern:
 * - `steady`: solid glow with subtle mains hum
 * - `flicker`: intermittent rapid drop-outs
 * - `stutter`: periodic sputtering bursts
 * - `failing`: old mine wiring that stutters, drops out briefly and sparks back on
 */
export type BaseLampFlicker = 'steady' | 'flicker' | 'stutter' | 'failing';

/** Behavior during a base blackout (`powered === false`). */
export type BaseLampEmergency = 'red' | 'amber' | 'off';

/** Ceiling lamp placement in world units. */
export interface BaseLampDef {
  readonly id: string;
  readonly area: BaseLampArea;
  readonly fixture: BaseLampFixture;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  /** Powered hex tint of the glow mesh and halo. */
  readonly color: number;
  readonly flicker: BaseLampFlicker;
  readonly emergency: BaseLampEmergency;
  /** Deterministic phase offset (radians) so neighbouring lamps do not flicker in unison. */
  readonly phase: number;
}

/** The broken containment cage of the branch-eating dog at the centre of S4. */
export interface BaseCageDef {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  /** Half-extent of the square cage in X and Z (world units). */
  readonly halfExtent: number;
  /** Cage height above floor `y` (world units). */
  readonly height: number;
}

/** Complete static scenery layout of Base Militar in world units. */
export interface BaseScenery {
  readonly vehicles: readonly BaseVehicleDef[];
  readonly signs: readonly BaseSignDef[];
  readonly lamps: readonly BaseLampDef[];
  readonly cage: BaseCageDef;
}

const PI = Math.PI;
const TAU = PI * 2;
/** Stand-off distance from a solid wall face so sign planes and backing frames never z-fight with the wall. */
const WALL_OFFSET = 2;

const normalizeYaw = (yaw: number): number => ((yaw % TAU) + TAU) % TAU;

interface AuthoredVehicle {
  readonly id: string;
  readonly kind: BaseVehicleKind;
  readonly variant?: BaseTruckVariant;
  readonly camo: readonly [BaseVehicleCamo, BaseVehicleCamo];
  /** Unscaled preview centre (`shell.ts` ghost box centre before `scale()`). */
  readonly px: number;
  readonly pz: number;
  readonly yaw: number;
  readonly footprint: { readonly width: number; readonly height: number; readonly depth: number };
}

/**
 * The seven yard vehicles of one half of the base, matching the exact ghost cover boxes in `shell.ts`:
 * tank `[-565..-295, -458..-322]`, canvas truck `[-1247..-1133, -616..-344]`,
 * tanker/cargo/radar trucks `[1570,-500]`, `[-1080,-1180]`, `[-1330,-1180]`,
 * and jeeps `[796..944, -640..-560]`, `[1210..1290, -1264..-1116]`.
 */
const AUTHORED_VEHICLES: readonly AuthoredVehicle[] = [
  {
    id: 'tank',
    kind: 'tank',
    camo: ['floresta', 'verde'],
    px: -430,
    pz: -390,
    yaw: 0,
    footprint: { width: 270, height: 74, depth: 136 },
  },
  {
    id: 'truck-canvas',
    kind: 'truck',
    variant: 'canvas',
    camo: ['verde', 'deserto'],
    px: -1190,
    pz: -480,
    yaw: PI,
    footprint: { width: 114, height: 132, depth: 272 },
  },
  {
    id: 'truck-tank',
    kind: 'truck',
    variant: 'tank',
    camo: ['deserto', 'azul'],
    px: 1570,
    pz: -500,
    yaw: PI / 2,
    footprint: { width: 272, height: 132, depth: 114 },
  },
  {
    id: 'truck-cargo',
    kind: 'truck',
    variant: 'cargo',
    camo: ['floresta', 'branco'],
    px: -1080,
    pz: -1180,
    yaw: PI / 2,
    footprint: { width: 272, height: 132, depth: 114 },
  },
  {
    id: 'truck-radar',
    kind: 'truck',
    variant: 'radar',
    camo: ['azul', 'floresta'],
    px: -1330,
    pz: -1180,
    yaw: PI / 2,
    footprint: { width: 272, height: 132, depth: 114 },
  },
  {
    id: 'jeep-yard',
    kind: 'jeep',
    camo: ['deserto', 'verde'],
    px: 870,
    pz: -600,
    yaw: PI,
    footprint: { width: 148, height: 64, depth: 80 },
  },
  {
    id: 'jeep-corner',
    kind: 'jeep',
    camo: ['branco', 'deserto'],
    px: 1250,
    pz: -1190,
    yaw: PI / 2,
    footprint: { width: 80, height: 64, depth: 148 },
  },
];

interface AuthoredSign {
  readonly id: string;
  readonly kind: BaseSignKind;
  readonly mirroredKind?: BaseSignKind;
  readonly title: string;
  readonly mirroredTitle?: string;
  readonly subtitle: string;
  readonly mirroredSubtitle?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly width: number;
  readonly onStakes?: true;
}

/**
 * Wall-mounted warning signs for one half of the base (in world units, 2 units proud of each solid wall face).
 * The other half mirrors every sign through the origin with `yaw + PI`, swapping east/west room labels as in `doors.ts`.
 */
const AUTHORED_SIGNS: readonly AuthoredSign[] = [
  // Bunker exterior walls
  { id: 'bunker-rad', kind: 'radiation', title: 'PERIGO', subtitle: 'Radiação', x: scale(-24), y: 100, z: scale(-264) - WALL_OFFSET, yaw: PI, width: 72 },
  { id: 'bunker-dog', kind: 'dog', title: 'CÃO SOLTO', subtitle: 'Ele come branch', x: scale(-228), y: 96, z: scale(-264) - WALL_OFFSET, yaw: PI, width: 72 },
  { id: 'bunker-badge', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Entrada só com crachá', x: scale(312) + WALL_OFFSET, y: 118, z: scale(229), yaw: PI / 2, width: 84 },

  // Machine house: Reactor (half 0) / Laboratory (half 1)
  {
    id: 'machine-main',
    kind: 'radiation',
    mirroredKind: 'biohazard',
    title: 'REATOR 1',
    mirroredTitle: 'LABORATÓRIO',
    subtitle: 'Não desligar da tomada',
    mirroredSubtitle: 'Risco biológico',
    x: scale(888),
    y: 110,
    z: scale(-336) - WALL_OFFSET,
    yaw: PI,
    width: 104,
  },
  { id: 'machine-volt', kind: 'shock', title: 'ALTA TENSÃO', subtitle: 'Risco de reiniciar', x: scale(1110), y: 110, z: scale(-336) - WALL_OFFSET, yaw: PI, width: 84 },
  { id: 'machine-south', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Somente cientistas', x: scale(888), y: 112, z: scale(336) + WALL_OFFSET, yaw: 0, width: 96 },
  {
    id: 'machine-core',
    kind: 'radiation',
    mirroredKind: 'biohazard',
    title: 'NÚCLEO',
    mirroredTitle: 'AMOSTRA 404',
    subtitle: 'Mantenha distância',
    mirroredSubtitle: 'Não encontrada',
    x: scale(832) + WALL_OFFSET,
    y: 112,
    z: scale(-190),
    yaw: PI / 2,
    width: 84,
  },
  { id: 'machine-turrets', kind: 'shock', title: 'PAINEL', subtitle: 'OOM Killer deste lado', x: scale(1184) - WALL_OFFSET, y: 146, z: scale(237), yaw: -PI / 2, width: 72 },
  { id: 'machine-vent', kind: 'shock', title: 'VENTILAÇÃO', subtitle: 'Zumbi rastejando', x: scale(816) - WALL_OFFSET, y: 68, z: scale(240), yaw: -PI / 2, width: 56 },

  // Warehouse (half 0) / Armoury (half 1)
  { id: 'stores-auth', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Somente pessoal autorizado', x: scale(1467), y: 112, z: scale(-360) - WALL_OFFSET, yaw: PI, width: 84 },
  {
    id: 'stores-main',
    kind: 'radiation',
    title: 'ARMAZÉM',
    mirroredTitle: 'ARSENAL',
    subtitle: 'Estoque de branch',
    mirroredSubtitle: 'Só com aprovação',
    x: scale(1424) - WALL_OFFSET,
    y: 122,
    z: scale(-150),
    yaw: -PI / 2,
    width: 80,
  },

  // Barracks
  { id: 'barracks-east', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Alojamento da tropa', x: scale(-816) + WALL_OFFSET, y: 104, z: scale(-704), yaw: PI / 2, width: 72 },
  { id: 'barracks-south', kind: 'radiation', title: 'PERIGO', subtitle: 'Área controlada', x: scale(-912), y: 92, z: scale(-624) + WALL_OFFSET, yaw: 0, width: 84 },

  // Infirmary (half 0) / Morgue (half 1)
  { id: 'ward-infect', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Risco de infecção', x: scale(-190), y: 106, z: scale(-1104) + WALL_OFFSET, yaw: 0, width: 76 },
  {
    id: 'ward-main',
    kind: 'biohazard',
    title: 'ENFERMARIA',
    mirroredTitle: 'NECROTÉRIO',
    subtitle: 'Volte ontem',
    mirroredSubtitle: 'Favor não levantar',
    x: scale(90),
    y: 112,
    z: scale(-1104) + WALL_OFFSET,
    yaw: 0,
    width: 60,
  },

  // Corridors, yard cover and underground descent
  { id: 'gallery-duct', kind: 'biohazard', title: 'DUTO', subtitle: 'Só pessoal vacinado', x: scale(210), y: 68, z: scale(-952) + WALL_OFFSET, yaw: 0, width: 56 },
  { id: 'yard-dog', kind: 'dog', title: 'CUIDADO', subtitle: 'Cão que come branch', x: scale(48), y: 52, z: scale(-696) + WALL_OFFSET, yaw: 0, width: 84 },
  { id: 'yard-subsolo', kind: 'shock', title: 'SUBSOLO', subtitle: 'Descida pelo duto', x: scale(480) + WALL_OFFSET, y: 58, z: scale(576), yaw: PI / 2, width: 64 },

  // Perimeter walls (inside face: restricted area, dog loose, and minefield warnings beside gates)
  { id: 'wall-north-1', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Não ultrapasse', x: scale(420), y: 140, z: scale(-1344) + WALL_OFFSET, yaw: 0, width: 130 },
  { id: 'wall-north-2', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Uso de força autorizado', x: scale(-560), y: 140, z: scale(-1344) + WALL_OFFSET, yaw: 0, width: 130 },
  { id: 'wall-north-mines', kind: 'minefield', title: 'CAMPO MINADO', subtitle: 'Um passo e reinicia você', x: scale(-1260), y: 132, z: scale(-1344) + WALL_OFFSET, yaw: 0, width: 110 },
  { id: 'wall-east-1', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Não ultrapasse', x: scale(1728) - WALL_OFFSET, y: 140, z: scale(-880), yaw: -PI / 2, width: 130 },
  { id: 'wall-east-mines-1', kind: 'minefield', title: 'CAMPO MINADO', subtitle: 'Um passo e reinicia você', x: scale(1728) - WALL_OFFSET, y: 132, z: scale(460), yaw: -PI / 2, width: 110 },
  { id: 'wall-east-dog', kind: 'dog', title: 'CUIDADO', subtitle: 'Cão que come branch solto', x: scale(1728) - WALL_OFFSET, y: 140, z: scale(580), yaw: -PI / 2, width: 120 },
  { id: 'wall-east-mines-2', kind: 'minefield', title: 'CAMPO MINADO', subtitle: 'Um passo e reinicia você', x: scale(1728) - WALL_OFFSET, y: 132, z: scale(1140), yaw: -PI / 2, width: 110 },

  // Outside the walls, facing whoever comes from the desert: beside each road and along the open sides.
  ...[-400, -1000, 200, 430, 1170].map((z, i): AuthoredSign => (
    { id: `outer-mines-east-${i + 1}`, kind: 'minefield', title: 'CAMPO MINADO', subtitle: 'Um passo e reinicia você', x: scale(1824) + 4, y: 60, z: scale(z), yaw: PI / 2, width: 92, onStakes: true })),
  ...[-1300, 0, 1300].map((x, i): AuthoredSign => (
    { id: `outer-mines-south-${i + 1}`, kind: 'minefield', title: 'CAMPO MINADO', subtitle: 'Um passo e reinicia você', x: scale(x), y: 60, z: scale(1376) + 68, yaw: 0, width: 92, onStakes: true })),

  // S1 underground (y = -200..-40)
  { id: 's1-pumps', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Casa de bombas', x: scale(60), y: -112, z: scale(-346) + WALL_OFFSET, yaw: 0, width: 96 },
  { id: 's1-lava', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Risco de lava e radiação', x: scale(520), y: -118, z: scale(234) + WALL_OFFSET, yaw: 0, width: 84 },
  { id: 's1-quake', kind: 'restricted', title: 'ÁREA RESTRITA', subtitle: 'Solo instável', x: scale(-420), y: -118, z: scale(-346) + WALL_OFFSET, yaw: 0, width: 84 },

  // S2 underground: liquid nitrogen (y = -420..-260)
  { id: 's2-n2', kind: 'restricted', title: 'NITROGÊNIO LÍQUIDO', subtitle: 'Risco de asfixia e congelamento', x: scale(250) - WALL_OFFSET, y: -320, z: scale(40), yaw: -PI / 2, width: 110 },
  { id: 's2-cool', kind: 'shock', title: 'RESFRIAMENTO', subtitle: 'Ring 2: mantenha a porta fechada', x: scale(266) + WALL_OFFSET, y: -320, z: scale(-40), yaw: PI / 2, width: 96 },

  // S3 underground: radioactive waste & fuel pool (y = -640..-480)
  { id: 's3-waste', kind: 'radiation', title: 'REJEITOS', subtitle: 'Não abrir, não cheirar', x: scale(250) - WALL_OFFSET, y: -540, z: scale(40), yaw: -PI / 2, width: 110 },
  { id: 's3-pool', kind: 'radiation', title: 'PISCINA', subtitle: 'Proibido nadar no combustível', x: scale(266) + WALL_OFFSET, y: -540, z: scale(-40), yaw: PI / 2, width: 96 },

  // S4 cave & mine tunnels (y = -860..-700)
  { id: 's4-mine', kind: 'restricted', title: 'MINA', subtitle: 'Desabamento frequente', x: scale(700), y: -760, z: scale(-346) + WALL_OFFSET, yaw: 0, width: 96 },
  { id: 's4-water', kind: 'shock', title: 'LENÇOL FREÁTICO', subtitle: 'Não ligar nada na tomada', x: scale(152.5), y: -756, z: scale(346) - WALL_OFFSET, yaw: PI, width: 92 },
  { id: 's4-cage-dog', kind: 'dog', title: 'CONTENÇÃO', subtitle: 'O cão que come branch fugiu', x: scale(-420), y: -760, z: scale(-346) + WALL_OFFSET, yaw: 0, width: 100 },
  { id: 'mine-sump-1', kind: 'restricted', title: 'TRECHO ALAGADO', subtitle: 'Prenda a respiração', x: scale(175), y: -782, z: scale(460) + WALL_OFFSET, yaw: 0, width: 64 },
  { id: 'mine-sump-2', kind: 'restricted', title: 'TRECHO ALAGADO', subtitle: 'Prenda a respiração', x: scale(805), y: -782, z: scale(460) + WALL_OFFSET, yaw: 0, width: 64 },
  { id: 'mine-sump-3', kind: 'restricted', title: 'TRECHO ALAGADO', subtitle: 'Prenda a respiração', x: scale(1475), y: -782, z: scale(150) + WALL_OFFSET, yaw: 0, width: 64 },
];

interface AuthoredLamp {
  readonly id: string;
  readonly area: BaseLampArea;
  readonly fixture: BaseLampFixture;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly color: number;
  readonly mirroredColor?: number;
  readonly flicker: BaseLampFlicker;
  readonly emergency: BaseLampEmergency;
}

/**
 * Ceiling lamps of one half of the base (corridors, crawl vents, ground rooms, underground S1-S4, and mine tunnels).
 * Every lamp sits cleanly beneath a solid ceiling slab and clear of all flooded mine sumps.
 */
const AUTHORED_LAMPS: readonly AuthoredLamp[] = [
  // Stand-up corridors (roof at y = 96)
  { id: 'duct-1', area: 'corridor', fixture: 'tube', x: scale(380), y: 93.45, z: 0, width: 40, depth: 6, color: 0xffd9a0, flicker: 'steady', emergency: 'off' },
  { id: 'duct-2', area: 'corridor', fixture: 'tube', x: scale(550), y: 93.45, z: scale(-20), width: 6, depth: 40, color: 0xffd9a0, flicker: 'flicker', emergency: 'red' },
  { id: 'duct-3', area: 'corridor', fixture: 'tube', x: scale(740), y: 93.45, z: 0, width: 40, depth: 6, color: 0xd8ecff, flicker: 'stutter', emergency: 'amber' },
  { id: 'duct-4', area: 'corridor', fixture: 'tube', x: scale(552), y: 93.45, z: scale(-330), width: 6, depth: 40, color: 0xffd9a0, flicker: 'flicker', emergency: 'red' },
  { id: 'gallery-1', area: 'corridor', fixture: 'tube', x: scale(-540), y: 93.45, z: scale(-1006), width: 40, depth: 6, color: 0xd8ecff, flicker: 'steady', emergency: 'red' },
  { id: 'gallery-2', area: 'corridor', fixture: 'tube', x: scale(-180), y: 93.45, z: scale(-1006), width: 40, depth: 6, color: 0xffd9a0, flicker: 'flicker', emergency: 'off' },
  { id: 'gallery-3', area: 'corridor', fixture: 'tube', x: scale(170), y: 93.45, z: scale(-1006), width: 40, depth: 6, color: 0xd8ecff, flicker: 'steady', emergency: 'amber' },
  { id: 'gallery-4', area: 'corridor', fixture: 'tube', x: scale(540), y: 93.45, z: scale(-1006), width: 40, depth: 6, color: 0xffd9a0, flicker: 'stutter', emergency: 'red' },

  // Crawl vents (roof at y = 40)
  { id: 'vent-1', area: 'vent', fixture: 'bulkhead', x: scale(420), y: 38.4, z: scale(172), width: 12, depth: 6, color: 0xff5a3c, flicker: 'flicker', emergency: 'red' },
  { id: 'vent-2', area: 'vent', fixture: 'bulkhead', x: scale(690), y: 38.4, z: scale(172), width: 12, depth: 6, color: 0x7dffb0, flicker: 'steady', emergency: 'off' },
  { id: 'vent-3', area: 'vent', fixture: 'bulkhead', x: scale(1310), y: 38.4, z: scale(132), width: 12, depth: 6, color: 0xff5a3c, flicker: 'flicker', emergency: 'red' },
  { id: 'vent-4', area: 'vent', fixture: 'bulkhead', x: scale(-878), y: 38.4, z: scale(-1130), width: 6, depth: 12, color: 0x7dffb0, flicker: 'steady', emergency: 'off' },
  { id: 'vent-5', area: 'vent', fixture: 'bulkhead', x: scale(-700), y: 38.4, z: scale(-1268), width: 12, depth: 6, color: 0xff5a3c, flicker: 'flicker', emergency: 'red' },
  { id: 'vent-6', area: 'vent', fixture: 'bulkhead', x: scale(-420), y: 38.4, z: scale(-1268), width: 12, depth: 6, color: 0x7dffb0, flicker: 'steady', emergency: 'off' },

  // Ground rooms
  { id: 'bunker-1', area: 'room', fixture: 'tube', x: scale(-160), y: 157.45, z: scale(-140), width: 68, depth: 8, color: 0xd8ecff, flicker: 'steady', emergency: 'amber' },
  { id: 'bunker-2', area: 'room', fixture: 'tube', x: scale(220), y: 157.45, z: scale(100), width: 8, depth: 68, color: 0xd8ecff, flicker: 'steady', emergency: 'red' },
  { id: 'machine-1', area: 'room', fixture: 'tube', x: scale(920), y: 173.45, z: scale(-200), width: 72, depth: 8, color: 0xd8ecff, flicker: 'steady', emergency: 'red' },
  { id: 'machine-2', area: 'room', fixture: 'tube', x: scale(1100), y: 173.45, z: scale(200), width: 72, depth: 8, color: 0xd8ecff, flicker: 'steady', emergency: 'amber' },
  { id: 'ward-1', area: 'room', fixture: 'tube', x: scale(-140), y: 141.45, z: scale(-1200), width: 70, depth: 8, color: 0xeafff6, mirroredColor: 0xa9d4ff, flicker: 'steady', emergency: 'red' },
  { id: 'ward-2', area: 'room', fixture: 'tube', x: scale(150), y: 141.45, z: scale(-1200), width: 70, depth: 8, color: 0xeafff6, mirroredColor: 0xa9d4ff, flicker: 'flicker', emergency: 'amber' },
  { id: 'stores-1', area: 'room', fixture: 'tube', x: scale(1560), y: 157.45, z: scale(-190), width: 70, depth: 8, color: 0xffe2a8, flicker: 'stutter', emergency: 'red' },
  { id: 'stores-2', area: 'room', fixture: 'tube', x: scale(1560), y: 157.45, z: scale(150), width: 70, depth: 8, color: 0xffe2a8, flicker: 'steady', emergency: 'amber' },
  { id: 'barracks-1', area: 'room', fixture: 'tube', x: scale(-940), y: 141.45, z: scale(-720), width: 68, depth: 8, color: 0xffe2a8, flicker: 'steady', emergency: 'amber' },
  { id: 'barracks-2', area: 'room', fixture: 'tube', x: scale(-1160), y: 141.45, z: scale(-880), width: 68, depth: 8, color: 0xffe2a8, flicker: 'steady', emergency: 'red' },

  // Underground S1 (ceiling y = -40)
  { id: 's1-1', area: 'underground', fixture: 'tube', x: scale(160), y: -42.55, z: scale(-200), width: 72, depth: 8, color: 0xffe2a8, flicker: 'steady', emergency: 'amber' },
  { id: 's1-2', area: 'underground', fixture: 'tube', x: scale(-120), y: -42.55, z: scale(160), width: 72, depth: 8, color: 0xffe2a8, flicker: 'flicker', emergency: 'red' },
  { id: 's1-3', area: 'underground', fixture: 'tube', x: scale(400), y: -42.55, z: scale(290), width: 72, depth: 8, color: 0xffd9a0, flicker: 'flicker', emergency: 'red' },
  { id: 's1-4', area: 'underground', fixture: 'tube', x: scale(600), y: -42.55, z: scale(290), width: 72, depth: 8, color: 0xffd9a0, flicker: 'steady', emergency: 'off' },
  { id: 's1-room-1', area: 'underground', fixture: 'tube', x: scale(400), y: -42.55, z: scale(110), width: 72, depth: 8, color: 0xffd9a0, flicker: 'flicker', emergency: 'red' },
  { id: 's1-room-2', area: 'underground', fixture: 'tube', x: scale(620), y: -42.55, z: scale(-160), width: 72, depth: 8, color: 0xffd9a0, flicker: 'stutter', emergency: 'off' },

  // Underground S2: liquid nitrogen cooling (ceiling y = -260)
  { id: 's2-1', area: 'underground', fixture: 'tube', x: scale(380), y: -262.55, z: scale(60), width: 74, depth: 8, color: 0xbfe8ff, flicker: 'steady', emergency: 'off' },
  { id: 's2-2', area: 'underground', fixture: 'tube', x: scale(620), y: -262.55, z: scale(-60), width: 74, depth: 8, color: 0xd8f2ff, flicker: 'steady', emergency: 'red' },
  { id: 's2-3', area: 'underground', fixture: 'tube', x: scale(100), y: -262.55, z: scale(100), width: 74, depth: 8, color: 0xcfe8ff, flicker: 'flicker', emergency: 'amber' },

  // Underground S3: radioactive waste & fuel pool (ceiling y = -480)
  { id: 's3-1', area: 'underground', fixture: 'tube', x: scale(360), y: -482.55, z: scale(-120), width: 74, depth: 8, color: 0xe6ffb8, flicker: 'stutter', emergency: 'red' },
  { id: 's3-2', area: 'underground', fixture: 'tube', x: scale(640), y: -482.55, z: scale(140), width: 74, depth: 8, color: 0xffe2a8, flicker: 'flicker', emergency: 'off' },
  { id: 's3-3', area: 'underground', fixture: 'tube', x: scale(110), y: -482.55, z: scale(80), width: 74, depth: 8, color: 0xffe2a8, flicker: 'steady', emergency: 'amber' },

  // Underground S4: cave (ceiling y = -700)
  { id: 's4-1', area: 'underground', fixture: 'tube', x: scale(120), y: -702.55, z: scale(-60), width: 74, depth: 8, color: 0xffcf9a, flicker: 'flicker', emergency: 'red' },
  { id: 's4-2', area: 'underground', fixture: 'tube', x: scale(460), y: -702.55, z: scale(120), width: 74, depth: 8, color: 0xffcf9a, flicker: 'stutter', emergency: 'red' },

  // Mine tunnels (rock ceiling y = -732; clear of flooded sumps)
  { id: 'mine-1', area: 'mine', fixture: 'lantern', x: scale(960), y: -742.8, z: scale(-180), width: 9, depth: 9, color: 0xffc36a, flicker: 'failing', emergency: 'off' },
  { id: 'mine-2', area: 'mine', fixture: 'lantern', x: scale(1150), y: -742.8, z: scale(-60), width: 9, depth: 9, color: 0xffc36a, flicker: 'flicker', emergency: 'red' },
  { id: 'mine-3', area: 'mine', fixture: 'lantern', x: scale(1150), y: -742.8, z: scale(240), width: 9, depth: 9, color: 0xffc36a, flicker: 'failing', emergency: 'off' },
  { id: 'mine-4', area: 'mine', fixture: 'lantern', x: scale(1150), y: -742.8, z: scale(510), width: 9, depth: 9, color: 0xffc36a, flicker: 'steady', emergency: 'amber' },
  { id: 'mine-5', area: 'mine', fixture: 'lantern', x: scale(920), y: -742.8, z: scale(510), width: 9, depth: 9, color: 0xffc36a, flicker: 'failing', emergency: 'off' },
  { id: 'mine-6', area: 'mine', fixture: 'lantern', x: scale(120), y: -742.8, z: scale(510), width: 9, depth: 9, color: 0xffc36a, flicker: 'flicker', emergency: 'red' },
  { id: 'mine-7', area: 'mine', fixture: 'lantern', x: 0, y: -742.8, z: scale(420), width: 9, depth: 9, color: 0xffc36a, flicker: 'failing', emergency: 'off' },
  { id: 'mine-8', area: 'mine', fixture: 'lantern', x: scale(930), y: -742.8, z: scale(65), width: 9, depth: 9, color: 0xffc36a, flicker: 'failing', emergency: 'off' },
  { id: 'mine-9', area: 'mine', fixture: 'lantern', x: scale(1475), y: -742.8, z: scale(200), width: 9, depth: 9, color: 0xffc36a, flicker: 'flicker', emergency: 'red' },
];

const VEHICLES: readonly BaseVehicleDef[] = [0, 1].flatMap((half) => {
  const side = half === 0 ? 1 : -1;
  return AUTHORED_VEHICLES.map((v): BaseVehicleDef => ({
    id: `${v.id}-${half + 1}`,
    kind: v.kind,
    ...(v.variant ? { variant: v.variant } : {}),
    camo: v.camo[half],
    x: scale(v.px) * side,
    y: 0,
    z: scale(v.pz) * side,
    yaw: normalizeYaw(v.yaw + (half === 1 ? PI : 0)),
    footprint: v.footprint,
  }));
});

const SIGNS: readonly BaseSignDef[] = [0, 1].flatMap((half) => {
  const side = half === 0 ? 1 : -1;
  return AUTHORED_SIGNS.map((s): BaseSignDef => ({
    id: `${s.id}-${half + 1}`,
    kind: half === 1 ? (s.mirroredKind ?? s.kind) : s.kind,
    title: half === 1 ? (s.mirroredTitle ?? s.title) : s.title,
    subtitle: half === 1 ? (s.mirroredSubtitle ?? s.subtitle) : s.subtitle,
    x: s.x * side,
    y: s.y,
    z: s.z * side,
    yaw: normalizeYaw(s.yaw + (half === 1 ? PI : 0)),
    width: s.width,
    ...(s.onStakes && { onStakes: s.onStakes }),
  }));
});

const MIRRORED_LAMPS: readonly BaseLampDef[] = [0, 1].flatMap((half) => {
  const side = half === 0 ? 1 : -1;
  return AUTHORED_LAMPS.map((l, idx): BaseLampDef => ({
    id: `${l.id}-${half + 1}`,
    area: l.area,
    fixture: l.fixture,
    x: l.x * side,
    y: l.y,
    z: l.z * side,
    width: l.width,
    depth: l.depth,
    color: half === 1 ? (l.mirroredColor ?? l.color) : l.color,
    flicker: l.flicker,
    emergency: l.emergency,
    phase: Number((((half * AUTHORED_LAMPS.length + idx) * 1.7) % 19).toFixed(2)),
  }));
});

/** Red warning ceiling fixture centered above the broken S4 containment cage. */
const CAGE_WARNING_LAMP: BaseLampDef = {
  id: 's4-cage-warning',
  area: 'underground',
  fixture: 'bulkhead',
  x: 0,
  y: -701.6,
  z: 0,
  width: 18,
  depth: 18,
  color: 0xff4a2a,
  flicker: 'flicker',
  emergency: 'red',
  phase: 0.7,
};

/**
 * Static scenery table of Base Militar in world units: mirrored vehicles over their cover boxes,
 * wall-mounted Portuguese warning signs, ceiling lamps (corridors, vents, rooms, S1-S4, mine),
 * and the broken dog containment cage on S4.
 */
export const BASE_SCENERY: BaseScenery = {
  vehicles: VEHICLES,
  signs: SIGNS,
  lamps: [...MIRRORED_LAMPS, CAGE_WARNING_LAMP],
  cage: {
    x: 0,
    y: -860,
    z: 0,
    yaw: 0.12,
    halfExtent: 96,
    height: 152,
  },
};
