import { BTN } from '../../../../shared/src/constants.ts'
import type { Shot } from '../../engine/film.ts'

const css = '.dbg-panel{display:none}'
export const SHOTS: Record<string, Shot> = {
  rifle: { viewer: 'inspect=1&weapon=awp&view=left', css },
  chase: { viewer: 'map=shopping&spectate=chase&carry=flag-1&walk=1', css },
  duel: { match: { map: 'forja', actors: [
    { name: 'Azul', input: t => ({ yaw: t * .3, buttons: BTN.FWD }) },
    { name: 'Verde', input: t => ({ yaw: Math.PI, buttons: t < 2 ? BTN.LEFT : BTN.FWD }) },
  ] } },
}
