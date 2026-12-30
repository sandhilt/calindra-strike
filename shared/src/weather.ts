import { cycleRoll } from './day-cycle.ts';
import {
  WEATHER_BOT_SIGHT_FOG_SHARE,
  WEATHER_FOG_DENSE_FAR_UNITS,
  WEATHER_FOG_DENSE_FULL,
  WEATHER_FOG_DENSE_NEAR_UNITS,
  WEATHER_FOG_DENSE_START,
  WEATHER_FOG_FAR_FLOOR_UNITS,
  WEATHER_PERIOD_SLOTS,
  WEATHER_SLOT_MS,
  WEATHER_SOUND_UNITS_PER_SECOND,
  WEATHER_STRIKE_CHANCE,
  WEATHER_STRIKE_LOOKBACK_WINDOWS,
  WEATHER_STRIKE_MAX_UNITS,
  WEATHER_STRIKE_MIN_UNITS,
  WEATHER_STRIKE_WINDOW_MS,
  WEATHER_THUNDER_TAIL_MS,
  WEATHER_TRANSITION_MS,
} from './constants.ts';
import type { MapDef } from './maps/types.ts';

/**
 * The weather of a map that has it (`MapDef.weather` names its pool, `WEATHER_POOLS`). It is a pure function of the
 * server clock, like the day cycle. The same climate drives the yard’s look and sound, bot sight and ground snow.
 */
export const WEATHER_IDS = [
  'clear', 'overcast', 'rain', 'storm', 'snow', 'gale', 'squall', 'sleet', 'fog', 'embers',
  'extraSunny', 'clouds', 'clearing', 'drizzle', 'dryStorm', 'lightSnow', 'blizzard', 'smog', 'sandstorm', 'thundersnow',
  'downpour', 'tropical', 'mist', 'hurricane', 'hail', 'radioactiveRain', 'dustDevil',
] as const;
export type WeatherId = (typeof WEATHER_IDS)[number];

/**
 * The climates each map's weather draws from (`MapDef.weather` names one). The Forja has every climate; the Escritório
 * is an office open to the sky, so it has no forge embers and no sandstorm. Every pool holds `clear`, so its period
 * starts calm.
 */
const OFFICE_CLIMATES: readonly WeatherId[] = WEATHER_IDS.filter((id) => id !== 'embers' && id !== 'sandstorm');
/** Snow does not fall on a volcano: the Forja: Vulcão drops the snowy climates and keeps the rest of the forge's. */
const SNOWY: ReadonlySet<WeatherId> = new Set(['snow', 'sleet', 'lightSnow', 'blizzard', 'thundersnow']);
/** These three climates belong to the Base Militar's desert, not the office or the forge. */
const DESERT_ONLY: ReadonlySet<WeatherId> = new Set(['hail', 'radioactiveRain', 'dustDevil']);
const FORGE_CLIMATES: readonly WeatherId[] = WEATHER_IDS.filter((id) => !DESERT_ONLY.has(id));
const OFFICE_POOL: readonly WeatherId[] = OFFICE_CLIMATES.filter((id) => !DESERT_ONLY.has(id));
const VOLCANO_CLIMATES: readonly WeatherId[] = FORGE_CLIMATES.filter((id) => !SNOWY.has(id));
/**
 * The Base Militar's desert: clear, rain, a storm with lightning, snow that lies on the sand, a
 * sandstorm that cuts sight, and fog.
 */
const DESERT_CLIMATES: readonly WeatherId[] = ['clear', 'rain', 'storm', 'snow', 'sandstorm', 'fog', 'hail', 'radioactiveRain', 'dustDevil'];
export const WEATHER_POOLS = {
  forge: FORGE_CLIMATES,
  office: OFFICE_POOL,
  volcano: VOLCANO_CLIMATES,
  desert: DESERT_CLIMATES,
} as const satisfies Record<string, readonly WeatherId[]>;
export type WeatherPoolId = keyof typeof WEATHER_POOLS;

/**
 * A pool's own weights for the extra slots of its period, over `WeatherDef.weight`. The volcano's embers weigh
 * `VOLCANO_EMBERS_WEIGHT` (tuning value), so brasas is its most frequent climate by far.
 */
