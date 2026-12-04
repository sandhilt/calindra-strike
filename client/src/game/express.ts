import { EXPRESS_CAPTURE_POINTS } from '@calindra-strike/shared';

const EXPRESS_NAME = 'Entrega Expressa';

export const EXPRESS_BANNER = {
  title: EXPRESS_NAME.toUpperCase(),
  subtitle: `captura vale ${EXPRESS_CAPTURE_POINTS} pontos`,
};

export function expressStatus(untilMs: number, nowMs: number): string | null {
  if (untilMs <= nowMs) return null;
  return `${EXPRESS_NAME} · ${Math.ceil((untilMs - nowMs) / 1000)} s`;
}
