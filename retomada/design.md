# Zombie mode: settled design (lead, 2026-12-29, after the 3D preview review). Every number is a tuning value, marked "(tuning)".
Owner's words: "modo zumbi, (processo zumbi) task manager force. objetivo de sobreviver e reiniciar o sistema, mapa com sistema de dutos e alarmes falando que o cachorro que come branch está solto. Tsunami de zumbis é o nome do outro time."

## Teams and roles

- Mode id `zumbi`, label "processo zumbi". Fixed team names in this mode only: team 0 "Task Manager Force" (survivors), team 1 "Tsunami de zumbis". Everywhere names show: HUD, tab, podium, watch controls, spectators, MCP.
- Teams are fixed at the start of the match. Teams change mid-match only through infection (see Infection).
- Survivors: one life per round, the normal kit, 100 health (tuning, unchanged).
- Zombies: hammer in every slot, 2000 health (tuning, was 180), killable, no armour, respawn after 5 s (tuning), never pick up or buy anything, never lower or raise health at a stand.
- Zombie count: max(1, floor(0.6 n)) (tuning). Humans fill the survivors first when bots are present; the split is redone between rounds only. Infection can change the counts inside a round.

## Maps

- Two maps for this mode, both with a `terminal`:
  - **Sala de Servidores** (`servidores`, built in stage A): data centre, duct system people walk through, central reboot terminal at the origin.
  - **Base militar escura** (to build): a dark military base with a nuclear plant look. Labs, danger signs, infirmary, morgue, warehouse, armoury, barracks, watchtowers with searchlights, a tank, army trucks, a helipad, and a bunker terminal. Survivors reboot at the bunker terminal, then leave by helicopter from the roof.
- Assumed (undo if wrong): both maps are in the `zumbi` rotation, and each match uses one map.
- The mode only fits a map with a `terminal`. Each map also serves every other mode it has the data for.

## Round

- `survive` 45 s (tuning), then `reboot` 30 s (tuning) with the terminal open. A survivor holds USE 3 s (tuning) at the terminal, alive, on the ground, in reach; release, leaving, damage or death resets it. One operator at a time.
- Reboot complete unlocks the escape: on the base, the helicopter on the roof can be boarded. The Sala has no helicopter in the design, so its escape is open. The escape window and whether it has its own timer are open too (see questions).
- Both teams start on foot at their base. Zombies respawn on foot out of a spawn mouth: a duct mouth on the Sala, a vent or tunnel mouth on the base, the one farthest from any survivor's sight.
- Alarms: at round start and at the reboot unlock, a siren synthesized at runtime, turning beacons, and Portuguese speech with a caption: "Atenção! O cachorro que come branch está solto!".
- No economy, no airdrops, no loot, no volcano.

## Outcome

Checked in one tick, in this order:
1. No survivor left (dead or infected) -> zombies.
2. A survivor boards the helicopter after the reboot -> survivors.
3. Round clock runs out -> zombies.
- No zombie connected -> void. A round cut by the match clock scores for nobody. First to 5 (tuning). Pause 4 s (tuning).

## Base militar: decided after the first preview

- **Uniforms** (committed, `uniformLook`): camouflage on the Task Manager Force, torn clothes on zombies, lab coats on the staff.
- **Around the base** is a desert with dunes, rocks and cacti. Two mirrored vehicle gates (east and west walls), opened at a panel, lead to a checkpoint and a road.
- **Weather** needs its own pool in `WEATHER_POOLS` (`desert`): clear, rain, storm, snow and sandstorm. All of these climates already exist. Snow lies and builds up through the existing `snow-ground.ts` rule (40 s to a full cover, 150 s to melt), not a new one. A sandstorm cuts sight outside, not indoors.
- **Underground** has four levels. Lifts stop at every level, and sloping crawl ducts join each level to the next. Zombies cannot use lifts (owner): they change level only through the ducts and pipes.
  - S1 (built): pump room and tunnels, with quake rubble, radiation and lava from the floor drains.
  - S2: cooling rooms with liquid nitrogen tanks. A shot or a fault opens a leak: the cloud pushes the air out, slows and then hurts people, and freezes zombies solid, which makes them brittle.
  - S3: radioactive waste and the spent fuel pool.
  - S4: rock cave with the broken cage of the dog that eats branches, and open lava cracks.
