import { ZOOM_SENSITIVITY_RATIO, type WeaponDef } from '@calindra-strike/shared';
import { aimFovFor, aimSensitivityScale, csToVertical, gunHidden, scopeOverlay, verticalToCs, type AimState, type ScopeOverlay } from '../game/render/ads-view.ts';

/** What the aim button does to the debug camera, by the match's own rules. */
export interface AdsView {
  /** The vertical field of view to glide to, in degrees; the explorer's own field of view while nothing is aimed. */
  fov: number;
  /** The full-screen scope over the view, as the match HUD draws it. */
  overlay: ScopeOverlay;
  /** Mouse scale, 1 at the hip: a raised scope turns as slowly as it does in a match. */
  sensitivity: number;
  /** The first-person gun is behind a scope overlay, so it is not drawn. */
  hidden: boolean;
}

/**
 * The camera a weapon asks for at this aim state. `baseFov` is the explorer's own vertical field of view (its **campo de visão**
 * row), which stays the hip view: a weapon never widens it, exactly as `ClientGame.updateCamera` decides it in a match.
 */
export function adsView(def: WeaponDef, aim: AimState, baseFov: number): AdsView {
  const baseCs = verticalToCs(baseFov);
  const zoomed = aim.zoom > 0 && def.zoomFov.length > 0;
  // A scope never widens the view, even under the explorer's narrowest hip field of view (40).
  const zoomCs = zoomed ? Math.min(def.zoomFov[aim.zoom - 1], baseCs) : 0;
  const aimCs = zoomed ? 0 : aimFovFor(def, aim.aiming, baseCs);
  return {
    fov: zoomed ? csToVertical(zoomCs) : aimCs > 0 ? csToVertical(aimCs) : baseFov,
    overlay: scopeOverlay(def, aim),
    sensitivity: zoomed
      ? Math.min(1, (zoomCs / baseCs) * ZOOM_SENSITIVITY_RATIO)
      : aimCs > 0 ? aimSensitivityScale(aimCs, baseCs, ZOOM_SENSITIVITY_RATIO) : 1,
    // Nobody parachutes in the explorer, so only a scope hides the gun.
    hidden: gunHidden(def, aim, false),
  };
}

/**
 * The aim state of the gun the free-flying camera holds: there is no player there to run the simulation, so the aim button alone
 * decides, and a scoped gun opens its first level instead of cycling through them.
 */
export function flyAim(def: WeaponDef, held: boolean, blend: number): AimState {
  return { zoom: held && def.zoomFov.length > 0 ? 1 : 0, aiming: held && def.ads !== undefined, blend };
}

/** The shield stands raised while the aim button is held, the pose the simulation toggles for a carrier in a match. */
export function flyShieldUp(def: WeaponDef, held: boolean): boolean {
  return held && def.shield !== undefined;
}
