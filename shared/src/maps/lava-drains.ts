import type { MapDef, MapProp } from './types.ts';

/** One lava grate: its centre on the floor and its footprint in units. */
export type LavaDrain = Extract<MapProp, { kind: 'lavaDrain' }>;

/** The map's lava grates in authoring order. Pure: the client draws them and the eruption reads where they stand. */
export function lavaDrains(map: Pick<MapDef, 'props'>): LavaDrain[] {
  return map.props.filter((p): p is LavaDrain => p.kind === 'lavaDrain');
}
