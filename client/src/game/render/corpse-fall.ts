import {
  AVATAR_BACK_FACE_UNITS, AVATAR_HEAD_Y, AVATAR_HIP_Y, AVATAR_LEG_OFFSET,
} from './avatar-proportions.ts';

export const CORPSE_SINK_AFTER_SECONDS = 2.6;
export const CORPSE_LIFE_SECONDS = 3.6;

const FLINCH_SECONDS = 0.19;
const HEADSHOT_FLINCH_SECONDS = 0.15;
const BUCKLE_SECONDS = 0.27;
const IMPACT_SECONDS = 0.61;
const HEADSHOT_IMPACT_SECONDS = 0.51;
const SETTLE_SECONDS = 1.2;
const TORSO_FLINCH_RAD = 0.19;
const HEAD_FLINCH_RAD = 0.20;
const HEADSHOT_FLINCH_RAD = 0.55;
const MAX_TWIST_RAD = 0.19;
const MAX_ROLL_RAD = 0.15;
const MAX_SLIDE_UNITS = 22;
const SLIDE_SPEED_SECONDS = 0.09;
const BOUNCE_HEIGHT_UNITS = 2.3;
const HEAD_TOP_UNITS = 73;

interface GroundPoint { readonly x: number; readonly z: number }

export interface FallSpec {
  readonly side: 1 | -1;
  readonly headshot: boolean;
  readonly twist: number;
  readonly roll: number;
  readonly slide: number;
}

export function fallSpec(input: {
  readonly yaw: number;
  readonly victim: GroundPoint;
  readonly killer: GroundPoint | null;
  readonly headshot: boolean;
  readonly speed: number;
  readonly rand: number;
  readonly rollRand: number;
}): FallSpec {
  const { yaw, victim, killer, headshot, speed, rand, rollRand } = input;
  const dot = killer ? -(killer.x - victim.x) * Math.sin(yaw) - (killer.z - victim.z) * Math.cos(yaw) : 0;
  return {
    side: dot === 0 ? (rand < 0.5 ? -1 : 1) : dot > 0 ? 1 : -1,
    headshot,
    twist: (2 * rand - 1) * MAX_TWIST_RAD,
    roll: (2 * rollRand - 1) * MAX_ROLL_RAD,
    slide: Math.min(MAX_SLIDE_UNITS, speed * SLIDE_SPEED_SECONDS),
  };
}

export function fallDirection(yaw: number, side: FallSpec['side']): GroundPoint {
  return { x: Math.sin(yaw) * side, z: Math.cos(yaw) * side };
}

export function clearFallSide(
  spec: FallSpec,
  yaw: number,
  at: GroundPoint & { readonly y: number },
  trace: (x: number, y: number, z: number, dx: number, dy: number, dz: number, length: number) => unknown,
): FallSpec {
  const direction = fallDirection(yaw, spec.side);
  const chestY = at.y + (AVATAR_HIP_Y + AVATAR_HEAD_Y) / 2;
  const length = HEAD_TOP_UNITS + spec.slide;
  if (!trace(at.x, chestY, at.z, direction.x, 0, direction.z, length)
    || trace(at.x, chestY, at.z, -direction.x, 0, -direction.z, length)) return spec;
  return { ...spec, side: spec.side === 1 ? -1 : 1 };
}

export interface CorpsePose {
  readonly pitch: number;
  readonly roll: number;
  readonly yawOffset: number;
  readonly drop: number;
  readonly slide: number;
  readonly upperX: number;
  readonly headX: number;
  readonly legLX: number;
  readonly legRX: number;
  readonly rightArmX: number;
  readonly rightArmZ: number;
  readonly supportArmX: number;
  readonly supportArmZ: number;
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const smooth = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

export function corpsePose(spec: FallSpec, tSeconds: number): CorpsePose {
  const t = Math.max(0, tSeconds);
  const { side, headshot } = spec;
  const impact = headshot ? HEADSHOT_IMPACT_SECONDS : IMPACT_SECONDS;
  const flinchTime = headshot ? HEADSHOT_FLINCH_SECONDS : FLINCH_SECONDS;
  const flinch = Math.sin(Math.PI * clamp01(t / flinchTime)) ** 2;
  const topple = clamp01((t - flinchTime / 2) / (impact - flinchTime / 2));
  const settle = smooth((t - impact) / (SETTLE_SECONDS - impact));
  const rebound = clamp01((t - impact) / (SETTLE_SECONDS - impact));
  const bounce = Math.abs(Math.sin(2 * Math.PI * rebound)) * (1 - rebound) ** 3;
  const buckle = smooth(t / BUCKLE_SECONDS) * (1 - settle);
  const pitch = side * (Math.PI / 2 * topple ** 2 - 0.10 * bounce);
  const roll = spec.roll * smooth(topple);
  const upperX = side * (TORSO_FLINCH_RAD * flinch - 0.17 * buckle + 0.025 * settle);
  const headX = side * ((headshot ? HEADSHOT_FLINCH_RAD : HEAD_FLINCH_RAD) * flinch + 0.17 * bounce - 0.08 * settle);
  const legBend = (0.92 - 0.70 * topple) * buckle;
  const legLX = side * (legBend - 0.17 * settle);
  const legRX = side * (legBend + 0.14 * buckle - 0.13 * settle);

  // Project the body boxes onto world Y, with the hip as origin. The lowest
  // corner sets the hip height as weight shifts from the boots to the torso.
  const x = Math.cos(pitch) * Math.sin(roll);
  const y = Math.cos(pitch) * Math.cos(roll);
  const z = -Math.sin(pitch);
  const minY = (angle: number, lower: number, upper: number, halfWidth: number, front: number, back: number): number => {
    const vertical = y * Math.cos(angle) + z * Math.sin(angle);
    const depth = z * Math.cos(angle) - y * Math.sin(angle);
    return Math.min(lower * vertical, upper * vertical) - Math.abs(x) * halfWidth + Math.min(front * depth, back * depth);
  };
  const neckY = (AVATAR_HEAD_Y - AVATAR_HIP_Y) * (y * Math.cos(upperX) + z * Math.sin(upperX));
  const floor = Math.min(
    minY(upperX, -2, AVATAR_HEAD_Y - AVATAR_HIP_Y, 17.5, -9.5, AVATAR_BACK_FACE_UNITS),
    neckY + minY(upperX + headX, 0, HEAD_TOP_UNITS - AVATAR_HEAD_Y, 7.5, -8.6, 7.5),
    -AVATAR_LEG_OFFSET * x + minY(legLX, -AVATAR_HIP_Y, 0, 5, -8, 5),
    AVATAR_LEG_OFFSET * x + minY(legRX, -AVATAR_HIP_Y, 0, 5, -8, 5),
  );
  const hipHeight = -floor + BOUNCE_HEIGHT_UNITS * bounce;
  const armRelease = smooth(topple);
  const armFlop = 0.22 * bounce;
  return {
    pitch, roll, yawOffset: spec.twist * smooth(topple),
    drop: AVATAR_HIP_Y * y - hipHeight,
    slide: spec.slide * smooth(t / SETTLE_SECONDS),
    upperX, headX, legLX, legRX,
    rightArmX: (-side * 1.55 + 0.12) * armRelease + armFlop - (side === 1 ? 0.19 * settle : 0),
    rightArmZ: 0.65 * armRelease - 0.14 * settle,
    supportArmX: (-side * 1.55 + 0.16) * armRelease - armFlop - (side === 1 ? 0.22 * settle : 0),
    supportArmZ: -0.83 * armRelease + 0.18 * settle,
  };
}
