import type { MusicId } from './station-music.ts';

let worker: Worker | undefined;
const waiting = new Map<MusicId, (samples: Float32Array<ArrayBuffer>) => void>();
const inFlight = new Map<MusicId, Promise<Float32Array<ArrayBuffer>>>();

/**
 * A piece's samples, rendered by a shared worker. Callers asking for the same piece while it renders share one request,
 * since each caller gets the transferred samples and keeps its own copy (the game and the scenario explorer cache apart).
 */
export function generateMusic(id: MusicId): Promise<Float32Array<ArrayBuffer>> {
  const pending = inFlight.get(id);
  if (pending) return pending;
  worker ??= createWorker();
  const shared = worker;
  const request = new Promise<Float32Array<ArrayBuffer>>((resolve) => {
    waiting.set(id, resolve);
    shared.postMessage(id);
  }).finally(() => inFlight.delete(id));
  inFlight.set(id, request);
  return request;
}

function createWorker(): Worker {
  const created = new Worker(new URL('./music-worker.ts', import.meta.url), { type: 'module' });
  created.addEventListener('message', (event: MessageEvent<{ id: MusicId; samples: Float32Array<ArrayBuffer> }>) => {
    waiting.get(event.data.id)?.(event.data.samples);
    waiting.delete(event.data.id);
  });
  return created;
}
