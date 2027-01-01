/**
 * World units follow the GoldSrc convention (1 unit ~ 1 inch) so movement
 * numbers read like a CS 1.6 server config.
 */
export const PROTOCOL_VERSION = 68;

export const TICK_RATE = 60;
export const TICK_DT = 1 / TICK_RATE;
export const TICK_MS = 1000 / TICK_RATE;
export const SNAPSHOT_EVERY_TICKS = 3; // 20 Hz snapshots
export const CMDS_PER_PACKET_MAX = 12;

// --- movement (sv_* style) ---
export const GRAVITY = 800;
export const MAX_SPEED = 250;
export const ACCELERATE = 5.5;
export const AIR_ACCELERATE = 12;
export const AIR_WISHSPEED_CAP = 30;
export const FRICTION = 4;
// Ground movement tuning on ice (per second).
export const ICE_FRICTION = 1.6;
export const ICE_ACCELERATE = 2.5;
export const STOP_SPEED = 100;
export const JUMP_SPEED = 268.3; // sqrt(2 * 800 * 45) -> 45 unit jump
export const BUNNYJUMP_MAX_FACTOR = 1.2;
export const STEP_SIZE = 18;
export const MAX_VELOCITY = 2000;

export const DUCK_SPEED_MULT = 0.34;
export const WALK_SPEED_MULT = 0.52;
export const PRONE_SPEED_MULT = 0.15;

// --- sprint, stamina, slide, lean and prone (experimental tuning values) ---
/** Sprint runs at this multiple of the weapon's own speed. */
export const SPRINT_SPEED_MULT = 1.35;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_TICK = STAMINA_MAX / (5 * TICK_RATE); // 5 s of sprint from full
/** A sprint that was already running and is now slower than this (units/s, from the last tick) is stalled, a wall in front or standing still, so it costs no stamina. */
export const STAMINA_DRAIN_MIN_SPEED = 20;
export const STAMINA_REGEN_PER_TICK = STAMINA_MAX / (6 * TICK_RATE); // 6 s to refill from empty
/** After the meter empties the player is winded and cannot sprint until it refills to this much. */
export const STAMINA_RESUME = 25;
/** The gun is out of use this long after a sprint ends, like the weapon coming up in a war game. */
export const SPRINT_OUT_TICKS = 9;
export const SLIDE_TICKS = 42; // longest slide, 0.7 s
export const SLIDE_MIN_SPEED = 240; // units/s needed on the ground to start a slide
export const SLIDE_BOOST_SPEED = 330; // units/s cap of the push a slide starts with
export const SLIDE_FRICTION = 1.2; // ground friction while sliding (FRICTION is 4)
export const SLIDE_END_SPEED = 120; // a slide that slows below this units/s ends
export const SLIDE_STAMINA_COST = 20;
/** Sideways reach of the eye at full lean, before a wall shortens it. */
export const LEAN_OFFSET_UNITS = 18;
/** The leaning eye stops this short of a wall, so the view never pokes into it. */
export const LEAN_WALL_MARGIN_UNITS = 6;
export const LEAN_RATE_PER_TICK = 0.14; // lean (-1..1) moves this much per tick toward its target
export const LEAN_HEAD_SHIFT_UNITS = 9; // the head hitbox follows the lean this far: less than the eye and the gun (LEAN_OFFSET_UNITS), so a peek shows the weapon before the body
export const LEAN_BODY_SHIFT_UNITS = 3;
/** Going into or out of prone locks the stance this long, so nobody can stutter between prone and standing. */
export const PRONE_SWITCH_TICKS = 18;
export const PRONE_SPREAD_MULT = 0.8; // on top of the weapon's crouch multiplier

// --- player hull ---
export const PLAYER_RADIUS = 16;
export const STAND_HEIGHT = 72;
export const DUCK_HEIGHT = 36;
export const STAND_EYE = 64;
export const DUCK_EYE = 30;
export const PRONE_HEIGHT = 20;
export const PRONE_EYE = 14;

/** Team kills that end a TDM match early unless TDM_SCORE_LIMIT overrides it (kills, tuning value; 0 = timer only). */
export const TDM_SCORE_LIMIT_DEFAULT = 120;

