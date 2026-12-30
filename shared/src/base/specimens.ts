/**
 * The creatures of the specimen tank, in wire order: a rewards snapshot carries the index of the one drawn for the round.
 * Names are the English labels shown on the tank's plate.
 */
export const SPECIMEN_NAMES = [
  'Octa-core', 'Multithread', 'System Bug', 'Daemon', 'Rogue Process', 'Trojan', 'Worm', 'Watchdog', 'Botnet',
  'Kernel', 'Crawler', 'Rootkit', 'Deadlock', 'Segfault', 'Null Pointer', 'Garbage Collector', 'Heisenbug', 'Fiber',
] as const;

/** A wire index that is missing or unknown shows the first specimen, so old snapshots still draw one. */
export function specimenIndex(value: number | undefined): number {
  if (value === undefined || !Number.isSafeInteger(value)) return 0;
  return value >= 0 && value < SPECIMEN_NAMES.length ? value : 0;
}

/** Draws a specimen for a new round with the injected random, never the one of the round before (-1 when there was none). */
export function drawSpecimen(random: () => number, previous: number): number {
  const count = SPECIMEN_NAMES.length;
  if (previous < 0 || previous >= count) return Math.min(count - 1, Math.floor(random() * count));
  // Draw among the other count - 1, then skip over the previous index.
  const draw = Math.min(count - 2, Math.floor(random() * (count - 1)));
  return draw < previous ? draw : draw + 1;
}
