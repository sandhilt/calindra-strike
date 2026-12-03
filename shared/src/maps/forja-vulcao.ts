import { buildForja } from './forja.ts';
import type { MapDef, MapProp } from './types.ts';

/**
 * Forja with a volcano in the middle of the anvil and lava that burns. The base map is built with its volcano and
 * every other box, prop and rule comes from it, so a later fix to Forja shows up here too. Only the look and the
 * radio change: the speakers play the Vulcão station.
 */
export function buildForjaVulcao(): MapDef {
  const base = buildForja({ volcano: true });
  return {
    ...base,
    id: 'forja-vulcao',
    name: 'Forja: Vulcão',
    subtitle: 'cratera no centro do pátio, cuidado com a lava',
    props: base.props.map(withVolcanoStation),
    theme: {
      ...base.theme,
      skyTop: '#140a08',
      skyHorizon: '#ff7a2e',
      skyBottom: '#7a2a10',
      fog: '#b5502a',
      fogNear: 1400,
      fogFar: 6400,
      sun: '#ff9a4a',
      hemiSky: '#ffb08a',
      hemiGround: '#4a2a1a',
    },
  };
}

/** Speakers keep their place but play this map's station. */
function withVolcanoStation(prop: MapProp): MapProp {
  return prop.kind === 'speaker' ? { ...prop, station: 'forja-vulcao' } : prop;
}