// --- skydive spawn ---
export const DROP_FALL_SPEED = 560;
export const DROP_DIVE_SPEED = 980;
export const DROP_AIR_SPEED = 520;
export const DROP_ACCEL = 4;
export const SPAWN_PROTECT_TICKS = 90; // 1.5s after landing
export const SPAWN_EXPOSURE_RANGE_UNITS = 1600;
export const SPAWN_EXPOSURE_PENALTY_UNITS = 1600;
/** A landing spot with a living enemy nearer than this (units) loses to any spot that is not (tuning value, units). */
export const SPAWN_MIN_ENEMY_DISTANCE_UNITS = 600;
/**
 * Larger than any spread of spawn scores, so a spot under the floor always loses to one that is not (units). A full room
 * exposes a spot to 63 enemies, which costs 100,800 at SPAWN_EXPOSURE_PENALTY_UNITS.
 */
export const SPAWN_TOO_CLOSE_PENALTY_UNITS = 1_000_000;
/** Lava burns a landed player who stands in it: health lost per second (tuning value, units of health/s). */
export const LAVA_DAMAGE_PER_SECOND = 40;
/** The server applies lava damage once every this many ticks, as one batch of health. */
export const LAVA_BATCH_TICKS = 10;
/**
 * A volcano map draws one eruption per entry, fewer when the match is too short for them. Entry i is the share of the score
 * limit at which eruption i is due even if its drawn time has not come (tuning values, ascending).
 */
export const ERUPTION_SCORE_SHARES = [0.25, 0.6] as const;
/** From the siren to the lava, time to climb onto something (tuning value, seconds). */
export const ERUPTION_WARNING_SECONDS = 10;
/** How long the lava is on the floor, the spread included (tuning value, seconds). */
export const ERUPTION_FLOOD_SECONDS = 16;
/** Share of the flood in which the lava runs from the volcano's foot out to the farthest corner; it covers all of the floor after it (tuning value, seconds). */
export const ERUPTION_SPREAD_SECONDS = 6;
/** The volcano's platform is a square this far from the middle of the map to each side: the lava pours off it and starts at its foot (units). */
export const ERUPTION_BASE_HALF_UNITS = 224;
/** Over 1, the lava leaves the foot of the volcano slowly and gathers speed (exponent of the front's share of the way, tuning value). */
export const ERUPTION_FRONT_EASE = 1.5;
/** Height of the lava over the floor. Under the lowest crate (28 units), so anything a player climbs is safe (units). */
export const ERUPTION_FLOOD_HEIGHT_UNITS = 20;
/** Share of the match in which an eruption may start. */
export const ERUPTION_WINDOW_START = 0.1;
export const ERUPTION_WINDOW_END = 0.9;
/** Match time that must remain after an eruption's flood ends, so it never runs into the match end (seconds, tuning value). */
export const ERUPTION_TAIL_SECONDS = 10;
/** Quiet between two eruptions of one match (seconds, tuning value). */
export const ERUPTION_MIN_GAP_SECONDS = 20;
/** Spawns, airdrops and bot goals keep this far from a lava box's edge, horizontally (units). */
export const LAVA_MARGIN_UNITS = 24;
/** Feet this far under a lava box's bottom still count as standing in it, for float slack on the ground (units). */
export const LAVA_FEET_TOLERANCE_UNITS = 2;
/** Default time without input before an idle player goes back to the lobby (server setting). */
export const IDLE_KICK_SECONDS = 60;
/** Same, during the warmup: players wait there for the match to fill up, so they may stay idle longer. */
export const IDLE_KICK_WARMUP_SECONDS = 300;
/** Default time a player has to confirm "pronto" before going back to the lobby (server setting). */
export const READY_KICK_SECONDS = 180;
export const IDLE_WARNING_LEAD_MS = 10_000; // how long before the idle kick the client warns the player

// --- weapon jams (tuning values, WEAPON_JAM turns them on) ---
export const JAM_CHANCE_PER_SHOT = 0.003; // about one jam per 330 shots from a gun that can jam
export const JAM_RAPS_TO_CLEAR = 6; // fresh ATTACK presses with the gun in hand that clear a jam
export const JAM_RAP_MIN_TICKS = 6; // ticks between two raps (0.1 s), so holding the button does not count

// --- match ---
export const MAX_HEALTH = 100;
export const MAX_ARMOR = 100;
/** Respawn wait in the kill modes, where a death costs only a few seconds (team and free-for-all deathmatch). */
export const RESPAWN_TICKS = 5 * TICK_RATE;
/** Respawn wait in the objective modes (capture the flag, debug defusion, lunch hour), so a death costs more than a detour (tuning value). */
export const RESPAWN_OBJECTIVE_SECONDS = 12;
export const RESPAWN_OBJECTIVE_TICKS = RESPAWN_OBJECTIVE_SECONDS * TICK_RATE;
export const LAGCOMP_MAX_MS = 250;
export const INTERP_DELAY_MS = 100;

