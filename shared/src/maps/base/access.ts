import type { BaseAccess, CardSpot } from '../../base/access.ts';

/**
 * The places of the card and power rules, in world units (the preview's raw numbers times K = 1.4, as the spots were
 * authored). Spot names are kept for the docs. Each card kind has its own spots: blue 2, red 2, yellow 4, master 3, sandbox 4.
 */
const CARD_SPOTS: readonly CardSpot[] = [
  { card: 'blue', name: 'no reator', x: 1232, y: 0, z: -366.8, h: 58 },
  { card: 'blue', name: 'no laboratório', x: -1232, y: 0, z: 366.8, h: 58 },
  { card: 'red', name: 'no Ring 3, lado leste', x: 560, y: -200, z: 154, h: 50 },
  { card: 'red', name: 'no Ring 3, lado oeste', x: -560, y: -200, z: -154, h: 50 },
  { card: 'yellow', name: 'no armazém', x: 2184, y: 0, z: 140, h: 50 },
  { card: 'yellow', name: 'no arsenal', x: -2184, y: 0, z: -140, h: 50 },
  { card: 'yellow', name: 'no Ring 2, lado leste', x: 420, y: -420, z: -350, h: 50 },
  { card: 'yellow', name: 'no Ring 2, lado oeste', x: -420, y: -420, z: 350, h: 50 },
  { card: 'master', name: 'no necrotério', x: -168, y: 0, z: 1666, h: 50 },
  { card: 'master', name: 'no Ring 1, lado leste', x: 490, y: -640, z: 280, h: 50 },
  { card: 'master', name: 'no Ring 1, lado oeste', x: -490, y: -640, z: -280, h: 50 },
  // The Sandbox card: nowhere behind a card door, and no ride that asks for a card.
  { card: 'sandbox', name: 'no alojamento oeste', x: -1490, y: 0, z: -1120, h: 50 },
  { card: 'sandbox', name: 'no alojamento leste', x: 1490, y: 0, z: 1120, h: 50 },
  { card: 'sandbox', name: 'no bunker', x: 120, y: 0, z: 200, h: 50 },
  { card: 'sandbox', name: 'no Ring 2, lado oeste', x: -900, y: -420, z: 0, h: 50 },
];

/** Stops of the lift that ask for a card to ride down into them: S3 yellow, S4 master (the comando opens every lift). */
const LIFT_CARDS = [
  { floor: -640, card: 'yellow' },
  { floor: -860, card: 'master' },
] as const;

/** The two panels that restore the power, on the ground floor, as the preview placed them. */
const POWER_PANELS = [
  { x: 1610, y: 0, z: 322 },
  { x: -1610, y: 0, z: -322 },
] as const;

export const BASE_ACCESS: BaseAccess = { cardSpots: CARD_SPOTS, liftCards: LIFT_CARDS, powerPanels: POWER_PANELS };