- **Mine tunnels** (owner) leave S4 and loop round it: timber frames, rails, carts, two dead ends with radiation.
- **Quake and lava are two events** (owner). Each has its own trigger and timer, and they can overlap or come alone. This replaces "then lava comes up" under Hazards.
- **No standing fires** (owner). This replaces the bonfires of the earlier previews. See "Owner decisions, 2026-12-29".
- **Air traffic**: now and then a pair of fighters or a helicopter with a searchlight crosses the base. Look and sound only.
- **Sala de Servidores** is closed and dark (owner, done in `25622474`): ceiling, emergency strips, red beacons, rack LEDs, and one look for every hour of the day (`MapTheme.indoors`).
- **Station music** (owner). The base gets its own station, "Rádio Quarentena", through the game's speakers, `STATIONS`, `SONGS` and `SPEAKER_SPOTS`. The song row is in `preview/radio/song-entry.ts`. It goes silent in a blackout and drops while the two-way radio talks.
- **Two-way radio with the support desk** (owner). A voice of synthetic babble under static, with a caption. Idle calls, and one short call when an event starts. The lines are in `preview/v16-extra.js`. One voice at a time, so it does not grow with the number of players.
- **Minefield** (owner) in the sand round the walls, clear of both gate roads. Mines go off when a player or zombie steps on them or when shot, and set off close neighbours. The server must own them.
- The map is spread out by 1.4 against the first plan, with "ÁREA RESTRITA" signs.

## Owner decisions, 2026-12-29 (built in the preview, v17)

The rule behind most of these: **nothing burns or leaks for good**. Something breaks, falls, burns or spills, and is then put back where it was. Numbers are tuning values.

- **Searchlights stop at roofs and walls.** The tower lights never reach a closed place.
- **No fire inside a compartment, except in the fire event.** Compartments have sprinklers. The reactor floor has no fire.
- **No bonfires.** Fires come from accidents in the open: a transformer drops off its pole, or a cooling unit drops off an outside wall. It sparks, burns until 22 s, smokes black and then white until 30 s, and goes back up. One accident every 22 to 48 s, near the player.
- **No fire on radiation.** An accident is not picked near an active leak.
- **Drums leak only when they tip over.** The puddle grows, dries from 26 s, and the drum stands up again at 32 s. All drums stand when nothing is happening.
- **Radiation underground** also drips from the ceiling at random (a drop that hits a person adds 7% dose, a puddle lasts 24 s) and weeps down some walls for about 30 s at a time.
- **Radiation spill event**, on the same pattern as the fire: 6 s of warning, the room seals, green runs down the walls, a decontamination shower starts at 21 s, the doors open at 29 s. Fire and spill never run together.
- **Groundwater** in the lowest level: two pools in the S4 cave (half speed) and shallow water in the outer mine tunnels (72% speed). It rises with a floodout.
- **Pallets** with boxes or sacks replace the plain crates, in the yard and on every underground level.
- **The parked helicopter stands still.** The blades wind up over 5 s once people board, and only then does it lift.
- **The helicopter can break or blow up.**
  - Broken: smoke, and a person must repair it on the heliport (7 s, staying close). After 70 s without repair it blows up.
  - Blowing up: 6 s of warning, then fire and black smoke. The wreck is gone after 35 s.
  - Replacement: a person asks for another one over the radio. It arrives 12 s later and lands in 13 s.
  - Nobody can escape while there is no working helicopter.
- **The radio talks now and then**, every 30 to 60 s, plus one short call per event. There are two field radios to use, one by the terminal and one on the heliport.
- **Duct grilles.** Every vent and level duct has a grille at its mouth. Only people can close or open it. Our choice, not the owner's: zombies force a closed one in 25 s, as they do with doors, so that a group cannot lock itself in for good.
- **The ducts to the underground are straight.** One sloping run per level, with no visible steps.

For the game: the accidents, the spill, the helicopter state and the grilles are server state, because they hurt people or change solids. On `desempenho` they keep the fall, the damage and the sign, without smoke particles or real lights.

## Doors and access

- Doors are one of four kinds:
  - **Panel**: opened from a panel on either side.
  - **Key card**: see "Access cards" below.
  - **Sensor**: opens by itself when someone walks up. It opens for zombies too, and fails open in a blackout.
  - **Fire shutter**: normally open, closes when a room seals or a fire starts.
- Zombies break a closed panel or card door in about 25 s (tuning).
- Crawl vents need crouching to pass.

## Hazards

Each hazard is a timeline, a trigger and a damage rule. Numbers are tuning values.

