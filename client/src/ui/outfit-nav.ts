import { NO_OUTFIT, type OutfitId, isOutfitId } from '@calindra-strike/shared';

/** One full turn of the figure takes this long (seconds). */
export const TURN_SECONDS = 20;
/**
 * The figure looks along -z, so the camera (on +z) sees its back at yaw 0. The figure starts turned half a turn plus
 * 0.6 rad (about 34 degrees), a three quarter view with the face towards the viewer (radians).
 */
export const START_YAW_RAD = Math.PI + 0.6;

/** Largest frame step counted, so a stall (a hidden tab, a slow frame) does not jump the figure. */
const MAX_STEP_S = 0.1;

/**
 * Seconds from the last frame to this one. The first frame's timestamp can be older than the moment the loop started, and
 * a negative step would run the figure's pose blends backwards, into a crouch, so the step is never below zero.
 */
export function previewStepSeconds(nowMs: number, lastMs: number): number {
  return Math.min(MAX_STEP_S, Math.max(0, (nowMs - lastMs) / 1000));
}

export function turnRadPerSecond(): number {
  return (2 * Math.PI) / TURN_SECONDS;
}

/** Angle between where the figure looks and the camera, for a yaw (radians, 0 = facing the camera). */
export function faceAngleToCamera(yawRad: number): number {
  const lookZ = -Math.cos(yawRad);
  return Math.acos(Math.min(1, Math.max(-1, lookZ)));
}

export type OutfitArrow = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

const ARROWS: ReadonlySet<string> = new Set<OutfitArrow>(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

export function isOutfitArrow(key: string): key is OutfitArrow {
  return ARROWS.has(key);
}

/** The shelves of the outfit screen, top to bottom. */
export type ShelfGroup = 'house' | 'nordic' | 'christmas' | 'tools';
export const SHELVES: readonly { readonly group: ShelfGroup; readonly title: string }[] = [
  { group: 'house', title: 'Da casa' },
  { group: 'nordic', title: 'Nórdicos' },
  { group: 'christmas', title: 'Natal' },
  { group: 'tools', title: 'Ferramentas' },
];

/** The shelf an outfit stands on. An outfit without a group stands on the house shelf. */
export function shelfOf(outfit: object): ShelfGroup {
  const group = 'group' in outfit ? outfit.group : undefined;
  return group === 'nordic' || group === 'christmas' || group === 'tools' ? group : 'house';
}

/** A card's centre on screen. */
export interface CardPoint {
  readonly id: OutfitId;
  readonly x: number;
  readonly y: number;
}

/**
 * The card an arrow key goes to, as the eye sees the screen: the nearest card in that direction, where a card straight
 * ahead counts as nearer than one off to the side. Stays on the current card when there is none that way.
 */
export function nearestOutfit(points: readonly CardPoint[], current: OutfitId, arrow: OutfitArrow): OutfitId {
  const from = points.find((p) => p.id === current);
  if (!from) return current;
  const horizontal = arrow === 'ArrowLeft' || arrow === 'ArrowRight';
  const sign = arrow === 'ArrowLeft' || arrow === 'ArrowUp' ? -1 : 1;
  let best: { id: OutfitId; score: number } | null = null;
  for (const p of points) {
    if (p.id === current) continue;
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    const along = sign * (horizontal ? dx : dy);
    if (along <= 0) continue;
    const score = along + 2 * Math.abs(horizontal ? dy : dx);
    if (!best || score < best.score) best = { id: p.id, score };
  }
  return best?.id ?? current;
}

/** What the preview's renderer is created with, from a quality tier and the screen's device pixel ratio. */
export interface PreviewRenderOptions {
  readonly antialias: boolean;
  readonly shadows: boolean;
  readonly pixelRatio: number;
}

/** The performance tier (no antialiasing, no shadows, pixel ratio capped at 1) comes from its profile, not from a tier name. */
export function previewRenderOptions(profile: { readonly antialias: boolean; readonly shadows: boolean; readonly maxPixelRatio: number }, devicePixelRatio: number): PreviewRenderOptions {
  return { antialias: profile.antialias, shadows: profile.shadows, pixelRatio: Math.min(devicePixelRatio || 1, profile.maxPixelRatio) };
}

/** The outfit a saved setting opens on: the plain soldier when nothing valid was saved. */
export function startingOutfit(saved: unknown): OutfitId {
  return isOutfitId(saved) ? saved : NO_OUTFIT;
}

/** True when the named map is a Christmas one, where the kit is drawn from the name and the chosen outfit does not show. */
export function isFestiveMap(mapName: string, maps: readonly { readonly name: string; readonly festive?: true }[]): boolean {
  return maps.some((map) => map.name === mapName && map.festive === true);
}
