import type { FlyPose } from './fly-camera.ts';

/**
 * A camera key exactly as a release video shot writes it (`Key` in `tools/video/engine/camera.ts`):
 * [seconds, eye x, y, z, look x, y, z, vertical field of view].
 */
export type CameraKey = [number, number, number, number, number, number, number, number?];

/** What a path gives for a moment: [eye x, y, z, look x, y, z, field of view]. */
export type CameraSample = readonly (number | undefined)[];

/** The explorer's own field of view, and so what a key written without one films in. */
export const VIEW_FOV_DEGREES = 74;
/** Where a key added after the last one lands by default, in seconds. */
export const KEY_GAP_SECONDS = 2;

// `cameraAt` and `flowAt` are the video engine's. The engine may not import the game, so they are written twice and
// `tools/test/video-camera-path.test.ts` holds the two to the same result: change both together.

/** Eased from key to key, coming to a rest on each. */
export function cameraAt(keys: CameraKey[], seconds: number): CameraSample {
  const i = keys.findIndex((k) => k[0] >= seconds);
  if (!keys.length) throw Error('Empty camera track');
  if (i <= 0) return keys[i === 0 ? 0 : keys.length - 1].slice(1) as number[];
  const a = keys[i - 1];
  const b = keys[i];
  const x = (seconds - a[0]) / (b[0] - a[0]);
  const f = x * x * (3 - 2 * x);
  return (b.slice(1) as number[]).map((v, j) => {
    const start = a[j + 1] ?? v;
    return start === undefined || v === undefined ? start : start + (v - start) * f;
  });
}

