import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { recordCanvas, recordingMime } from '../src/debug/recorder.ts';

const RealRecorder = globalThis.MediaRecorder;
afterEach(() => {
  globalThis.MediaRecorder = RealRecorder;
});

/** A canvas whose capture counts the tracks stopped. */
function capture() {
  const stopped = { tracks: 0 };
  const canvas = { captureStream: () => ({ getTracks: () => [{ stop: () => stopped.tracks++ }] }) } as unknown as HTMLCanvasElement;
  return { canvas, stopped };
}

test('a recorder that cannot be made or started stops the canvas capture and says why', () => {
  const failures = [
    class {
      constructor() {
        throw new Error('no encoder');
      }
    },
    class {
      start(): void {
        throw new Error('cannot start');
      }
    },
  ];
  for (const failure of failures) {
    globalThis.MediaRecorder = failure as unknown as typeof MediaRecorder;
    const { canvas, stopped } = capture();
    assert.throws(() => recordCanvas(canvas, 'video/webm', () => 'x.webm', () => {}), /no encoder|cannot start/);
    assert.equal(stopped.tracks, 1);
  }
});

test('the best WebM the browser writes is chosen', () => {
  assert.equal(recordingMime((type) => type.includes('vp8')), 'video/webm;codecs=vp8');
  assert.equal(recordingMime(() => false), undefined);
});