const VOLCANO_EMBERS_WEIGHT = 20;
/** The desert's clear weighs less than its global 4 (tuning value), so the rain, snow and sand turn up in the period. */
const DESERT_CLEAR_WEIGHT = 2;
/** Extra desert climates have lower draw weight than the everyday rain and fog (tuning value). */
const DESERT_RARE_WEIGHT = 0.7;
/** Radiation level at peak rain. A yard crossing builds dose without reaching the illness threshold from zero. */
const RADIOACTIVE_RAIN_LEVEL = 0.2;
const POOL_WEIGHTS: Readonly<Record<WeatherPoolId, Partial<Record<WeatherId, number>>>> = {
  forge: {},
  office: {},
  volcano: { embers: VOLCANO_EMBERS_WEIGHT },
  desert: { clear: DESERT_CLEAR_WEIGHT },
};

export interface WeatherDef {
  label: string;
  /** Rain streaks, 0..1. */
  rain: number;
  /** Falling snow, 0..1. */
  snow: number;
  /** Wind: slant of the rain and snow, the sway of the embers and the gusts of the wind bed, 0..1. */
  wind: number;
  /** Fog density, 0..1: pulls the fog far plane toward `WEATHER_FOG_FAR_FLOOR_UNITS`. */
  fog: number;
  /** How much the light dims, 0..1. */
  gloom: number;
  /** Sky cover, 0..1: how much of the dome the clouds stand over. Drawn by the sky shader; separate from gloom, so a bright overcast sky is not dark. */
  cloud: number;
  /** Glowing embers and ash rising through the yard, 0..1. */
  embers: number;
  /** Wind-blown dust and debris streaking across the yard, 0..1. */
  dust: number;
  /** A scorching sun, 0..1: a stronger, warmer sun over a bleached sky and a warm haze low on the horizon (by day only). */
  heat: number;
  /** City smog, 0..1: a yellow-brown haze in the low air and a sun that shines through it orange. */
  smog: number;
  /** Hailstones falling in the open. */
  hail?: number;
  /** Radiation carried by rain, 0..1. */
  radiation?: number;
  /** Dust devil strength, 0..1. */
  dustDevil?: number;
  lightning: boolean;
  /** Relative chance that a slot draws this climate. */
  weight: number;
}