- **Short circuit**: a fuse box shorts by itself now and then, or when shot. 6 s (tuning) of warning, then the room seals for 22 s (tuning) with fire, smoke and sprinklers. Standing people die. Crouching people barely live. Crawl vents stay open as the way out. Zombies inside the room die. Then the doors open again. It doubles as a trap: survivors can lure zombies into a room and short it.
- **Blackout**: all power off for 45 s (tuning) or until someone restores it at a machine house panel. Only emergency lights stay on, some red. Turrets, lifts and panels are dead while it lasts.
- **Floodout**: water fills the underground, the ducts and the vents. It slows everyone. Drowning after 10 s (tuning) without air. A valve in the pump room drains it.
- **Earthquake underground**: the floor shakes, and rubble blocks one tunnel, never both. People can dig the rubble out. Then lava comes up through the floor grates. It reuses the Vulcão lava and `lavaDrain` code, 40 damage a second (tuning), with steel platforms to stand on. Water hardens the lava.
- **Radiation**: a weak zone at the reactor, in the waste store and in the mine dead ends. Strong zones only while something leaks (see "Owner decisions"). The dose climbs with closeness. Only the player's own Geiger counter is heard; other people's dose is silent.
- **Storm**: lightning normally hits the lightning rods. Now and then it hits the ground. Each strike has a 0.9 s glow as warning (tuning), then damage to anyone near (radius and damage open).

## Turrets

- Turrets really shoot. 30 damage a hit (tuning).
- Each side's turrets are switched on or off at a panel of that side. Who a switched-on turret shoots is open (see questions).
- Turrets are dead during a blackout.

## Infection (confirmed by the owner on 2026-12-29, as in the preview)

- A claw hit adds 18% (tuning) to the victim's infection meter.
- At 100% the person coughs for 12 s (tuning), faster and faster. On their feet they move slower. They can still shoot. The infirmary antidote cures them while the meter is not full.
- At 100% the cough ends with a fall: eyes close. After about 4 s (tuning) they rise on the zombie team.
- Dying of anything else does not infect.

## Sound and looks

- **No choir with many players.** Each client plays its own cough. Each client also plays at most the two nearest other coughs, within 420 units (tuning), with at least 0.7 s (tuning) between them. Everyone else only shows the cough in the body animation.
- **Avatar**: the game's own Avatar for everyone, no separate zombie model.
- **Eitri mark** colours by role: red on zombies, green on soldiers and vehicles, white on scientists.

## Layers

Dependency rule from `AGENTS.md`: `shared/` is the domain core and imports nothing else, `server/` is the authority and `client/` only draws. Neither `server/` nor `client/` imports the other.

- **`shared/` (pure timelines, deterministic):**
  - The round phase timers, the reboot hold, the outcome order.
  - The infection meter and its cough timeline (12 s, speeding up).
  - The short-circuit timeline (6 s warning, 22 s seal), the blackout timer, the flood level and the drown timer.
  - The quake and rubble state, the lava level.
  - The radiation dose function of distance, the lightning strike timing (0.9 s glow).
  - Door states, card checks and the zombie door-breaking time (25 s).
  - Unit tests in `shared/test/`.
- **`server/` (`Game`, authority):**
  - Teams and the infection transition, round state machine, reboot progress, escape.
  - Turret targeting and shots, the panel switches.
  - Damage: hazards, lava, drowning, radiation, lightning, claw hits. The server never trusts client-reported damage.
  - Choosing lightning targets (rods or ground) and the spawn mouth.
  - Bot zombies and bot survivors use the same timelines.
- **`client/` (drawing and sound only):**
  - Doors, shutters, sprinklers, smoke, fire, flood surface, lava, glow, emergency lights and beacons.
  - Geiger counter, cough sounds (the nearest-two rule), alarm speech and siren, the Avatar and the Eitri mark colours.
  - Radiation and infection HUD, the caption.

## Protocol

Changes that need protocol fields (the client predicts from its own copy of solids, doors and water):
- Mode id `zumbi`, round phase and timers, reboot progress, escape state.
- Each player's infection meter (own HUD only). Others get a "coughing" flag for the body animation.
- Door states (open, closed, card or panel locked), fuse box and room seal state with time left, blackout state and timer, flood level, rubble, lava level, turret side switch.
- Each player's radiation dose (own only), lightning strike events (position and time for the glow), cough events for the choir rule.
- Helicopter state.
- `PROTOCOL_VERSION` is 64 on this branch (Sala de Servidores). The mode's own incompatible changes go into the same unreleased 64, with its text in `docs/protocol.md` extended.