export const AIRDROP_FALL_SPEED = 140;
export const AIRDROP_PICKUP_RADIUS = 44;
export const AIRDROP_HALF = 22;

export const NAME_MAX_LEN = 16;

export const ZOOM_SENSITIVITY_RATIO = 1.2; // CS 1.6 default
export const CHAT_MAX_LEN = 100;
/** Minimum gap between two radio lines from one player (CS 1.6 mp_radio_timeout), so the menu cannot be spammed. */
export const RADIO_COOLDOWN_MS = 1500;
export const RADIO_COOLDOWN_TICKS = Math.ceil(RADIO_COOLDOWN_MS / TICK_MS);
/** At most this many radio lines per player in any RADIO_WINDOW_MS (0 = no cap). Lines over it are dropped silently. */
export const RADIO_MAX_PER_WINDOW = 3;
export const RADIO_WINDOW_MS = 10_000;

/** Player colours: vivid, readable against the arena palette. Lime is reserved for UI. */
export const PLAYER_COLORS = [
  '#ff5a4e',
  '#ff9f1c',
  '#ffd23f',
  '#3ec1ff',
  '#4f6bff',
  '#a46bff',
  '#ff5fc4',
  '#2ee6c5',
  '#f0f0f0',
  '#ff7a59',
  '#7ce0ff',
  '#c8ff8a',
] as const;

export const BTN = {
  FWD: 1,
  BACK: 2,
  LEFT: 4,
  RIGHT: 8,
  JUMP: 16,
  DUCK: 32,
  WALK: 64,
  ATTACK: 128,
  ATTACK2: 256,
  RELOAD: 512,
  USE: 1024,
  SPRINT: 2048,
  LEAN_LEFT: 4096,
  LEAN_RIGHT: 8192,
  PRONE: 16384, // wants to lie down; the client latches it as a toggle
} as const;
export const BTN_MASK = 32767;

export const SPECTATOR_PICK_MS = 15_000;
export const MAX_SPECTATORS = 16;

export const SPRAYS_PER_SPAWN = 10;
export const SPRAY_COOLDOWN_TICKS = 2 * TICK_RATE; // 2 s
export const SPRAY_EMPTY_BURSTS = [
  { delaySeconds: 0.95, frequencyHz: 4800, durationSeconds: 0.06, gain: 0.1 },
  { delaySeconds: 1.03, frequencyHz: 3900, durationSeconds: 0.045, gain: 0.07 },
  { delaySeconds: 1.17, frequencyHz: 3400, durationSeconds: 0.03, gain: 0.03 },
] as const;
export const SPRAY_RANGE = 128; // world units
export const SPRAY_SIZE = 32; // world units, decal square side
export const SPRAY_RAINBOW_CHANCE = 0.1; // probability a placed spray comes out rainbow (tuning value)
export const CTF_PICKUP_RADIUS_UNITS = 48;
export const CTF_DELIVERY_RADIUS_UNITS = 72;
export const CTF_RETURN_TICKS = 30 * TICK_RATE;
/** A backpack carrier moves slightly slower, sprint and walk included (tuning value, share of the normal speed). */
export const CTF_CARRY_SPEED_MULT = 0.92;
export const EXPRESS_PER_MATCH = 2;
export const EXPRESS_DURATION_SECONDS = 40;
export const EXPRESS_CAPTURE_POINTS = 2;
export const EXPRESS_WINDOW_START = 0.25; // share of match duration
export const EXPRESS_WINDOW_END = 0.75;

export const CTF_ENGAGE_DISTANCE_UNITS = 600;

// --- debug defusion ---
export const PLANT_TICKS = 3 * TICK_RATE;
export const FUSE_TICKS = 30 * TICK_RATE;
export const DEFUSE_TICKS = 7 * TICK_RATE;
/** A dropped bug left on the floor this long hands the round to the other team, like a closed plant window. */
export const BOMB_DROPPED_TICKS = 20 * TICK_RATE;
export const BOMB_DROPPED_MS = (BOMB_DROPPED_TICKS * 1000) / TICK_RATE;
export const PLANT_MS = PLANT_TICKS * TICK_MS;
export const DEFUSE_MS = DEFUSE_TICKS * TICK_MS;
export const FUSE_MS = (FUSE_TICKS * 1000) / TICK_RATE;
export const BOMB_SITE_MIN_SEPARATION_UNITS = 600;
export const BOMB_SITE_RADIUS_UNITS = 160;
export const BOMB_SITE_HEIGHT_UNITS = 24;
export const PLANT_HOLD_MARGIN_UNITS = 12;
/**
 * In debug defusion nobody respawns closer than this (horizontally, from the centre) to any plant site of either team, so a revived
 * defender cannot kill the planter on the spot and a planter never drops next to a site: both sides cross the map. 5 times the site radius; the tightest
 * map (Escritório) still has about a tenth of each team's drop half beyond it, and 1000 would leave it 2%.
 */
