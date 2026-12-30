import { WEATHER_VOLUME_MAX_DEFAULT, LOOT_BAG_LIFETIME_SECONDS, ZPC_BALANCE_STEP_DEFAULT_MS, DEATH_BANNER_SECONDS, CARRAPETA_PICKUP_TIMEOUT_SECONDS, BOMB_PLANT_TIMEOUT_SECONDS, RESPAWN_OBJECTIVE_SECONDS, IDLE_KICK_SECONDS, IDLE_KICK_WARMUP_SECONDS, READY_KICK_SECONDS, RADIO_COOLDOWN_MS, RADIO_MAX_PER_WINDOW, RADIO_WINDOW_MS, ZPC_BALANCE_CAP, ZPC_BUY_WINDOW_SECONDS, ZPC_START_BALANCE, TDM_SCORE_LIMIT_DEFAULT, type GameMode, GAME_MODES, getMaps } from '@calindra-strike/shared';

export interface Config {
  port: number;
  host: string;
  allowedOrigins: Set<string>;
  maxPlayers: number;
  maxPerIp: number;
  joinCode: string;
  matchMs: number;
  podiumMs: number;
  warmupMinPlayers: number;
  modes: GameMode[];
  maps: string[]; // empty = every map
  ctfLimit: number;
  carrapetaPickupTimeoutSeconds: number;
  deathBannerMs: number;
  defuseLimit: number;
  plantTimeoutMs: number;
  objectiveRespawnMs: number;
  tdmLimit: number;
  airdropFirstMs: number;
  botFill: number;
  botSkill: number;
  trustProxy: boolean;
  friendlyFire: boolean;
  combatLog: boolean; // COMBAT_LOG: print one `combat {json}` line per spawn, landing, shot, protection end, hit and kill (off by default)
  weaponJam: boolean; // WEAPON_JAM: guns can jam and need raps to clear (on by default)
  shield: boolean; // SHIELD_ENABLED: the tactical shield can be bought and falls in airdrops (on by default)
  lootBagSeconds: number; // LOOT_BAG_SECONDS: how long a dropped gun lies on the floor
  weatherVolumeMax: number; // WEATHER_VOLUME_MAX: the loudest weather sounds (rain, wind, hush, thunder), percent of the old full level
  readyKickMs: number; // 0 = never kick players who do not confirm "pronto"
  idleKickMs: number; // 0 = never kick idle players
  idleKickWarmupMs: number; // the same during the warmup
  radio: { cooldownMs: number; maxPerWindow: number; windowMs: number };
  zpc: { enabled: boolean; start: number; cap: number; buyWindowMs: number; balanceStepMs: number };
}

function int(name: string, def: number, lo: number, hi: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return def;
  const v = Number(raw);
  if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`Invalid ${name}: ${raw}`);
  return v;
}

/** Like int, but accepts decimals (e.g. 1.5 seconds). */
function decimal(name: string, def: number, lo: number, hi: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return def;
  const v = Number(raw);
  if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`Invalid ${name}: ${raw}`);
  return v;
}

/** A switch: empty keeps the default, 0 and false are off, 1 and true are on, anything else is a typo. */
function flag(name: string, def = false): boolean {
  const raw = (process.env[name] ?? '').trim().toLowerCase();
  if (raw === '') return def;
  if (raw === '0' || raw === 'false') return false;
  if (raw === '1' || raw === 'true') return true;
  throw new Error(`Invalid ${name}: ${process.env[name]} (use 1 or 0)`);
}

const ALL_MODES = GAME_MODES;