## Performance tier

- Off on `desempenho`: real lights (emergency red, lightning glow, fire), smoke and sprinkler particles, the flood surface shader, and any extra pass. Each is a column in `QualityProfile` (`client/src/game/render/quality.ts`), `false` on `performance`. The glow on that tier is an emissive sprite or nothing.
- On all tiers (cheap): Geiger counter, coughs, alarm speech and siren, doors, turrets, timelines, the Avatar and the Eitri mark, rubble and lava models that reuse existing code.
- Add a test next to `only the high tier sparkles` in `client/test/`, asserting which tiers have each new feature.

## Order of work

A) Maps: Sala built; Base militar to build. B) Rules, protocol, server. C) Bots. D) Client. E) MCP, docs. B to E start from feat/fecha-negocio (same files, protocol bump after its 63).

## Open questions for the owner

1. Infection: settled, kept as in the preview (claws fill the meter to 100%, the antidote cures).
2. Escape: is the helicopter required to win, how long is the escape window, what is the Sala's escape, and does the round still end on the 45 s + 30 s clock?
3. Turrets: a switched-on turret shoots whom (zombies only, players too), and is 30 a hit right with 2000 health (about 67 hits)?
4. Which maps are in the `zumbi` rotation, and does each match use one map?
5. Lightning: damage and radius for the ground strikes, and how often.
6. Radiation: dose numbers, the damage rate, and whether it hurts zombies.
7. Soldiers and scientists: are they roles of the people in the game, or staff props? Which role do survivors wear for the Eitri mark?
8. Blackout: can zombies restore power at a machine house panel?
9. Short circuit: does the seal hurt zombies outside the room, and do sprinklers count as water for the lava?
10. Earthquake: does rubble ever hit the zombie team's own tunnel, and is the lava timer the same on the base?
11. Zombie count: keep max(1, floor(0.6 n)) when infection changes the counts mid-round?

## Owner decisions, 2026-12-29, afternoon (built in the preview, v18)

Asked for by the owner:

- **Vehicles.** Better jeep and trucks, placed in the base.
- **Shock event.** An event with a risk of electric shock.
- **Civilians must be evacuated.** They board the helicopter, and some of them are underground.
- **Flooded mine.** Some stretches of the mine are under water.
- **Damage icons.** Symbols show which kind of damage the player is taking.
- **Mine lights** can fail or keep blinking.
- **Duct events** with several kinds of damage.

Chosen while building it, still open to change:

- **Shock.** A cable falls from the ceiling, warns for 3 s, then charges the puddle in pulses (1.7 s on, 1.1 s off) until 30 s. Jumping avoids it, the breaker cuts it (moved from a post to the wall fuse box in v19), a blackout stops it and standing water widens it. It also hurts and stuns zombies. Only people work the breaker.
- **Civilians.** Eight scientists, four at ground level and one on each of S1 to S4. They follow the player's footsteps, ducts and lifts included. A zombie on top of one for 2.5 s kills them. The helicopter only leaves with every living civilian aboard, and they get out if it breaks.
- **Flooded mine.** Four dives, two long and two short. The long one takes about 6 s of the 10 s of air. A rope with lights marks the way.
- **Damage icons.** CS 1.6 style column on the left: fire, burn, lava, radiation, shock, lightning, cold, no air, explosion, cave-in, infection. Amber is building up, red takes life.
- **Duct events.** Fire, steam, shock, nitrogen and radioactive dust, 2.6 s of warning, then 1.5 s on and 1.9 s off for 20 s. The gap is long enough to crawl past.
- **Vehicles.** Canvas, tanker, cargo and radar trucks, plus an armed jeep. Camouflage, Eitri mark, 15% larger than before.

## Owner decisions, 2026-12-29, how a round opens (built in the preview, v19)

Asked for by the owner. This changes the round rules above, where both teams start at their base:

- **It starts as a lovely day.** Everything is in order.
- **Players start in random places, apart from each other.**
- **One of them starts to cough, cannot run away, and becomes the first zombie.**
- **Then night falls gradually, and it stays night until the round ends.** The owner said this transition is required.
- **Contamination is a second way to get ill.** A contaminated person falls ill and starts to cough.
- **Better turret console.**
- **More camouflage:** desert, forest, white and blue.
- **The shock breaker is the fuse box the base already had**, not a post standing on the floor.

