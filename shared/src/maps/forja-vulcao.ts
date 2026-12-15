import { buildForja } from './forja.ts';
import type { MapDef, MapProp } from './types.ts';

/** Blood red neon along the walls, the lava's colour in place of the base map's lime. */
export const VULCAO_NEON_BLOOD_RED = 0xd4111c;

/**
 * The shipping containers are lime in the base map. The Vulcão's orange sun and fog multiply the lime into olive, so the
 * paint is tinted down in red and blue to land back on the same green (0xRRGGBB, multiplied into the texture).
 */
export const VULCAO_CONTAINER_TINT = 0x9aff98;

/**
 * Forja with a volcano in the middle of the anvil and lava that burns. The base map is built with its volcano and
 * every other box, prop and rule comes from it, so a later fix to Forja shows up here too. Only the look and the
 * radio change: the neon turns blood red, the containers keep their green and the speakers play the Vulcão station.
 */
export function buildForjaVulcao(): MapDef {
  const base = buildForja({ volcano: true, neon: VULCAO_NEON_BLOOD_RED, containerTint: VULCAO_CONTAINER_TINT });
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
      snow: {
        min: { x: base.bounds.minX, y: 0, z: base.bounds.minZ },
        max: { x: base.bounds.maxX, y: ASH_CEILING_UNITS, z: base.bounds.maxZ },
        flakes: ASH_FLAKES,
        color: ASH_COLOR,
      },
    },
  };
}

/** Ash from the crater drifts down over the whole yard, a thin fall and not a snowstorm (tuning values, units). */
const ASH_FLAKES = 1400;
const ASH_CEILING_UNITS = 520;
const ASH_COLOR = '#8f867d';

/** Speakers keep their place but play this map's station. */
function withVolcanoStation(prop: MapProp): MapProp {
  return prop.kind === 'speaker' ? { ...prop, station: 'forja-vulcao' } : prop;
}