export const BOMB_SPAWN_KEEPOUT_UNITS = 800;
export const DEFUSE_RADIUS_UNITS = 64;
export const DEBUG_SCENARIO_COUNT = 8;
/** Share of rounds that turn Black Friday: it switches on at a random moment, and the planted bug burns a shorter fuse. */
export const BLACK_FRIDAY_CHANCE = 0.2;
/** A match without Black Friday gets one at the latest on this round, so every complete match sees it at least once. */
export const BLACK_FRIDAY_GUARANTEE_ROUND = 3;
/** A Black Friday round switches on within this long after the round starts, or at the plant if that comes first. */
export const BLACK_FRIDAY_WINDOW_TICKS = 30 * TICK_RATE;
/** Black Friday is "50% OFF" the fuse: half the normal one. */
export const BLACK_FRIDAY_DISCOUNT_PERCENT = 50;
export const BLACK_FRIDAY_FUSE_TICKS = (FUSE_TICKS * (100 - BLACK_FRIDAY_DISCOUNT_PERCENT)) / 100;
export const BLACK_FRIDAY_FUSE_MS = (BLACK_FRIDAY_FUSE_TICKS * 1000) / TICK_RATE;

export const SALE_SLOT_MS = 3 * 60 * 1000; // tuning value
export const SALE_RIBBON_CHANCE = 0.35; // tuning value
/** The Black Friday gift box of a supply stand (black and gold): health and armour it raises a player to. Lost like any bonus; only another Black Friday box gives it back (see AGENTS.md). */
export const SUPPLY_BLACK_FRIDAY_HEALTH = 200; // tuning value
export const SUPPLY_BLACK_FRIDAY_ARMOR = 200; // tuning value
/** Each stand rolls its box once per slot of this length. */
export const SUPPLY_BLACK_FRIDAY_SLOT_MS = 60 * 1000; // tuning value
/** Chance a slot holds the Black Friday box instead of the usual one. */
export const SUPPLY_BLACK_FRIDAY_CHANCE = 0.2; // tuning value
/** Default time the attackers get to plant before the laptop goes to the other team (server setting, 0 = no limit). */
export const BOMB_PLANT_TIMEOUT_SECONDS = 60;
// The bug rests on square, solid stands, so any quarter turn of the model keeps the same collision box.
// Sized so a player pressed against any corner still reaches it: desk corner within DEFUSE_RADIUS_UNITS,
// crate corner within CTF_PICKUP_RADIUS_UNITS (half size plus PLAYER_RADIUS, along both axes).
export const BOMB_DESK_SIZE_UNITS = 50;
export const BOMB_DESK_HEIGHT_UNITS = 30;
export const BOMB_CRATE_SIZE_UNITS = 32;
export const BOMB_CRATE_HEIGHT_UNITS = 24;

// Hora de almoçar (tuning values)
export const LUNCH_ROUND_TICKS = 90 * TICK_RATE; // a round lasts 90 s, then the food court is full
/** Share of rounds that are a rush hour: the food court fills up this many times faster, so the round is that much shorter (tuning values). */
export const LUNCH_RUSH_CHANCE = 0.4;
export const LUNCH_RUSH_SPEED = 2;
export const LUNCH_RUSH_ROUND_TICKS = LUNCH_ROUND_TICKS / LUNCH_RUSH_SPEED;
export const LUNCH_WIN_ROUNDS = 4; // rounds to win the match early
export const LUNCH_USE_RADIUS_UNITS = 80; // how close a rescuer stands to call a colleague with USE
export const LUNCH_WALK_UNITS_PER_TICK = MAX_SPEED / TICK_RATE; // colleagues keep up with a running player
export const LUNCH_FOLLOW_GAP_UNITS = 64; // the first follower stops this far behind its leader
export const LUNCH_FOLLOW_SPACING_UNITS = 44; // each further follower trails this much more
export const LUNCH_TRAIL_STEP_UNITS = 24; // leader positions are kept every this many units walked
export const LUNCH_TRAIL_MAX_POINTS = 240;
export const LUNCH_SEAT_RADIUS_UNITS = 180; // a colleague this close to a restaurant counter sits down
export const LUNCH_SEAT_HEIGHT_UNITS = 48; // ...and on the same floor