/** Each climate's levels and its label, shown in Portuguese. Adding one is a row here, plus its drawing if it needs one. */
export const WEATHERS: Readonly<Record<WeatherId, WeatherDef>> = {
  clear: { label: 'limpo', rain: 0, snow: 0, wind: 0.1, fog: 0, gloom: 0, cloud: 0.2, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 4 },
  overcast: { label: 'nublado', rain: 0, snow: 0, wind: 0.2, fog: 0.05, gloom: 0.15, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 3 },
  rain: { label: 'chuva', rain: 0.7, snow: 0, wind: 0.3, fog: 0.1, gloom: 0.5, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 2 },
  storm: { label: 'chuva com trovão', rain: 1, snow: 0, wind: 0.8, fog: 0.15, gloom: 0.8, cloud: 1, embers: 0, dust: 0.2, heat: 0, smog: 0, lightning: true, weight: 1 },
  snow: { label: 'neve', rain: 0, snow: 0.8, wind: 0.2, fog: 0.15, gloom: 0.3, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 1 },
  gale: { label: 'ventania', rain: 0, snow: 0, wind: 1, fog: 0, gloom: 0.2, cloud: 0.5, embers: 0, dust: 1, heat: 0, smog: 0, lightning: false, weight: 1 },
  squall: { label: 'ventania com chuva', rain: 0.5, snow: 0, wind: 1, fog: 0.05, gloom: 0.45, cloud: 1, embers: 0, dust: 0.3, heat: 0, smog: 0, lightning: false, weight: 1 },
  sleet: { label: 'neve com chuva', rain: 0.6, snow: 0.6, wind: 0.5, fog: 0.2, gloom: 0.6, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 1 },
  fog: { label: 'neblina', rain: 0, snow: 0, wind: 0.05, fog: 0.85, gloom: 0.4, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 1 },
  // A scorching sun, scattered cloud, rain clearing up, drizzle, dry thunder, light snow, a
  // blizzard, smog and a sandstorm.
  extraSunny: { label: 'sol forte', rain: 0, snow: 0, wind: 0.05, fog: 0, gloom: 0, cloud: 0, embers: 0, dust: 0, heat: 1, smog: 0, lightning: false, weight: 2 },
  clouds: { label: 'parcialmente nublado', rain: 0, snow: 0, wind: 0.25, fog: 0, gloom: 0.05, cloud: 0.45, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 3 },
  clearing: { label: 'abrindo', rain: 0.2, snow: 0, wind: 0.3, fog: 0.1, gloom: 0.1, cloud: 0.5, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 1 },
  drizzle: { label: 'garoa', rain: 0.3, snow: 0, wind: 0.15, fog: 0.2, gloom: 0.3, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 2 },
  dryStorm: { label: 'trovoada seca', rain: 0, snow: 0, wind: 0.6, fog: 0, gloom: 0.6, cloud: 1, embers: 0, dust: 0.25, heat: 0, smog: 0, lightning: true, weight: 1 },
  lightSnow: { label: 'neve fraca', rain: 0, snow: 0.35, wind: 0.3, fog: 0.1, gloom: 0.15, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 1 },
  blizzard: { label: 'nevasca', rain: 0, snow: 1, wind: 1, fog: 0.7, gloom: 0.5, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 1 },
  smog: { label: 'poluição', rain: 0, snow: 0, wind: 0.05, fog: 0.35, gloom: 0.15, cloud: 0.3, embers: 0, dust: 0, heat: 0, smog: 1, lightning: false, weight: 1 },
  sandstorm: { label: 'tempestade de areia', rain: 0, snow: 0, wind: 1, fog: 0.8, gloom: 0.35, cloud: 0.6, embers: 0, dust: 1, heat: 0, smog: 0, lightning: false, weight: 1 },
  // Sleet under a thunderstorm: snow and rain together, dark cloud and lightning.
  thundersnow: { label: 'neve com chuva e trovão', rain: 0.7, snow: 0.6, wind: 0.7, fog: 0.25, gloom: 0.75, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: true, weight: 1 },
  // A downpour (rain at full, no thunder, little wind), a tropical storm (rain, a full gale, thunder and flying debris at
  // once, the darkest and windiest of the wet climates short of the hurricane below) and a light mist that thins the air without closing it.
  downpour: { label: 'aguaceiro', rain: 1, snow: 0, wind: 0.4, fog: 0.2, gloom: 0.65, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 1 },
  tropical: { label: 'tempestade tropical', rain: 1, snow: 0, wind: 1, fog: 0.3, gloom: 0.85, cloud: 1, embers: 0, dust: 0.45, heat: 0, smog: 0, lightning: true, weight: 1 },
  mist: { label: 'bruma', rain: 0, snow: 0, wind: 0.03, fog: 0.48, gloom: 0.1, cloud: 0.45, embers: 0, dust: 0, heat: 0, smog: 0, lightning: false, weight: 2 },
  // A hurricane: the tropical storm with the wind and the debris both at full (a gale's dust, not the tropical storm's
  // 0.45), the darkest overcast sky and spray in the air. Every climate of a pool gets one slot a period, so the hurricane appears
  // once like the rest; its weight 0.5 only makes it half as likely as a weight-1 climate to be drawn again in the extra slots.
  hurricane: { label: 'furacão', rain: 1, snow: 0, wind: 1, fog: 0.4, gloom: 0.92, cloud: 1, embers: 0, dust: 1, heat: 0, smog: 0, lightning: true, weight: 0.5 },
  hail: { label: 'granizo', rain: 0, snow: 0, wind: 0.4, fog: 0.18, gloom: 0.38, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, hail: 1, radiation: 0, dustDevil: 0, lightning: false, weight: DESERT_RARE_WEIGHT },
  radioactiveRain: { label: 'chuva radioativa', rain: 1, snow: 0, wind: 0.25, fog: 0.2, gloom: 0.5, cloud: 1, embers: 0, dust: 0, heat: 0, smog: 0, hail: 0, radiation: RADIOACTIVE_RAIN_LEVEL, dustDevil: 0, lightning: false, weight: DESERT_RARE_WEIGHT },
  dustDevil: { label: 'redemoinhos', rain: 0, snow: 0, wind: 0.7, fog: 0.12, gloom: 0.18, cloud: 0.35, embers: 0, dust: 1, heat: 0, smog: 0, hail: 0, radiation: 0, dustDevil: 1, lightning: false, weight: DESERT_RARE_WEIGHT },
  embers: { label: 'brasas', rain: 0, snow: 0, wind: 0.3, fog: 0, gloom: 0.25, cloud: 0.3, embers: 1, dust: 0, heat: 0, smog: 0, lightning: false, weight: 1 },
};

/** Where the weather is: `id` has the floor, and `blend` (0..1) is how far it has handed over to `next`. */
export interface WeatherCycle {
  id: WeatherId;
  next: WeatherId;
  blend: number;
}

/** The levels of a climate, blended: what the look, the particles and the sound read. */
export interface WeatherMix {
  rain: number;
  snow: number;
  wind: number;
  fog: number;
  gloom: number;
  cloud: number;
  embers: number;
  dust: number;
  heat: number;
  smog: number;
  /** Hailstones falling in the open. */
  hail: number;
  /** Radiation carried by rain, 0..1. */
  radiation: number;
  /** Dust devil strength, 0..1. */
  dustDevil: number;
  /** 1 while a storm's lightning can strike, 0 otherwise. */
  lightning: number;
}

