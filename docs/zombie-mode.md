# Zombie process: decisions

What the owner asked for and decided about the zombie mode and its two maps, so a later change does not undo it by accident. How the code works is in [game-modes.md](game-modes.md), the maps in [maps.md](maps.md), the bots in [bots-and-mcp.md](bots-and-mcp.md).

Each section separates two kinds of rule. **Decided** came from the owner: ask before changing it. **Chosen** was picked while building it: it is a tuning value, free to change after play. When a later decision replaced an earlier one, only the later one is written here. All of them date from 2026-12-29. The mode is still being moved from a 3D preview into the game, so a rule here can be ahead of the code: [Status](#status) says what is missing.

## Idea

Decided:

- The mode is **zombie process** (the owner asked for an English name on 2026-12-30; it was "processo zumbi"). The id stays `zumbi`, as in `GAME_MODES`. The survivors are the **Task Manager Force** and the zombies are the **Fork Bomb**.
- Names, 2026-12-30 (the owner's list; texts only, the old names in brackets): the side is **Fork Bomb** [Tsunami de zumbis]; the infection meter reads `fork() em N% (infecção)` [`N% infectado`]; a zombie's name carries `<defunct>` on its tag and the Tab board, never in the chat, the wire or the kill feed; the antidote is `wait() (antídoto)` [antídoto]; **KERNEL PANIC** [CÓDIGO VERMELHO] is the Code Red call; the turrets as a system are the **OOM Killer** [torretas], a single one `torreta do OOM Killer`; civilians are **processos órfãos** [civis]; the terminal prompt says `sudo reboot` [reiniciar o sistema]; the master card is the **root** card [cartão de comando]; the floors are **Ring 3** to **Ring 0** for S1 to S4 [S1 to S4], Térreo stays.
- The goal is to survive and reboot the system.
- The alarm says that the dog that eats branches is loose.
- There are two maps: **Sala de Servidores** (a data centre with ducts) and **Base Militar** (a very dark military base).
- The Base Militar ceiling lamps cast short pools of real light on high graphics, as in the approved preview. The base remains dark; low and performance keep the lamp glow without point lights. They are kept weak so that high graphics gives no real advantage in the dark. The four-light pool and its reach are tuning values (`LampLights`, `QualityProfile.lampLights`).

## Round

Decided:

- It opens as a lovely day with everything in order, and the players start in random places, apart from each other.
- Somebody starts to cough, cannot run away, and becomes the first zombie. Then night falls gradually and stays until the round ends. This transition is required.
- On the Base Militar, the survivors finish the mission and leave by helicopter.
- Civilians must be evacuated too, and some of them are underground.
- What hurts a player shows beside the health bar as an icon and its word, several kinds at once, each for 1.5 s. Under 520 px wide the words go and the icons stay.
- A frozen zombie stands in an ice block, and a zombie or soldier held by a shock trembles.
- A civilian waiting for the helicopter shows a green "!" above its name tag. It turns to a player who comes near, crawls where the crawl vents are low, and tips over and vanishes when a zombie takes it.
- Everybody goes to the barracks to equip.
- Who arrives after the first zombie rises enters as a zombie. (2026-12-30)

Chosen: 18 s of calm, 12 s of cough, 70 s of dusk. No random accident happens before the first zombie rises. A base round lasts 8 minutes from that rise. A round there starts with the pistol only.

## Tsunami de Zumbis

Decided, 2026-12-30:

- An event with many zombies at once, a sudden wave in the middle of a round, called **Tsunami de Zumbis** on screen. It was once the name of the zombie side; the side keeps Fork Bomb and the event takes the old name.

Chosen: the wave is made of extra bots, `fork() #1` and on, since the horde is only 40 to 60 percent of the roster. 2.5 per standing survivor, 6 to 14, never past 64 bodies in the room. An 8 s warning, one zombie every 0.35 s, all out of one duct mouth and its two nearest neighbours, and the wave ends 40 s after it hits. A wave zombie has 200 health and one life. While it lasts, a dead zombie of the horde is back in 3 s. Base Militar: the first 120 to 180 s after the first rise, then every 150 to 210 s. Sala de Servidores (75 s rounds): half of the rounds get one, 25 to 40 s after the rise, at half the size (4 to 7). None hits in the last 15 s of a round. It ignores the hazards, and the survivor bots do nothing special about it.

## Zombies and infection

Decided:

- A zombie has an absurd amount of health but can be killed.
- An ill person coughs more and more, falls, closes their eyes, and gets up infected. Contamination is a second way to fall ill. The infection stays as it was in the preview.
- Many players must never sound like a choir: coughs, zombie talk and every other repeated sound are limited per listener.
- Players and zombies use the game's own player model.
- Zombies cannot use lifts. They change level through the ducts and pipes.
- Only people close duct grilles.
- Zombies talk to each other.
- A player who turns into a zombie knows where the other players are, as the bots of the horde do: every healthy survivor, through walls.
- Only bots join the horde. A room full of people opens with one zombie, and the owner chose to judge that by playing.

Chosen: 2000 health, back after 5 s, six in ten of the round, on the Sala de Servidores. The Base Militar horde is lighter (1000 health, back after 30 s, four in ten: `hordeRules`, `ZOMBIE_ESCAPE_*`), because a round there takes minutes of work far from the terminal. In bot-only rounds (2026-12-30, 59 or 60 seeds, about 118 rounds per rule set) the survivors escaped in 40% with these numbers and in 1% with the ones of the Sala; the five sets in between gave 14% to 34%. People have not been measured. A claw adds 18% to the meter. The antidote cures while the meter is not full. A zombie forces a shut door or grille in 25 s, so a group cannot lock itself in for good. One zombie conversation at a time in the whole map, silent beyond 900 units.

## Looks

Decided:

- The base is dark, with emergency lights, blinking corridor lights and music from speakers. It also looks like a nuclear plant, with laboratories and danger signs.
- Soldiers wear real camouflage: desert, forest, white, blue, and the dark green army uniform.
- The Eitri mark is on uniforms and vehicles, and its colour follows the role: red on zombies, green on soldiers, white on scientists.
- Tower searchlights never reach a closed place.
- Sala de Servidores is closed and dark.
- Six upright sirens sit on the Base Militar roofs. Their reflectors turn during the round alarm at the first zombie’s rise and again when the reboot terminal unlocks. High and low graphics also show two sweeping red beams per siren. Eight bracket-mounted beacons mark Ring 3–Ring 0. Their lights turn like the roof sirens' (the owner, 2026-12-30), for as long as the round is in danger, as do the door beacons of the Sala de Servidores.
- Assets stand well apart, crates are pallets, and signs mark restricted areas.
- Wall slime looks liquid, like the lava of Forja: Vulcão.
- Each kind of damage has its own symbol.

## Around the base

Decided:

- The base stands in a desert, with gates to the outside, land mines round it, army trucks, jeeps, a tank and a heliport.
- It has rain, snow that builds up on the ground, roofs, wall tops and outdoor crates, sandstorms that leave drifting sand cover (a client-side fade with no protocol change), fog with slow outdoor fog banks (hidden inside buildings and underground; high and low graphics only), and other climates.
- The land mines are a real danger: the gates open and people can walk out to the mines (the owner, 2026-12-30).
- Beyond the desert fence lie low dunes, rocks, cacti and scrub bushes; outside each vehicle gate stand a painted road strip, guard post, raised boom barrier, two floodlights on poles and two wall warning signs; a patrol jeep loops slowly outside the east fence; and four watchtowers with ladders stand on the perimeter wall corners, sweeping searchlights that show only as it gets dark and stay clear of closed rooms (`QualityProfile.searchlightBeams`, high and low only). All look-only (`client/src/game/render/base-desert.ts`, `base-desert-layout.ts`).
- Past the dunes, a three-layer desert horizon of broken canyon walls, lone buttes, stepped mesas and a pale distant range with sandstone strata and open sky gaps surrounds the base outside radius 4300, joined by an under-sand skirt so no gap opens beyond the sand floor (`client/src/game/render/base-horizon.ts`, `horizon.ts`, three draw calls on every tier, look-only).
- Lightning hits the lightning rods. Now and then it hits the ground and hurts whoever is near.
- Light poles stand in the yard, a canopy on posts shades the stair block, and a satellite dish turns on the wall at the roof edge (`base-yard.ts`, look only; the dish is not solid, and nobody can walk under it).
- Pipe bridges run over the yard, above head height: three from the west side to the east, and two long ones on posts along the east side (`base-yard.ts`, look only).
- The Base Militar lift cabs have a diamond plate floor and bars on their two open sides, and ride with the shaft (`lift-cage.ts`, the `cage` flag of the lift prop).
- The infirmary and the morgue have red crosses on the walls, IV stands between the beds, monitors and blood on the floor (`base-yard.ts`, look only).
- The yard crates carry goods on wooden pallets, cartons in stacks (`base-yard.ts`; the crates stay solid and are hidden in `shell.ts`).
- Four cooling towers, as tall as the base is wide, stand in the desert beyond the walkable edge, with vapour going up from their tops (`base-yard.ts`, look only). Nobody can walk to them.
- Jets and helicopters pass now and then, and are heard. They are independent and can come together. They can also fall, inside or outside the base.

Chosen: the two vehicle gates slide open and shut at their keypads, without a card, as in the preview. They need power, take about 1.6 s to let somebody through, and zombies claw a shut one down in 25 s like a door. Outside, people can walk a strip of 736 units up to a barbed wire fence. The HUD warns at 170 units from an armed mine (`Mina por perto. Olhe para o chão.`) and at 75 (`MINA NO SEU PÉ!`). A mine does up to 130 to a person and 1500 to a zombie, so a chase across the field can pay off. The road straight out of each gate has no mines. Rounds open inside the walls, and survivor bots never go out.

Chosen: hail and radioactive rain push a survivor toward a roof. Budget up to 16 HP for a 12 s run in full hail. Crouching halves each hit and zombies feel the hail too. Starting at zero, 12 s in full radioactive rain adds about 22 percentage points of dose. It clears in under 8 s under a roof away from other sources. Prolonged exposure can cause illness and, at full dose, costs health.

Chosen (sound): the viewer's dog barks twice, a short yap pair, each time its hunt of a zombie starts and then about once a second while a zombie stays in its reach (300 units, the same floor). Its chip shows the seconds it stays. Client only (`client/src/game/dog-barks.ts`).

## Underground

Decided:

- A lift and straight ducts lead down to four levels. The lift never passes through the pipes.
- The levels hold liquid nitrogen rooms, radiation, mine tunnels and groundwater. Parts of the mine are under water, and its lights fail or blink.
- Each lift key has one job: the key that goes down always goes down.
- A good event is hidden in the mines and underground.

Chosen: the lift keys are `Q` up, `E` down and `F` call, as in the preview (the owner found `I`, `,` and `L` bad to reach), all remappable. They work only at a lift (`atLift` in `client/src/game/bindings.ts`). The two side rooms of Ring 3 open to the hall. The preview had left them shut, with the red card inside. The spent-fuel pool of Ring 1 is back from the preview, a blue glow inside a low yellow kerb, over the radiation spot that was already there.

Chosen: the mine tunnels have timber frames, rails, sleepers and ore carts against the walls, with rubble at the dead ends, and a guide rope with lamps over each trench. The bottom hall is a cave: boulders in its corners, uneven clusters of stalagmites and stalactites over head height, and thin lava cracks on the floor. Faceted grey-brown rock covers the walls and roof, with damp patches, ore veins, faint teal crystals, warm miner lanterns, spare timber and picks. The new shallow dressing is look only, and the cracks hurt nobody; the existing cart and boulder solids stay unchanged (`shared/src/maps/base/mine-dressing.ts`, `client/src/game/render/base-mine-rock.ts`). Lanterns and crystals are luminous surfaces, without scene lights. Colours and density are tuning values.

## Doors and cards

Decided:

- There are panel doors, automatic doors and card doors.
- A card room asks for its card at every door, the infirmary included.
- Every room with a card holds something important. The warehouse has spare parts for the helicopter, and other parts are elsewhere.
- Duct hatches are shut by default, and people can close them.
- Lockers and the armoury hold different guns.

Chosen:

| Card | Opens |
| --- | --- |
| Red | infirmary |
| Yellow | morgue, lift down to Ring 1 |
| Blue | warehouse and armoury |
| Root | everything, lift down to Ring 0 |

One card of each kind is dealt to a new place every round, and each can always be reached. Leaving a room never asks for a card. The reactor, laboratory, barracks and bunker have none. A beam of light marks a card on the floor, because the owner could not find one. The fifth card, the Sandbox one, is under [Sandbox](#sandbox).

## Hazards

Decided:

- **Cooling units fall too.** The wall units of the Base Militar hang from outside walls at the height of the preview's. They fall, burn and go back up with the same timing and damage as the transformers, and land away from the wall, not onto it (`maps.md`, Falling cooling units).
- **Nothing burns or leaks for good.** Something breaks, falls, burns or spills at random, and is later back in its place. There are no bonfires. A drum leaks only when it tips over.
- Nothing burns inside a compartment except in the fire event, because compartments have sprinklers. Nothing burns on radiation.
- A fire's smoke goes from black to white.
- **Short circuit:** the doors close to contain the fire, sprinklers run, and whoever is inside may die. The doors open later.
- **Radiation spill:** the same pattern as the fire. Radiation also drips from the ceiling and seeps from the walls, with a Geiger counter.
- **Blackout:** the whole base loses power and only emergency lights stay on, some of them red.
- **Floodout:** water fills ducts, lifts and underground rooms.
- **Earthquake** and **lava** are two events. They can come together or alone. Rubble blocks passages, and lava comes up through the floor drains.
- **Electric shock:** the breaker is the fuse box the base already had, on a wall.
- **Ducts** have events of their own, with several kinds of damage.
- **More disasters while the being is agitated** (2026-12-30). From the moment the reactor turns hot until the players calm it, the countdowns to the next disaster run faster, more so as the heat climbs. A running event keeps its length.

Chosen: fire and spill never run together. Rubble blocks one tunnel and never both. The infirmary, morgue, warehouse, armoury, reactor and laboratory are the rooms that can seal, and their ducts are the way out.

Chosen (2026-12-30): while the reactor is hot the countdowns run 1.5 times as fast at its wake heat and 3 times at the limit, in a straight line between (`disasterPace`, `DISASTER_PACE_AT_WAKE` and `DISASTER_PACE_AT_LIMIT` in `shared/src/base/reactor.ts`). Calm, and the heat falling after a loss, run at 1. Only the countdowns to the next accident, quake, lava, short circuit, spill, loose cable, nitrogen leak and blackout speed up. Ducts, mines, drips, lightning, hail and the mine lamps keep their timers. The extra ticks are whole and carry their fraction, so 1.5 adds one tick every other tick, and they count only on ticks whose timer is counting (someone on foot). In a 20-minute simulation of one person standing in the open, seeds 1 to 3, the disasters started 27 to 31 times at pace 1 and 75 to 78 times at pace 3 (`server/test/hazard-pace.test.ts`).

Chosen (sound): the sprinklers of a sealed fire room spray while the seal holds, heard only on that floor and only the nearest one or two hazard loops at once (`client/src/game/hazard-loops.ts`). Client only.

Chosen (sound): a leak hisses at its source while it runs: a radioactive spill, the nitrogen room, a steam, cold or radiation duct. Fire and shock ducts stay silent here. Client only.

Chosen (sound): the loose cable hums at its spot while it is loose, and stops when the breaker cuts it. Client only.

Chosen (sound): lava that stands on the base floor bubbles at the nearest drain, while it stands and until the water hardens it. Client only.

Chosen (sound): hail taps on the ground and roofs in the weather bed, heard only in the hail. Roofs and ground are not told apart by sound. Client only.

Chosen (sound): under the flood water the viewer hears a drowning gurgle, repeated while submerged. Client only.

Chosen (sound): the hidden find chimes every 2.6 s within 900 units of its nook, on the same floor, and gets softer with distance. Client only.

Chosen (sound): the Geiger counter ticks with a sound of its own, not the common click. Client only.

## Turrets and Code Red

Decided:

- Turrets really shoot, from a proper console.
- They overheat now and then, smoke, and must be switched on again.
- A player triggers **Code Red** at a post. It shuts every duct, arms the turrets and calls the helicopter. It has a cooldown and is available after the first zombie.

Chosen: three posts (bunker, reactor, laboratory) and a cooldown of 150 s. Each turret round draws a yellow tracer to the zombie it hit. While a turret is live, a faint red fan on the ground shows its arc and range (`QualityProfile.fx.turretFan`, high and low graphics). The console screen has a radar: the walled footprint, the turrets, the red blips of the zombies the turrets could engage now (on, in reach and arc, on the surface, in sight), and a sweep line. Only living humans at a console get the blips (`tr`, see docs/protocol.md), and the screen repaints at most five times a second while someone stands near.

## Helicopter

Decided:

- The parked helicopter stands still. Its blades wind up gradually when it is started.
- The rescue helicopter flies in from far out in an arc, descends and settles on the pad, and takes off the same way: it climbs off the pad, then flies away on the far side. The flight is `client/src/game/render/helicopter-flight.ts` (tuning values in units and seconds, pure and tested). Boarding still opens only once it is on the pad.
- When it blows up, a blast ring and debris go off over the pad (`client/src/game/render/helicopter-blast.ts`). The debris count is `QualityProfile.helicopterDebris`: high and low only.
- It can break and need repair, or blow up. The smoke goes from grey to thick and dark, then to white. Later the wreck is gone, and another one comes after a call for help on the radio.
- It needs fuel, which has to be fetched.
- The satellite link can fail and must be repaired before the helicopter can be called.
- The first plan asked for too many steps in a row, so the owner accepted looser numbers:

| Rule | First plan | Now |
| --- | --- | --- |
| Fuel at the start of a round | 40%, two cans | 70%, one can |
| Fuel in a replacement | back to 40% | keeps what was poured |
| First breakdown after a landing | 150 to 240 s | 240 to 360 s |
| Breakdowns that explode at once | 35% | 15% |
| Falling on arrival | 12%, always | never the first of a round, then 12% |
| Satellite failure | every 150 to 260 s, 3 times sooner in bad weather | every 240 to 400 s, 2 times sooner |

Chosen: every civilian still alive must be aboard. A repair needs one specific part.

Chosen (sound): a jet or helicopter that goes down whines as it falls, placed at the crash. Client only.

## Rooms

Decided:

- The infirmary and the morgue have a random number of patients in the beds.
- The reactor reacts, and a mini game links it to the specimen tank in the laboratory, with items from the laboratory and the warehouse.
- The barracks have more furniture and something important inside.
Chosen: the mini game stops a needle in the green three times. Winning keeps the turrets cool for 120 s and the player immune for 60 s. Losing brings a blackout and a spill. Patients are scenery, 0 to 4 in each room. The armoury's four guns lie on a lit board on its back wall, as in the preview; the barracks keep their lockers.

## Radio

Decided:

- A radio talks now and then, as if to a support desk, and suffers interference.
- The same speakers of the other maps play the ambient music.

Chosen: the voice is synthetic babble with a caption, one at a time. The station is "Rádio Quarentena". It goes quiet in a blackout and lower while the radio talks.

## Specimen tank

Decided (2026-12-30, the owner):

- Bubbles rise through the liquid of the tank (`TankBubbles`, high and low; the Sandbox tubes have their own).
- The glass tank of the Base Militar reactor room holds one creature of the round, drawn at random at each round start. It is never the creature of the round before. A player who arrives later sees the same one: the index travels in the rewards snapshot as `s` (additive, protocol 66).
- The eighteen names, in wire order (`SPECIMEN_NAMES` in `shared/src/base/specimens.ts`): Octa-core, Multithread, System Bug, Daemon, Rogue Process, Trojan, Worm, Watchdog, Botnet, Kernel, Crawler, Rootkit, Deadlock, Segfault, Null Pointer, Garbage Collector, Heisenbug, Fiber. The names are English, as the owner asked.
- The name shows on a plate on the tank's base, facing front and back: `SPECIMEN` small above, the name large, mint letters on a dark plate.
- Each creature keeps the looks and movements of the approved showcase (`.handoff/criaturas/anim`). It drifts and turns slowly inside the glass, and it agitates with the reactor's heat: calm at 0, about 0.55 when the reactor turns hot, up to 1 with the heat, easing over about one second.
- The owner's later decisions: "Alien Process" became **Rogue Process** (`rogue-process.ts`), and **Fiber** is the eighteenth. The theme is a horror film, not plain darkness (the owner, after a near-black version lost their identity): each keeps the vivid colours and the eyes of the approved showcase. The owner turned down a dimmed palette with small eyes, and then a lighter one that made too many of them purple: do not repaint them. Blotches and veins mark every skin, calm or not (the owner missed them when they were gone), and at the owner's request the Kernel, Crawler, Botnet, Garbage Collector and Segfault rest with their lights turned down (18% less saturated, 28% darker). Only the lights and the eyes shine, with a glow in the air round them, and never the body: the owner asked for it on the System Bug, then on all of them. Their lights turn **neon** when the creature is agitated, each in its own colours (the System Bug: green circuits and yellow eyes).

Chosen (tuning, free to change after play): the creature is built the first time the tank is in range, once per round, and disposed when the round draws another. Measured in node: 7 to 41 ms to build, and 7 to 30 µs per frame for `animate` and the skeleton update, so the performance tier keeps the full motion.

For developers: `rig.ts` is the typed kit of the showcase (`Builder`, `Pose`, `taper`, `osc`, `mix`, `bump`, `LOOP`). One module per creature exports `name`, `build` and `animate`; `index.ts` is the table in wire order and must match `SPECIMEN_NAMES`. `specimen-view.ts` owns the mesh, the plate and the agitation. `neon.ts` pairs the rest colour of each light with its neon, so a light whose constant changes in a module must change there too; `finish()` bakes the neon into a vertex attribute, `neonLevel` stutters it on, and `scare` adds the jerks and the lunges at the glass. The shader paints a lamp deeper than its colour, since the room's light would wash it out to white. `neon-halo.ts` draws the glow: shells round the lights on the same skeleton, where a pixel takes the strongest shell and not their sum, so packed lights never burn out to white. `tankHaloShells` and `sandboxHaloShells` set how many (none on performance). The neon runs on every tier; the blotches and the veins need `neonWash` (high and low). `client/test/creature-neon.test.ts` checks all of it, the glass included. `client/test/creatures.test.ts` checks every creature against the budget (9100 triangles, 60 bones, one mesh), the tank bounds and the loop.

## Sandbox

Decided (2026-12-30, the owner):

- The creatures that are not in the reactor's tank are in an underground room, locked by a special card, with a mini game.
- They are in small containers. The room has several props, some containers lie on the floor and some broken ones ooze a viscous liquid.
- The creatures of the room start asleep. The theme is a horror film.
- The living ones float in the liquid of a standing tube. What lies on the floor is dead, except in a clean round.
- Horror film theme. The creatures keep their own colours: the room does not dim, tint or repaint them.
- The dead have a name plate too. It leans on the floor before its tube (2026-12-30).
- Some rounds are clean (2026-12-30). One round in three all seventeen are alive and nothing is spilled. The four lying tubes stand in steel crates as big as their solids (the map's solids never change), full of liquid. The three broken tubes are whole and empty. No puddle, trail, scratch or tipped chair. The reactor's creature decides it (`everyoneAlive`), so the wire does not change.
- In a clean round the Escalonador still visits only the thirteen standing tubes. The four in crates sleep, and wake with the others on a loss.

Chosen (free to change after play):

- The room is the **Sandbox**, dug out behind the west wall of Ring 1 (one side only), and the game is the **Escalonador**. The seventeen creatures of the room are the specimen list without the one of the tank (`sandboxOccupants`): thirteen alive in the standing tubes, and in most rounds four dead (`SANDBOX_DEAD`) in the tubes on the floor, dry, with their liquid spilled. The list turns with the creature of the tank, so other ones are dead each round. The dead never wake or move, their lights are out (`uLife`) and the console lists them as `<defunct>`.
- Its door asks for the **cartão Sandbox** (violet), dealt each round to one of four spots behind no card door: the two barracks, the bunker and Ring 2 west. The root card opens it too. Leaving never asks, not even in a blackout: from the inside a card door opens by hand (`useBarrier`). The ride down to Ring 1 still asks for the yellow card (or the ducts).
- Survivor bots leave the room alone: its shut door is a wall to them. Zombies claw the door as any other.
- The Escalonador: after the first zombie rises, one survivor on foot and not ill presses USE at the console. A lamp visits the thirteen standing tubes in order while one creature stirs. USE with the lamp on it is a hit: it sleeps, another stirs ahead of the lamp and the lamp speeds up (0.45, 0.38, 0.32 and 0.25 s a tube). The press also counts on the tube right after, because at 0.25 s a 250 ms reaction lands there (`shared/test/sandbox.test.ts`).
- A press anywhere else, or a whole lap without one, is a miss; a wrong press restarts that lap's no-press count. 4 hits win, 3 misses lose. Walking more than 150 units away, dying, falling ill or turning ends it, with no penalty before the first miss. After a miss it is a loss, including when the operator dies or disconnects.
- Win: deep sleep for 120 s, the player immune for 60 s with the ammo buff, and the reactor's creature calms as if its own game were won.
- Lose: all awake for 45 s, everybody is told, and the reactor's creature turns hot, or gains 20 heat if it was hot. Nobody takes direct damage.
- The panel shows the creature under the lamp and the counts. Which tube stirs is seen only in the room.
- Each tube has a metal base and cap and a name plate with the creature's name. A lamp on the cap shows its state: dim green asleep, red awake, bright green soothed. The game's lamp is a white-violet ring on its tube.
- The room has props (a console with the process list, a shelf of jars, a tipped chair, a gurney, an autopsy lamp, a warning sign, scratches on the door wall) and broken tubes: jagged glass, empty, a torn cable and a thick green liquid that drips and oozes, with a slime trail to a duct grille on the west wall.
- The creatures start asleep: eyes shut, hanging low in the liquid, breathing slowly. They wake in stages, eyes first, then the neon, then the agitation.
- Wake stages in `client/src/game/render/sandbox-motion.ts`: eyes open from wake 0 to 0.35, the neon catches from 0.35, the body is agitated from 0.7. A stirring creature (wake 0.6) has its eyes open and its neon lit, and its body calm.
- Asleep creatures move at a quarter speed on every tier; skipped sleepers catch up their elapsed time on their next pose. They animate round-robin: `sandboxSleepersPerFrame` is 6 on high, 4 on low and 2 on performance.
- One creature is built every 0.1 s (`BUILD_GAP_SECONDS`, tuning), nearest first, only within 900 units horizontally and on the room's floor. The built ones are released after 30 s away, or when the reactor's creature changes the tube they sit in.
- The containers are small (the owner, after a first pass with big glass): the creature fills its glass (`fitScale`, `TUBE` in `sandbox-models.ts`). The solids in `sandbox-room.ts` follow the drawn size.
- The cold mist on the floor is high and low only (`sandboxMist`). So are the glass, the liquid and its bubbles.
- Props stand flush to the walls, never in the aisle (`|z| < 60`, `x > -1360`) and never in front of a standing tube. The cable bundles run overhead, above the glass, because the rows' fronts cover the floor between the tubes. `client/test/sandbox-models.test.ts` checks all of it.
- The plates are on the front of the standing tubes. A dead one's plate leans on the floor before its tube.
- Files: `client/src/game/render/sandbox-view.ts` (the view), `sandbox-models.ts` (the geometry and the props layout), `sandbox-motion.ts` (the rules, pure), `creatures/specimen-paint.ts` (the paint shared with the reactor's tank). Tests are `client/test/sandbox-*.test.ts`.
- The explorer shows the room at `?viewer&map=base&sandbox=<state>`, with `state` one of `asleep`, `game`, `awake`, `soothed`, and the close-ups `lamp`, `broken` and `lying`. `sandbox=clean` shows a clean round (all seventeen alive).

For developers: the places are `BASE_SANDBOX` (`shared/src/maps/base/sandbox.ts`), the shell and solids `sandbox-room.ts`, the rules `shared/src/base/sandbox.ts` (pure, the random source injected), run by `RewardsDirector` and sent as `q` in the reward rows.

## Status

On the branch `feat/zombie-mode`, 2026-12-29. Update this list as the parts land, and delete it when it is empty.

- In the game: Sala de Servidores, the round, the infection, doors, cards, the lift, turrets, Code Red, the escape by helicopter and its take-off camera for the survivors aboard, the hazards with the ceiling drips, the mine's lamps and water, the radio with its interference and music, zombies that talk to each other, and the desert weather with hail, radioactive rain and dust devils, which stays out of closed rooms, and the rewards: guns, caches, finds, patients and the reactor's needle game, the detail of the nitrogen rooms, the furniture of the barracks, the door lamps and the lamps that stutter in a blackout.
- The Base Militar bunker has the three consoles and six server racks from the preview. Their displays dim during power failures. The labs have six stocked benches, the infirmary has curtained beds and a medicine cabinet, and the morgue has wheeled tables and drawers. The stores have loaded shelves. The six pumps, 68 drums and 24 fuse cabinets use the preview layout. The pumps and all 68 drums block movement, casks included: a cask that tips over in an accident lies over its own spot. The reactor and specimen chamber block movement.
- Last, by the owner's choice: bots that finish the escape. They still lose almost every round on the Base Militar.
- The mode goes into `main` only when all of it has moved.
