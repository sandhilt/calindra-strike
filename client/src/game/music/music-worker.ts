import type { StationId } from '@calindra-strike/shared';
import { stationMusic } from './station-music.ts';

// Renders a station's song off the main thread: a minute of music takes a second or two of CPU.
addEventListener('message', (event: MessageEvent<StationId>) => {
  const samples = stationMusic(event.data);
  postMessage({ station: event.data, samples }, { transfer: [samples.buffer] });
});
