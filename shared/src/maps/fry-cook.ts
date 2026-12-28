/**
 * The layout of a food court kitchen's fryers and the fry cook who works them. Pairs of fryers sit one pitch apart, and the cook
 * stands on the platform in front of the middle pair, close enough that each hand reaches one basket's grip. The client's arm
 * and basket motion (client/src/game/render/prop-motion.ts) is derived from these numbers, and its tests check them against
 * the built map.
 */

/** Distance between two fryers along a kitchen (units). */
export const FRYER_PITCH_UNITS = 28;
/** Depth of a kitchen's fryers from the back wall: the centre of each vat (units). */
export const FRYER_Z_UNITS = 17;
/** Height of a vat's top above the platform the cook stands on (units). */
export const FRYER_TOP_UNITS = 34;
/**
 * How far in front of the fryers the fry cook stands (units). From here the arm, 20 units from shoulder to grip, reaches the
 * lowered grip, held over the vat's rim, with the basket on the vat's centre (derived from the arm: see prop-motion.ts).
 */
export const FRY_COOK_STANDOFF_UNITS = 29.7;

/** The hand that works a basket: a fry cook has one hand per basket, the left one on the lower fryer of its pair. */
export type FryHand = 'left' | 'right';