Chosen while building it, still open to change:

- **Times.** 18 s of calm, 12 s of cough, then 70 s of dusk. No random accident happens before the first zombie stands up. The siren sounds when they do.
- **First ill.** Drawn at random among everybody, the player included. They are rooted to the spot while they cough. Everybody else can move.
- **Contamination.** A radiation dose above 35% or a dive in the mine can make a person ill. The infection meter then climbs 1.7% per second, about 50 s to reach the antidote.
- **Horde.** After the first zombie, the rest arrive a few seconds apart.
- **Turret console.** A live radar with each turret's field of fire and the zombies in sight, one lamp per turret, kill counts and a lever. Arming takes 1.8 s, switching off is immediate, and a blackout stops it.
- **Fuse boxes.** Rooms that have one use it. Elsewhere the same model hangs on the nearest wall. Its door swings open while the cable is loose.
- **Camouflage.** Mixed by default, one pattern per soldier and per vehicle. A button puts the same one on everybody.

For the game, still to do: the server opens a round this way (scattered spawns, no zombie team at first, a drawn first zombie), and the sky follows the round. The bots need to be tuned again after that.

## Access cards (built in the preview, v20)

The owner asked for better card support, to get into several places. Everything below was chosen while building it and is open to change.

| Card | Symbol | Opens | Dealt to one of |
| --- | --- | --- | --- |
| Blue | square | warehouse and armoury, both doors | reactor, laboratory, east or west barracks |
| Red | cross | infirmary side door, both morgue doors | east or west barracks, S1 east or west |
| Yellow | triangle | north door of the reactor and of the laboratory, lift down to S3 | warehouse, armoury, S2 east or west |
| Command | star | every card door, lift down to S4 | morgue, S3 east or west |

- One card of each kind exists, dealt to a new place every round. Every card can be reached: blue and red need no card, and the ducts lead past the lift.
- The infirmary keeps one automatic door, so the antidote never needs a card.
- The bunker has no card, so the reboot is never blocked by one.
- A refused reader beeps, blinks red and says where the card was seen.
- Leaving a room never needs a card. The lift needs one only to go down.
- A card door closes 5 s after everybody has left it. It stays open for a civilian who is following.
- Zombies cannot use cards. They break the door as before.

## Owner decisions, 2026-12-29, v21 of the preview

Asked for by the owner:

- **The dark green army uniform is back**, next to the other camouflage patterns.
- **More climates**, such as fog.
- **One key, one job in the lift.** Q always goes up, E always goes down, F calls it.
- **A good event is hidden in the mines and underground.**
- **Turrets overheat now and then**, smoke, and must be switched on again.
- **Every room with a card holds something important.** The warehouse has spare parts for the helicopter, and other parts are elsewhere.
- **Duct hatches are shut by default.**
- **A card room asks for the card at every door.** The owner confirmed it for the infirmary, so the antidote needs the card.
- **Jets and helicopters are heard when they pass.** They are independent and can still come together.
- **Different guns in the lockers and the armoury.**
- **The lift must not pass through the pipes** of the lower levels, and the breaker must not sit on a nitrogen tank.
- **A more realistic nitrogen level**, reviewed by Codex and agy.
- **The wall slime looks liquid**, like the lava of Forja: Vulcão.
- **Code Red.** Alarms sound only when somebody triggers them. It shuts every duct, arms the turrets and calls the helicopter. It has a cooldown and is available after the first zombie.
- **Patients.** A random number of people lie on the beds of the infirmary and the morgue.
- **Helicopter explosion.** Grey smoke, then thick and dark, then white at the end.
- **The reactor reacts.** A mini game links it to the being in the laboratory, with items from the laboratory and the warehouse.
- **Barracks.** More furniture, made with Codex and agy, and something important there. The equipment can be there, so that everybody has to go and get it.

Chosen while building it, still open to change:

- **Climates.** Fog (turrets see half as far), hail, radioactive rain, dust devils. Indoors is safe from hail and rain.
- **Cards.** This replaces the v20 table. Red opens the infirmary, yellow the morgue and the lift to S3, blue the warehouse and the armoury, command everything and S4. The reactor and the laboratory have no card, because the power and turret panels are there. The barracks have none, because everybody equips there.
- **Equipment.** A round starts with the pistol only. The barracks give the rifle and a vest (half damage for 240 s). The next person can take a set 4 s later.
- **Code Red.** Three buttons: bunker, reactor, laboratory. Cooldown 150 s, sirens 24 s. The round starts with an empty helipad and the first Code Red brings the helicopter. Later ones can be asked for by radio.
- **Turret heat.** 2.2% per shot, cooling 5% per second. About 9 s of sustained fire jams a turret, then 8 s of wait before it can be restarted.
- **Helicopter repair** needs one specific part.
- **Reactor.** Heat climbs 0.85% per second, about two minutes. Boron rods come from the warehouse and the blue reagent from the laboratory. Calm the being, take its sample to the reactor, seat the rods. Both steps are the same timing game: stop the needle in the green three times, a miss adds 7% of heat. Winning keeps the turrets cool for 120 s and the player immune for 60 s. Reaching 100% brings a blackout and a radiation leak.
- **Patients.** 0 to 4 in each room, dealt again every round. They are scenery and do not become zombies.

## Owner decisions, 2026-12-29, v22 of the preview

Asked for by the owner, built with Codex and agy:

- **Zombies talk to each other.**
- **The radio suffers interference.**
- **The satellite internet can fail** and must be repaired before the helicopter can be called.
- **Helicopters and jets can fall**, inside or outside the base.
- **Fuel for the helicopter** has to be fetched.

Chosen while building it, still open to change:

- **Barracks.** Map table, notice board, washstand, card table, footlockers, a kit pile and two more bunks in each. The brown block table is gone.
- **Nitrogen level.** Plinth and hazard kerb under each tank, elbows where the headers stopped in the air (agy review).
- **Zombie talk.** 26 dialogues. One conversation at a time in the whole map, 9 to 20 s apart, silent beyond 900 units, so many players never hear a choir.
- **Interference** rises with storms, depth, radiation, blackout, falling aircraft and a lost satellite. It breaks up the words on screen, at least 60% stays readable.
- **Satellite.** One dish in the yard. It fails every 150 to 260 s, three times sooner in bad weather. Repair: stop the signal above 80% twice. A request made meanwhile is sent when the link is back.
- **Fuel.** Every helicopter arrives with 40%, a can gives 30%, take-off needs 100%. Two trailers, one on each side.
- **Falls.** 15% of the jet passes and 12% of the helicopter passes, half inside the walls. The rescue helicopter falls on 12% of its arrivals. The wreck burns 45 s, smokes 12 s and disappears.

The escape needed many steps in a row, so the owner asked for a list of them and accepted the changes below as v23. Where the two sections differ, v23 wins.

## Owner decisions, 2026-12-29, v23 of the preview

| Rule | v22 | v23 |
| --- | --- | --- |
| Fuel at the start of a round | 40%, two cans | 70%, one can |
| Fuel in a replacement helicopter | back to 40% | keeps what was poured |
| First breakdown after a landing | 150 to 240 s | 240 to 360 s |
| Breakdowns that explode at once | 35% | 15% |
| Rescue helicopter falling on arrival | 12%, always | never the first of a round, then 12% |
| Satellite failure | every 150 to 260 s, 3x in bad weather | every 240 to 400 s, 2x in bad weather |

Unchanged: every civilian still alive must board, the breakdown after a repair (130 to 220 s) and the 200 s to repair.

A scripted run did every step once, from Code Red to take-off, teleporting between places and marking the civilians as aboard. Nobody has played a full round, so these are still tuning values.

To rebuild: `v23.mjs` reads the v22 page (`git show 16750335:retomada/preview/base3d.html > base3d-v22.html`). Browser checks: put `test/*.mjs` beside `base3d.html` and run `node c1.mjs <port> <prefix> <steps.mjs>`.

## The horde in a match of people only (owner, 2026-12-29)

Only bots join the horde (`drawZombieHorde`), so a full room of people opens with a single zombie, and the zombies grow only by infection. The owner knows and chose to leave it as it is and judge it by playing. Not tested yet with people only. If one zombie proves too weak, the options are: keep places for bots, draw more than one ill player as the room grows, or let people join the horde.

## Salas laterais do S1 (29/12/2026)

Na prévia, as duas salas laterais do S1 não tinham entrada, e os dois lugares do cartão vermelho ficavam dentro delas. No jogo elas abrem para o salão por dois vãos de cada lado, iguais aos do S2 ao S4. Decisão tomada na migração, ainda não vista pelo dono.