function list(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * GAME_MODES picks any set of modes (e.g. "tdm,ffa"). The older single GAME_MODE
 * still works: "mixed" = TDM + FFA, or one mode. Default: TDM + FFA + CTF + debug defusion.
 */
export function modeList(modesRaw: string | undefined, legacyRaw: string | undefined): GameMode[] {
  const items = list(modesRaw);
  if (items.length === 0) {
    const legacy = (legacyRaw ?? '').trim().toLowerCase();
    if (!legacy) return [...ALL_MODES];
    if (legacy === 'mixed') return ['tdm', 'ffa'];
    items.push(legacy);
  }
  if (items.includes('all')) return [...ALL_MODES];
  for (const m of items) {
    if (!(ALL_MODES as string[]).includes(m)) throw new Error(`Invalid game mode: ${m} (use ${ALL_MODES.join(', ')})`);
  }
  return [...new Set(items)] as GameMode[];
}

export function mapList(raw: string | undefined): string[] {
  const items = list(raw);
  if (items.includes('all')) return [];
  const known = getMaps().map((m) => m.id);
  for (const id of items) if (!known.includes(id)) throw new Error(`Invalid map: ${id} (use ${known.join(', ')})`);
  return [...new Set(items)];
}

/** The ZupoCoin buy menu (objective modes only): ZPC_ENABLED switches it off, the rest tune the wallet. */
function zpcConfig(): Config['zpc'] {
  const start = int('ZPC_START', ZPC_START_BALANCE, 0, 1_000_000);
  const cap = int('ZPC_CAP', ZPC_BALANCE_CAP, 1, 1_000_000);
  if (start > cap) throw new Error(`Invalid ZPC_START: ${start} is above ZPC_CAP (${cap})`);
  return {
    enabled: flag('ZPC_ENABLED', true),
    start,
    cap,
    buyWindowMs: int('ZPC_BUY_WINDOW_SECONDS', ZPC_BUY_WINDOW_SECONDS, 1, 600) * 1000,
    balanceStepMs: int('ZPC_BALANCE_SECONDS', ZPC_BALANCE_STEP_DEFAULT_MS / 1000, 1, 60) * 1000,
  };
}

export function loadConfig(): Config {
  const origins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of origins) {
    const u = new URL(o);
    if (u.origin !== o) throw new Error(`ALLOWED_ORIGINS entries must be bare origins, got ${o}`);
  }
  return {
    port: int('PORT', 7350, 1, 65535),
    host: process.env.HOST ?? '127.0.0.1',
    allowedOrigins: new Set(origins),
    maxPlayers: int('MAX_PLAYERS', 24, 1, 64),
    maxPerIp: int('MAX_PER_IP', 32, 1, 128),
    joinCode: (process.env.JOIN_CODE ?? '').trim(),
    matchMs: int('MATCH_SECONDS', 300, 20, 3600) * 1000,
    podiumMs: int('PODIUM_SECONDS', 15, 3, 120) * 1000,
    warmupMinPlayers: int('WARMUP_MIN_PLAYERS', 2, 1, 64),
    modes: modeList(process.env.GAME_MODES, process.env.GAME_MODE),
    maps: mapList(process.env.GAME_MAPS),
    carrapetaPickupTimeoutSeconds: int('CARRAPETA_PICKUP_TIMEOUT_SECONDS', CARRAPETA_PICKUP_TIMEOUT_SECONDS, 5, 300),
    deathBannerMs: int('DEATH_BANNER_SECONDS', DEATH_BANNER_SECONDS, 1, 120) * 1000,
    ctfLimit: int('CTF_CAPTURE_LIMIT', 3, 0, 50),
    defuseLimit: int('DEFUSE_SCORE_LIMIT', 5, 0, 50),
    plantTimeoutMs: flag('DEFUSE_PLANT_TIMEOUT', true) ? int('DEFUSE_PLANT_TIMEOUT_SECONDS', BOMB_PLANT_TIMEOUT_SECONDS, 0, 3600) * 1000 : 0,
    objectiveRespawnMs: int('RESPAWN_OBJECTIVE_SECONDS', RESPAWN_OBJECTIVE_SECONDS, 1, 60) * 1000,
    tdmLimit: int('TDM_SCORE_LIMIT', TDM_SCORE_LIMIT_DEFAULT, 0, 1000),
    airdropFirstMs: int('AIRDROP_FIRST_SECONDS', 25, 1, 600) * 1000,
    botFill: int('BOT_FILL', 0, 0, 64),
    botSkill: int('BOT_SKILL', 50, 0, 100) / 100,
    trustProxy: process.env.TRUST_PROXY === '1',
    friendlyFire: flag('FRIENDLY_FIRE'),
    combatLog: flag('COMBAT_LOG'),
    weaponJam: flag('WEAPON_JAM', true),
    shield: flag('SHIELD_ENABLED', true),
    lootBagSeconds: int('LOOT_BAG_SECONDS', LOOT_BAG_LIFETIME_SECONDS, 5, 600),
    weatherVolumeMax: int('WEATHER_VOLUME_MAX', WEATHER_VOLUME_MAX_DEFAULT, 0, 100),
    readyKickMs: flag('READY_KICK', true) ? int('READY_KICK_SECONDS', READY_KICK_SECONDS, 5, 600) * 1000 : 0,
    radio: {
      cooldownMs: Math.round(decimal('RADIO_COOLDOWN_SECONDS', RADIO_COOLDOWN_MS / 1000, 0, 30) * 1000),
      maxPerWindow: int('RADIO_MAX_PER_WINDOW', RADIO_MAX_PER_WINDOW, 0, 100),
      windowMs: int('RADIO_WINDOW_SECONDS', RADIO_WINDOW_MS / 1000, 1, 600) * 1000,
    },
    idleKickMs: flag('IDLE_KICK', true) ? int('IDLE_KICK_SECONDS', IDLE_KICK_SECONDS, 10, 3600) * 1000 : 0,
    idleKickWarmupMs: flag('IDLE_KICK', true) ? int('IDLE_KICK_WARMUP_SECONDS', IDLE_KICK_WARMUP_SECONDS, 10, 3600) * 1000 : 0,
    zpc: zpcConfig(),
  };
}