// Day cycle (tuning values): the phases follow each other in this order and then start over.
export const DAY_PHASES = ['day', 'afternoon', 'night'] as const;
export type DayPhase = (typeof DAY_PHASES)[number];
/** Length of each phase's slot, its closing transition included: 15 min for the whole cycle. */
export const DAY_SLOT_MS: Readonly<Record<DayPhase, number>> = { day: 7 * 60_000, afternoon: 4 * 60_000, night: 4 * 60_000 };
/** The last stretch of a slot is spent blending into the next phase (tuning value: 2 min, so the light drifts instead of snapping). */
export const DAY_TRANSITION_MS = 120_000;
/** Moon phases in order, one per day cycle, so each night shows the next (tuning: a full lunation takes four cycles). */
export const MOON_PHASES = ['new', 'waxing', 'full', 'waning'] as const;
export type MoonPhase = (typeof MOON_PHASES)[number];
/** Chance that a full-moon night has a lunar eclipse, or a new-moon day a solar one (tuning value). */
export const MOON_ECLIPSE_CHANCE = 0.35;
/** A solar eclipse darkens this stretch in the middle of the day slot (tuning value: 90 s). */
export const SOLAR_ECLIPSE_MS = 90_000;

// Weather tuning. Each slot blends into the next on a seeded schedule. Lightning windows each hold at most one strike.
export const WEATHER_SLOT_MS = 3 * 60_000;
export const WEATHER_TRANSITION_MS = 30_000;
/** Slots in a weather period (32 slots is 1 h 36 min). Each table starts on clear and the seed chooses a starting slot. */
export const WEATHER_PERIOD_SLOTS = 32;
/** The fog far plane never closes below this, so the thickest fog still shows the near side of the yard. */
export const WEATHER_FOG_FAR_FLOOR_UNITS = 900;
/** A dense fog (neblina) closes the air: the far plane and near plane it settles on, in units (tuning values). */
export const WEATHER_FOG_DENSE_FAR_UNITS = 650;
export const WEATHER_FOG_DENSE_NEAR_UNITS = 40;
/** Fog density where the dense fog starts to take over the range, and where it has fully taken it (tuning values, 0..1). */
export const WEATHER_FOG_DENSE_START = 0.5;
export const WEATHER_FOG_DENSE_FULL = 0.85;
/**
 * Share of the fog range (near to far) a bot sees through: at half of it a player still sees the enemy at half its
 * colour, so the bot loses the player a little before the player loses the bot. Dust and a sand-coloured sky take
 * contrast away on top of the fog (tuning value; 0.5 gives about 345 units in the neblina, 485 in the sandstorm).
 */
export const WEATHER_BOT_SIGHT_FOG_SHARE = 0.5;
export const WEATHER_STRIKE_WINDOW_MS = 6_000;
/** Chance that a window holds a strike while its climate has lightning. */
export const WEATHER_STRIKE_CHANCE = 0.6;
/** How many windows back the last strike is looked for; a strike older than this is not shown. */
export const WEATHER_STRIKE_LOOKBACK_WINDOWS = 8;
export const WEATHER_STRIKE_MIN_UNITS = 600;
export const WEATHER_STRIKE_MAX_UNITS = 2400;
/** The loudest the weather sounds (rain, wind, hush, thunder) may reach, in percent of their old full level (WEATHER_VOLUME_MAX; tuning value). */
export const WEATHER_VOLUME_MAX_DEFAULT = 55;
/** Thunder travels this many world units per second, far slower than sound in air, so a strike is heard well after it is seen. */
export const WEATHER_SOUND_UNITS_PER_SECOND = 700;
/** Thunder still rolls this long after its arrival; a strike older than that is not played when a player joins. */
export const WEATHER_THUNDER_TAIL_MS = 2_000;

/** How long the "eliminado" banner stays up after a death before it fades (seconds, tuning; DEATH_BANNER_SECONDS). */
export const DEATH_BANNER_SECONDS = 8;

export const CARRAPETA_PICKUP_TIMEOUT_SECONDS = 20;
/** Share of regular airdrops that carry the Azeitadora, outside Carrapeta Dourada (tuning). */
/** Maps and modes offered in the podium vote, picked with the number keys. */
export const VOTE_OPTION_COUNT = 4;

