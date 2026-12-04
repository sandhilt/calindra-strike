/** Pick one start per equal slice, leaving time to finish inside it when the event fits. */
export function slicedEventTicks(start: number, duration: number, rolls: readonly number[], window: { from: number; to: number; eventTicks: number }): number[] {
  const windowStart = Math.max(1, Math.ceil(duration * window.from));
  const windowEnd = Math.floor(duration * window.to);
  const slice = Math.floor((windowEnd - windowStart) / rolls.length);
  const eventTicks = window.eventTicks;
  return rolls.map((moment, i) => {
    const first = windowStart + i * slice;
    const last = Math.max(first, first + slice - eventTicks);
    return start + first + Math.floor(moment * (last - first + 1));
  });
}
