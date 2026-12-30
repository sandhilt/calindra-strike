import { LOOP } from './rig.ts';

/** What lights up when a creature is agitated: [the colour of the piece at rest, its neon]. A piece in any other colour never glows. */
export const NEON: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  'Octa-core': [[0x4581aa, 0x4fb8ff], [0x53a694, 0x5ff0d0], [0x675da8, 0x8f7dff], [0xb29e5c, 0xffdc69]],
  'Multithread': [[0x53a694, 0x5ff0d0], [0xac6d5d, 0xff5a3c], [0xb29e5c, 0xffdc69]],
  'System Bug': [[0x48ae77, 0x4dff9e], [0xae8539, 0xffd21f]],
  'Daemon': [[0x35a6ad, 0x2ef2ff], [0x762813, 0xb8300c], [0xa64723, 0xff5a1c], [0xab6738, 0xff8a38]],
  'Rogue Process': [[0x66b2a9, 0x7cfff0], [0xb08c5a, 0xffc06a]],
  'Trojan': [[0xb3a464, 0xffe475]],
  'Worm': [[0x59b1a8, 0x67ffef], [0xaf8946, 0xffbd48]],
  'Watchdog': [[0x57afb1, 0x63fcff], [0xae7f3c, 0xffae39]],
  'Botnet': [[0x50b094, 0x59ffcf], [0xab635b, 0xff4a3a]],
  'Kernel': [[0xb1944f, 0xffcd55], [0xb6b193, 0xfff7c2]],
  'Crawler': [[0x2d6452, 0x2fb48a], [0x64b194, 0x79ffcd], [0xa74c44, 0xff6052], [0xb5ac8a, 0xffefb5]],
  'Rootkit': [[0x78b03f, 0x9eff3b]],
  'Deadlock': [[0xa53a32, 0xff4638], [0xb2a34c, 0xffe44d]],
  'Segfault': [[0x49a9af, 0x4df5ff], [0xa53662, 0xff3d8b], [0xb4ac66, 0xfff078]],
  'Null Pointer': [[0x3fa5ae, 0x3ef0ff], [0xa63c50, 0xff476b], [0xb19548, 0xffcf4a]],
  'Garbage Collector': [[0x429f6a, 0x47e88d], [0xa68432, 0xf2b729], [0xa74f29, 0xff6624]],
  'Heisenbug': [[0x5ba5b0, 0x6cecff], [0x8755a9, 0xc56eff], [0xb5ae7d, 0xfff39e]],
  'Fiber': [[0x4a120f, 0xa01408], [0x9c2018, 0xff2a14], [0xa9d8b4, 0x6dff9e], [0xe2e8a0, 0xf0ff7a]],
};

/** Agitation at which the lights start to catch, and at which they are full on: a hot reactor starts at 0.55. */
const CATCH_AT = 0.08;
const FULL_AT = 0.5;
/** While they catch, the lights stutter like an old neon tube, down to this share. */
const STUTTER_LOW = 0.2;

/** Strength of the neon, 0 to 1, for an agitation: dark when calm, stuttering as it catches, steady once agitated. */
export function neonLevel(hot: number, seconds: number): number {
  const k = Math.min(1, Math.max(0, (hot - CATCH_AT) / (FULL_AT - CATCH_AT)));
  const level = k * k * (3 - 2 * k);
  const out = Math.sin(seconds * 47) + Math.sin(seconds * 29) > 0.5;
  return level < 1 && out ? level * STUTTER_LOW : level;
}

/** Whole-body scares on top of a creature's own motion, over one LOOP. Calm: stillness, then one dry jerk of the head side. Agitated: it throws itself at the glass twice, and shivers. */
export function scare(seconds: number, hot: number): { x: number; z: number; pitch: number; yaw: number; roll: number } {
  const t = ((seconds % LOOP) + LOOP) % LOOP;
  /** Fast in, slow out, from second `at`. */
  const snap = (at: number, out: number) => { const s = t - at; return s < 0 || s > out ? 0 : Math.min(1, s / 0.07) * (1 - s / out) ** 2; };
  const jerk = (1 - hot) * (snap(2.3, 0.9) - 0.7 * snap(2.62, 0.8));
  const lunge = hot * (snap(1.4, 1.1) + snap(4.1, 1.1)), shiver = hot * 0.35 * Math.sin(t * 2 * Math.PI * 14);
  return { x: shiver, z: 8 * lunge, pitch: 0.16 * lunge, yaw: 0.3 * jerk, roll: 0.14 * jerk + 0.012 * shiver };
}