export function createWeatherCycle(): WeatherCycle {
  return { id: 'clear', next: 'clear', blend: 0 };
}

export function createWeatherMix(): WeatherMix {
  return { rain: 0, snow: 0, wind: 0, fog: 0, gloom: 0, cloud: 0, embers: 0, dust: 0, heat: 0, smog: 0, hail: 0, radiation: 0, dustDevil: 0, lightning: 0 };
}

/** The climate picked for one slot: a seeded roll weighted by `weight`, over the climates of a pool. */
function pickWeather(roll: number, pool: readonly WeatherId[], weights: Partial<Record<WeatherId, number>>): WeatherId {
  const weightOf = (id: WeatherId): number => weights[id] ?? WEATHERS[id].weight;
  const total = pool.reduce((sum, id) => sum + weightOf(id), 0);
  let at = roll * total;
  for (const id of pool) {
    at -= weightOf(id);
    if (at < 0) return id;
  }
  return pool[pool.length - 1];
}

/** Seed offset of the rolls that order the period, apart from the rolls that fill it. */
const ORDER_SEED = 1000;
/** Seed offsets of the rolls that decide whether a slot follows the weather's flow, and which follower it takes. */
const FLOW_SEED = 2000;
const FLOW_PICK_SEED = 3000;
/**
 * Chance that a slot takes a climate that naturally follows the one before (`WEATHER_FLOW`), when one is still left to
 * place (tuning value). The rest of the slots stay a free draw, so the weather builds up in runs, embers heating into
 * cloud, cloud into drizzle, rain and a downpour, without becoming a fixed cycle.
 */
const WEATHER_FLOW_CHANCE = 0.7;
/**
 * What a climate tends to turn into: heat builds cloud, cloud thickens into drizzle, rain, a downpour and a storm, a storm
 * breaks into a clearing sky, cold cloud turns to snow and a blizzard. Climates not listed only follow the free draw.
 */
const WEATHER_FLOW: Readonly<Partial<Record<WeatherId, readonly WeatherId[]>>> = {
  embers: ['extraSunny', 'smog', 'dryStorm'],
  extraSunny: ['clouds', 'mist', 'embers'],
  smog: ['clouds', 'overcast'],
  clear: ['extraSunny', 'clouds', 'embers'],
  clouds: ['overcast', 'clearing', 'drizzle'],
  mist: ['fog', 'clouds'],
  fog: ['drizzle', 'clearing'],
  overcast: ['drizzle', 'rain', 'lightSnow'],
  drizzle: ['rain'],
  rain: ['downpour', 'storm'],
  downpour: ['storm', 'tropical'],
  storm: ['squall', 'clearing'],
  tropical: ['hurricane', 'squall'],
  hurricane: ['clearing'],
  squall: ['clearing', 'gale'],
  dryStorm: ['gale', 'clearing'],
  gale: ['sandstorm', 'squall', 'clearing'],
  sandstorm: ['clearing'],
  clearing: ['clear', 'clouds'],
  lightSnow: ['snow', 'sleet'],
  snow: ['blizzard', 'thundersnow'],
  sleet: ['thundersnow', 'rain'],
  blizzard: ['clearing'],
  thundersnow: ['clearing'],
};

/** Whether `next` naturally follows `before` in `WEATHER_FLOW`. */
export function followsWeatherFlow(before: WeatherId, next: WeatherId): boolean {
  return WEATHER_FLOW[before]?.includes(next) ?? false;
}

/**
 * One period of a pool's climates. Every climate of the pool appears at least once, the other slots are drawn by
 * `weight`, no climate repeats back to back, the last slot differs from the first so the period joins up, and the first
 * slot is clear. Built once per pool: it is a pure table, so every client holds the same one.
 */
function buildSchedule(pool: readonly WeatherId[], weights: Partial<Record<WeatherId, number>> = {}, roll: (n: number) => number = cycleRoll): readonly WeatherId[] {
  for (let attempt = 0; attempt < SCHEDULE_RETRIES; attempt++) {
    const salted = attempt === 0 ? roll : (n: number) => roll(n ^ Math.imul(attempt, SCHEDULE_RETRY_SALT));
    const ids = tryBuildSchedule(pool, weights, salted);
    if (ids) return ids;
  }
  throw new Error('Weather schedule found no order for its climates');
}