export const CARRAPETA_AIRDROP_CHANCE = 0.1;
export const CARRAPETA_AIRDROP_RESERVE = 6;
export const CARRAPETA_BLAST_RADIUS_UNITS = 160;
export const CARRAPETA_SELF_DAMAGE_SCALE = 0.35;
export const CARRAPETA_LOOSE_RESPAWN_EXTRA_TICKS = 8 * TICK_RATE; // extra respawn wait for a death while nobody holds the objective (tuning value)
export const CARRAPETA_HEALTH = 200; // health a new holder starts with; it is capped back to MAX_HEALTH when the Carrapeta is lost
export const CARRAPETA_ARMOR = 200; // armour a new holder starts with; it is capped back to MAX_ARMOR when the Carrapeta is lost
export const CARRAPETA_MAX_HOLD_SECONDS = 45; // longest one player keeps the Carrapeta before it drops (tuning value)
export const CARRAPETA_REDRAW_WAIT_SECONDS = 5; // seconds between the hold limit and the redraw (tuning value)
export const BATATA_PER_MATCH = 2; // Batata Quente events every match, one in each equal slice of the window between BATATA_WINDOW_START and BATATA_WINDOW_END
export const BATATA_DURATION_SECONDS = 30;
export const BATATA_WINDOW_START = 0.25;
export const BATATA_WINDOW_END = 0.75;
export const BATATA_DOUBLE_EVERY_SECONDS = 5;
export const BATATA_MAX_MULTIPLIER = 8;
export const BATATA_KILL_POINTS = 3;
export const BATATA_BOUNTY_POINTS = 5;

export const ELIMINATION_WIN_ROUNDS = 5;
export const ELIMINATION_ENTRY_MS = 30_000; // tuning value: how long a round stays open to players who arrive after it began
export const ELIMINATION_PAUSE_MS = 4_000;
export const ELIMINATION_ROUND_MS = 90_000; // tuning value

