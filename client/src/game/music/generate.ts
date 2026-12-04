import type { StationId } from '@calindra-strike/shared';

let worker: Worker | undefined;
const waiting = new Map<StationId, (samples: Float32Array<ArrayBuffer>) => void>();

/** The station's own song, rendered by a shared worker the first time it is asked for. */
export function generateStationMusic(station: StationId): Promise<Float32Array<ArrayBuffer>> {
  worker ??= createWorker();
  const shared = worker;
  return new Promise((resolve) => {
    waiting.set(station, resolve);
    shared.postMessage(station);
  });
}

function createWorker(): Worker {
  const created = new Worker(new URL('./music-worker.ts', import.meta.url), { type: 'module' });
  created.addEventListener('message', (event: MessageEvent<{ station: StationId; samples: Float32Array<ArrayBuffer> }>) => {
    waiting.get(event.data.station)?.(event.data.samples);
    waiting.delete(event.data.station);
  });
  return created;
}
