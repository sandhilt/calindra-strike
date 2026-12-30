import type { BarrierDef, CardId } from '../../base/barriers.ts';
import { GATE } from './geometry.ts';
import { SANDBOX_DOOR } from './sandbox-room.ts';

type Doorway = Omit<BarrierDef, 'y' | 'height' | 'name'> & {
  readonly height?: number;
  /** Its name on the authored half, and on the half mirrored through the centre. */
  readonly names: readonly [authored: string, mirrored: string];
  readonly mirroredCard?: CardId;
};
type Grille = Pick<BarrierDef, 'name' | 'x' | 'y' | 'z' | 'along' | 'height'> & { readonly swingYaw: number };

const DOOR_HEIGHT = 112;
const GRILLE_WIDTH = 54;
/** Mouths of the ducts between levels are taller than the vents. */
const DUCT_GRILLE_HEIGHT = 58;
const VENT_GRILLE_HEIGHT = 39;

const REACTOR = ['do reator', 'do laboratório'] as const;
const INFIRMARY = ['da enfermaria', 'do necrotério'] as const;
const WAREHOUSE = ['do armazém', 'do arsenal'] as const;
const BARRACKS = ['do alojamento', 'do alojamento'] as const;

/** The doorways of one half of the base, in world units: the other half mirrors them through the centre. */
export const DOORWAYS: readonly Doorway[] = [
  { kind: 'panel', names: ['do bunker', 'do bunker'], x: -168, z: -352.8, along: 'x', width: 134.4 },
  { kind: 'auto', names: REACTOR, x: 1411.2, z: -459.2, along: 'x', width: 134.4 },
  { kind: 'auto', names: REACTOR, x: 1411.2, z: 459.2, along: 'x', width: 134.4 },
  { kind: 'auto', names: REACTOR, x: 1668.8, z: 0, along: 'z', width: 134.4 },
  { kind: 'fire', names: REACTOR, x: 1153.6, z: 0, along: 'z', width: 134.4, height: 96 },
  { kind: 'card', card: 'red', mirroredCard: 'yellow', names: INFIRMARY, x: 408.8, z: -1646.4, along: 'z', width: 112 },
  { kind: 'card', card: 'red', mirroredCard: 'yellow', names: INFIRMARY, x: -408.8, z: -1646.4, along: 'z', width: 112 },
  { kind: 'card', card: 'blue', names: WAREHOUSE, x: 2004.8, z: 0, along: 'z', width: 134.4 },
  { kind: 'card', card: 'blue', names: WAREHOUSE, x: 2184, z: -492.8, along: 'x', width: 140 },
  { kind: 'auto', names: BARRACKS, x: -1153.6, z: -1142.4, along: 'z', width: 134.4 },
  { kind: 'auto', names: BARRACKS, x: -1478.4, z: -884.8, along: 'x', width: 134.4 },
];

const GRILLES: readonly Grille[] = [
  { name: 'do subsolo', x: 730.8, y: 0, z: 987, along: 'x', swingYaw: 0, height: DUCT_GRILLE_HEIGHT },
  { name: 'do Ring 2', x: 121, y: -200, z: -240.8, along: 'z', swingYaw: -Math.PI / 2, height: DUCT_GRILLE_HEIGHT },
  { name: 'do Ring 1', x: -121, y: -420, z: -240.8, along: 'z', swingYaw: Math.PI / 2, height: DUCT_GRILLE_HEIGHT },
  { name: 'do Ring 0', x: 121, y: -640, z: -240.8, along: 'z', swingYaw: -Math.PI / 2, height: DUCT_GRILLE_HEIGHT },
  { name: 'de ventilação', x: 446.6, y: 0, z: 240.8, along: 'z', swingYaw: -Math.PI / 2, height: VENT_GRILLE_HEIGHT },
  { name: 'de ventilação', x: 1689.8, y: 0, z: 184.8, along: 'z', swingYaw: -Math.PI / 2, height: VENT_GRILLE_HEIGHT },
  { name: 'de ventilação', x: -1229.2, y: 0, z: -1401.4, along: 'x', swingYaw: 0, height: VENT_GRILLE_HEIGHT },
  { name: 'de ventilação', x: -410.2, y: 0, z: -1775.2, along: 'z', swingYaw: -Math.PI / 2, height: VENT_GRILLE_HEIGHT },
  { name: 'da galeria', x: 240.8, y: 0, z: -1509.2, along: 'x', swingYaw: 0, height: VENT_GRILLE_HEIGHT },
];

const gateOf = (side: 1 | -1, name: string): BarrierDef => ({ ...GATE, kind: 'gate', name, y: 0, along: 'z', x: GATE.x * side, z: GATE.z * side });

const HALVES: readonly BarrierDef[] = [0, 1].flatMap((half) => {
  const side = half === 0 ? 1 : -1;
  return [
    ...DOORWAYS.map(({ names, mirroredCard, card, height = DOOR_HEIGHT, ...door }): BarrierDef => ({
      ...door, name: names[half], y: 0, height, x: door.x * side, z: door.z * side,
      card: half === 1 ? mirroredCard ?? card : card,
    })),
    ...GRILLES.map((grille): BarrierDef => ({
      ...grille, kind: 'grille', width: GRILLE_WIDTH, x: grille.x * side, z: grille.z * side,
      swingYaw: grille.swingYaw + half * Math.PI,
    })),
  ];
});

/**
 * Every barrier of the base: the authored half, its mirror in the same order, then the doors only one side has and the
 * two vehicle gates. The wire sends indices, so a new one goes last.
 */
export const BASE_BARRIERS: readonly BarrierDef[] = [...HALVES, SANDBOX_DOOR, gateOf(1, 'leste'), gateOf(-1, 'oeste')];
