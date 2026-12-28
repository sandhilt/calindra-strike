/** Frames a second and bits a second of a recording (tuning values: the canvas at full size stays sharp). */
export const RECORD_FPS = 60;
export const RECORD_BITS_PER_SECOND = 16_000_000;

const MIME_TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'] as const;

/** The best WebM the browser can write, or undefined when it writes none. */
export function recordingMime(supports: (type: string) => boolean): string | undefined {
  return MIME_TYPES.find((type) => supports(type));
}

export function recordingName(map: string, at: Date): string {
  return `calindra-estudio-${map}-${at.toISOString().slice(0, 19).replace(/[:T]/g, '-')}.webm`;
}

/** The WebM type this browser records a canvas as; undefined where it cannot, and the panel then has no record button. */
export function supportedRecording(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return undefined;
  return recordingMime((type) => MediaRecorder.isTypeSupported(type));
}

/**
 * Records what the canvas shows until `stop`, then saves it as a download. Everything stays in the browser. Throws when the browser
 * cannot start, with the canvas capture already stopped.
 */
export function recordCanvas(canvas: HTMLCanvasElement, mimeType: string, fileName: () => string, onSaved: (name: string) => void): { stop(): void } {
  const stream = canvas.captureStream(RECORD_FPS);
  const release = () => {
    for (const track of stream.getTracks()) track.stop();
  };
  const chunks: Blob[] = [];
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: RECORD_BITS_PER_SECOND });
    recorder.start();
  } catch (error) {
    release();
    throw error;
  }
  // Both events fire in a later task, so attaching them after `start` misses nothing.
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.onstop = () => {
    release();
    const url = URL.createObjectURL(new Blob(chunks, { type: mimeType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName();
    link.click();
    // The download reads the blob after the click returns.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    onSaved(link.download);
  };
  return {
    stop() {
      if (recorder.state !== 'inactive') recorder.stop();
    },
  };
}