// --- zombie process (every number here is a tuning value) ---
export const ZOMBIE_CALM_TICKS = 18 * TICK_RATE; // time before the first cough (18 s)
export const ZOMBIE_HORDE_GAP_TICKS = 2.5 * TICK_RATE; // between arrivals (2.5 s)
export const ZOMBIE_DUSK_MS = 70_000; // from day at the first rise to full night
export const ZOMBIE_ESCAPE_ROUND_MS = 8 * 60_000; // from the first rise on maps with an escape point
export const ZOMBIE_SCATTER_UNITS = 620; // opening distance between survivors
export const ZOMBIE_SCATTER_RELAX = 0.8; // multiplier when the opening distance does not fit
export const ZOMBIE_COUGH_AVOID_UNITS = 240; // how close a calm bot gets to the first cougher
/** The survivors hold out this long before the terminal unlocks (ms). */
export const ZOMBIE_SURVIVE_MS = 45_000;
/** Once unlocked, the terminal must be rebooted within this long or the zombies win the round (ms). */
export const ZOMBIE_REBOOT_MS = 30_000;
/** A survivor holds USE at the terminal for this long without a break to reboot it (ticks, 3 s). */
export const ZOMBIE_REBOOT_HOLD_TICKS = 3 * TICK_RATE;
/** How far from the centre of the reboot desk a survivor may stand, horizontally and in height (units). The desk half is 40 by 24. */
export const ZOMBIE_TERMINAL_REACH_UNITS = 96;
export const ZOMBIE_TERMINAL_HEIGHT_UNITS = 24;
/** How close to the escape point a survivor boards, on a map that has one (units). */
export const ZOMBIE_ESCAPE_REACH_UNITS = 96;
export const ZOMBIE_HEALTH = 2000; // health of a zombie, which has no armour
/** Share of the hammer's speed (280 units/s) a zombie walks at, a little slower than a rifle (221): it catches people by numbers and by sprinting. */
export const ZOMBIE_SPEED_MULT = 0.7;
/** Time between two claws, as a multiple of the hammer's (27 ticks): six claws, a full infection, take about 3.4 seconds of contact. */
export const ZOMBIE_SWING_MULT = 1.5;
export const ZOMBIE_RESPAWN_TICKS = 5 * TICK_RATE; // 5 s
/** Share of the round roster to seed with zombies, including the first ill (at least one from two players on). */
export const ZOMBIE_SHARE = 0.6;
/** The horde of a map with an escape is lighter: a round there takes minutes of work far from the terminal (`hordeRules`). */
export const ZOMBIE_ESCAPE_HEALTH = 1000;
export const ZOMBIE_ESCAPE_RESPAWN_TICKS = 30 * TICK_RATE; // 30 s
export const ZOMBIE_ESCAPE_SHARE = 0.4;
/** Health a claw takes from a survivor before armour: low, so the infection (six claws) usually fills before the health runs out. */
export const ZOMBIE_CLAW_DAMAGE = 12;
/** Zombie talk (`zombie-talk.ts`): a line speaks for its length, between the min and max, then a pause before the next. Tuning values from the preview. */
export const ZOMBIE_TALK_LINE_BASE_MS = 1150;
export const ZOMBIE_TALK_LINE_PER_CHAR_MS = 36;
export const ZOMBIE_TALK_LINE_MIN_MS = 1600;
export const ZOMBIE_TALK_LINE_MAX_MS = 3000;
export const ZOMBIE_TALK_GAP_MS = 350;
/** Between two conversations of the whole map: a random wait from the min, up to the min plus the spread (tuning). */
export const ZOMBIE_TALK_COOLDOWN_MIN_MS = 9_000;
export const ZOMBIE_TALK_COOLDOWN_SPREAD_MS = 11_000;
/** When no pair is free to talk, the map looks again after this long (tuning). */
export const ZOMBIE_TALK_RETRY_MS = 2_500;
/** A pair stands this close: at most this far apart, and within this height of each other (units, tuning). */
export const ZOMBIE_TALK_PAIR_UNITS = 520;
export const ZOMBIE_TALK_PAIR_HEIGHT_UNITS = 80;
/** A line is heard and read only by a person this close on the same storey, never through a floor (units, tuning). */
export const ZOMBIE_TALK_AUDIBLE_UNITS = 900;
export const ZOMBIE_TALK_STOREY_UNITS = 110;
/** Tsunami de Zumbis (`zombie-tsunami.ts`): the warning before the wave hits, and how long its extra zombies stay after that (ms). */
export const ZOMBIE_TSUNAMI_WARNING_MS = 8_000;
export const ZOMBIE_TSUNAMI_WAVE_MS = 40_000;
/** Between two zombies of a wave stepping out of the ducts (ms). */
export const ZOMBIE_TSUNAMI_RELEASE_MS = 350;
/** On a map with an escape, the first wave after the first rise, then the time from one warning to the next (ms, each drawn between the two). */
export const ZOMBIE_TSUNAMI_FIRST_MS = [120_000, 180_000] as const;
export const ZOMBIE_TSUNAMI_AGAIN_MS = [150_000, 210_000] as const;
/** Wave zombies per standing survivor, and the smallest and largest wave. */
export const ZOMBIE_TSUNAMI_PER_SURVIVOR = 2.5;
export const ZOMBIE_TSUNAMI_MIN = 6;
export const ZOMBIE_TSUNAMI_MAX = 14;
/** A map without an escape has short rounds: at most one wave, in this share of them, half the size, this long after the first rise (ms). */
export const ZOMBIE_TSUNAMI_SHORT_CHANCE = 0.5;
export const ZOMBIE_TSUNAMI_SHORT_FIRST_MS = [25_000, 40_000] as const;
export const ZOMBIE_TSUNAMI_SHORT_PER_SURVIVOR = 1.25;
export const ZOMBIE_TSUNAMI_SHORT_MIN = 4;
export const ZOMBIE_TSUNAMI_SHORT_MAX = 7;
/** No wave hits within this long of the round's end (ms). */
export const ZOMBIE_TSUNAMI_QUIET_END_MS = 15_000;
export const ZOMBIE_TSUNAMI_HEALTH = 200; // health of a wave zombie, which has one life
/** How long the body of a wave zombie lies before it is removed (ms). */
export const ZOMBIE_TSUNAMI_CORPSE_MS = 2_000;
/** While a wave is on, a zombie of the round's own horde is back this soon, unless its map is quicker still (ms). */
export const ZOMBIE_TSUNAMI_RETURN_MS = 3_000;
/** A wave never takes the room beyond this many bodies. */
export const ZOMBIE_TSUNAMI_ROOM_CAP = 64;
/** A wave comes out of one duct mouth and its nearest neighbours, this many in all. */
export const ZOMBIE_TSUNAMI_MOUTHS = 3;
/** The wave's mouth is at least this far from every survivor, and out of their sight, when the map has such a mouth (units). */
export const ZOMBIE_TSUNAMI_CLEAR_UNITS = 500;
/** The bite of the mode: false turns the infection off, and a claw then only hurts. */
export const INFECTION_ENABLED: boolean = true;
export const INFECTION_CLAW_PERCENT = 18; // what one claw adds to the victim's meter
export const INFECTION_COUGH_TICKS = 12 * TICK_RATE; // from the full meter to the fall
export const INFECTION_FALLEN_TICKS = 4 * TICK_RATE; // on the floor, eyes closed, before rising as a zombie
export const INFECTION_COUGH_SPEED_MULT = 0.6; // share of the normal speed while coughing on their feet
export const INFECTION_COUGH_FIRST_GAP_TICKS = 3.2 * TICK_RATE; // between the first two coughs
export const INFECTION_COUGH_LAST_GAP_TICKS = 0.5 * TICK_RATE; // between the last two
/** Horizontal reach of an antidote cabinet, from its floor point: a step closer than the terminal's (units). */
export const ANTIDOTE_RADIUS_UNITS = 72;
/** A player this much above or below the cabinet's floor is on another floor and cannot reach it (units). */
export const ANTIDOTE_FLOOR_TOLERANCE_UNITS = 40;
/** A cabinet holds one dose, then mixes the next: long enough that nobody waits out a round beside it. */
export const ANTIDOTE_COOLDOWN_SECONDS = 25;
export const ANTIDOTE_COOLDOWN_TICKS = ANTIDOTE_COOLDOWN_SECONDS * TICK_RATE;