/** Salt of a redraw. A draw that leaves a climate with no gap is redrawn with the next salt, the same on every client. */
const SCHEDULE_RETRY_SALT = 0x85ebca6b;
const SCHEDULE_RETRIES = 64;

/** One greedy draw of `buildSchedule`, or `undefined` when a climate is left with no gap to take it. */
function tryBuildSchedule(pool: readonly WeatherId[], weights: Partial<Record<WeatherId, number>>, roll: (n: number) => number): readonly WeatherId[] | undefined {
  const left = new Map<WeatherId, number>(pool.map((id) => [id, 1]));
  for (let slot = pool.length; slot < WEATHER_PERIOD_SLOTS; slot++) {
    const id = pickWeather(roll(slot), pool, weights);
    left.set(id, (left.get(id) ?? 0) + 1);
  }
  const ids: WeatherId[] = ['clear'];
  left.set('clear', (left.get('clear') ?? 1) - 1);
  for (let slot = 1; slot < WEATHER_PERIOD_SLOTS; slot++) {
    const remaining = WEATHER_PERIOD_SLOTS - slot;
    const open = pool.filter((id) => (left.get(id) ?? 0) > 0 && id !== ids[slot - 1] && (slot < WEATHER_PERIOD_SLOTS - 1 || id !== ids[0]));
    // A climate holding half the slots left must go now, or it would end up back to back.
    const crowded = open.find((id) => (left.get(id) ?? 0) * 2 > remaining);
    const flow = open.filter((candidate) => followsWeatherFlow(ids[slot - 1], candidate));
    const followed = flow.length > 0 && roll(slot + FLOW_SEED) < WEATHER_FLOW_CHANCE
      ? flow[Math.floor(roll(slot + FLOW_PICK_SEED) * flow.length)]
      : undefined;
    const id = crowded ?? followed ?? open[Math.floor(roll(slot + ORDER_SEED) * open.length)];
    if (id === undefined) {
      // The final draw can leave clear at the end, beside the next period's clear.
      // Put the remaining climate into an earlier gap between two different neighbours.
      const unused = pool.find((candidate) => (left.get(candidate) ?? 0) > 0);
      const gap = ids.findLastIndex((next, index) => index > 0 && next !== unused && ids[index - 1] !== unused);
      if (unused === undefined || gap < 0) return undefined;
      ids.splice(gap, 0, unused);
      left.set(unused, (left.get(unused) ?? 0) - 1);
    } else {
      ids.push(id);
      left.set(id, (left.get(id) ?? 0) - 1);
    }
  }
  return ids;
}

/** The period of each pool, built once. Every period has `WEATHER_PERIOD_SLOTS` slots. */
const SCHEDULES: Readonly<Record<WeatherPoolId, readonly WeatherId[]>> = {
  forge: buildSchedule(WEATHER_POOLS.forge),
  office: buildSchedule(WEATHER_POOLS.office),
  volcano: buildSchedule(WEATHER_POOLS.volcano, POOL_WEIGHTS.volcano),
  desert: buildSchedule(WEATHER_POOLS.desert, POOL_WEIGHTS.desert),
};

/*
 * A server's weather seed (`MatchInfo.weatherSeed`, a positive 31 bit integer the server draws at start). 0 reads the
 * fixed table every period from a clear first slot: the scenario explorer, tests and older servers. Any other seed starts
 * the clock at a slot of its own and draws a new period table every `WEATHER_PERIOD_SLOTS` slots, so restarts and long
 * sessions do not replay one order.
 */

/** Seed offset of the roll that picks a seeded clock's first slot. */
const START_SEED = 0x51ed;
/** Period tables kept per seed, so a frame and the lightning lookback never rebuild one (a period lasts 96 minutes). */
const SEEDED_CACHE_LIMIT = 16;
const seededSchedules = new Map<string, readonly WeatherId[]>();

function seededSchedule(pool: WeatherPoolId, seed: number, period: number): readonly WeatherId[] {
  const key = `${pool}/${seed}/${period}`;
  const cached = seededSchedules.get(key);
  if (cached) return cached;
  const base = Math.imul(seed | 0, 0x27d4eb2d) ^ Math.imul(period | 0, 0x165667b1);
  const schedule = buildSchedule(WEATHER_POOLS[pool], POOL_WEIGHTS[pool], (n) => cycleRoll(base ^ Math.imul(n, 0x9e3779b1)));
  if (seededSchedules.size >= SEEDED_CACHE_LIMIT) seededSchedules.delete(seededSchedules.keys().next().value ?? key);
  seededSchedules.set(key, schedule);
  return schedule;
}

