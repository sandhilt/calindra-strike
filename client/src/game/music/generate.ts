import type { MusicId } from './station-music.ts';

let worker: Worker | undefined;
const waiting = new Map<MusicId, (samples: Float32Array<ArrayBuffer>) => void>();

/** A piece's samples, rendered by a shared worker the first time it is asked for. */
export function generateMusic(id: MusicId): Promise<Float32Array<ArrayBuffer>> {
  worker ??= createWorker();
  const shared = worker;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    shared.postMessage(id);
  });
}

function createWorker(): Worker {
  const created = new Worker(new URL('./music-worker.ts', import.meta.url), { type: 'module' });
  created.addEventListener('message', (event: MessageEvent<{ id: MusicId; samples: Float32Array<ArrayBuffer> }>) => {
    waiting.get(event.data.id)?.(event.data.samples);
    waiting.delete(event.data.id);
  });
  return created;
}