// Loot bags: a fallen player's gun and rounds in LMS, Gincana and the ZupoCoin modes (shared/src/loot.ts).
export const LOOT_REACH_UNITS = 72; // tuning value, horizontal distance to a bag's floor point
export const LOOT_REACH_VERTICAL_UNITS = 60; // tuning value, how far above or below the bag a player may stand
export const LOOT_COOLDOWN_TICKS = 30; // tuning value, about 0.5 s between takes so a swap cannot ping-pong
export const LOOT_BAG_CAP = 32; // tuning value, the oldest bag goes when a round exceeds it
export const LOOT_BAG_LIFETIME_SECONDS = 10; // tuning value, how long a bag lies on the floor (an elimination round that ends sooner clears it)
export const LOOT_BAG_LIFETIME_TICKS = LOOT_BAG_LIFETIME_SECONDS * TICK_RATE;
export const LOOT_LIST_RANGE_UNITS = 600; // tuning value, the bags get_state lists
export const LOOT_USE_WINDOW_MS = 1000; // tuning value, the MCP use tool waits this long for a take
export const LEAD_ANNOUNCEMENT_INTERVAL_MS = 45_000;

// ZupoCoin (ZPC) economy, in objective modes only. The quote gently adjusts spendable balances while prices stay fixed.
export const ZPC_START_BALANCE = 800; // default ZPC_START
export const GOLD_DAMAGE_MULT = 1.25; // Golden primary hitscan damage multiplier (tuning).
export const GOLD_PRICE_MULT = 2; // Golden weapon price multiplier (tuning).
export const ECONOMY_MGL_PRICE = 4200; // ZPC for the Azeitadora in the buy menu (tuning: a six-shot launcher with 125 splash damage, priced with the snipers; a holder in Carrapeta Dourada never buys it)
export const ZPC_ARMOR_PRICE = 650; // ZPC for a vest that refills armour to MAX_ARMOR (tuning: about a quarter of the rifle's 2700, as the CS 1.6 kevlar is of the AK)
export const ZPC_BALANCE_CAP = 16000; // default ZPC_CAP
export const ZPC_BUY_WINDOW_SECONDS = 30; // default ZPC_BUY_WINDOW_SECONDS: after a spawn, time to land and still buy
export const ZPC_BALANCE_STEP_DEFAULT_MS = 5000; // default ZPC_BALANCE_SECONDS: the balance factor holds for one such window (tuning value)
export const ZPC_OBJECTIVE_REWARD = 300; // flag capture, bomb plant, bomb defuse: to the player who did it
export const ZPC_ROUND_WIN_REWARD = 3250; // every player of the team that wins a scored round (a capture, a lunch, a bomb round)
export const ZPC_ROUND_LOSS_REWARD = 1400; // every player of the other team
export const ZPC_TEAMKILL_PENALTY = 300; // taken from a player who kills a teammate
export const ZPC_QUOTE_BASE = 500000; // the quote is an integer of six digits (ZPC XXXXXX)
export const ZPC_QUOTE_SWING = 0.6; // the quote moves up to this share of the base either way (tuning value)
export const ZPC_QUOTE_BALANCE_SWING = 0.03; // keeps affordability close to the stored balance
export const ZPC_QUOTE_MIN = 100000;
export const ZPC_QUOTE_MAX = 999999;
export const ZPC_QUOTE_STEP_MS = 4000; // one quote knot every four seconds (tuning value)
export const ZPC_QUOTE_SEED = 0x2c9b1d; // seeds the quote's knots; the same for every server and client
