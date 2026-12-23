import { BTN } from '../../../../shared/src/constants.ts'
import { CSS as css } from '../../engine/actions.ts'
import type { Shot } from '../../engine/film.ts'

export const SHOTS: Record<string, Shot> = {
  rifle: { viewer: 'inspect=1&weapon=awp&view=left', css },
  chase: { slow: 0.75, quality: 'high', viewer: 'map=shopping&spectate=chase&carry=flag-1&walk=1', css },
  duel: {
    cam: [
      [0, 200, 500, 350, 0, 60, 0, 65],
      [5, -240, 300, 420, 0, 70, 0, 58],
    ],
    match: {
      map: 'forja',
      actors: [
        { name: 'Azul', input: (t) => ({ yaw: t * 0.3, buttons: BTN.FWD }) },
        { name: 'Verde', input: (t) => ({ yaw: Math.PI, buttons: t < 2 ? BTN.LEFT : BTN.FWD }) },
      ],
    },
  },
}
