/** The doorways of the northern half of the base, in world units: the other half mirrors them through the centre. */
export interface BaseDoorway {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  /** Its opening runs along this axis. */
  readonly along: 'x' | 'z';
  readonly width: number;
}

export const DOORWAYS: readonly BaseDoorway[] = [
  { name: 'bunker', x: -168, z: -352.8, along: 'x', width: 134.4 },
  { name: 'reator', x: 1411.2, z: -459.2, along: 'x', width: 134.4 },
  { name: 'reator', x: 1411.2, z: 459.2, along: 'x', width: 134.4 },
  { name: 'reator', x: 1668.8, z: 0, along: 'z', width: 134.4 },
  { name: 'reator', x: 1153.6, z: 0, along: 'z', width: 134.4 },
  { name: 'enfermaria', x: 408.8, z: -1646.4, along: 'z', width: 112 },
  { name: 'enfermaria', x: -408.8, z: -1646.4, along: 'z', width: 112 },
  { name: 'armazém', x: 2004.8, z: 0, along: 'z', width: 134.4 },
  { name: 'armazém', x: 2184, z: -492.8, along: 'x', width: 140 },
  { name: 'alojamento', x: -1153.6, z: -1142.4, along: 'z', width: 134.4 },
  { name: 'alojamento', x: -1478.4, z: -884.8, along: 'x', width: 134.4 },
];
