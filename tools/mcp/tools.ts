import { BUY_ITEMS, CHAT_MAX_LEN, NO_OUTFIT, OUTFITS, type OutfitId, MAX_ARMOR, PRIMARY_CHOICES, isBuyItem, GOLD_DAMAGE_MULT, LUNCH_USE_RADIUS_UNITS, PRONE_SWITCH_TICKS, SLIDE_MIN_SPEED, SLIDE_STAMINA_COST, SLIDE_TICKS, STAMINA_MAX, STAMINA_RESUME, TICK_MS, RADIO_MENUS, RADIO_MENU_IDS, WEAPON, radioLineAt, radioMenuById, weaponDef, type WeaponId } from '../../shared/src/index.ts';
import { result, failure, type McpTool } from './jsonrpc.ts';
import type { GameSession } from './session.ts';
import { LEAN_SIDES, WEAPON_SLOT_REQUEST, type LeanSide, type WeaponSlot } from './actions.ts';
import { BUY_AGENT_WEAPONS } from './view.ts';
const isLeanSide = (side: unknown): side is LeanSide => LEAN_SIDES.some((s) => s === side);
const isWeaponSlot = (slot: string): slot is WeaponSlot => Object.hasOwn(WEAPON_SLOT_REQUEST, slot);
const HAMMER = weaponDef(WEAPON.HAMMER);
const HEAVY_SWING = HAMMER.heavy ?? { damage: HAMMER.damage, ticks: HAMMER.fireTicks };
const seconds = (ticks: number): number => Math.round((ticks * TICK_MS) / 10) / 100;
type Args = Record<string, unknown>;
const number = (a: Args, k: string, min = -Infinity, max = Infinity, integer = false): number => {
  const v = a[k];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max || (integer && !Number.isInteger(v)))
    throw new Error(`Invalid ${k}`);
  return v;
};
const boolean = (a: Args, k: string): boolean => {
  const v = a[k];
  if (typeof v !== 'boolean') throw new Error(`Invalid ${k}`);
  return v;
};
const string = (a: Args, k: string, max: number, fallback?: string): string => {
  const v = a[k] === undefined ? fallback : a[k];
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max) throw new Error(`Invalid ${k}`);
  return v.trim();
};
const loadout = PRIMARY_CHOICES.map(weaponDef);
const primarySchema = { type: 'string', enum: loadout.map(({ key }) => key) };
const outfit = (a: Args): OutfitId => {
  if (a.outfit === undefined) return NO_OUTFIT;
  const index = OUTFITS.findIndex(({ key }) => key === a.outfit);
  if (index < 0) throw new Error('Invalid outfit');
  return index;
};
const primary = (a: Args): WeaponId => {
  if (a.primary === undefined) return WEAPON.RIFLE;
  const choice = loadout.find(({ key }) => key === a.primary);
  if (!choice) throw new Error('Invalid primary');
  return choice.id;
};
interface Definition {
  name: string;
  description: string;
  properties: Record<string, object>;
  required?: string[];
  run: (s: GameSession, a: Args, code: string) => unknown;
}
export const toolDefinitions: Definition[] = [
  {
    name: 'join',
    description:
      `Join the game. Defaults are agent, the Forja R7 key rifle, color 0 and no outfit. The primary enum comes from the weapon loadout table. Pistols come from ZupoCoin purchases. outfit is one of ${OUTFITS.map(({ key }) => key).join(', ')}: the look worn over the soldier (none is the plain uniform). On the Christmas map the festive kit picked from the name wins, so outfit has no effect there. Repeated joins return your current state.`,
    properties: {
      name: { type: 'string', maxLength: 16 },
      color: { type: 'integer', minimum: 0, maximum: 11 },
      primary: primarySchema,
      outfit: { type: 'string', enum: OUTFITS.map(({ key }) => key) },
      code: { type: 'string', maxLength: 64 },
    },
    run: (s, a, code) => {
      const c = a.code === undefined ? code : a.code;
      if (typeof c !== 'string' || c.length > 64) throw new Error('Invalid code');
      return s.join({
        name: string(a, 'name', 16, 'agent'),
        color: a.color === undefined ? 0 : number(a, 'color', 0, 11, true),
        primary: primary(a),
        outfit: outfit(a),
        code: c,
      });
    },
  },
  {
    name: 'leave',
    description: 'Disconnect and stop all inputs.',
    properties: {},
    run: (s) => {
      s.close();
      return { phase: 'closed' };
    },
  },
  {
    name: 'get_state',
    description:
      'Read the match mode, bomb.sites (each label, x, y, z, horizontal radius and distance), bomb.siteLabel (the planted site) and bomb.heightToleranceUnits (from foot height), elimination round state and alive counts in LMS and Gincana, and lead announcements in recent events. While elimination.kind is waiting, the round starts as soon as two players are ready (no countdown). While elimination.kind is playing, endsAt is the round deadline in server milliseconds. At timeout the group with strictly the most survivors wins, and a tie is a draw (including multiple LMS survivors). Read your own stance (you.stance stand, crouch or prone; you.ducked is true for both low stances), sprinting, sliding, stamina (0 to 1; at 0 you are winded until it refills) winded (the meter emptied; no sprint until it refills) and lean (-1 left to 1 right; you set them with the sprint, slide, lean and prone tools, you.actions echoes what you asked for), you.slots (names of the primary, secondary, hammer and last weapon; pistol aliases secondary), you.gold (whether your primary is a purchased golden variant), you.jammed and you.jamRaps (the gun in hand is jammed, and the raps it still needs; 0 when it works, see fire), you.shield (carried indicates the Svalinn Firewall is your primary, raised reports its effective pose; use zoom(0) and equip a pistol to shoot), you.inLava (your feet stand in lava or in the volcano flood: it burns about 40 health a second, armour does not help, and a jump clear of the rock stops it; the bots and hunt route around lava, and no spawn or airdrop lands in it), economy (spendable balance, quoteFactor held for balanceStepMs with secondsToNextBalanceUpdate, buyWindowSecondsLeft, the quote, and pistol and primary offers in economy.weapons, with goldPrice null for pistols), you.aiming (effective aim down sights), you.zoom (effective level), you.maxZoom (1 for ADS and the Vidar AUG and Odin SG scopes, 2 for snipers, 0 for hammer), timeOfDay (the light of the map: phase day, afternoon or night, the phase it is blending into and how far, 0 to 1; a look only, sight and sound do not change; during a zombie process round it is the light of that round: the calm day, then dusk to night from the first rise), tsunami (in zombie process, a Tsunami de Zumbis, a wave of extra one-life zombies named fork() #N: state warning until it hits or wave while it lasts, and secondsLeft; null otherwise; survivors should get somewhere closed, zombies join in and are back in 3 s), weather (Forja, Forja: Vulcão and Escritório: climate id, label, next, blend and visibilityUnits, the fog range in units. Fog limits bot and hunt sight. On the Forja and the Escritório, thicker open-ground snow makes players and bots coast. The field is null on other maps), scene (crosshair facing, visible cover, known doors/stairs, landmarks with name, pos [x,z] and floor y, nearby sprays), perceived players, lastSeen positions, scores (in team modes score.teams are the team scores, and score.realms names the two sides as sides[0] and sides[1] and your own as mine; the realms are fixed for the match), debug defusion bomb (role, home and sites with coordinates and floor names, carrier/defuser, Black Friday flag, fuse, solid stand, timer and progress), ctf.delivery (current shared destination name, x, y, z and floor in Eu Entrego, changes after each capture), ctf.express (secondsLeft and capturePoints during Entrega Expressa, null while off), eruption (on the Forja: Vulcão, the phase quiet, warning or flood, secondsLeft in it, and safe: true when you stand above the flood line or it is quiet; null on other maps), flags (state, carrier, position, floor name, distance/bearing; on Shopping Valhalla the backpacks are on the Mirante), hora de almoçar (role and rules, seconds left, seated count, each colleague with state, leader, distance/bearing and whether it is in USE reach, restaurants nearest first), you.floor (the named floor you stand on, null on one-level maps), airdrops (weapon name and whether the crate has landed), loot (in LMS, Gincana and the ZupoCoin modes, the bags a fallen player left on your floor within 600 units, nearest first: id, weapon, distance, bearing and reachable; a bag is taken with one press of use, see that tool), lifts (glass lifts nearest first: floors served, whether you are riding, seconds to the top, how to ride), base (on a map with doors, the Base Militar: power and blackoutSecondsLeft, cardsHeld and cardsLying (each card by name, the spot it was last seen at, and whether you can reach it; cartão Sandbox opens the locked room of Ring 1), rewards (your buffs, carried reactor items, the reactor, and sandbox, while the Sandbox is stirred or you are on its floor: state asleep, game, awake or soothed, consoleDistance, secondsLeft and, for its player, hits, misses, the stirring tube and creature and the lamp tube and creature), use (the place a USE press would work now, what it would do and the refusal reason, null when nothing applies), lift (each called cab: floors, atFloor, moving, riding), hazards (on the Base Militar: running, the hazards that run now (fire, spill, flood, quake, rubble, shock, duct, accident, nitrogen, mine, lightning, lava), nearest first, each with where (a room name or null), secondsLeft (the fire and spill seals and the mine fuses; null otherwise), distance and bearing; minesNear, the live land mines within 400 units of you, nearest first, with distance and bearing; sealedRoom, the room you stand sealed in with its secondsLeft, the nearest duct (the way out); meters, your airSeconds under water, dose and cold percent, null at rest), escape (on the Base Militar in a zombie process round: missing, the first thing a survivor still needs in order (reboot, call, satellite, repair, fuel, civilians, board), helicopter phase and takeOffInSeconds, satellite down and reason, fuelPercent, civiliansLeft, carried parts and can, rebooted; zombies get no missing line), use (the nearest USE place of the base, the escape and the hazards together: system base, escape or hazard, place, answer and distance; a tie goes to the base, then the escape, and a hazard place wins only when nearer than both), supplies (supply stands nearest first: floor, ready or seconds until they refill, inReach, blackFriday (the box is the black and gold one, 200 health and 200 armour, and changes now and then) and youNeedIt) Carrapeta Dourada (holder, hold timer holdSecondsLeft, dropped position and reroll timer, frenzy timer and your points), your magazine capacity, halved ammunition and infinite reserve, and recent events/chat including kills (firstBlood true on the first enemy kill of a round, the one announced as "primeiro abatido"; a round is a live match, or each elimination, debug defusion or lunch round; noScope true when a sniper rifle killed without its scope up), flag, bomb, lunch, Carrapeta, frenzy, blasts and supply actions, and sounds: what you heard since the last read (shot, impact with its material and surface, hurt), each with distance, bearing, intensity 0 to 1 and loudness (loud, medium, faint), loudest first; quieter than 0.08 is not reported. Suppressed shot voices (Heimdall M4 and Hel TMP) use reduced gain and are audible over a shorter distance. Bearing is degrees relative to your facing, positive right. Perception reports sight, sound, team, or sense (in zombie process a zombie knows where every healthy survivor is, through walls); omniscient mode is explicitly labeled. Reading drains events/chat.',
    properties: {},
    run: (s) => s.getState(),
  },
  {
    name: 'move_to',
    description: 'Keep navigating to x,z in game units until another intent is set. Unreachable goals fail. y picks the floor on a multi-floor map (floor heights in get_state lifts.floors and you.floor; default: the height you stand at; with no y, a goal that height cannot reach is tried on the other floors at its x,z the walk reaches, nearest height first, and the note names the floor taken); the pilot uses stairs, escalators and the glass lift by itself, so move_to a point on another floor to change floor. A point inside the glass lift shaft, or whose nearest walkable spot is inside it, is moved to the doorway of that floor (the cab would carry you away) and the reply carries a `note` saying so; the returned intent then has y set to that floor, even if you gave none; a floor with no walkable way out of the shaft fails ("Target is inside the lift shaft and floor y=N has no walkable way out of it"), and if a planted bug desk or crate stands on the doorway the target is then moved off it by the snap below, measured from the doorway, with both sentences in the note joined by "; ". The note also stays on get_state you.intent while this move_to is the intent, also after you arrive. If you have no living snapshot yet (just joined or changed map, or dead), or you are still skydiving and gave no y, the call waits up to 8 s for a landed living snapshot before checking the goal, then fails saying why: no snapshot yet, dead and waiting to respawn, match on the podium, elimination round not playing, or still skydiving (a goal checked in the air can read as unreachable). Each get_state scene.landmarks entry gives the authored floor as y alongside pos [x,z]; pass that y to move_to to reach the landmark’s floor. For other targets, the floor defaults to yours: a point inside a wall, stair or desk is moved to the nearest standable spot reachable on foot within 160 units (the reply carries intent with the new x, z and y, a note and snapped {from, to, offsetUnits}; with y given only spots on that floor count; never into a lift shaft; not while skydiving without y; the boundary wall of the map counts as solid, so a point outside the map that lies in it is moved inside too). Past that radius, or when y names a floor with no spot near, it fails saying so and lists the floors you can ask for near that x,z as "[y=96 walkable from here; y=208 not reachable on foot from here]" (retry with a walkable one; a floor the call would refuse as the wrong floor or as solid is not listed). A point outside the map with no solid and no ground within 72 units (beyond the outer face of the wall) fails as unreachable ("outside the map or in lava" in the message); one with a ground node within 72 units but a y of another floor fails as "No floor near y=N at that x,z (the nearest is at y=M)"; one in the wall with no spot within 160 units on the asked floor gets the solid refusal. A landmark at the centre of a map is a solid object (the Bigorna core, the kitchen island, the fountain): move_to goes to the spot beside it. A later intent (hunt, stop, aim, another move_to) cancels a waiting move_to.',
    properties: { x: { type: 'number' }, z: { type: 'number' }, y: { type: 'number' } },
    required: ['x', 'z'],
    run: (s, a) => s.setIntentWhenReady({ kind: 'moveTo', x: number(a, 'x'), z: number(a, 'z'), ...(a.y === undefined ? {} : { y: number(a, 'y') }) }),
  },
  {
    name: 'attack',
    description: 'Attack a currently perceived enemy. Losing perception ends the intent; use lastSeen and move_to to search. A target nobody can hurt (spawn protection, lift cab) is not shot; the intent ends after 2.5 s of that (ended: true) so you can pick another.',
    properties: { target_id: { type: 'integer', minimum: 0 } },
    required: ['target_id'],
    run: (s, a) => s.setIntent({ kind: 'attack', targetId: number(a, 'target_id', 0, 2 ** 31, true) }),
  },
  {
    name: 'aim',
    description:
      'Free aim. Hold the crosshair on a world point (x, y, z; y is height, a floor point is y 0) or at an angle (yaw_deg as in get_state yawDeg, pitch_deg positive up), with the pilot standing still. Returns the angles and expect, the material and surface a shot from here would hit. Pair with fire to shoot walls, crates and the floor. Any move_to, attack, hunt or stop gives the view back to the pilot.',
    properties: {
      x: { type: 'number' },
      y: { type: 'number' },
      z: { type: 'number' },
      yaw_deg: { type: 'number' },
      pitch_deg: { type: 'number' },
    },
    run: (s, a) => {
      const point = a.x !== undefined || a.y !== undefined || a.z !== undefined;
      const angle = a.yaw_deg !== undefined || a.pitch_deg !== undefined;
      if (point === angle) throw new Error('Give either x, y and z, or yaw_deg and pitch_deg');
      return point
        ? s.aim({ x: number(a, 'x'), y: number(a, 'y'), z: number(a, 'z') })
        : s.aim({ yawDeg: number(a, 'yaw_deg'), pitchDeg: number(a, 'pitch_deg') });
    },
  },
  {
    name: 'fire',
    description:
      `Hold the trigger for ms (default 150, 50 to 5000) where the crosshair points; use aim first. Firing keeps effective ADS raised. A fresh press fires one shot with a semi-automatic gun. With Skuld G18 or Freyr F2, this tool sends fresh presses throughout the request, so a longer call can fire several bursts of up to three rounds. Automatic guns repeat at their firing cadence. With the hammer in hand a plain fire is the light swing (the left mouse button) and heavy: true is the heavy swing (the right mouse button): ${HEAVY_SWING.damage} damage instead of ${HAMMER.damage}, one swing every ${seconds(HEAVY_SWING.ticks)} s instead of ${seconds(HAMMER.fireTicks)} s, same reach. heavy is rejected for any other weapon, and switching weapons cancels it. A jammed gun (get_state you.jammed) fires nothing: fire then taps the trigger once every 6 commands, each tap a rap that counts down you.jamRaps, and it can fire again after the jam clears. The hammer swings through a jam. The pilot stays idle after aim or stop, so nothing else fires. Shots and their impacts then show up in get_state sounds (your own hammer swings make no sound there).`,
    properties: { ms: { type: 'number', minimum: 50, maximum: 5000 }, heavy: { type: 'boolean' } },
    run: (s, a) => s.fire(a.ms === undefined ? 150 : number(a, 'ms', 50, 5000), a.heavy === undefined ? false : boolean(a, 'heavy')),
  },
  {
    name: 'hunt',
    description: 'Hunt perceived enemies, including all rivals in LMS and the opposing team in Gincana. Waits through elimination pauses and resumes on the next round; pursue CTF backpacks and carry the rival backpack to ctf.delivery once your own backpack is home, debug defusion objectives (pick up, plant and defuse with USE, laptop starts at the attacking base (the Mirante on Shopping) and plants at the site A or B its id picks: the two ground-floor discs of the defending team on Shopping Valhalla and its Natal variant, or the two open-floor discs of Forja, Forja: Vulcão and Escritório) and hora de almoçar by team role (attackers call colleagues with USE and lead them to a restaurant, defenders chase the leader), and Carrapeta Dourada (walk over the dropped objective or chase its perceived holder, respecting the combat rule: while someone holds it only the holder and whoever shoots them can hurt each other). Otherwise roam toward airdrops, shop and room interiors or random nodes until an enemy is perceived, and walk to a full supply stand (Shopping Valhalla, Mirante) when hurt or low on ammunition, riding escalators and the glass lift. On a map that erupts, when the warning sounds the pilot walks to a standing place above the lava (get_state eruption.safe) and shoots from there until the flood ends, and a pilot caught on the floor heads for the nearest one. After taking damage, the pilot may draw the hammer and charge a nearby enemy with light swings. Persists across respawns and map changes (it resumes by itself when you spawn on the new map); move_to and attack end on a map change.',
    properties: {},
    run: (s) => s.setIntent({ kind: 'hunt' }),
  },
  {
    name: 'stop',
    description: 'Stop moving and firing while remaining connected.',
    properties: {},
    run: (s) => s.setIntent({ kind: 'idle' }),
  },
  {
    name: 'wait',
    description: 'Wait 100 to 5000 ms while the pilot keeps playing, then read state and drain events/chat. The wait ends early when the volcano sounds its warning or floods (get_state eruption.phase), so a player on foot has the time to climb: read get_state eruption.safe after it.',
    properties: { ms: { type: 'number' } },
    required: ['ms'],
    run: async (s, a) => {
      s.requirePlaying();
      const ms = Math.max(100, Math.min(5000, number(a, 'ms')));
      await s.waitOrUrgent(ms);
      return s.getState();
    },
  },
  {
    name: 'use',
    description: `Hold USE while stationary inside either active plant disc to plant, next to the laptop to defuse, or in hora de almoçar to call the waiting colleagues within ${LUNCH_USE_RADIUS_UNITS} units (attackers only). In LMS, Gincana and the ZupoCoin modes, a bag a fallen player left (get_state loot, reachable true) is taken with one fresh press, and a bag in reach comes before the bomb and the colleagues (step away from it to plant or call); a bag lies 10 seconds by default (the server sets it), less if an LMS or Gincana round ends first, and holds the standard gun, never the golden one: the rounds your primary has room for, or a swap to its gun (you keep your old gun in the bag); the call returns took or interrupted with a reason, and waits at most 1000 ms. Objective use suppresses ADS until the hold ends. Defuse within reach of any side or corner of the solid desk. On the Base Militar USE answers the one place get_state base.use names: the nearest of the doors and cards, the reboot terminal, the escape, the hazards (the breakers that cut a loose cable, the flood valve, the rubble to dig) and the rewards (a locker, cache, boon, reactor item or the tank/core station), a tie going to the system read first, and a game you are in (the reactor needle or the Escalonador) comes before anything. A survivor holds USE at the reboot terminal until the reboot is done (returns rebooted, or interrupted when another survivor takes it). On the escape a survivor presses USE at the turret consoles and restart points, the KERNEL PANIC posts, the satellite dish (one press per step of its alignment, timed on the sweep), parts and fuel cans, the tanks, the helicopter pad (repair, pour, last call) and a civilian (call); get_state base.escape.missing says what the round still needs. A single press on a base place waits at most 1000 ms and returns what the server answered (door, power, escape step or hazard) or refused or denied with a reason. On the Base Militar's rewards a survivor presses USE at a locker, cache, boon, reactor item, or the tank/core station to start or press the needle, and at the Sandbox console to play the Escalonador (get_state base.rewards.sandbox: a lamp visits the tubes while one creature stirs; press while the lamp is on the stirring tube, green: true waits for that moment; 4 hits win, 3 wrong presses or laps lose; returns started, hit, miss, won or lost). The Sandbox door on Ring 1 needs the cartão Sandbox or the root card. Because a tool call takes longer than the needle's green window (~293 to 375 ms including the 100 ms grace), pass green: true while playing the needle to wait until the needle enters the green band (at most ms, default 10000) and then send a single normal USE press; returns hit, miss, sample, stable, or interrupted. Defaults to until the objective changes, at most 10000 ms; returns planted, defused, following (the colleagues that now follow you), a reward outcome, or interrupted with a reason. On Base Militar a reachable field radio is a survivor USE place, ordered after hazards and before rewards. get_state.radio reports the shared support-desk line and your own interference; get_state.zombieTalk reports a line only when the client would hear it on your storey.`,
    properties: { ms: { type: 'number', exclusiveMinimum: 0, maximum: 10000 }, green: { type: 'boolean' } },
    run: (s, a) => s.use(a.ms === undefined ? undefined : number(a, 'ms', 1, 10000), a.green === undefined ? false : boolean(a, 'green')),
  },
  {
    name: 'jump',
    description: 'Jump once. Only works on the ground. Use it for ledges and to get unstuck.',
    properties: {},
    run: (s) => s.jump(),
  },
  {
    name: 'crouch',
    description: 'Crouch (on: true) or stand (on: false). Stays set, also while idle, until changed or you respawn. Crouching is slow but tightens spread and shrinks the hitbox.',
    properties: { on: { type: 'boolean' } },
    required: ['on'],
    run: (s, a) => s.setCrouch(boolean(a, 'on')),
  },
  {
    name: 'zoom',
    description: 'On guns with ADS, 1 holds aim down sights and 0 releases it. It slows movement, tightens spread and ends sprinting. Reload, deploy and objective use interrupt effective aim. The request resumes when those end and clears on a weapon switch, death, respawn or leave. Check you.aiming for effective aim and you.actions.zoom for the request. With a shield carried and a single pistol or the shield in hand, 1 raises it to cover the legs and widen the front arc, and 0 lowers it. The command taps the right button once if the pose needs to change. Firing requires a lowered shield. Read you.shield.raised for the effective pose. For Vidar AUG and Odin SG, choose scope level 0 or 1. For snipers, choose 0 to 2. Read you.maxZoom for the supported level. On Mjölnir, the request overrides automatic scoping until respawn and the scope drops during the bolt cycle and returns by itself. The hammer rejects zoom: its right button is the heavy swing, use fire with heavy: true.',
    properties: { level: { type: 'integer', minimum: 0, maximum: 2 } },
    required: ['level'],
    run: (s, a) => s.setZoom(number(a, 'level', 0, 2, true)),
  },
  {
    name: 'walk',
    description: 'Walk (Alt) while on; stays set until changed or you respawn.',
    properties: { on: { type: 'boolean' } },
    required: ['on'],
    run: (s, a) => s.walk(boolean(a, 'on')),
  },
  {
    name: 'sprint',
    description: `Sprint (on: true) or stop (on: false). Stays set, also while idle, until changed or you respawn, but it only runs while you move forward (move_to, hunt or attack) standing on the ground: speed rises 35 percent and stamina (get_state you.stamina, 0 to 1) drains from full in about 5 s. At 0 you are winded (you.winded) and cannot sprint until it refills to ${STAMINA_RESUME / STAMINA_MAX}, about 6 s from empty to full. Walk (the walk tool wins over sprint), crouch, prone, moving backward, a jump, firing, held ADS (zoom 1 on an ADS weapon), a slide or being winded end the sprint, ending it delays your next shot by about ${Math.round(9 * TICK_MS)} ms, and starting it drops the scope. get_state you.sprinting shows it running. Returns the latched actions and blockedBy, the latched ones that stop the sprint now.`,
    properties: { on: { type: 'boolean' } },
    required: ['on'],
    run: (s, a) => s.sprint(boolean(a, 'on')),
  },
  {
    name: 'slide',
    description: `Slide once, to dive behind cover at speed: a push along your heading for up to ${Math.round(SLIDE_TICKS * TICK_MS)} ms, low and crouched, that costs ${SLIDE_STAMINA_COST / STAMINA_MAX} stamina. It only starts while you sprint on the ground at ${SLIDE_MIN_SPEED} units/s or more with enough stamina, so call sprint(true), run forward (hunt or move_to), wait until get_state you.sprinting is true, then slide. The tool presses crouch for one command, so a latched crouch (crouch on) hides the press: call crouch(false) first. Returns requested true when the last snapshot allows it, or requested false with the reason (not sprinting, too slow, low stamina, in the air, crouch latched); the request is dropped, not queued. Check get_state you.sliding afterwards. A jump, going prone or slowing under 120 units/s ends it. You cannot sprint or lean during a slide.`,
    properties: {},
    run: (s) => s.slide(),
  },
  {
    name: 'lean',
    description: 'Lean the head and gun left or right to peek around a corner, or off to straighten up. Stays set, also while idle, until changed or you respawn. The move eases in over a few ticks and shows in get_state you.lean (-1 left to 1 right). A lean shifts your eye and your head and body hitboxes by up to 18 units, and stops short of a wall beside you. The sim forces it to 0 while you sprint, slide, lie prone or are in the air, and it comes back by itself when that ends. Leaning does not change your aim or movement.',
    properties: { side: { type: 'string', enum: [...LEAN_SIDES] } },
    required: ['side'],
    run: (s, a) => {
      const side = string(a, 'side', Infinity);
      if (!isLeanSide(side)) throw new Error('Invalid side');
      return s.setLean(side);
    },
  },
  {
    name: 'prone',
    description: `Lie down (on: true) or get up (on: false), for low cover and a hitbox about 20 units tall that is hard to hit and steadier to shoot from. Stays set, also while idle, until changed or you respawn. Only works on the ground. Lying down or getting up locks your stance for ${Math.round(PRONE_SWITCH_TICKS * TICK_MS)} ms, a prone player moves at 15 percent speed, cannot jump, sprint, slide or lean, and stands up only where there is headroom. get_state you.stance shows prone when it took. Prone beats crouch if both are on.`,
    properties: { on: { type: 'boolean' } },
    required: ['on'],
    run: (s, a) => s.setProne(boolean(a, 'on')),
  },
  {
    name: 'reload',
    description: 'Reload once (R). Requires a weapon that can reload. Held ADS resumes when the reload ends.',
    properties: {},
    run: (s) => s.reload(),
  },
  {
    name: 'switch_weapon',
    description: 'Switch weapon once: primary (1), secondary (2, with pistol as an alias), hammer (3) or last (Q). Read you.slots.secondary for the carried pistol. Switching clears the ADS request.',
    properties: { slot: { type: 'string', enum: Object.keys(WEAPON_SLOT_REQUEST) } },
    required: ['slot'],
    run: (s, a) => {
      const slot = string(a, 'slot', Infinity);
      if (!isWeaponSlot(slot)) throw new Error('Invalid slot');
      return s.switchWeapon(slot);
    },
  },
  {
    name: 'cycle_weapon',
    description: 'Step the mouse wheel once: next (wheel down) or previous (wheel up) through primary, secondary and hammer, wrapping around. Same effect as switch_weapon with the slot that comes next, without needing to know which weapon you hold. Switching clears the ADS request.',
    properties: { direction: { type: 'string', enum: ['next', 'previous'] } },
    required: ['direction'],
    run: (s, a) => {
      const direction = string(a, 'direction', Infinity);
      if (direction !== 'next' && direction !== 'previous') throw new Error('Invalid direction');
      return s.cycleWeapon(direction);
    },
  },
  {
    name: 'spray',
    description: 'Spray paint the surface in front of you (G), a decal with your colour, on a wall or the floor. You get 10 per spawn, 2 s apart, and the surface must be within 128 units ahead of your crosshair; the server drops it silently otherwise. About one in ten comes out rainbow. get_state scene.facing.spray and scene.sprays show whether it landed, and rainbow: true marks a rainbow one.',
    properties: {},
    run: (s) => s.spray(),
  },
  {
    name: 'choose_loadout',
    description: 'Choose a primary for the next spawn using the enum derived from the weapon loadout table. Locked in a match with the ZupoCoin economy (Eu Entrego, debug defusion and hora de almoçar, where get_state.economy is set): the weapons come from the buy tool there, and this tool refuses. Outside those matches it sets the next spawn.',
    properties: { primary: primarySchema },
    required: ['primary'],
    run: (s, a) => {
      if (s.loadoutLocked()) throw new Error('Loadout is locked in this match: its weapons come from the buy menu. Use the buy tool (get_state.economy.weapons lists the prices).');
      s.send({ t: 'loadout', primary: primary(a) });
      return 'Loadout requested';
    },
  },
  {
    name: 'buy',
    description: `Buy a weapon or armour with ZupoCoin (ZPC). Pass exactly one of: weapon (a key from the weapon enum and get_state.economy.weapons) or item ("armor", the vest: it sets your armour to ${MAX_ARMOR} for the price in get_state.economy.items, which also says whether you still need it; at full armour it is refused as armor-full and nothing is charged; it follows the same modes, window and balance rules as a weapon, and the answer is { item: "armor", bought: true } or bought: false with why). Pistol purchases replace the secondary. It works only where get_state.economy is set (Eu Entrego, debug defusion and hora de almoçar), while you are alive and have landed, while economy.buyWindowSecondsLeft is above zero, and when economy.balance covers the listed price. Pass gold: true on primary offers for the golden variant at goldPrice, with ${Math.round((GOLD_DAMAGE_MULT - 1) * 100)}% more primary hitscan damage. Read you.gold to see if your primary is golden. The purchased weapon is in hand at once with full ammunition. The answer is { weapon, bought: true } (with gold: true for a golden purchase) or { weapon, bought: false, why } where why is server-off, mode, phase, dead, airborne, late, not-for-sale, armor-full, broke, or no-answer when the server did not reply within a second. Server bots buy too, one gun per life after they land.`,
    properties: {
      weapon: { type: 'string', enum: Array.from(BUY_AGENT_WEAPONS.keys()) },
      gold: { type: 'boolean' },
      item: { type: 'string', enum: Object.keys(BUY_ITEMS) },
    },
    required: [],
    run: async (s, a) => {
      if (a.item !== undefined) {
        if (a.weapon !== undefined || a.gold !== undefined) throw new Error('Pass item or weapon, not both');
        const item = string(a, 'item', Infinity);
        if (!isBuyItem(item)) throw new Error('Invalid item');
        return { item, ...(await s.buyItem(item)) };
      }
      if (a.weapon === undefined) throw new Error('Pass weapon or item');
      const name = string(a, 'weapon', Infinity);
      const id = BUY_AGENT_WEAPONS.get(name);
      if (id === undefined) throw new Error('Invalid weapon');
      const gold = a.gold === undefined ? false : boolean(a, 'gold');
      return { weapon: name, ...(await s.buy(id, gold)) };
    },
  },
  {
    name: 'say',
    description: `Send a chat message (up to ${CHAT_MAX_LEN} characters).`,
    properties: { text: { type: 'string', minLength: 1, maxLength: CHAT_MAX_LEN } },
    required: ['text'],
    run: (s, a) => {
      s.send({ t: 'chat', text: string(a, 'text', CHAT_MAX_LEN) });
      return 'Chat sent';
    },
  },
  {
    name: 'radio',
    description: `Send a prepared radio line (CS 1.6 style) to your team only, or to everyone in free-for-all; teammates see it in their feed and hear it, enemies never do. The server drops lines over its spam guard (defaults: 1.5 s between lines, 3 per 10 s) without telling you, so a success here does not mean it was delivered. Menus and lines: ${RADIO_MENUS.map((m) => `${m.id} (${m.keyLabel}): ${m.lines.map((l, i) => `${i + 1} ${l.text}`).join(' · ')}`).join('. ')}. Received lines appear in get_state chat with radio: true.`,
    properties: {
      menu: { type: 'string', enum: [...RADIO_MENU_IDS] },
      line: { type: 'integer', minimum: 1, maximum: 9 },
    },
    required: ['menu', 'line'],
    run: (s, a) => {
      const menu = radioMenuById(string(a, 'menu', Infinity));
      const line = menu && radioLineAt(menu.id, number(a, 'line', 1, 9, true));
      if (!line) throw new Error('Invalid radio line');
      s.send({ t: 'radio', line: line.id });
      return { radio: line.text };
    },
  },
  {
    name: 'lift',
    description: 'Order the called lift of a base with doors (the Base Militar; get_state base.lift lists each cab and its floors). up or down sends the cab one stop from inside it, with the same keys a player has; call sends the cab to the stop nearest you from within 175 units of its shaft. The cab is refused with a reason as an event: "Elevador sem energia" in a blackout, "Zumbi não usa elevador" for zombies, "O elevador está vindo" while it moves, "Já é o térreo" (up at the top) and "Último andar" (down at the bottom), and "Acesso negado" when going down needs a card you do not hold: the yellow card for the stop at Ring 1, the master card for Ring 0. get_state base.cardsHeld and base.cardsLying say which cards you hold or where they lie.',
    properties: { order: { type: 'string', enum: ['up', 'down', 'call'] } },
    required: ['order'],
    run: (s, a) => {
      const order = string(a, 'order', Infinity);
      if (order !== 'up' && order !== 'down' && order !== 'call') throw new Error('order must be up, down or call');
      s.send({ t: 'lift', order });
      return { lift: order };
    },
  },
  {
    name: 'vote',
    description: 'Vote for a next-match option index during podium.',
    properties: { option: { type: 'integer', minimum: 0, maximum: 7 } },
    required: ['option'],
    run: (s, a) => {
      s.send({ t: 'vote', option: number(a, 'option', 0, 7, true) });
      return 'Vote requested';
    },
  },
  {
    name: 'switch_team',
    description: 'Request team 0 or 1 in team deathmatch.',
    properties: { team: { type: 'integer', minimum: 0, maximum: 1 } },
    required: ['team'],
    run: (s, a) => {
      s.send({ t: 'team', team: number(a, 'team', 0, 1, true) });
      return 'Team requested';
    },
  },
];
export function createTools(session: GameSession, code = ''): McpTool[] {
  return toolDefinitions.map((d) => ({
    name: d.name,
    description: d.description,
    inputSchema: {
      type: 'object',
      properties: d.properties,
      required: d.required ?? [],
      additionalProperties: false,
    },
    async call(raw: unknown) {
      try {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
          throw new Error('Arguments must be an object');
        const a = raw as Args;
        if (
          Object.keys(a).some((k) => !Object.hasOwn(d.properties, k)) ||
          d.required?.some((k) => !Object.hasOwn(a, k))
        )
          throw new Error('Unexpected or missing argument');
        session.markPresent();
        return result(await d.run(session, a, code));
      } catch (e) {
        return failure(e);
      }
    },
  }));
}
