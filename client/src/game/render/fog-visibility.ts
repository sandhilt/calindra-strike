/**
 * How much of a thing `depthUnits` away the fog lets through, 0 to 1: 1 is clear and 0 fully fogged. It uses the same
 * smoothstep as the three.js fog, so a name tag or marker fades with the bodies it belongs to.
 */
export function fogVisibility(depthUnits: number, near: number, far: number): number {
  const t = Math.min(1, Math.max(0, (depthUnits - near) / (far - near)));
  return 1 - t * t * (3 - 2 * t);
}