function scheduleOf(pool: WeatherPoolId, seed: number, period: number): readonly WeatherId[] {
  return seed === 0 ? SCHEDULES[pool] : seededSchedule(pool, seed, period);
}

/** One period of a pool's climates as the clock reads it: the fixed table, or with a seed the table of that period. */
export function weatherSchedule(pool: WeatherPoolId, seed = 0, period = 0): readonly WeatherId[] {
  return scheduleOf(pool, seed, period);
}

/**
 * The climate of a pool at a server time. With seed 0, time 0 is the first slot of the first period, which is clear; a
 * seed moves the start to a slot of its own and changes the table each period. Pass `into` to reuse one object.
 */
export function weatherAt(serverMs: number, pool: WeatherPoolId, into: WeatherCycle = createWeatherCycle(), seed = 0): WeatherCycle {
  const clockSlot = Math.floor(serverMs / WEATHER_SLOT_MS);
  const within = serverMs - clockSlot * WEATHER_SLOT_MS;
  const slot = clockSlot + (seed === 0 ? 0 : Math.floor(cycleRoll(seed ^ START_SEED) * WEATHER_PERIOD_SLOTS));
  const period = Math.floor(slot / WEATHER_PERIOD_SLOTS);
  const index = slot - period * WEATHER_PERIOD_SLOTS;
  into.id = scheduleOf(pool, seed, period)[index];
  into.next = index + 1 < WEATHER_PERIOD_SLOTS ? scheduleOf(pool, seed, period)[index + 1] : scheduleOf(pool, seed, period + 1)[0];
  into.blend = Math.max(0, (within - (WEATHER_SLOT_MS - WEATHER_TRANSITION_MS)) / WEATHER_TRANSITION_MS);
  return into;
}

/** A climate held for good, for the scenario explorer's forced choice and for tests. */
export function weatherCycleOf(id: WeatherId): WeatherCycle {
  return { id, next: id, blend: 0 };
}

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

/** The blended levels of a cycle, written into `into` without allocating. The blend eases, so a slot edge is seamless. */
export function weatherMix(cycle: WeatherCycle, into: WeatherMix = createWeatherMix()): WeatherMix {
  const from = WEATHERS[cycle.id];
  const to = WEATHERS[cycle.next];
  const t = smoothstep(Math.min(1, cycle.blend));
  into.rain = from.rain + (to.rain - from.rain) * t;
  into.snow = from.snow + (to.snow - from.snow) * t;
  into.wind = from.wind + (to.wind - from.wind) * t;
  into.fog = from.fog + (to.fog - from.fog) * t;
  into.gloom = from.gloom + (to.gloom - from.gloom) * t;
  into.cloud = from.cloud + (to.cloud - from.cloud) * t;
  into.embers = from.embers + (to.embers - from.embers) * t;
  into.dust = from.dust + (to.dust - from.dust) * t;
  into.heat = from.heat + (to.heat - from.heat) * t;
  into.smog = from.smog + (to.smog - from.smog) * t;
  into.hail = (from.hail ?? 0) + ((to.hail ?? 0) - (from.hail ?? 0)) * t;
  into.radiation = (from.radiation ?? 0) + ((to.radiation ?? 0) - (from.radiation ?? 0)) * t;
  into.dustDevil = (from.dustDevil ?? 0) + ((to.dustDevil ?? 0) - (from.dustDevil ?? 0)) * t;
  into.lightning = (from.lightning ? 1 - t : 0) + (to.lightning ? t : 0);
  return into;
}

/** The fog range of a look: its near and far planes, in units. */
export interface FogRange {
  near: number;
  far: number;
}

