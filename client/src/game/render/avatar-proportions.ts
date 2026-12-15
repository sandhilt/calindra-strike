// Units shared by player avatars and static figures dressed as players.
export const AVATAR_HIP_Y = 32;
export const AVATAR_TORSO_WIDTH = 24;
export const AVATAR_TORSO_DEPTH = 14;
export const AVATAR_HEAD_Y = 58;
export const AVATAR_HEAD_WIDTH = 14;
export const AVATAR_LEG_OFFSET = 5.5;
/** The dark pack built into an avatar's back: its centre z and depth, so its back face stands at `AVATAR_BACK_FACE_UNITS` behind the avatar's axis. */
export const AVATAR_PACK_Z = 10;
export const AVATAR_PACK_DEPTH = 7;
export const AVATAR_BACK_FACE_UNITS = AVATAR_PACK_Z + AVATAR_PACK_DEPTH / 2;
