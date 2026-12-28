/**
 * Which phone picture a phone or tablet screen shows. Pure, so the choice is tested in Node: a screen takes its picture
 * from its position, so neighbouring phones differ and the same phone always shows the same picture.
 */
export const PHONE_LOOKS = ['phoneScreen0', 'phoneScreen1', 'phoneScreen2', 'phoneScreen3'] as const;
export type PhoneScreenLook = (typeof PHONE_LOOKS)[number];

/** Position of a box's lower corner, in units. */
interface Corner {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** The spacing of the phone grid on a table: about 20 units from one phone to the next along a row, 28 between rows. */
const COLUMN_UNITS = 20;
const ROW_UNITS = 28;

/**
 * The index into `PHONE_LOOKS` for a screen standing at `corner`. The screen's column and row on the table pick it, so the
 * phones next to each other along a row, or one behind the other, always show different pictures.
 */
export function pictureOf(corner: Corner): number {
  const column = Math.round(corner.x / COLUMN_UNITS);
  const row = Math.round(corner.z / ROW_UNITS);
  const picture = (column + 2 * row) % PHONE_LOOKS.length;
  return picture < 0 ? picture + PHONE_LOOKS.length : picture;
}

export function isPhoneScreenLook(look: string): look is PhoneScreenLook {
  return (PHONE_LOOKS as readonly string[]).includes(look);
}