/** Chosen dust-devil radius in units (preview tuning value). */
export const DUST_DEVIL_RADIUS_UNITS = 120;
/** Chosen dust-devil peak pull in units/s (preview tuning value). */
export const DUST_DEVIL_SPEED_UNITS_PER_SECOND = 150;
export const DUST_DEVIL_COUNT = 3;
const DEVIL_PATH_SHARE = 0.38;
const DEVIL_PATH_SPEED = 0.035;
const DEVIL_STARTS = [
  [-0.72, -0.55], [0.7, 0.6], [0.18, -0.72],
] as const;
/** Bounded outdoor paths shared by prediction, the server and the weather renderer. */
export function dustDevilCentres(seconds: number, bounds: { minX: number; maxX: number; minZ: number; maxZ: number }): { x: number; z: number }[] {
  const halfX = (bounds.maxX - bounds.minX) / 2;
  const halfZ = (bounds.maxZ - bounds.minZ) / 2;
  const midX = (bounds.maxX + bounds.minX) / 2;
  const midZ = (bounds.maxZ + bounds.minZ) / 2;
  return DEVIL_STARTS.map(([sx, sz], index) => {
    const angle = seconds * DEVIL_PATH_SPEED + index * Math.PI * 2 / DUST_DEVIL_COUNT;
    const x = midX + sx * halfX * DEVIL_PATH_SHARE + Math.cos(angle) * halfX * DEVIL_PATH_SHARE * 0.3;
    const z = midZ + sz * halfZ * DEVIL_PATH_SHARE + Math.sin(angle * 0.83) * halfZ * DEVIL_PATH_SHARE * 0.3;
    return { x: Math.max(bounds.minX, Math.min(bounds.maxX, x)), z: Math.max(bounds.minZ, Math.min(bounds.maxZ, z)) };
  });
}
/** Pull from one dust devil, with a tangential swirl. */
export function dustDevilPull(at: { x: number; z: number }, centre: { x: number; z: number }, crouched: boolean, level = 1): { x: number; z: number } {
  const dx = centre.x - at.x;
  const dz = centre.z - at.z;
  const distance = Math.hypot(dx, dz);
  if (distance <= 0 || distance >= DUST_DEVIL_RADIUS_UNITS || level <= 0) return { x: 0, z: 0 };
  const speed = DUST_DEVIL_SPEED_UNITS_PER_SECOND * Math.min(1, level) * (crouched ? 0.35 : 1) * (1 - distance / DUST_DEVIL_RADIUS_UNITS * 0.6);
  return { x: (dx / distance * 0.45 - dz / distance) * speed, z: (dz / distance * 0.45 + dx / distance) * speed };
}

/** A standing survivor can cross the yard at peak hail, even at the shortest hit interval. */
export const HAIL_STAND_DAMAGE_HP = 2;
/** Crouching halves the damage of each hit while a survivor waits for cover. */
export const HAIL_CROUCH_DAMAGE_HP = 1;
/** Hail damage per hit: crouching reduces the hit. */
export function hailDamagePerHit(crouched: boolean, level = 1): number {
  return (crouched ? HAIL_CROUCH_DAMAGE_HP : HAIL_STAND_DAMAGE_HP) * Math.min(1, Math.max(0, level));
}

/**
 * How far a fog is dense, 0..1: 0 below `WEATHER_FOG_DENSE_START`, 1 from `WEATHER_FOG_DENSE_FULL`. The fog range and
 * the sky's colour under the fog both follow it, so a neblina closes the air and the horizon takes the fog colour.
 */
export function denseFogShare(fog: number): number {
  return Math.min(1, Math.max(0, (fog - WEATHER_FOG_DENSE_START) / (WEATHER_FOG_DENSE_FULL - WEATHER_FOG_DENSE_START)));
}

/**
 * The fog range for a fog density. Light fogs pull the day's far plane in, never below the floor. A dense fog (neblina)
 * takes over the range as it thickens and settles on a short one, so an enemy at mid range is lost in the air. Pass
 * `into` to reuse one object.
 */
export function weatherFogRange(dayNearUnits: number, dayFarUnits: number, fog: number, into: FogRange = { near: 0, far: 0 }): FogRange {
  const lightFar = Math.max(WEATHER_FOG_FAR_FLOOR_UNITS, dayFarUnits + (WEATHER_FOG_FAR_FLOOR_UNITS - dayFarUnits) * fog);
  const lightNear = dayNearUnits * (1 - fog);
  const dense = denseFogShare(fog);
  into.far = lightFar + (WEATHER_FOG_DENSE_FAR_UNITS - lightFar) * dense;
  into.near = lightNear + (WEATHER_FOG_DENSE_NEAR_UNITS - lightNear) * dense;
  return into;
}

/**
 * How far a bot sees through the air of a map at a server time, in units: a share of the climate's fog range, so a bot
 * loses an enemy about where the fog hides it from a player. Infinity on a map without weather. The server and the MCP
 * pilot pass it to the bot brain as `BotEnv.sightUnits`.
 */
export function weatherSightUnits(map: Pick<MapDef, 'weather' | 'theme'>, serverMs: number, seed = 0): number {
  if (!map.weather) return Infinity;
  const { near, far } = weatherFogRange(map.theme.fogNear, map.theme.fogFar, weatherMix(weatherAt(serverMs, map.weather, undefined, seed)).fog);
  return near + (far - near) * WEATHER_BOT_SIGHT_FOG_SHARE;
}

