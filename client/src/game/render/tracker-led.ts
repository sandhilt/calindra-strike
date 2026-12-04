const FLASH_MS = 90;
const NORMAL_PERIOD_MS = 1000;
const EXPRESS_PERIOD_MS = 600;
const EXPRESS_SECOND_FLASH_MS = 180;

export function trackerLedOn(serverMs: number, express: boolean): boolean {
  const periodMs = express ? EXPRESS_PERIOD_MS : NORMAL_PERIOD_MS;
  const phaseMs = ((serverMs % periodMs) + periodMs) % periodMs;
  return phaseMs < FLASH_MS || (express && phaseMs >= EXPRESS_SECOND_FLASH_MS &&
    phaseMs < EXPRESS_SECOND_FLASH_MS + FLASH_MS);
}
