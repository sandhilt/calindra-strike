/** Hit zones of a player's hitboxes (`hitboxes` in sim.ts). Kept apart from sim.ts so shield.ts can use them without a cycle. */
export const ZONE_HEAD = 0;
export const ZONE_BODY = 1;
export const ZONE_LEGS = 2;
export const ZONE_MULT = [4, 1, 0.75];
