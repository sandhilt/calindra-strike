import { renderMusic, type MusicId } from './station-music.ts';

// Renders a song off the main thread: a minute of music takes a second or two of CPU.
addEventListener('message', (event: MessageEvent<MusicId>) => {
  const samples = renderMusic(event.data);
  postMessage({ id: event.data, samples }, { transfer: [samples.buffer] });
});