/** The last lightning strike at or before a server time. `strike` numbers it, so a new one is seen once. */
export interface Lightning {
  strike: number;
  sinceMs: number;
  /** Radians around the player, 0 straight ahead of the map's north. */
  azimuth: number;
  distanceUnits: number;
}

export function createLightning(): Lightning {
  return { strike: -1, sinceMs: 0, azimuth: 0, distanceUnits: 0 };
}

/** Where the climate of a time is read from: a pool's schedule, or a climate forced by the scenario explorer. */
export type ClimateAt = (serverMs: number, into: WeatherCycle) => WeatherCycle;

/** The schedule of each pool as a climate function, one per pool, so reading it allocates nothing per frame. */
const SCHEDULED_CLIMATES: Readonly<Record<WeatherPoolId, ClimateAt>> = {
  forge: (serverMs, into) => weatherAt(serverMs, 'forge', into),
  office: (serverMs, into) => weatherAt(serverMs, 'office', into),
  volcano: (serverMs, into) => weatherAt(serverMs, 'volcano', into),
  desert: (serverMs, into) => weatherAt(serverMs, 'desert', into),
};

const CLEAR_CLIMATE: ClimateAt = (_serverMs, into) => {
  into.id = 'clear';
  into.next = 'clear';
  into.blend = 0;
  return into;
};

/**
 * The climate of a map while a processo zumbi round is still calm, before the first zombie rises: the calm start is a
 * clear day (`retomada/design.md`), whatever the pool says. Server and client read the same function.
 */
export function roundClimateAt(climateAt: ClimateAt, calm: boolean): ClimateAt {
  return calm ? CLEAR_CLIMATE : climateAt;
}

const seededClimates = new Map<string, ClimateAt>();

/** The pool's schedule read on the clock with the server's seed: what the match, the MCP pilot and the explorer's clock setting use. */
export function scheduledClimateOf(pool: WeatherPoolId, seed = 0): ClimateAt {
  if (seed === 0) return SCHEDULED_CLIMATES[pool];
  const key = `${pool}/${seed}`;
  let climate = seededClimates.get(key);
  if (!climate) {
    climate = (serverMs, into) => weatherAt(serverMs, pool, into, seed);
    seededClimates.clear();
    seededClimates.set(key, climate);
  }
  return climate;
}

/** Each window's strike, or null: a seeded chance, a seeded moment inside the window, and only in a climate with lightning. */
function strikeAt(window: number, probe: WeatherCycle, climateAt: ClimateAt): number | null {
  if (cycleRoll(window * 4) >= WEATHER_STRIKE_CHANCE) return null;
  const at = (window + cycleRoll(window * 4 + 1)) * WEATHER_STRIKE_WINDOW_MS;
  return WEATHERS[climateAt(at, probe).id].lightning ? at : null;
}

/**
 * Finds the last strike within the lookback (none before time 0, so a fresh server stays calm) and writes it into `into`. Returns false when none is near. Every client
 * finds the same strikes, so the flash and the thunder land together.
 */
export function lightningAt(serverMs: number, into: Lightning, climateAt: ClimateAt, probe: WeatherCycle = createWeatherCycle()): boolean {
  const newest = Math.floor(serverMs / WEATHER_STRIKE_WINDOW_MS);
  for (let window = newest; window > newest - WEATHER_STRIKE_LOOKBACK_WINDOWS; window--) {
    const at = strikeAt(window, probe, climateAt);
    if (at === null || at < 0 || at > serverMs) continue;
    into.strike = window;
    into.sinceMs = serverMs - at;
    into.azimuth = (cycleRoll(window * 4 + 2) * 2 - 1) * Math.PI;
    into.distanceUnits = WEATHER_STRIKE_MIN_UNITS + cycleRoll(window * 4 + 3) * (WEATHER_STRIKE_MAX_UNITS - WEATHER_STRIKE_MIN_UNITS);
    return true;
  }
  return false;
}

/**
 * When the thunder of a strike is heard, counted from now: the travel time less the time already gone. Null when the
 * rumble has already passed, so a player who joins mid-storm does not hear an old strike.
 */
export function thunderDelaySeconds(distanceUnits: number, sinceMs: number): number | null {
  const travelSeconds = distanceUnits / WEATHER_SOUND_UNITS_PER_SECOND;
  const sinceSeconds = sinceMs / 1000;
  if (sinceSeconds > travelSeconds + WEATHER_THUNDER_TAIL_MS / 1000) return null;
  return Math.max(0, travelSeconds - sinceSeconds);
}
