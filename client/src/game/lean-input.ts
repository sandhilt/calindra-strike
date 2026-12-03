import { BTN } from '@calindra-strike/shared';

export function holdLean(buttons: number, held: boolean): number {
  if (!held) return buttons;
  const strafe = buttons & (BTN.LEFT | BTN.RIGHT);
  const remaining = buttons & ~(BTN.LEFT | BTN.RIGHT);
  if (strafe === BTN.LEFT) return remaining | BTN.LEAN_LEFT;
  if (strafe === BTN.RIGHT) return remaining | BTN.LEAN_RIGHT;
  return remaining;
}