/** A Catmull-Rom path: the camera holds its speed through the middle keys. */
export function flowAt(keys: CameraKey[], seconds: number): CameraSample {
  if (keys.length < 2) return cameraAt(keys, seconds);
  const at = (i: number) => keys[Math.max(0, Math.min(keys.length - 1, i))];
  const time = Math.min(at(keys.length)[0], Math.max(at(0)[0], seconds));
  const i = Math.max(1, keys.findIndex((k) => k[0] >= time));
  const a = at(i - 1);
  const b = at(i);
  const span = b[0] - a[0];
  const x = (time - a[0]) / span;
  const slope = (left: CameraKey, right: CameraKey, j: number) => (((right[j] ?? 0) - (left[j] ?? 0)) / (right[0] - left[0])) * span;
  return (a.slice(1) as number[]).map((_, k) => {
    const j = k + 1;
    const from = a[j] ?? 0;
    const to = b[j] ?? 0;
    return (2 * x ** 3 - 3 * x * x + 1) * from + (x ** 3 - 2 * x * x + x) * slope(at(i - 2), b, j)
      + (3 * x * x - 2 * x ** 3) * to + (x ** 3 - x * x) * slope(a, at(i + 1), j);
  });
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** The key of a camera: its time, where it stands, the point it looks at `distance` units ahead and its field of view. */
export function keyOf(
  seconds: number,
  eye: { x: number; y: number; z: number },
  direction: { x: number; y: number; z: number },
  distance: number,
  fov: number,
): CameraKey {
  return [
    round(Math.max(0, seconds)),
    round(eye.x), round(eye.y), round(eye.z),
    round(eye.x + direction.x * distance), round(eye.y + direction.y * distance), round(eye.z + direction.z * distance),
    round(fov),
  ];
}

/** Adds a key in time order; a key at the same time is replaced, since a shot needs strictly rising times. */
export function insertKey(keys: readonly CameraKey[], key: CameraKey): CameraKey[] {
  return [...keys.filter((k) => k[0] !== key[0]), key].toSorted((a, b) => a[0] - b[0]);
}

export function nextKeyTime(keys: readonly CameraKey[]): number {
  return keys.length ? round(keys[keys.length - 1][0] + KEY_GAP_SECONDS) : 0;
}

/** The flight pose and field of view that show a sample: the explorer's yaw and pitch toward the look point. */
export function poseOfSample(sample: CameraSample): { pose: FlyPose; fov: number | undefined } {
  const [x = 0, y = 0, z = 0, tx = 0, ty = 0, tz = 0, fov] = sample;
  const dx = tx - x;
  const dy = ty - y;
  const dz = tz - z;
  return { pose: { x, y, z, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }, fov };
}

/** Where a path is being played. */
export interface PathPlayback {
  seconds: number;
  playing: boolean;
}

/**
 * Plays a path from `start` to `end` (its first and last key's seconds) forward; at the end it starts over from the first key when
 * it loops, and otherwise stops on the last.
 */
export function advancePath(state: PathPlayback, dt: number, start: number, end: number, loop: boolean): PathPlayback {
  if (!state.playing) return state;
  const seconds = state.seconds + dt;
  if (seconds < end) return { seconds, playing: true };
  if (loop && end > start) return { seconds: start + ((seconds - start) % (end - start)), playing: true };
  return { seconds: end, playing: false };
}

const tupleText = (key: CameraKey): string => `[${key.filter((v) => v !== undefined).join(', ')}]`;

/** The keys as the `cam=` URL parameter: numbers split by commas, keys by semicolons. */
export function formatCamParam(keys: readonly CameraKey[]): string {
  return keys.map((key) => key.filter((v) => v !== undefined).join(',')).join(';');
}

export function parseCamParam(text: string | null): CameraKey[] {
  if (!text) return [];
  const tuples = text.split(';').filter((part) => part.trim() !== '').map((part) => part.split(',').map((v) => Number(v.trim() || NaN)));
  return validKeys(tuples) ?? [];
}

/**
 * The keys of a shot read from text: seven or eight finite numbers each, times from zero and strictly rising. Every key comes out
 * with a field of view, since a shot needs keys of one length and the keys added here always carry one.
 */
function validKeys(tuples: number[][]): CameraKey[] | null {
  const ok = tuples.length > 0 && tuples.every((key, i) =>
    (key.length === 7 || key.length === 8) && key.every(Number.isFinite) && key[0] >= 0 && (i === 0 || key[0] > tuples[i - 1][0]));
  return ok ? tuples.map(([t, x, y, z, tx, ty, tz, fov = VIEW_FOV_DEGREES]): CameraKey => [t, x, y, z, tx, ty, tz, fov]) : null;
}

/** What a shot entry of an episode's `shots.ts` says about the camera and the scene. */
export interface ShotEntry {
  keys: CameraKey[];
  /** `flowAt` instead of `cameraAt`. */
  flow: boolean;
  /** The scene's speed (the shot's `slow`), 1 when the entry has none. */
  slow: number;
  /** The query of the viewer URL the shot films, when it has one. */
  viewer?: string;
  /** The graphics tier to film in, when it is not the video's default (high). */
  quality?: string;
}

/** A shot entry ready to paste into the `SHOTS` record of an episode's `shots.ts`. */
export function formatShot(name: string, shot: ShotEntry): string {
  return [
    `  ${name}: {`,
    ...(shot.viewer === undefined ? [] : [`    viewer: '${shot.viewer}',`]),
    ...(shot.quality === undefined ? [] : [`    quality: '${shot.quality}',`]),
    '    cam: [',
    ...shot.keys.map((key) => `      ${tupleText(key)},`),
    '    ],',
    ...(shot.flow ? ['    flow: true,'] : []),
    ...(shot.slow === 1 ? [] : [`    slow: ${shot.slow},`]),
    '  },',
  ].join('\n');
}

const NUMBER = String.raw`-?(?:\d+(?:\.\d*)?|\.\d+)(?:e-?\d+)?`;
const TUPLE = new RegExp(String.raw`\[\s*(${NUMBER}(?:\s*,\s*${NUMBER}){6,7})\s*,?\s*\]`, 'g');

/**
 * Reads a pasted shot entry, or just its keys. Only literal numbers are read: a shot that computes its keys has to be written out.
 * Returns why it could not, in the panel's language.
 */
export function parseShot(text: string): ShotEntry | { error: string } {
  const tuples = [...text.matchAll(TUPLE)].map((match) => match[1].split(',').map(Number));
  if (!tuples.length) return { error: 'nenhuma chave [t, x, y, z, tx, ty, tz, fov] no texto' };
  const keys = validKeys(tuples);
  if (!keys) return { error: 'chaves inválidas: números finitos e tempos crescentes a partir de 0' };
  // A property name may come quoted, as in an entry written as JSON.
  const slow = Number(/\bslow["']?\s*:\s*([\d.]+)/.exec(text)?.[1] ?? 1);
  const viewer = /\bviewer["']?\s*:\s*(['"`])(.*?)\1/.exec(text)?.[2];
  return {
    keys,
    flow: /\bflow["']?\s*:\s*true\b/.test(text),
    slow: Number.isFinite(slow) && slow > 0 ? slow : 1,
    ...(viewer === undefined ? {} : { viewer }),
  };
}
