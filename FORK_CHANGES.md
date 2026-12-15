# Fork changes

What this fork (`sandhilt/calindra-strike`) changed relative to upstream (`gabriel-accetta/calindra-strike`). Kept up to date by the project skill `.claude/skills/record-fork-changes`. This file says what differs and since when. How each feature works is in `README.md` and `AGENTS.md`.

- Upstream compared: `310567f` (`upstream/main`)
- Covered through: `061b782`

## Log

Changes made after the baseline, newest day first.

### 2026-12-15
- The scenario explorer's **história** row says where it takes effect: the debug defusion laptop and the laptop carried on the stand-in's back (**carregando: laptop**), not only debug defusion. The row was always drawn; only its hint was wrong. Text only.

### 2026-12-08
- Bots no longer aim at or shoot players that cannot be hurt (landing protection, lift cab): `isUntouchable` in `shared/src/protection.ts` is now the one rule, shared by the server's shot filter, `BotBrain` (server bots and the MCP pilot) and the dev bot driver (`tools/bot-driver.ts`). A bot that loses its target this way drops it and re-acquires with a fresh reaction delay, so it no longer cancels its own protection by shooting a protected enemy and kills on the first tick it ends. The `COMBAT_LOG` `shot` line gains `target` for bots. No protocol change. The combat log also forgets a player who leaves, allocates nothing per command or hit when off, and logs a map-limit death in an elimination round as `cause` `bounds` (game events unchanged); the README explains that `victimSnapProtect` is the last snapshot's bit (up to 3 ticks old), so `victimProtect` is the one to read.
- Follow-up after QA of the above (same branch, `fix/landing-protection`): one removal path for players (`Game.removePlayer`, used by `leave` and the bot cull), so the combat log no longer leaks tracked players when bots are culled; goals prefer an enemy that can be hurt (`nearestHittable` for roaming, glide and elimination goals, and `nearestPeerRow` in the legacy dev bot loop of `tools/bots.ts`, which also stops firing at untouchable rows); an `engage` on a protected or cab target ends after 2.5 s (`ENGAGE_UNTOUCHABLE_GRACE_TICKS`) and the MCP session reports it as `intent.ended` with an `intent` event; lava and map-limit deaths log `by: null`. Tests now cover the `Game` to `BotEnv.inCab` wiring and the real `RF_PROTECT` the server sets for a cab rider (dev bot and pilot). MCP behaviour changed (`attack`, `hunt`): the repository has no MCP pin to bump, since the MCP runs from the working tree, so after this branch is merged the harnesses must reconnect the MCP (or restart) to load the new `attack` and `hunt`; any Nix pin in the owner's dotfiles is outside this repository.
- `COMBAT_LOG=1` makes the server print one `combat {json}` line per spawn, landing, shot, spawn-protection end, hit and kill (`server/src/combat-log.ts`, off by default, wired through `GameOptions.combatLog`), to measure how long spawn protection really lasts and who ends it. It changes no gameplay or protocol.

### 2026-12-07
- The verify skill's `up.sh` finds vite hoisted at the root `node_modules` (npm workspaces) or in `client/node_modules`, still started directly so the recorded pid is vite, and fails at once with "run npm ci" (stopping the server) when it is missing, instead of waiting 30 s.
- MCP: an active `hunt` now survives a map change (it used to fall back to `idle` and stand until `hunt` was called again), while `move_to` and `attack` still end there. `move_to` waits up to 8 s for a living player snapshot, and for the landing when no `y` is given, instead of failing at once: a goal checked during the spawn skydive could read as `Target unreachable on navigation grid` because the goal floor was the player's height in the air. The timeout error says why (no snapshot yet, dead and waiting to respawn, podium, elimination round not playing, still skydiving).

### 2026-12-04
- Every reflex sight is now the R7's open dark frame with a lit Nordic rune as its reticle: the R7 gets its rune back (`naudiz`) and the Skadi, Heimdall and Tyr lose the bronze ring for the same frame. The red dot optic and the ring sight are gone (`reflexSight` in `weapons3d.ts`, `ReflexMount.rune` is required). The M4 (Heimdall) has a flat top: a slotted rail along the receiver and handguard and a front sight post on the barrel (`flatTop` in its rifle geometry). Look only, no protocol change.
- The tactical shield is renamed from Escudo Balístico to **Svalinn Firewall** (a Norse name and a tech name, like the other guns): `name` in `shared/src/weapons.ts`, the README, the play and verify skills and the MCP tool text. The tag `ESCUDO`, the key `shield` and the id 27 are unchanged, so URLs, MCP calls and saved data keep working.
- The scopes of the four precision guns (Mjölnir, Ullr Scout, Fenrir G3, Surtr 550) are open tubes with green see-through glass instead of an opaque green disc over a solid tube, so the scene shows through the lens. Mjölnir and Fenrir use the deeper green, Ullr and Surtr the lighter one with a lime ring round each lens (`ScopeGlass`, `geometry.glass` in `weapon-render-spec.ts`, `scope()` in `weapons3d.ts`); the Vidar AUG and Odin SG scopes are unchanged. Look only, no protocol change.
- The Azeitadora's muzzle no longer flickers: the barrel and the muzzle ring ended in the same plane (z -25) and fought for the pixel, and the top strap shared its underside with the sight rail. The barrel now ends inside the ring, the bore disc sits into it and the strap rises 0.1, with the bounds unchanged. `client/test/azeitadora-muzzle.test.ts` and the `coplanarFaces` test helper catch faces of different finishes in one plane.
- Burst-fire weapons (Skuld G18 and Freyr F2) have smoother first-person recoil across their three staggered rounds: both now use a rolling `burstKick` `KickFeel` (small per-round thump plus an easing push, `client/src/game/render/weapon-render-spec.ts`), and `usesKickFeel` (`client/src/game/render/kick-anim.ts`, `viewmodel.ts`) drives Skuld's gun body from `KickFeel` instead of snapping `pistolShotPose` three times per burst while keeping its blowback slide. Look only; non-burst guns, gameplay, server and protocol are unchanged.
- Gift-box supply stands are on the Shopping Valhalla maps only: the Forja, Forja: Vulcão and Escritório pairs are gone (`shared/test/map-supplies.test.ts` pins it). Protocol version 47 (an older client would draw the removed stands).
- A supply stand can hold a black and gold Black Friday box instead of the usual one: in about one 60 s slot in five per stand (`SUPPLY_BLACK_FRIDAY_CHANCE`, `SUPPLY_BLACK_FRIDAY_SLOT_MS`, `supplyKindAt` in `shared/src/supply.ts`, from the match clock, no message). It raises health and armour to 200 each, where the usual box raises them to 100. The `supply` event carries `bf: 1`; MCP `get_state.supplies` reports `blackFriday`; the box is drawn in `client/src/game/render/supply-look.ts`.
- A supply stand never lowers health or armour any more: a usual box used to set health to 100, which would have cut a Black Friday extra back.
- The Black Friday extra is lost like any bonus: a Carrapeta drop, an airdrop or a Batata Quente halving cut it as before, and only another Black Friday box gives it back (the armour purchase is refused at 100 armour or more; see `AGENTS.md`, Supply stands).
- The Shopping display car's windshield no longer flickers: its upper pane sat inside the cabin with a face in the same plane as the cabin's, so the two fought for the pixel. The pane now stands in front of the cabin, and `shared/test/shopping-car-glass.test.ts` fails a car pane that shares a face plane with another finish.
- A fallen player's gun lies on the floor in the ZupoCoin modes too (Eu Entrego, debug defusion, hora de almoçar), not only in LMS and Gincana: a loot bag with the primary and pistol rounds, taken with the use key, gone after 60 seconds (`LOOT_BAG_LIFETIME_SECONDS`) since no round clears it, always the standard gun (gold stays with its buyer). The rule is a `loot` column in `MODE_RULES` read by `lootRule` (`shared/src/loot.ts`); the client hint, the MCP `use` (a bag in reach comes first) and `get_state.loot` follow it. No protocol bump: the `lb` rows and `take` event are unchanged.
- The Shopping Valhalla and Natal plant sites move into the offices: A and B are now one disc in each "Sala de reuniões" (the room's centre line, radius 48, `MEETING_ROOM_SITE_RADIUS_UNITS` in `shared/src/maps/shopping-offices.ts`), because a bug is planted in an office, not in the open atrium. A is the room nearer the defenders' ground base; the other team has the same two rooms with the letters swapped. The disc is wholly inside the room, so nobody plants through a wall or from the atrium. Protocol version 46.
- The weather sound is softer: the rain, wind and fog beds are about 40% lower and the thunder is 60% of its old level, so the climate stays a mood under the game.
- A gale (ventania, or ventania com chuva) is called as it starts building: the centred banner reads "Tira a roupa da corda, vai começar o vendaval!" and the announcer voice says it when the announcer setting is on. `GaleCall` (`client/src/game/weather-call.ts`, pure, tested) fires once per gale, never on joining mid-gale.
- The player avatar's arms start under the shoulder pads (`SHOULDER_X`) and angle in to the hands on the gun, instead of sprouting from the middle of the chest (visible on the podium).
- A right click on the podium no longer opens the browser's context menu (the podium is HTML over the canvas, so the canvas handlers missed it); text fields keep theirs.
- A Carrapeta Dourada holder who dies on a spot only a glider can reach (the Forja sniper perches, the warehouse roofs, the Vulcão lava) no longer leaves the Carrapeta there for the whole pickup timeout: it drops on the closest spot a walker from the floor can reach (`reachableDropSpot` in `server/src/carrapeta-drop.ts`, from the nav grid). Spawns, other modes and the protocol are unchanged.
- Gincana and LMS: the free-fall altitude panel no longer sits in front of the **pronto?** weapon list (it hides while the pointer is free, `client/src/game/drop-panel.ts`), and one weapon pick is enough for a player revived into a round: `Game.setLoadout` gives the picked primary at once while the player is still dropping, instead of only at the next round. No protocol change.
- Debug defusion drops and respawns keep 800 units from every plant site of both teams, not only the active pair: before, a defender could land 76 units from the attackers' own A or B on the Escritório and attackers 146 from theirs on the Forja, and Shopping landings came within about 480 units. `allBombSites` (`shared/src/defuse.ts`) feeds `Game.spawn`; `node tools/spawn-distance.ts` reports the distances. Server only, no protocol change.
- The ZPC buy menu sells a vest: **C** (or the **colete** line under the offers, on every page) buys it for `ZPC_ARMOR_PRICE` (650) and sets armour to 100, refused as "colete cheio" at full armour. It is the first row of a `BUY_ITEMS` catalogue (`shared/src/economy.ts`, `canBuyItem`), asked with the additive `{ t: 'buy', item: 'armor' }` and answered by a `buy` event with `item`; `Game.buyItem` shares the weapon path. MCP: `buy { item: 'armor' }` and `get_state.economy.items`. No protocol bump.
- Ceiling fans are heard now: the `fan` ambient voice moved from a 110 Hz band, below what small speakers play, to a 700 Hz whir with a slightly deeper blade-rate pulse, still the quietest of the beds.
- The Eu Entrego backpack shows its laptop, phone and earbud case again, leaning out of the open lid (they had been lost in the detailed rebuild). They are boxes in the merged details mesh, so no extra draw call.
- Entrega Expressa shows a standing tag on the left of the HUD for the whole event, for every viewer including spectators, and clears it at the deadline (`client/src/game/express.ts` `expressTag`, `Hud.setExpressTag`, `.express-tag` in `styles.css`). The centred banner and the status countdown are unchanged. The backpack alerts now sit in the same left column under the tag (`.left-stack` in `styles.css`) and move with it.
- The Escritório draws its climate from its own pool (`WEATHER_POOLS` in `shared/src/weather.ts`: every climate but **brasas** and **tempestade de areia**), so the two open-sky maps no longer share one schedule. `MapDef.weather` names the pool (`forge`, `office`). The explorer's **clima** row lists only the map's pool, and a climate the map lacks falls back to the clock on a map change. Look and sound only, no protocol bump: an older client still draws the Escritório from every climate.
- Shopping Valhalla and Shopping Valhalla: Natal get two plant sites per defending team, A and B, like the Forja and the Escritório, replacing the single fountain disc (this undoes the "Shopping keeps its fountain as site A" entry below). Both are 160-unit discs on open ground floor, A beside the defenders' ground base and B in the north (or south) atrium, mirrored for the other team (`SHOPPING_SITES` in `shared/src/maps/shopping.ts`); the fountain and the frozen ice are no longer plant spots. The explorer, HUD, MCP, pilots and bots read them as before. Protocol version 45.
- Every gun with a magazine has an ammo indicator on its receiver: a row of lit pips on the top rear at the left edge, one per round up to ten, that dims as the magazine empties (`client/src/game/render/ammo-pips.ts`, built in `weapons3d.ts`; nine guns whose top is covered by a rail, ridge or sight have an `ammoPips` override in `weapon-render-spec.ts`). The weapon viewer has a **munição** row and an `ammo=` URL parameter. Look only; the hammer, the MGL, the shield and the Draupnir keep what they had.
- The Escritório has weather too (`weather: true` in `escritorio.ts`), on the same clock as the Forja, and a twentieth climate joins the table: **neve com chuva e trovão** (`thundersnow`, snow and rain under lightning). `?viewer&weather=<id>&map=escritorio` opens the explorer there.
- Debug mode has a **modelo 3D** view: one gun model alone with an orbit camera, fixed views, edges, wireframe, bounding box with sizes and part counts, to look for flaws (`client/src/debug/model-inspector.ts`, `?viewer&inspect=1&weapon=<tag>&view=left`).
- The map speakers play music: each station has an original song (`SONGS` in `client/src/game/music/songs.ts`) composed and synthesised at runtime in a Web Worker when no operator `.ogg` is supplied, so the repository still ships no audio files. `node client/scripts/render-station-music.ts <dir>` writes them as WAVs.
- Engraved runes no longer flicker against the face they sit on, and on the gilded finish they read as a dark engraving instead of gold on gold (`mats.rune` and `mats.runeGold` in `client/src/game/render/weapons3d.ts`, with a polygon offset). Look only.
- Every gun wears Nordic runes on both sides: the rifles, SMGs, shotguns, snipers, the LMG, the hammer, the Azeitadora, the shield and the other guns that had none now carry one flush on a receiver, stock, hammer head, shield rim or launcher body (`runes` on a render spec, `engraveOn` in `weapon-render-spec.ts`; 13 new glyphs in `runes.ts`). Carrapeta matches gild them. The toy hammer has none. Look only.
- Debug panel: the weapon picker's previous and next buttons sit together on their own line above the selects, so they no longer move as the names change; the explorer's **clima** row is locked on maps without weather, with a note to pick the Forja.
- An eclipse picked in the explorer's **céu** row forms over 6 s instead of snapping: the solar one slides the moon across the sun while the scene's light dims, the lunar one turns the day to night and then reddens the moon (`eclipseFormed`, `skyStateOf` in `client/src/debug/climate.ts`, `mixLooks` in `day-look.ts`). Debug only; an eclipse opened by URL starts formed.
- The R7 has its red dot optic back (frame, tinted glass and the lit red dot, `redDotSight` in `weapons3d.ts`), by the players' choice; the Skadi, Heimdall and Tyr keep their rune ring sights. A `reflex` mount with no rune is the red dot. Look only.
- The Forja neblina has a faint hush: a third channel of the weather bed, band-limited white noise (250 to 3200 Hz) at a very low gain, as loud as the fog is dense (`weatherBedLevels` in `client/src/game/weather-bed.ts`, `WEATHER_HUSH_*` in `audio.ts`), so the sandstorm and nevasca carry part of it. Sound only, every tier.
- The Forja weather sound stops when the match goes to the podium. The rain and wind bed was only updated by the HUD, which the podium skips, so the last round's sandstorm or storm kept playing over the results and on into the next match until the HUD ran again; queued thunder could also sound on the podium. The bed now updates before the podium branch (`weatherBedLevels`) and `Sfx.silenceWeather` drops queued thunder when the podium starts or a map loads.
- Bots lose a player in the fog sooner: their sight is half of the fog range (`WEATHER_BOT_SIGHT_FOG_SHARE` 0.7 to 0.5), about 345 units in the neblina, 485 in the sandstorm and 950 in the nevasca, since the sandstorm's dust and sand-coloured sky hid players' targets before the bots lost theirs.
- Eu Entrego backpacks gain padded straps, side pockets, buckles, shipping labels and a red tracker LED synchronized to the server clock. Carriers show team-colored shoulder straps and a sternum buckle across the vest (`client/src/game/render/flags.ts`).
- The Eu Entrego status line is a chip per team (backpack icon, team name in its colour and where its backpack is, 17 px, `.flag-chip` in `client/src/styles.css`, built by `Hud.setFlags`), and the backpack warnings on the left are larger (19 px title, 15 px detail), since players found them small. HUD only.
- The Eu Entrego backpack carrier moves at 92% speed (`CTF_CARRY_SPEED_MULT`, `carrySpeedMult` in `shared/src/ctf.ts`). The server sets `PlayerState.carrying` from the flags and the packed self state carries it for prediction, so protocol 43.
- Eu Entrego now schedules two Entrega Expressa events per match. Each doubles capture points for 40 seconds and adds a HUD countdown and MCP state (`shared/src/ctf.ts`). The snapshot deadline and transition events are additive.
- Debug defusion adds mirrored A and B plant sites to Forja, Forja: Vulcão and Escritório. The HUD, plant event and MCP report the chosen site. Bots split their pre-plant coverage, and the scenario explorer opens with both rings in view. Shopping keeps its fountain as site A. Protocol version 44.
- Bots on the Forja no longer see through the fog: the server reads the climate from its clock and caps how far a bot picks up an enemy at 0.7 of the fog range (`weatherSightUnits` in `shared/src/weather.ts`, `WEATHER_BOT_SIGHT_FOG_SHARE`, passed as `BotEnv.sightUnits` to `BotBrain.scan`): about 470 units in the neblina, 640 in the sandstorm and 1230 in the nevasca, against up to 2000 before. A clear day leaves their sight as it was. The MCP `hunt` pilot gets the same cap. No protocol bump.
- The Forja has nine more climates: sol forte, parcialmente nublado, abrindo, garoa, trovoada seca, neve fraca, nevasca, poluição and tempestade de areia (rows in `WEATHERS`, `shared/src/weather.ts`; nineteen climates now, so the seeded schedule changes). Two new levels, `heat` and `smog`, are grades only (`gradeHeat`, `gradeSmog` in `client/src/game/render/weather-look.ts`), so they cost nothing on any tier. The nevasca and the sandstorm close the air like the neblina, and the lamp halos and neon wash now fade by half a dense fog (`HALO_FADE_PER_DENSE`). Look and sound only, no protocol bump.
- The Forja ventania is dry (rain 0, was 0.2), and a new climate, **ventania com chuva** (`squall` in `WEATHERS`, `shared/src/weather.ts`), is the gale with rain, so a gale only sometimes rains. The seeded climate schedule changes with the new row. Look and sound only, no protocol bump.
- Forja storm thunder is heard after each lightning flash. Before, every noise burst was cut from the audio graph 2 s after it was queued (`release`, `VOICE_LIFETIME_MS`), so a thunder due more than 2 s after its flash (any strike past 1400 units) never played and nearer ones lost their tail; a burst now disconnects when it ends (`onended` in `Sfx.noiseBurst`). The roll was also noise under 90 Hz, which laptop speakers barely play, and only strikes within 900 units (about one in six) had a crack. Now every strike has a clap and a three-part roll above 150 Hz, plus a crack when near and a bass layer (`thunderLayers` in `client/src/game/thunder.ts`, played by `Sfx.thunder`). Same delay by distance. Measured on an offline render: 5 to 18 times the energy above 150 Hz. The scenario explorer plays the thunder once a click starts its audio, no longer only with **sons do cenário** on.

### 2026-12-03
- The Draupnir model has a unified barrel assembly, closed cylinder window, raked grip and frame ring (`weapons3d.ts`, `weapon-render-spec.ts`).
- Draupnir .44 (weapon 28, 700 ZPC under **Pistolas**) adds a six-shot secondary that never jams. Its cylinder turns and retains spent cases until the swing-out reload. The revolver and Azeitadora use the same drum builder and animation (`weapons3d.ts`, `drum-view.ts`). Protocol 42 carries the expanded roster.
- The Nordic models have a shared rune stroke table, side engravings and bronze, bone, ash and raven finishes (`runes.ts`, `weapons3d.ts`). The model contact sheet is available at `client/weapon-sheet.html`.
- Delayed remote burst rounds use the original shot origin if the shooter has already switched guns. Avatar weapon swaps dispose outgoing resources, and MCP drops a pending scope request when the new weapon cannot honor it (`shot-fx.ts`, `avatar.ts`, `tools/mcp/session.ts`).
- The recent guns that had a red dot no longer carry one. The R7, Skadi, Heimdall and Tyr have a rune ring sight (`ringSight` in `client/src/game/render/weapons3d.ts`, `reflex(…, rune)` in `weapon-render-spec.ts`), and Skuld, Sindri, Gungnir, Huginn, Tempestade, Loki, Hel, Valquiria, Berserker and Freyr aim over iron sights (`ads.kind` in `shared/src/weapons.ts`). This replaces the reflex sight entries below. The five newer pistols (Skuld, Sindri, Gungnir, Huginn and the Corvos) have their own silhouettes, named `style` parts in `weapon-render-spec.ts`. The Faísca and the other originals are unchanged. Look only.
- Forja neblina's sky at the horizon and below takes the fog's colour, so far walls dissolve into the sky with no white band (`denseFogShare` in `shared/src/weather.ts`, `gradeForWeather` in `weather-look.ts`). The additive lamp halos and the neon wash fade out in it too (`DayLook.halo`, `PropsView.setLight` in `props.ts`), since fog only added its colour to them.
- Forja overcast's silver lift scales with the sky's brightness (`overcastLiftShare`), so a cloudy night stays dark (night overcast sky about 0.21 to 0.04 linear luma; the day is unchanged).
- Sky clouds are larger, softer puffs: few in a clear sky and a continuous deck under overcast (`cloudThreshold` in `client/src/game/render/cloud-cover.ts`, uniform `cloudThresh`, same tiers). The lit side of a cloud whitens only in a bright sky, so a night deck stays dark.
- The explorer's **céu** row, and `?eclipse=`, turn the camera to the sun or the moon so the eclipse fills the view with the horizon in the lower part (`skyViewAngles` in `client/src/debug/climate.ts`). A camera move only.
- Forja overcast is a bright silver sky with real cloud: a new cloud cover (`WeatherDef.cloud`, separate from `gloom`), drawn by the sky shader (`CLOUDS` define, `WorldView.setClouds`) on the high and low tiers only (`QualityProfile.skyClouds`, performance keeps the flat sky). Storm, rain and sleet keep their gloom. Tuning: `client/src/game/render/world.ts`, `weather-look.ts`, `shared/src/weather.ts`.
- Forja neblina closes the air: a dense fog settles on a far plane of 650 units and a near plane of 40 (was about 1935 and 270), so an enemy at mid range is lost. Name tags, the Carrapeta, backpack and bug markers and remote tracers fade with the same fog (by view depth) on every tier (`fogVisibility`, `weatherFogRange`). Light fogs keep the 900 floor. Server and bots are unchanged.
- Eclipses are about one every 1 to 2 hours of play (`MOON_ECLIPSE_CHANCE` 0.05 to 0.35: 1 in 24 hours before, 17 in 24 hours now).
- The debug scenario explorer has a **céu** row (segue o relógio, eclipse solar, eclipse lunar) and `?viewer&weather=clear&eclipse=solar|lunar` opens it; the explorer's sky is set through `skyStateOf` (`client/src/debug/climate.ts`).
- The ZupoCoin chip is bigger so it reads at a glance: the coin is 72 px (was 44), the balance 26 px (was 16) and the quote line 13 px (was 11) (`.zpc-coin`, `.zpc-text` in `client/src/styles.css`). Look only.
- The ventania dust is soft tan motes and large faint wisps blown in gusts, instead of thin horizontal line streaks (`dustPosition` and `dustGust` in `client/src/game/render/weather-motion.ts`, drawn by `WeatherView` as two point layers). It fades with the climate blend instead of popping in. Client look only, same tier gating (`weatherParticles`).
- The loadout menu (pause menu and **pronto?**) offers only the three original primaries again, as a flat list (`loadout` is `true` only for the Forja R7, Brokkr SMG and Trovão 12 in `shared/src/weapons.ts`). The 14 newer primaries are chosen only through the ZupoCoin buy menu. `PRIMARY_CHOICES` shrinks with it, so the MCP `join` and `choose_loadout` enums, the protocol check and the bots' primary roll follow. No protocol bump: a saved setting with a newer primary falls back to the default.
- The "eliminado" banner fades out `DEATH_BANNER_SECONDS` (8 s by default, `.env`, 1–120) after a death only when there is no respawn countdown to show (LMS and Gincana spectating), so it no longer sits over the spectator camera there; with a countdown, as in the other modes and the debug defusion death cam, it stays until respawn (`deathBannerFaded` in `client/src/game/death-banner.ts`, `Hud.setDeathFaded`, `.death.faded`). It shows again on the next death. The server sends the duration as the additive `MatchInfo.deathBannerMs` (no protocol bump; an older server falls back to `DEATH_BANNER_MS`).
- Dev bots (`tools/bot-driver.ts`) hold fire while the line they are aiming along hits a wall (`shotBlocked`, as the server bots already did), so they stop emptying magazines into walls in Escritório when only a limb of the enemy is visible past cover. Regression test in `tools/test/driver-aim.test.ts`.
- Every recent gun with a red dot ADS (14 pistols, SMGs, the shotgun and fuzis) now has a reflex sight on its model, sized per family and raised so the dot sits at the centre of the view like the R7's, instead of aiming over iron sights with no crosshair. Gameplay numbers are unchanged. Checked in the weapon viewer (`?viewer&weapon=<TAG>&aim=1`) for all 14.
- The Corvos aims over iron sights again (`ads.kind: 'sights'`, no reflex mount in its render spec): two pistols have no single red dot to centre, and with iron sights the HUD crosshair stays in view while aiming. The other 13 recent guns keep their reflex sight.
- The snow on the Natal fir trees no longer flickers: the cap on each tier (and the white edge on the small trees) rose above the tier's top face instead of sharing its plane (`SNOW_LIFT_UNITS` in `shared/src/maps/shopping-natal.ts`, checked by `coplanarOverlaps` in `shared/test/shopping-natal.test.ts`). Look only.
- The lift shaft glass now stops bullets instead of letting them through (the walls in `liftShaft`, `shared/src/maps/shopping-top.ts`, lost `shoot: true`; same transparent glass look, impacts ring as glass). Nobody in the cab can be shot, as before, and now a shot from outside no longer crosses the shaft at all. Tests: `shared/test/lift-glass.test.ts`. Shared map change: older clients would still draw the same glass, but their own traces and tracers would let bullets through, so it needs a `PROTOCOL_VERSION` bump if mixed versions matter.
- The Corvos reload shows a magazine going into each gun: both guns rise while reloading so the exchange is no longer below the screen edge, and each fresh magazine arrives from the inside and the front of its gun instead of behind the forearm (the old one still falls out first, the second gun lagging by 6 ticks). Client look only, no sim or protocol change.
- The debug scenario explorer has spectator cameras: the **câmera de espectador** row (1ª pessoa, 3ª pessoa travada, 3ª pessoa livre, visão geral, from the match's own `spectate/camera.ts`) follows the stand-in holder, whose **portador** row stands or walks it and whose **carregando** row hangs a team backpack or the laptop on its back through `FlagsView` and `BombRenderer`. URL `spectate`, `carry` and `walk`; logic in `client/src/debug/scenario-spectate.ts`.
- The tactical shield behaves like the one in Counter-Strike 1.6: it stays drawn on the left arm, in the first-person view and on remote avatars, while a pistol or the hammer is in hand (the remote row has the new additive `RF_SHIELD` flag, `ViewModel.setWeapon` and `Avatar.setWeapon` take a `shield` argument), and its window is now a real cut-out closed by a clear pane (it was buried inside the opaque slab). The weapon viewer has an **escudo** row and `shield=1`.
- The Shopping meeting rooms are laid out again: the table stands in the middle of its wing with a chair at each computer and the laptop, a ceiling projector replaces the pedestal, a low cabinet sits under the screen board, a whiteboard hangs at the table's end, and the game wing gets a bench and a plant in each wing. Tables use the light `desk` material (the `wood` one rendered near black) and the ping-pong top and chairs use `white` with their tint. `PROTOCOL_VERSION` is 41 (new solids, plus the lift shaft glass above): `shared/src/maps/shopping-offices.ts`, tests in `shared/test/shopping-offices.test.ts`.
- In the weapon categories, **Esc** and **Backspace** both go back to the category list, in the buy menu and on **pronto?** (the buy menu only took Backspace and **pronto?** only Esc). Esc closes the buy menu from the category list, as before. The back buttons name the key (`isBackKey` in `client/src/game/weapon-menu.ts`).
- The debug weapon picker (weapon viewer and scenario explorer) has previous and next buttons that walk every weapon in menu order across categories (`stepWeapon` in `client/src/game/weapon-menu.ts`, `steppers` flag of `weaponPicker`). The lobby and pause pickers are unchanged.
- Players walking into a bush (non-solid `plant` blocks, as in Escritório) no longer see the room through the leaves: the plant material draws both faces (`isWalkIn`, `client/src/game/render/mat-sides.ts`). Look only.
- The defusion laptop overlay (planting and defusing) is up to 960 px wide instead of 720, so its screens can be read in a match (`.defuse-overlay` in `client/src/styles.css`). Small windows still shrink it to fit their height, so its top is never cut.
- First blood is announced once per round only in LMS and Gincana. In debug defusion and hora de almoçar it is announced once per match, no longer again when a round turns (`Game.startBombRound` and `startLunchRound` stopped re-arming it). Server only, no protocol change.
- Forja: Vulcão gets blood red neon baseboards and wall and floor wash in place of the base map's lime (`buildForja({ neon })`, `VULCAO_NEON_BLOOD_RED` in `shared/src/maps/forja-vulcao.ts`). Same boxes and props as before, only the colour; the base Forja stays lime. The lime trims on the wall tops and buildings are unchanged.
- Fix the first-person arms coming away from the body when reloading while running (seen on the Faísca P9): the run pose no longer applies during a reload, as it already did not while firing or aiming (`runPoseHeld` in `client/src/game/render/movement-pose.ts`, used by `viewmodel.ts`). The weapon viewer gets `run=1` to hold the run pose (`?viewer&weapon=faisca&reload=0.4&run=1`).
- The announcer voice speaks "Na cabeça!" on a headshot with no streak title, and a streak between or past the tiers keeps the last title it reached (6 is a rampage, 8 and 9 unstoppable, 11 and up the god of the forge) instead of staying silent (`streakTierOf` in `client/src/game/streak-tier.ts`, `announcer.ts`). Client only.
- The podium shows each player's best kill streak: a `seq` column in the full ranking and "maior sequência" on the top-3 cards, from the `best` field the server already sent in the results (`client/src/ui/overlays.ts`). Client only, no protocol change.
- Tactical shield, the Escudo Balístico (weapon 27, ZPC 1800, `Especiais`, not in loadouts): carried in the primary slot, it stops frontal rays through a 120 degree arc (not legs), slows its holder to 85% and never fires, so the pistol in slot 2 fights. A stopped shot sounds a clang and sparks at the holder; the holder hears it plain. Protocol 40 adds the `block` event; the viewer and the first-person view show the shield in the left hand with the pistol in the right (`shared/src/shield.ts`, `shared/src/weapons.ts`, `server/src/game.ts`, `client/src/game/render/viewmodel.ts`).
- Sights, carry handles, scope mounts and optics now stand on the receiver or handguard instead of hanging in the air, and a test (`client/test/weapon-connected.test.ts`) keeps every weapon in one piece.
- Forja: Vulcão, a variant of Forja built from the same map with a volcano option: a stepped rock cone with a smoking crater and four lava pools on the anvil. Lava burns about 40 health a second (server, no killer, `lava: 1` on the kill event, feed line "queimou na lava"), spawns and airdrops skip it, and bots and MCP `hunt` route around it (`shared/src/maps/lava.ts`, `forja-vulcao.ts`, `server/src/game.ts`, `nav.ts`, `bot.ts`). The smoke follows `QualityProfile.ventSmoke`, so `desempenho` builds none. Needs the Forja neon change first. Protocol 38 unchanged.
- Added 19 Norse-themed guns across pistols, shotguns, SMGs, rifles and snipers (`shared/src/weapons.ts`).
- Skuld G18 and Freyr F2 fire three-round bursts with staggered client effects (`sim.ts`, `shot-fx.ts`).
- Heimdall M4 and Hel TMP have suppressed shot audio and effects, with shorter audible range in MCP (`hearing.ts`, `weapon-render-spec.ts`).
- Vidar AUG and Odin SG have one scope level. Ullr Scout, Fenrir G3 and Surtr 550 have two (`zoomFov` in `weapons.ts`).
- Corvos is drawn as two pistols (`dual` in its render spec, `dual-pistols.ts`): shots alternate hands with the kick, flash, casing and smoke of the firing pistol, the off-hand reload starts 6 ticks (100 ms) later and catches up during the rack, both slides lock back when empty, and remote avatars hold both. The kill feed icon is one side silhouette. The debug viewer alternates shots and has a **sem munição** toggle. Client only, no sim or protocol change.
- A teamkill no longer claims first blood: with friendly fire on, the first real enemy kill of the round is the one announced (`isFirstBlood` takes `teamkill`).
- Weapon models use family builders and a render spec per weapon (`weapon-render-spec.ts`). The viewer readout includes the family.
- Loadout and ZupoCoin menus open by category, then by weapon (`weapon-menu.ts`, `zpc.ts`). The buy menu sells pistols for the secondary slot and keeps golden offers primary-only.
- The debug viewer and scenario explorer pick a category and weapon from the shared table. The viewer defaults to Azeitadora and still opens any weapon by tag.
- A focused menu button keeps Enter and Space for its own click, so "Voltar às categorias" no longer buys the highlighted offer. The explorer's weapon picker follows the gun in hand, and a failed icon bake is retried once before the feed keeps its text tag.
- MCP derives loadout and buy keys from the weapon table. `you.slots.secondary` names the carried secondary, and `pistol` remains its alias. Dev bots rotate through the loadout table. Bot crouch decisions apply the shotgun rule to the whole category.
- The kill feed bakes and caches the icon for each weapon when it first appears (`weapon-icons.ts`).
- The AWP returns to its stronger first-person kick (`kick-anim.ts`), replacing the softer kick recorded below. Only the AWP uses the handle lift during magazine reloads (`reload-anim.ts`).
- The ZupoCoin chip icon is the supplied comic-portrait gold medallion, cut to a circle (128 px) and shown at 44 px with a soft shadow, instead of the whole banknote pile at 34 px where the portrait was unreadable (`client/public/brand/zupocoin.png`, `.zpc-coin`).
- The lobby backdrop and README poster are the new "Sombras Neon" art (`client/public/brand/cover.jpg`, same 4:3 box and wordmark spot, so the `.lobby-cover` mask is unchanged).
- Forja gets lime neon baseboards around all four perimeter walls, with a soft wall and floor wash on high and low graphics (`shared/src/maps/forja.ts`).
- A single hold-to-lean binding (F or Mouse 4 by default) replaces the two lean shortcuts. While held, the bound strafe keys choose the lean side in matches and explorer walking (`client/src/game/lean-input.ts`).
- Debug defusion uses the same map-specific planting disc for the red ring, E prompt, server and agents. Both Shopping variants centre a 136-unit disc inside the fountain basin at the local walking height. Protocol 38.
- Weapon definitions in `shared/src/weapons.ts` supply slots, prices, kill rewards, loadout choices and airdrop weights. The self snapshot carries the secondary weapon id and ammo and jam counts for the two carried guns. The 27-weapon roster moves the protocol to 39.

- The Christmas kits go back on the players and the podium of `shopping-natal` as well as the hora de almoçar colleagues (`FESTIVE_SOLDIER_LOOK` for the remote avatars and the podium, `FESTIVE_COLLEAGUE_LOOK` for the colleagues, same kit from the same name). Look only.
- Fix the defusion laptop overlay cut at the top in a match: `.game canvas` (100% by 100%) outranked `.defuse-overlay`, so the canvas filled the screen and `bottom: 96px` pushed its top off it. The overlay rule is now scoped under `.game` and `.dbg-stage` and also fits short windows by height. The painting moved out of `Hud.setDefuse` into `paintLaptopOverlay` (`client/src/game/laptop/overlay.ts`).
- The Konami debug explorer gets a **modo de jogo** row (`client/src/debug/scenario-mode.ts`) that shows each game mode's objective in the scene: the debug defusion laptop by stage and story with the defuser's overlay, the CTF backpacks, the lunch restaurant with colleagues, and the dropped Carrapeta. The modes with no scenery say so. URL `?viewer&mode=<mode>&laptop=<stage>&story=<n>&map=<id>` opens it directly. Debug only.
- The Christmas kits (Santa hat, elf hat, antlers) move from the players to the hora de almoçar colleagues on `shopping-natal`: players and the podium are plain again, and `ColleaguesView(festive)` dresses each colleague from their name (`FESTIVE_COLLEAGUE_LOOK` in `client/src/game/render/avatar.ts`). This replaces the player kits of the earlier Natal avatars change. Look only.
- Bots hold fire into the map: before a bot pulls the trigger it traces its own view line to the target and does not shoot when that line hits the map more than `SHOT_BLOCKED_MARGIN_UNITS` (24) short of it (`shotBlocked` in `server/src/bot.ts`). Bots aimed a little low or kept firing as a target stepped behind cover, so a sixth of their shots on Escritório (a third on Forja) hit a wall, a partition top or a desk. Measured in-process, 3 seeds of 120 s with 8 bots in TDM: shots into the map fell from 13% to 4% on Escritório, 31% to 5% on Forja and 6% to 2% on Shopping, with the same kills (172 to 169, 140 to 137, 132 to 142). Server only, no protocol change.
- Carrapeta Dourada: a new holder now starts with 200 health as well as 200 armour (`CARRAPETA_HEALTH` in `shared/src/constants.ts`, set in `Game.updateCarrapeta`). Losing the Carrapeta caps health back to `MAX_HEALTH` like armour, Batata Quente still halves both (200 health becomes 100), and the HUD health bar stops at full while the number shows the real value. Health was already a plain number in the snapshot, so no protocol change.
- The world camera's near plane goes from 1 to 4 units (`WORLD_NEAR_UNITS` in `client/src/game/render/world-camera.ts`, used by the match, the explorer, the benchmark and the shot harness). A 24 bit depth buffer resolves `z * z / (near * 2^24)` units, so faces that sat 0.06 to 0.6 units apart (partition tops, easels, wall plaques) flickered from across the mall: now 0.015 units at 1000 and 0.06 at 2000, four times finer. The closest the eye gets to a wall is `PLAYER_RADIUS` (16), so nothing a player can reach is clipped. Look only; confirm on a real GPU.
- Sale easels (cavaletes) no longer flicker from a distance: the printed face floated 0.06 units off the panel and the ribbon 0.08 units off the print, less than the depth buffer resolves past about 1000 units. The print and ribbon now float 0.3 units (along the panel's own normal, so the tilt no longer eats into it) and their materials carry a polygon offset, the ribbon's stronger. The recycle bins' printed panels got the same 0.3 gap. Look only (`client/src/game/render/mall-scenery.ts`).
- The pause menu's tab row no longer gets squeezed: with the tallest page the menu reached its max height and flex shrank `.menu-tabs`, clipping the labels (36 px row measured down to 14 px in a static copy of the layout). The row now has `flex: none` in `client/src/styles.css`. Look only.
- Aimed shots leave from the gun: the tracer (match) and the muzzle flash and tracer (debug explorer) started at a fixed spot near the hip, so with the gun centred by aiming they came from where it would be without aiming. They now start at the muzzle as drawn (`ViewModel.pointInWorld` in `client/src/game/render/viewmodel.ts`, used by `ClientGame.onLocalShot` and the explorer's `muzzlePoint`). Look only.

- Shopping Sul Rio: Natal has twinkling light strands around the pharmacy crosses at Droga Raio and the mirrored Pague Pouco storefront on the Mirante, visible on high graphics (`shopping-natal.ts`).

- Shopping Sul Rio and Natal menu boards and food court partitions have raised decorative caps to eliminate flickering tops (`shopping-deck-walls.ts`).

- Debug scenario explorer: an **aura** row (nenhuma, dourada, Batata Quente) puts a stand-in Carrapeta holder ahead of the view with the flame, ring and screen-edge glow, through the real `CarrapetaView` on the selected tier. Debug only; `client/src/debug/scenario-aura.ts`, the explorer and the weapon viewer's stage overlays.

- Weapon jam motion: a jam catches the gun (a short jerk back and up, then a shudder that dies out in about 0.3 s), the gun settles into its hang with a few degrees of tilt toward the ejection port and a faint hand wobble, each rap gets a small rebound after its slap, and the rap that clears the gun lets it back up in 0.25 s with a little overshoot (`client/src/game/render/jam-anim.ts`, `ViewModel.stepJam`).

- Rainbow sprays look like a glossy neon tube: a bright halo, a white hot core and a diagonal gloss, painted once into the cached texture, and the slot material skips tone mapping so the day and night look does not dim them (`client/src/game/render/spray-look.ts`, `Effects.spray`).
- Debug scenario explorer: in **andar** a **defeitos** row (the match's jam chance, never or always) and a **travar a arma agora** button jam the walker's gun, and picking a gun in **arma** shows it, with the first-person jam pose, the jam sounds and the amber notice, as in a match. Debug only; `client/src/debug/scenario-jam.ts`, the explorer and the weapon viewer's stage overlay.

- The Shopping meeting rooms are bigger and even: 448 × 144 units (were 272 × 144) with the walkway doors on the centre line, so the room is two equal wings. One wing keeps table tennis and gains a score board and an ad screen, the other has a longer meeting table with three computers, two laptops and the projector. A lamp bar hangs over each wing and the walkway. The east wall stays at x 1408 (the bay lane), so the room grows to the west. `shared/src/maps/shopping-offices.ts`; the doorway test coordinates moved with it, and the Shopping benchmark tour now turns back along the aisle in front of the room (`client/src/benchmark/tours.ts`) instead of walking through where its west wall stands.

- Batata Quente keeps a standing tag on the left role badge for as long as the event lasts: `carrapetaRole` adds `event: 'Batata Quente'` while `frenzyUntilMs` is in the future, drawn as an orange pill (`.bomb-role-event`) with no seconds in it. The countdown stays on the status strip.

- The death camera no longer stares at the floor: it turns to the killer while in view, then to the nearest living player in view (`deathLookTarget`), and only looks down at the body when nobody is in view.

- Escritório's neon baseboards no longer have round halos. Their lime light now spills up the wall and across the floor as a soft wash, like a wall-washer LED bar: a new look-only `neonWash` prop (`client/src/game/render/neon-wash.ts`, one additive mesh, high and low tiers only through `QualityProfile.neonWash`). The baseboard boxes and every solid are unchanged.

- Shopping Sul Rio is now Shopping Valhalla, and its Christmas variant Shopping Valhalla: Natal, to keep a Viking name; the radio stations became Rádio Valhalla and Rádio Valhalla Natal. Only the display names, docs and skills changed: the map ids (`shopping`, `shopping-natal`) and everything on the wire are the same. Older entries below keep the name they were written with.

- On the Christmas map (`MapDef.festive`, set on `shopping-natal`) every player figure wears a Christmas kit: Santa hat with beard and whiskers, elf hat with scarf, or reindeer antlers with a red nose, picked from the player's name (`client/src/game/render/festive-kits.ts`, one shared mesh per kit, also on the podium). Look only.

- The Forja has weather: a shared clock picks one of nine climates every few minutes (limpo, nublado, chuva, chuva com trovão, neve, ventania, neve com chuva, neblina, brasas), blended into the next. It changes the look (the sun hidden under cloud, greyer sky, fog that shortens the view, lightning flashes), the particles (rain, snow, embers) and the sound (rain and wind bed, thunder after the distance), never the rules; no protocol change. Rules in `shared/src/weather.ts`, the view in `client/src/game/render/weather-view.ts` and `weather-look.ts`, the scenario explorer's **clima** row (reached from the debug path: Konami, cenário, Forja) and `?viewer&weather=` for a harness (`&flash=1` holds a lightning flash), the gale's tan dust streaks, and MCP `get_state.weather`.


### 2026-12-02

- The free-fall panel moves to the right edge while the buy menu is open, so it no longer sits on top of the menu (`.buying .drop-hud` in `client/src/styles.css`, class set by `ClientGame.updateHud`). Style only.

- AWP reload swaps the magazine by hand like the R7: the gun is lifted and turned instead of dropping low, the old magazine falls out of the well and the fresh one comes up under the supporting hand, all in the first-person view. The AWP takes the rifle's exchange path (`MAGAZINE_EXCHANGE` in `client/src/game/render/reload-anim.ts`, with its own `EXCHANGE_FRAMING` row in `viewmodel.ts`) and its magazine is a bigger box (`weapons3d.ts`). The gun rolls back to its normal view over the first half of the bolt phase. Look only, every tier.

- The AWP kicks less in the first-person view: a smaller, slower knock instead of the shotgun's hard shove that put the receiver in the shooter's face (`SNIPER` in `client/src/game/render/kick-anim.ts`). Look only.

- AWP reload stays in frame and moves smoothly: the gun is lifted and turned like the pistol and the R7 instead of dropping low, so the hands and a larger, readable magazine show the swap, and the gun rolls back to its normal view while the bolt is worked. The shooting hand reaches for the bolt before its phase opens instead of snapping to it (it used to jump in one frame), the seating clack is spread over a longer stretch for the AWP (`seat` in `MAGAZINE_EXCHANGE`), and the bolt handle lifts before it is drawn back again (`client/src/game/render/reload-anim.ts`). The soft kick above stays. `client/test/reload.test.ts` pins that no channel kept in view moves more than 0.2 in one tick. Look only, every tier.


- Bots hunt in elimination rounds. In a live LMS or Gincana round a bot goes for the nearest rival (the other team in Gincana) instead of roaming shops, airdrops and random nodes, and it restocks only when badly hurt (`pickEliminationGoal` in `server/src/bot.ts`). Survivors stand still through the pause (`server/src/game.ts`, `runBots`). `tools/bot-floors.ts` gains round stats for LMS and Gincana, and its observer no longer counts as a survivor.


- Guns can jam. A trigger pull from any gun but the hammer and the Azeitadora jams about once in 330 pulls (`JAM_CHANCE_PER_SHOT`, `shared/src/constants.ts`); the jammed gun fires nothing until six fresh taps of fire clear it (`JAM_RAPS_TO_CLEAR`, `JAM_RAP_MIN_TICKS`). The rule is in `weaponTick` in `shared/src/sim.ts`, switched by the `WEAPON_JAM` setting (default `1`, `0` turns jams off; `.env.example`, `compose.yaml`, `server/src/config.ts`), sent to clients as `MatchInfo.weaponJam`. Wire: `PROTOCOL_VERSION` 36, the packed self state carries the jams and the rap tick, remote rows carry `RF_JAM`, and a `jam` event tells everyone when a gun jams or clears. Bots tap fire on the rap rhythm, and MCP agents get `you.jammed` and `you.jamRaps`. `applyCmd` takes the match's `SimRules` as a required argument.

- Client side of weapon jams: an amber notice above the ammo counts the raps left and the bound fire key, each rap slaps the gun from the side in first person and the jammed gun hangs lower, and the jam and its clear play a click and a bolt snap (positional for other players). The debug weapon viewer gets **travada** and **bater** (`jam=1`). Client only, so the protocol is unchanged (`client/src/game/jam-notice.ts`, `client/src/game/render/jam-anim.ts`, `client/src/game/client.ts`, `client/src/debug/weapon-viewer.ts`).

- Bots run on screen: a standing bot on the ground at running speed shows the avatar's run pose to every player and spectator, and drops to the walk while it fires or slows (`visualSprint` in `client/src/game/render/run-pose.ts`). The sim, protocol and server are unchanged: bots still never sprint, and their footsteps, noise and stamina stay as before.


- The Carrapeta holder wears a golden body haze on every graphics tier, so other players see who holds it, and during Batata Quente the haze, the floor ring and the first-person screen edge gain a red layer. The haze is one shell mesh that breathes on high and low and holds still on performance; a new `carrapetaGlowPulse` tier column says which (`client/src/game/render/carrapeta.ts`, `carrapeta-aura-look.ts`, `client/src/ui/hud.ts`). Client only; no protocol, server or MCP change.

- Health on death: the vitals chip kept the last snapshot's health when a lethal hit came between two snapshots (no HUD update runs while dead), so the player could die showing 12 or 40. The `kill` event for the local player now sets the vitals to 0 at once (`ClientGame`, kill handler).


- Debug scenario explorer sprays walls: the `spray` key (`G` by default, rebindable) works in fly and walk mode and places the match's spray (same range and placement, the local player's colour, the spray sound), with a **spray** row (aleatório 10% by default, sempre arco-íris, nunca arco-íris) and **limpar sprays**. Unlimited, paced by the match's 2 s cooldown. Pure logic in `client/src/debug/scenario-spray.ts`. `sprayPlacement` in `shared/src/spray.ts` now takes any `Pick<CollisionWorld, 'trace'>` (same behaviour). No server, protocol or MCP change.

- Touchpad tips follow the player's rebinds of the wheel, lean and aim, partial lean and wheel rebinds included (`client/src/ui/controls-list.ts`).

- The Carrapeta beam and aura are built only on the tiers that draw them, so the performance tier never allocates them (`client/src/game/render/carrapeta.ts`). No visible change on the other tiers.

- LMS and Gincana announce each round's end in the big centred banner (“fim de rodada”, the round number and who won it, or a draw), except the round that ends the match. It takes the banner slot at the same rank as the lead change, and Black Friday still beats it (`roundBanner` in `client/src/game/round-banner.ts`, skin `round` in `client/src/styles.css`). Client only; no protocol, server or MCP change.

- LMS and Gincana show one clock, the total, on the last round, where the round clock would read the same time (`roundClockSeconds` in `client/src/game/round-clock.ts`). Earlier rounds keep the two clocks. Client only.

- The touchpad tips on the controls page and in the Esc menu follow the player's rebinds of the wheel, lean and aim, partial rebinds included, instead of always showing the default keys (`client/src/ui/controls-list.ts`).

- Loot bags in LMS and Gincana: a player who falls leaves their primary with its rounds and their pistol rounds on the floor where they fell, until the round ends. A fresh press of USE within 72 units takes the rounds the primary has room for, or swaps the primary for the bag's gun (the old gun and its rounds stay in the bag), with a 0.5 s cooldown per player. Rules in `shared/src/loot.ts`, tuning under `LOOT_` in `shared/src/constants.ts`, server in `Game.dropLootBag` and `Game.takeLoot` (`server/src/game.ts`). The snapshot carries the bags as the additive `lb` rows and a `take` event answers the taker, with no protocol bump; MCP reads them in `get_state.loot` and `use` takes one. Bots never take bags. The client draws them (`LootView`, `client/src/game/render/loot.ts`), shows the USE line above the ammo (`lootHint`, `client/src/game/loot-hint.ts`) and plays a sound and a feed line on each take.

- MCP `use` makes a fresh USE press: a hold that starts while USE is still down releases it for one command first (`ActionOverlay` in `tools/mcp/actions.ts`).

- ZPC buy menu moved off the centre of the screen: it docks on the left edge like the radio menu (`.buy-overlay` in `client/src/styles.css`, 520 px wide), with no dimmed backdrop or blur, so the match stays in view. Only the panel takes the pointer.

- ZPC money chip moved to the lower right, above the ammo, where CS 1.6 shows the money (it sat above the vitals on the left). Style only: `.zpc-hud` in `client/src/styles.css`.

- The ZPC spendable balance holds one quote factor for a window (`ZPC_BALANCE_SECONDS`, 5 s by default, 1-60). The factor is taken from the quote at the window's start (`quoteFactor(serverMs, stepMs)` in `shared/src/economy.ts`), so the balance, affordability and buys change in steps, while the quote line, HUD chart and buy menu quote keep moving continuously. The window reaches clients as the additive `MatchInfo.economy.balanceStepMs` (no protocol bump; an older client uses 5 s) and MCP as `get_state.economy.balanceStepMs` and `secondsToNextBalanceUpdate`. Settings in `server/src/config.ts`, `.env.example`, `compose.yaml`, README.

- Carrapeta Dourada on the floor: a dropped Carrapeta is now a spinning golden top hovering over its spot, not only the beam of light. The top is a lathe profile in `client/src/game/render/carrapeta-top.ts` that follows the banner icon's silhouette (about 26 units tall, 12.7 units out at the belly), turns two times a second and bobs between 6 and 12 units above the floor, with three painted meridians so the spin shows. It is drawn on every graphics tier, the performance tier included. The beam and the holder's aura stay on high and low (`QualityProfile.carrapetaAura`), and `CarrapetaView` takes that flag per update instead of being disposed on the performance tier. No protocol, server or MCP change. Not seen in motion (headless software rendering gave still frames only).

- Debug defusion animates a bad deploy on the laptop while attackers plant the bug (`plant-screen.ts`), with planting frames in the laptop preview.

- Escritório’s green wall baseboards now glow with green neon halos (`shared/src/maps/escritorio.ts`). Superseded on 2026-12-03: the round halos are gone.

- The ZupoCoin HUD shows the bound buy key and countdown beside the wallet using the owner-only `buyopen` event. Spendable ZPC follows the quote by a small amount (`ZPC_QUOTE_BALANCE_SWING`), with fixed weapon prices. MCP state reports the factor and remaining buy time.
- The ZupoCoin buy menu compares standard and golden offers on each weapon row and shows shortcuts, stats, the equipped variant and any balance shortfall. Golden weapons cost twice as much and deal 25% more primary hitscan damage. Protocol 35 and the MCP `buy` tool carry the variant.

- LMS and Gincana have no join countdown. A round starts as soon as two players are ready, never one alone (at match start and after a pause that ends with fewer than two ready players), and the HUD shows "esperando jogadores" while it waits. A player who joins or confirms "pronto" in the first 30 seconds of a round (`ELIMINATION_ENTRY_MS`, tuning) enters it alive; later arrivals wait for the next round, which opens its own 30-second window. This replaces the earlier `ELIMINATION_WAIT` setting, which is removed with no alias, and the 30-second join window with its 20-second late entry. Server-only, no protocol bump: `startsAt` is gone from the waiting snapshot as an optional field that older clients ignore. `canStartEliminationRound` and `lateJoinOpen` in `shared/src/elimination.ts`.


- Mirante: four planters (and their mirrored four) stood inside the 200 by 20 ad boards, so a hedge showed as a green patch in the board's face, and the box of one planter even filled a board entirely. They now sit beside their boards (`cover` in `shopping-top.ts`: x -940, 467 and 1075, and the two narrow ones at z -796). `shared/test/mirante-planters.test.ts` fails a planter or hedge that overlaps any other box on the gallery, on both Shopping maps (two of its four cases fail on the old layout). Planters are solid, so this changes collision: `PROTOCOL_VERSION` is 34, up from 33, and an older client would bump into planters at their old spots. Sightlines and bot tests still pass. Not seen in the browser.

- Ray-Bão: the lenses flickered. Glass does not write depth and draws both faces, and every lens lay exactly level with what held it (the shelf tops, the stand tiers, and the glass top over the wooden table), so the depth buffer could not tell the two planes apart. Lenses now sit 0.2 units above their support (`LENS_LIFT_UNITS`) and the glass top starts 0.2 over the wood. `shared/test/ray-bao-glass.test.ts` fails any Ray-Bão lens level with a surface that writes depth (checked failing before the fix). Other shops still have glass resting level on something (railings on floors, iPera's watch faces); not touched. Not seen in the browser (no WebGL here).

- Multishop sells a wider range of appliances: a microwave, kettle, coffee maker, stand mixer and rice cooker on the two tables beside the air fryers and blender, a fridge, a tower fan and a washing machine on the floor against the side walls, a split air conditioner high on each side wall, and the upper back shelf now holds a mix of toasters, coffee makers, rice cookers, kettles, mixers, air fryers and blenders in place of plain boxes. All look only (no new solids, so the collision and the protocol are unchanged). Items on the till top were tried and dropped because the cashier's arm clears them by under 3 units.

- Toy train: the smoke was a single 0.95 second puff every 6 to 12 seconds, so it was on screen less than a tenth of the time and went unseen. It now leaves the stack every 1.5 to 3.5 seconds, lives 2.2 seconds, is bigger (4 to 11 units) and rises 12, with three puffs in flight per train (`trainPuffAt(serverMs, back)`, still a pure function of the server clock). A little tunnel (stone walls, roof, a green hill with a tree) covers the far rail of the table; `client/test/toy-train.test.ts` runs the engine and both wagons round the loop and fails if any of them touches the scenery, and checked it fails on a tunnel narrowed by 4 units. Not seen in the browser (no WebGL here).

- The steady hiss of the wall and duct vents was too quiet to hear (the `air` ambient voice: a 380 Hz band at gain 0.05, measured at 0.0063 RMS in headless Chromium, against 0.0009 for the ceiling fans and 0.044 at the peak of the new duct leak hiss). A first try at a bright 3.2 kHz band (0.020 RMS) sounded like a gas leak, so it is now a soft 1.1 kHz band (lowpass 2.2 kHz, gain 0.05) with a slow 0.25 Hz swell, which measures 0.010 RMS (1.6 times the old level) and reads as air through a vent. It still plays continuously within `AIR_AUDIBLE_UNITS` of a vent, on every tier.

- A shot air conditioning duct now hisses as well as puffing: `Sfx.ductHiss` plays bright filtered noise at the hole for the 2 seconds of the leak, swelling at once and fading with the puffs (`ductHissCurve` in `duct-leak.ts`, pinned by `client/test/duct-leak.test.ts`). It plays on every tier, since a sound costs almost nothing, while the visible puffs stay high only. Several pellets in one duct share one hiss (a 0.25 s gap). The scenario explorer plays it too. Measured offline in headless Chromium (the same filter graph and curve through an `OfflineAudioContext`, 0.5 s windows): RMS 0.044, 0.026, 0.010, 0.002, then 0 at 2 s.

- Touchpad help: the controls page (lobby, Esc menu and weapon viewer) ends with a **touchpad** section (tap to fire, two-finger click to aim, keys for lean, scroll for weapons, sensitivity), its labels taken from the current bindings (`touchpadTips` in `client/src/ui/controls-list.ts`). Client only; no protocol or tier change.


- `PROTOCOL_VERSION` is 33. The mall and map work (protocol 32 on its branch) and the ZupoCoin buy menu (also 32) were merged into `main` together, so the combined version moves one step to tell old clients from both.

- Shopping Valhalla: the four food court halos (`#ffd9a0`, one per kitchen) hung in the air 26 units under the slab with no fixture, the same defect the Mirante shop lamps had. Each kitchen now has a lamp bar (140 by 6 units) flush under the food court ceiling over its tray counter, and its halo hangs on the bar's underside. `shared/test/lamp-halos.test.ts` checks the food court colour too. The ground floor shops were already done with the Mirante (their inner pair of bars carries a halo each); the open promenade has no lights.

- Comfort for 24 players, from measurements (`tools/sightlines.ts`, `tools/bot-floors.ts`, `tools/bench.ts 23`). Escritório gets a mirrored pair of 208 unit opaque partitions between the Copa and the tables: clear bullet lines between walkable points fall from 80.8% to 46.7% and long ones (over 800 units) from 54.9% to 25.6% (`tools/test/sightlines.test.ts` pins them). Escritório and Forja get a mirrored pair of supply stands each (`shared/test/map-supplies.test.ts`). Bots: no stuck episodes before or after. `PROTOCOL_VERSION` 32 (new solids and stands).

- Shopping Valhalla and Natal get two mirrored "Sala de reuniões" under the food court deck, on the way from the landing strip to the end escalators (`shared/src/maps/shopping-offices.ts`, a table of room specs): desks with monitors and open laptops (the boutique models, exported from `shopping-boutiques.ts`), a wall screen, a projector facing a white screen and a small solid ping-pong table (32 units high). Two 96 unit doorways each. Sightlines 12.70% to 12.83% clear pairs. The two stuck episodes seen on Shopping were traced: a bot waiting for the closed lift door and a Mirante pocket by the rail and planters (`shopping-top.ts`), neither caused by the rooms.

- The toy train of Tô de Brinques runs on the high tier: `toyTrain` prop (engine and two wagons on the existing rails, 30 units per second, a 7.8 second lap), a small smoke puff every 6 to 12 seconds, a quiet chugging loop and a toy horn every 25 to 45 seconds, all scheduled from the server clock (`client/src/game/render/toy-train.ts`). The other tiers keep it parked on the rails, one merged mesh. `QualityProfile.toyTrainMotion` is high only.

- Shopping Valhalla: Natal hangs more twinkle lights on the shop fronts: each ground-floor shop sign has a long strand on both sides and a short one lower on each side (50 strands, up from 26; high tier only as before). The Mirante signs stand edge to edge, so they get none.

- The Mirante toy shop Brinco Center is now Tô de Brinques, with a new sign (bubbly multicolour letters, a star, a smile and a ribbon of bricks, an allusion to a real toy chain and not a copy of its logo): sign, wall screen, easel, README, AGENTS.md and the brand id (`to-de-brinques`, `shared/src/maps/brands.ts`). Look only, no protocol change.

- Brinco Center is the Mirante toy shop, and its easel and wall screen now say so: the easel shows a teddy bear (it showed earrings, read from the name), the screen offers toys from R$ 9,90 and a plush of the week. The shop gets four child mannequins (0.62 scale, `scale` on the `mannequin` prop, `Room.mannequin`, `Parts.at`, `armMatrix`) in bright outfits. Look only.

- The Mirante design and gift boutique Toc & Toque is now Tique & Toque: sign, wall screen, README, AGENTS.md and the brand id (`tique-toque`, `shared/src/maps/brands.ts`). Look only, no protocol change.

- The food court restaurant Madeiro is now Madeira: sign, menu screen, README and the brand id (`madeira`, `shared/src/maps/brands.ts`). Look only, no protocol change.

- The MCP no longer depends on a pin outside the repository. `.mcp.json` resolves the launcher with `${CLAUDE_PLUGIN_ROOT:-.}` (a bare `${CLAUDE_PLUGIN_ROOT}` stayed unexpanded when Claude Code read it as the project config, so the server failed to connect), and the `bump-calindra-strike-mcp` skill became `update-calindra-strike-mcp`, which keeps every MCP file in the project (`AGENTS.md`, README radio section updated).

- Spawn avoids exposed landing spots. `Game.spawn` scores each of its 12 candidates with `spawnScore` (`shared/src/spawn.ts`): the distance to the nearest living enemy, minus `SPAWN_EXPOSURE_PENALTY_UNITS` for each enemy within `SPAWN_EXPOSURE_RANGE_UNITS` that has a clear bullet line to the estimated landing eye (the rule the bots use). Server only, no protocol change by itself; bench with 24 players: 0.144 ms to 0.169 ms average tick.

- The sale easel (cavalete) shows the shop's logo, a product drawing that fits the shop and the discount on both faces, and the **BLACK FRIDAY** strip appears on it while the shop's storefront ribbon is on (same `saleOn` slot, one instanced mesh, `sale-easel-ribbons`). Art in `client/src/game/render/easel-art.ts`, the `saleEasel` prop now carries its brand. Look only.

- Shopping Valhalla: Natal. The two big fir trees (food court and Mirante) carry thick snow caps, clumps and a drift at the foot, the small display trees keep their thin white edge, and the planters and hedges of the mall get a snow cap (skipped where it would sink into a solid). The holly beside the lift level signs sits 10 units from the sign with flatter baubles, so it no longer reads as lying over it from an angle. Look only.

- The Mirante design and gift boutique Imaginário is now Lendárium: sign, wall screen, README, AGENTS.md and the brand id (`lendarium`, `shared/src/maps/brands.ts`). Look only, no protocol change.

- The Mirante jewellery boutique Pandorga is now Pandorgas: sign, wall screen, README and the brand id (`pandorgas`, `shared/src/maps/brands.ts`). It replaces the name in the 2026-11-29 entries below. Look only, no protocol change.

- The ground floor clothing store H&W is now S&M: sign, wall screen ("S&M Casa"), README and the brand id (`sm`, `shared/src/maps/brands.ts`). Look only, no protocol change.

- The food court grill Parrilha do Sul is now Panturrilha: sign (its "DO SUL" subtitle is gone), menu screen, README and the brand id (`panturrilha`, `shared/src/maps/brands.ts`). Look only, no protocol change.

- LMS and Gincana let a player who arrives during the first 20 seconds of a round (`ELIMINATION_LATE_JOIN_MS`, tuning) skydive into it; later arrivals still wait for the next round, which opens its own window. Someone who was already in the round cannot reconnect to respawn (`Game.spawnOnEntry` and `roundEntry`, `lateJoinOpen` in `shared/src/elimination.ts`). Server-only, no protocol change.

- The ground floor clothing store C&Á is now S&iya: sign, wall screen, README and the brand id (`siya`, `shared/src/maps/brands.ts`). Look only, no protocol change.

- The Mirante boutique L'Occitano is now L'Ucciano: sign, wall screen, README and the brand id (`lucciano`, `shared/src/maps/brands.ts`). It replaces the name in the 2026-11-29 entries below. Look only, no protocol change.

- LMS and Gincana show the round clock and the total clock side by side with "rodada" and "total" labels while a round is playing, and the last round is capped at the match end so both clocks reach zero together (`eliminationRoundEnd`, `shared/src/elimination.ts`; `.timer.dual`, `client/src/ui/hud.ts`).

- With `FRIENDLY_FIRE` on, team modes show a red "fogo amigo" chip beside the team badge, and the client's predicted tracers now hit teammates like the server does. `MatchInfo.friendlyFire` carries the effective flag (additive, no protocol bump; `Game.matchInfo`, `client/src/game/friendly-fire.ts`).

- Carrapeta Dourada shows the left role badge (the one debug defusion and lunch hour use) with whether you can kill: red "pode matar · cada um por si" when you hold the Carrapeta or nobody does, blue "só o portador · o time faz a força" while someone else holds it (`carrapetaRole`, `client/src/game/carrapeta.ts`, wired in `ClientGame.updateBombHud`). Client-only, no protocol change.

- LMS and Gincana fade the players who are out of the round in the Tab board rows and the LMS leader cards, while a round plays and through its pause, so the living stand out. `isFallen` in `client/src/game/fallen.ts` (tested in `client/test/fallen.test.ts`) decides it from the snapshot's `ps` rows, which list living players only; client only, no protocol change.

- Sprays: one in ten comes out rainbow (`SPRAY_RAINBOW_CHANCE` in `shared/src/constants.ts`, rolled by `Game.spray` with the injected random). The `spray` event gains an optional `rb: 1`; the field is additive, so `PROTOCOL_VERSION` stays 34, and an older client paints it in the player's colour. The client draws it with one cached rainbow texture (`client/src/game/render/spray-look.ts`). MCP `scene.sprays` and `scene.facing.spray` carry `rainbow: true`. Not seen in the browser (no WebGL here).

- The Carrapeta holder's aura is a golden flame instead of a haze cylinder: ten tongues rise from the feet around the body over a tapering core, and during Batata Quente a larger red-orange layer flickers half a turn out of phase. The shape and motion are pure in `client/src/game/render/flame-look.ts` (tested in `client/test/flame-look.test.ts`), drawn with the same two draw calls and the same tier rules as the old haze (flicker on high and low, steady on performance). Client only; no protocol, server or MCP change.

- First blood: the first real kill of each round gets a "primeiro abatido" banner with the killer and victim, a fanfare for everyone in the match and the announcer line when the anunciador is on. The server marks the kill with the additive `fb: 1` (`isFirstBlood` in `shared/src/first-blood.ts`; `Game` resets its flag where a round starts), MCP kill events carry `firstBlood: true`, and no protocol bump is needed.

- ZupoCoin buy menu shortcuts: Up and Down move a highlighted row, `G` flips it between standard and golden, Enter buys it (`buyNavKey` in `client/src/game/zpc.ts`). Every row shows its 1–5 and 6–0 key chips, and the footer lists the keys.

- `rebuy` (U by default, rebindable) buys the last offer bought in the match, or the equipped one, without opening the menu. A refusal shows its reason as a line, and the buy hint beside the ZPC chip names its key.

- Loadout lock in economy matches (Eu Entrego, debug defusion, hora de almoçar): the server ignores `loadout`, a player with a wallet spawns with the rifle, the click-to-play and pause-menu weapon selectors are disabled with a note naming the buy key, and MCP `choose_loadout` refuses and points to `buy`. Bots and other modes are unchanged. No protocol change.


### 2026-11-30

- ZupoCoin (ZPC) economy in Eu Entrego, debug defusion and hora de almoçar, the objective modes only (`MODE_RULES.economy`). Each player holds a wallet that starts at `ZPC_START` (800) and is capped at `ZPC_CAP` (16000): kills pay by weapon, captures, plants, defuses and round results pay, teamkills take money, and bots have no wallet. New settings `ZPC_ENABLED`, `ZPC_START`, `ZPC_CAP` and `ZPC_BUY_WINDOW_SECONDS` (`server/src/config.ts`, `shared/src/economy.ts`, `server/src/game.ts`). With `ZPC_ENABLED=0` those modes keep their airdrops.

- Buy menu on `M` in those modes: `1`-`5` buy the rifle, SMG, shotgun, AWP or LMG at their prices, the refusal reason shows in the menu, and a bought weapon closes it. The chip at the bottom left shows the balance as `ZPC XXXXXX`, the quote and a line chart of the last minute, redrawn four times a second. The quote is display only (`client/src/game/zpc.ts`, `ui/overlays.ts`, `ui/hud.ts`, `client/src/game/client.ts`). The coin image is `client/public/brand/zupocoin.png`, the coin of the supplied art alone (see the 2026-12-03 entry).

- Protocol 32: a `buy` client message, `wallet` and `buy` events, and `MatchInfo.economy` (`shared/src/protocol.ts`).

- MCP: a `buy` tool (`rifle`, `smg`, `shotgun`, `sniper`, `lmg`) that waits for the server's answer, and `get_state.economy` with the wallet, the quote, the window and the prices (`tools/mcp/tools.ts`, `tools/mcp/session.ts`, `tools/mcp/view.ts`). The MCP pin is not bumped yet.

### 2026-11-29

- Eu Entrego on Shopping Valhalla and Natal puts the two backpacks on the Mirante, at the mirrored spots the debug laptops use, instead of the ground. A new `MapDef.ctfBases` and the shared `ctfBases(map, groundY)` resolve them, with `flagBases` as the fallback; the lunch hold point still reads `flagBases`. Bots climb there, the stands and the capture marker follow the new height, `get_state.flags` reports each bag's `floor`, and `PROTOCOL_VERSION` is 31 (`shared/src/maps/shopping.ts`, `shared/src/ctf.ts`, `server/src/game.ts`).

- The Shopping recycling stations moved from beside the food court counters, about 100 units out from the back wall, to the back wall itself in the alcoves between kitchens, so they stop blocking the floor in front of the counters (`shared/src/maps/shopping.ts`). Their collision moves with them, so the protocol bump above covers it.

- Bots on the Mirante no longer stall against a solid piece when the replanned path started on the food court floor under them: `NavGrid.nearest` takes a floor bound for grounded walkers, so a repath starts on the walker's own floor (`server/src/nav.ts`, `bot.ts`).

- Seven Mirante boutiques that looked empty (Pandorga, L'Occitano, Calçados Pé Leve, Linha Fina, Papel & Cor, Multishop and iPera) now have look-only wall displays of goods on their side walls (`sideWallUnit` and `pinboard`, `shared/src/maps/shopping-boutiques.ts`, checked by `shared/test/mirante-boutique-stock.test.ts`). The displays are look only and add no solids, so the boutiques' collision and the protocol are unchanged.

### 2026-11-28

- Escalator sides finish level with the floor railing. The drawn glass and dark handrail sink 16 units over the last 96 units of each escalator (tuning values), so they meet the upper floor's railing instead of standing 80 units over the landing. The step blockers keep their height, so up to 16 units of each blocker at the top stay invisible (`client/src/game/render/escalator-rail.ts`, drawn in `prop-models.ts`).

- The Tab board's spectator list is a strip of icons: one per spectator, tinted by the side it watches, with your own ringed and the count in front. The icons carry the names while they fit in three rows of the board; otherwise the spectator list under the players keeps them (`client/src/game/spectate/board.ts`, `ui/hud.ts`, `styles.css`). The list is now the fallback instead of the only view.

- A calm bot still holding the hammer switches back to its rifle or pistol as soon as it has rounds, and a hammer that is not rushing no longer charges at a target beyond swing reach; it walks the nav path (`server/src/bot.ts`).

- A bot goal with no walk to it is dropped and not picked again for 3 seconds (`NO_ROUTE_TICKS`, `server/src/bot.ts`), so a roof with no stair no longer pins a bot in place. Restock, objective and roaming picks skip it; an attack directive skips it too.

- `tools/bot-floors.ts` counts a bot waiting for a lift cab as stuck. It gains `--first-seed` (start the seeds at another number) and `--episodes` (print each stuck episode with the brain's state).

### 2026-11-27

- The leave-site prompt that guards Ctrl+W no longer appears when the Vite dev server reloads the page after a code change (`unload-guard.ts`, listening to `vite:beforeFullReload`). Closing the tab or reloading by hand still asks.

- The Trovão 12 reload shows the supporting hand guiding each shell into the underside of the receiver (`reload-anim.ts`).

- Eliminated players in LMS and Gincana can use the spectator cameras and target controls until respawn (`client.ts`, `spectate/`). Gincana allows switching between teams locally, and the camera cycle includes a map overview.

- LMS and Gincana open a 30-second join window before the first round and after a pause that ends with too few ready players. The HUD and MCP read the waiting deadline from `snap.el.startsAt`.

- Shopping Valhalla: Natal clears the four ground-floor atrium trees and their halo and callouts. High graphics adds twinkling Christmas strings to the atrium edges, canopy and storefronts (`shopping-natal.ts`).

- Shopping Valhalla and Natal move all recycling cabinets to food court tray return stations beside restaurant counters (`trayStation` in `shopping-scenery.ts`), replacing the three-floor placement recorded below.

- LMS and Gincana show a 90-second round countdown and award timed-out rounds to the group with strictly the most survivors. Ties draw. `snap.el.endsAt` exposes the deadline to the HUD and MCP.

- Dead players waiting for the next LMS or Gincana round are exempt from idle kicks and warnings through the shared rule in `idle.ts`.

- Shopping Valhalla and Natal add fixed sale easels, Black Friday ribbons that rotate among storefronts (`sale.ts`), and wooden recycling cabinets on all three floors (`shopping-scenery.ts`).

- The iPera laptops carry the store's pear, in graphite, on the back of the lid (`pear` in `shopping-boutiques.ts`, three look-only boxes drawn the way the sign draws it); `shared/test/ipera-laptops.test.ts` checks every one has it.
- Shopping Valhalla: the warm halo of a shop's ceiling lamps hangs on its lamp bars. The Mirante boutiques had one glow floating between the two bars and 50 units behind them, and the pharmacies one off to the side; each bar now has its own (`Room.lamp`, shared by the stores, pharmacies and boutiques), and `shared/test/lamp-halos.test.ts` fails a shop light that is not on a bar.
- Shopping Valhalla: a lamp's glow no longer leaks onto the level above or below. A halo is a camera-facing sprite and reached through the slab next to its lamp (the ground floor lamps lit the food court floor, the food court lamps the Mirante); each halo is now cut at the floor and ceiling of its own level (`lightBand` in `shared/src/maps/light-band.ts`, `clipHaloToBand` in `client/src/game/render/halo-clip.ts`).

- The Amerikanas store is renamed **Américas** (brand id `americas`, sign in `store-signs.ts`).

- Food court kitchens have two staff aisles, one at each end: the server stands in the left one at the window and the cook in the right one, both on the deck over a dark tile skin. This replaces the single left aisle recorded above (`shopping-kitchens.ts`).

- Every staff arm moves now, not only one per role. A till worker's working hand and its other hand each have their own pose, and a pharmacist or cleaner works the cubby with both hands (`staffArmPose` in `prop-motion.ts`). `client/test/staff-clearance.test.ts` checks every pose against the drawn boxes and the other staff. This replaces the one-arm motion of each role.

- Américas sells KitKat: bars on its candy gondola, some opened to show the fingers, and an oversized one on the cap (`shopping-stores.ts`).

- Semsunga's table holds three desks, each with its own tower, keyboard, mouse and screen colour (`shopping-boutiques.ts`).

- Ray-Bão has four eyeglass stands against its side walls, each a metal pole on a base with three tiers of frames (`rayStands` in `shopping-boutiques.ts`).

- Calçados Pé Leve has a wall of shoes on three shelves, under a grille above the top shelf (`peLeve` in `shopping-boutiques.ts`).

- Each Mirante has full-length mirrors at both ends of its back wall, in the stretches no shop stands on (`lounge` in `shopping-top.ts`).

- Two new Mirante boutiques: Multishop on the north half (a red and white gadget store) and iPera on the south half (a white minimalist phone store). The three large slots of each half are 304 units wide (`LARGE_PARTITIONS` in `shopping-top.ts`).

- Every store has a digital screen. Food court kitchens show a priced menu, checked from the counter, and every other store a promotion. The content is in `shared/src/maps/store-screens.ts` and the screens are drawn from one shared atlas (`storeScreen` prop, `store-screen-art.ts`).

- Coloured lights glow in their own tint through the `glow` material (`client/src/game/render/glow.ts`): Rudolph's nose and the baubles. The `lamp` material stays warm white and ignores its tint.

- Shopping Valhalla: Natal has a frozen fountain. Both pools are solid ice that you can stand on, and shots pass through them like water. A plaque ("CHAFARIZ CONGELADO") stands in the atrium, and the debug defusion site is on the ice between the centre column and the south rim (`buildShopping({ frozenFountain })` in `shopping.ts`).

- Rudolph and Dasher are the two reindeer of the sleigh (`SLEIGH_TEAM` in `shopping-natal.ts`). Rudolph has the only glowing red nose.

- `PROTOCOL_VERSION` is 30, up from 28. The frozen fountain changes collision and the Natal bomb site is not on the wire, so older clients would walk through the ice or plant at the old spot (`shared/src/constants.ts`).

- Dev bots reconnect after a server restart or drop. `BOT_RECONNECT` (default `1`) waits 1 s, then 2 s, up to 5 s between tries, and a protocol mismatch or a join code still stops a bot (`tools/bot-reconnect.ts`).

- CTF: each backpack rests on a waist-high stand at its base. The owner's warnings are a column of alerts under the top bar (`flagAlerts` in `flags.ts`): carrying the enemy backpack, their backpack stolen, or their backpack on the ground. They replace the old carrying banner.

- Free-for-all and TDM show a big centred lead banner when the lead changes hands, with the score. Black Friday takes the same slot and beats a lead change, and one more banner can wait behind it (`event-banner.ts`, `lead-banner.ts`). The `lead` event carries the score.

- The Tab board lists the spectators with the side each one watches, and its footer counts players, bots, spectators and the total (`spectate/board.ts`). The welcome message carries the spectators, and a `spectators` message keeps the list current, sent as an essential message.

### 2026-11-26

- The Rener store is renamed **Brenner** (brand id `brenner`, sign in `store-signs.ts`).

- Merging the working kiosks (below) with the ground floor crews: `seller`, `stocker`, `pharmacist` and `cleaner` get arm motions (`prop-motion.ts`), and each kiosk gets a cash register on its counter (`kioskRegister` in `shopping-cover.ts`).

- The small atrium kiosks open a serving window over a 52 unit counter on their aisle side, with an attendant inside in the kiosk brand's uniform (Livraria da Travessura gets one in `STAFF_UNIFORMS`); an invisible solid `clip` box keeps the inside closed, and the aisle ad screen moves to the counter front (`smallKiosk` in `shopping-cover.ts`). Staff now work: the mannequin model is split into a body and arms, staff arms are two instanced meshes posed by `staffArmPose` (`prop-motion.ts`; cooks stir, cashiers scan, servers hand over) on the high and low tiers through the `staffMotion` quality column, and `performance` keeps the rest pose. Store mannequins stay static.

- Livraria da Travessura gets the counter and cash register the other ground floor stores have, so its cashier no longer works an empty desk (`travessura` in `shopping-stores.ts`). The same commit folds a bad merge: duplicated types in `staff.ts`, a duplicated line in `staff.test.ts` and duplicated Shopping bullets in `README.md`.

- The food court servers' arms no longer go through the kitchen side wall or the register. The server moves in to `SERVER_X` -120 and its register to 34 units off it on an 18 unit stand (`shopping-kitchens.ts`); each kiosk's attendant steps 4 units toward the far side and its register moves to 27 units (`shopping-cover.ts`). `client/test/staff-register.test.ts` checks the arm clearance in every pose.

- Shopping Valhalla: Natal no longer hangs a garland in mid air past the end of a Mirante fascia board (beside the Pandorga and L'Occitano signs): a storefront garland goes up only where fascia or wall covers its whole width behind it, and `shopping-natal.test.ts` checks every garland strand hangs flush on a fascia, wall or rail.
- The capture the flag mode is now shown as **Eu Entrego** instead of "capture a bandeira" (`MODE_LABEL` in `shared/src/protocol.ts`). The mode id `ctf`, `CTF_CAPTURE_LIMIT` and the rules are unchanged.

- Shopping Valhalla: Natal gets more Christmas: the glass lift cab carries garlands, wreaths and gifts that ride with it (`festive` on the `lift` prop, `addCabDecor` in `client/src/game/render/christmas.ts`, one merged mesh per cab), holly with baubles and a bow hangs beside each lift level sign with the sign face clear, and three snowmen (a new `snowman` prop, merged into the static props mesh) stand on a snow patch in the dead-end corner of each up escalator landing on the Mirante, clear of its exit. `shopping-natal.test.ts` and `client/test/christmas-props.test.ts` pin it.

- The Mirante back wall wainscot (a pale green panel with a charcoal band) no longer runs behind every shop: it was drawn the full width of the gallery, on the same plane as the pharmacy's and boutiques' own back walls, so it showed through them as a flat glass-like slab and its band stood out over their shelves. It now covers only the walkway by the stair bay and the stretch past the last boutique (`lounge` in `shopping-top.ts`), and `shopping-storefronts.test.ts` fails when two panels overlap on that wall.
- Food court staff are no longer taller than players: they stood on the 28 unit kitchen platform. Each kitchen now has a staff aisle cut out of the platform at its left end, and the cook and server stand in it on the deck (`shopping-kitchens.ts`); `shared/test/staff.test.ts` checks every staff member's feet are on the walkable floor.
- Each food court server now has a cash register beside them on the counter, on a steel stand just inside the serving window (`register` in `shopping-kitchens.ts`, look only, inside the kitchen clip). `shared/test/staff.test.ts` checks every server and cashier has a register within reach.
- Shopping Valhalla ground floor stores and the Mirante pharmacies get staff behind their counters: a cashier plus a till mate per store (seller, stocker, pharmacist or mall cleaner, `TILL_MATE` in `shopping-stores.ts`), each in a closed half of a cubby (`tillCrew`) behind a counter raised to `TILL_HEIGHT` 50 so it cannot be jumped. New roles and their dress are the `ROLE_DRESS` table in `staff.ts`, with brand polos for every ground floor store in `STAFF_UNIFORMS` and the shared `MALL_JANITOR` uniform for cleaners.
- The night sky draws the moon in four phases, one per day cycle (nova, crescente, cheia, minguante, lit as seen from Brazil), and rare eclipses: a coppery lunar eclipse on some full-moon nights and a solar eclipse that dims the day on some new-moon days, both deterministic from the server clock (`moonPhaseAt`, `eclipseAt` in `shared/src/day-cycle.ts`, `setSky` in `world.ts`, `dimForSolarEclipse` in `day-look.ts`).
- A rider in a glass lift cab no longer falls down the shaft now and then. The cab only held feet up to 8 units behind its floor, and each command runs it on its own clock, so a clock that stepped back, skipped ticks or fell back to the server's left the floor out of reach. Riding is now a state, `PlayerState.lift`, kept until the rider's centre leaves the shaft and sent in the self snapshot (protocol 28). A doorway that shuts on someone pushes them onto the cab or onto the landing, so nobody stays half on the slab edge as the cab leaves or walks through a shut door. `shared/test/lift-clock.test.ts` covers the clocks and the doorway edges.
- The Mirante gap shop is a new design and gift boutique per half, Imaginário (north, teal and yellow) and Toc & Toque (south, home decor in charcoal and terracotta), with gifts on the shelves, a display table of mugs and desk lamps and plush cushions, instead of a second Cacau Chou on each half, which stays on the ground floor only. `GalleryShopBrand` is gone (the gap shop is a `GiftBoutique` in `MiranteShops.gift`), and `shopping-fillers.test.ts` fails any brand with two stores on the same half.
- The Shopping Valhalla atrium loses its tables (the wooden Quiosque and the low wood table) and is spread out more evenly: the central cart, planter and info totem cluster by the lift moves out, and four small closed kiosks (Bobo's, Livraria da Travessura, Méqui, KFG) and two slim LED totems per half fill the empty patches. Kiosks and totems carry digital ad screens that hold each ad and slide to the next, a new `adScreen` prop drawn as one merged mesh over one shared ad strip (`shopping-cover.ts`, `props.ts`, `adScroll` in `prop-motion.ts`), moving only where `ambientMotion` is on.
- The lift level signs are no longer covered: the Natal wreaths over the lift doorways are gone, the signs sit 14 units over the doorway so the drawn lintel and lamp clear them, and `shopping-natal.test.ts` now checks every decoration, not only garlands, against every sign face.
- The Batatas Douradas (`mequi`) sign has narrower arches and a clear gap before its words.
- Store staff are now drawn with the store mannequin model itself (`addMannequin`), dressed as a mannequin `Outfit` in their brand's theme: a polo in the brand colour (Mequi light blue, Burguer Rei chocolate brown with orange, after those chains' real uniforms) and a white chef jacket trimmed in the brand colour for cooks (`STAFF_UNIFORMS`, `staffOutfit` in `shared/src/maps/staff.ts`). The separate staff body, the moving arms and the `staffMotion` quality column are gone.
- `F2` (remappable, **tirar print**) saves a PNG of the 3D view (`client/src/screenshot.ts`). It is browser-only, so the MCP cover test accepts `browser-only` keys with a reason.
- Store staff: a cashier behind each Mirante boutique till (in a cubby the till now closes with side panels), and a cook and a server in every food court kitchen, each in its brand's uniform. They are look only, placed where no player can reach (the boutique tills are 50 units tall, above the jump, and the Pé Leve shoe shelves and the lowest Brinco Center shelf sit clear of the cashier, and their arms move on the high and low tiers (`staff` prop in `types.ts`, `staff.ts` for the uniforms, `client/src/game/render/staff.ts` for the figures, `staffMotion` in `quality.ts`). `shared/test/staff.test.ts` pins the placement.
- Mirrors are their own `mirror` material (shiny silver, opaque) that rings as glass when shot, instead of plaster (`Room.mirror`, `SURFACE_OF`).
- Santas wear the black visor band across the face again.
- Shopping air vents sit where they belong: the Mirante pharmacy no longer has a third grille buried inside its duct, the Mirante boutique grilles sit on the back wall instead of 4 units in front of it, and the store duct grilles are 22 units tall so they no longer fill the 30 unit duct face edge to edge. `shared/test/vents.test.ts` pins it.
- Debug explorer (Konami code, **cenário**): a **sons do cenário** checkbox plays the map's ambient loops and speaker music, and a **movimento** row switches between flying and **andar**, where the walker moves, jumps and crouches under the match's rules and left click fires the selected **arma** with tracers, impacts and surface sounds. Key files: `client/src/debug/scenario-explorer.ts`, `client/src/debug/scenario-walk.ts`.
- Minotauro, the Mirante sports shop, sells more shoes (a shoe table beside the shoe wall), dumbbells on a rack, rackets on a pegboard, footballs and basketballs, rolled yoga mats, water bottles and backpacks, all look-only (`sportsGoods` in `shopping-boutiques.ts`).
- Minotauro, the Mirante sports shop, hangs a try-on mirror on each side wall (`sentauro` in `shopping-boutiques.ts`).
- The ZARRA store is now ZORRA (`brands.ts`, `store-signs.ts`).
- Shooting water splashes: `water` is its own surface (splash sound, pale blue spray) instead of ringing as glass, and still gets the pane impact on the way through (`isPane` in `shared/src/surface.ts`).
- The shopping air ducts are drawn as light galvanised sheet metal (a `duct` look in `buildWorld`: metal texture, low metalness), not dark metal or plaster, and still ring as metal.
- Escalator sides are one straight glass pane and handrail per side along the incline (`addEscalatorGlass` and `addEscalatorBody` in `prop-models.ts`); the stepped glass boxes stay as invisible blockers.
- The lobby and pause menu **issues?** link opens a new issue with the build commit (`__BUILD_COMMIT__`, set in `client/vite.config.ts`), protocol version, browser, window size and language prefilled in the body (`newIssueUrl` in `client/src/feedback.ts`).
- The cafe counter on each Mirante is gone: its gap holds a Cacau Chou chocolate shop with chocolate shelves, a glass display case and the till (`chocolates` in `shopping-boutiques.ts`, placed in `topFloor` in `shopping-top.ts`). Natal garlands skip any that would hang over a neighbouring sign (`shopping-natal.ts`).
- Ray-Bão, the Mirante eyewear boutique, fills with three shelves of frames on its back wall, a central table of open glasses and a try-on mirror on each side wall (`rayBao` in `shopping-boutiques.ts`).
- The five clothing stores of Shopping Valhalla hang a full-length mirror on each side wall (silver glass in a dark frame, look only), via `Room.mirror` (`shopping-stores.ts`, `room.ts`).
- A winded player pants with deep breaths until the sprint meter refills, slowing and fading over 3 s after (`Panting`, `Sfx.breath`).
- The display car of Shopping Valhalla is red and more car-like (stepped windshield, side glass, pillars, bumpers, grille, mirrors, rounder wheels with arches), with the same cover solids (`carStand` in `shopping-cover.ts`).
- Shopping air conditioning ducts are metal that stops bullets and leaks air for 2 s when shot (high tier only). The atrium ducts hang from a riser and the food court duct runs above the kitchen hoods instead of through them (`b.duct`, `onDuct`, `DuctLeaks`).
- In Carrapeta Dourada only the Carrapeta holder's guns are gilded (the rest of the match keeps the normal finish), every hammer is drawn as a red and yellow squeaky toy hammer, look only (`GILDED` and `toyHammer` in `client/src/game/render/weapons3d.ts`).
- Shopping Valhalla: Natal replaces each display car with a reindeer-drawn sleigh and a seated Santa (`shopping-natal.ts`). Protocol 27 keeps client, server and MCP collision maps in sync after removing the car cover.
- Standing and seated Santas reuse the store mannequin body in a Santa suit and the static prop batch (`santa.ts`). The KFG mascot wears a Santa hat in Natal (`store-signs.ts`).
- Natal: the food court tree and its gifts moved to the corner by the rail, off the escalator approaches.
- Bullet impacts: every surface now has a bright layer that cuts through the gunshot (concrete, plaster, ground, cloth, crate, container, wood, tile and plant were too low or too short to hear). `client/test/surface.test.ts` pins it.
- Natal adds garlands beside store logos, rails and pillars, and small Christmas displays inside shops and on food court counters (`shopping-natal.ts`).
- The Natal canopy gains a frost frame and crossbars that anchor the star strings. The falling snow volume ends at the underside of the glass (`shopping-levels.ts`, `shopping-natal.ts`).
- The food court burger chain is now called Batatas Douradas and the Mirante sports store Minotauro, on their signs and in the README (`brands.ts`, `store-signs.ts`).
- Shopping Valhalla clears its storefronts on all three floors and replaces the atrium ad masts with kiosks, planters, a bench and info totems. The Mirante gains two stationery shops, local shop ventilation sounds and staggered seating and cover (`shopping-cover.ts`, `shopping-top.ts`, `shopping-boutiques.ts`).
- Added LMS and Gincana elimination rounds, a chase camera for eliminated players, and lead announcements across scoring modes. MCP reports round state and alive counts. Protocol 26 adds the two mode IDs.
- The lobby and Esc menu share an **issues?** link with the GitHub mark that opens the fork’s issue tracker (`client/src/ui/issues-link.ts`).
- The first match after the server starts plays a random map and mode from the rotation instead of always the first one (`GameOptions.firstRotation`, drawn in `server/src/index.ts`).
- Day phases ease into each other over 2 minutes instead of 30 seconds, so dusk and dawn drift in rather than snapping (`DAY_TRANSITION_MS` in `shared/src/constants.ts`).
- Capture the Flag objectives appear as team-colored tech backpacks with LED strips and visible gadgets. They ride on player avatars and stand upright at bases and drop points (`client/src/game/render/flags.ts`).
- Shots through glass and water now ring off the pane with the glass impact sound, sparks and a bullet hole before the round stops behind it (`CollisionWorld.tracePane` in `shared/src/physics.ts`, `ClientGame.ringPane`). Before, bullets flew through panes silently and only the wall behind sounded.

### 2026-11-25
- New map Shopping Valhalla: Natal (`shopping-natal`): the Shopping Valhalla layout with Christmas decoration (trees, Santas, reindeer, a sleigh, gifts, wreaths, garlands on the Mirante rail, stars hanging from the roof) built on top of the base map in `shared/src/maps/shopping-natal.ts`, with the same gameplay, its own radio station (`shopping-natal` in `shared/src/maps/stations.ts`, track `client/public/music/shopping-natal.ogg`) and its own rotation entry.
- Falling snow in the Natal atrium, under the glass canopy: `MapTheme.snow` drives a client snow layer (`client/src/game/render/snow.ts`, pure motion in `snow-motion.ts`) built only on the `alta` and `leve` tiers (`QualityProfile.fallingSnow`).
- `PROTOCOL_VERSION` 24 to 25 (`shared/src/constants.ts`): the rotation has a fourth map, and a client without it would read the new map index wrongly.
- In a rush hour the defenders' lunch countdown drops two seconds per second instead of one, so it shows the round at the normal pace (`lunchStatus` in `client/src/game/lunch.ts`); the round length itself is unchanged.
- The ad columns carry shopping items up their masts (hanging bags, a sale pennant and a pendant lamp), and the lift has a level sign over each doorway (Térreo, 1º andar, Mirante) drawn from the new `floor` kind in `STORE_BRANDS` (`shopping-cover.ts`, `shopping-top.ts`, `store-signs.ts`).
- Bobi's is now Bobo's and Samsong is Semsunga (display names and signs only, brand ids unchanged); the Semsunga sign is a tilted blue oval with a wide wordmark.
- Every Shopping Valhalla kitchen, ground floor shop and Mirante boutique has more trade-specific decor (phones, tablets and screens at Semsunga, fitting rooms at the clothes shops, shelves at the pharmacies, and so on), static boxes only (`shopping-kitchens.ts`, `shopping-stores.ts`, `shopping-boutiques.ts`).
- The gallery ad boards no longer stand in front of the store doors: they sit between stores now, three per half instead of four (`shared/src/maps/shopping-cover.ts`).
- Each half of the Mirante gets one more boutique, Calçados Pé Leve and Perfumaria Essência, beside the cafe, whose counter is narrower now (`shared/src/maps/shopping-top.ts`, `shopping-boutiques.ts`, `client/src/game/render/store-signs.ts`).
- Shopping Valhalla atrium ad columns carry on to the roof with a thin non-solid mast and a hanging sign of the same brand, so they read as held up by the ceiling (`shared/src/maps/shopping-cover.ts`).
- The lobby offers a fullscreen hint and a button on browsers that support fullscreen (`client/src/ui/lobby.ts`).
- Both Konami debug views can enter and exit browser fullscreen from the panel (`client/src/debug/weapon-viewer.ts`).
- The Konami debug mode now lets players fly through any map and shows FPS, CPU and supported GPU frame timings, JS heap when available, and renderer counts in both views (`client/src/debug/weapon-viewer.ts`).
- Forja, Escritório and Shopping Valhalla have client-side speaker props for optional positional tracks from `client/public/music/`, with a live `musicVolume` control (tracks are not loaded or played while it is 0). The protocol version stays the same because speakers are local scenery and use no wire fields.
- Hurt server bots and the MCP hunt pilot can charge nearby enemies with the hammer and return to a gun when the rush ends (`server/src/bot-temper.ts`, `server/src/bot.ts`).
- `ViewModel` releases owned weapon resources on weapon or skin changes and frees its remaining resources on exit (`client/src/game/render/viewmodel.ts`).
- Restoring or selecting a weapon resets the reload slider to zero (`client/src/debug/weapon-viewer.ts`).
- Weapon viewer graphics tiers apply pixel density and reflection resolution immediately (`client/src/debug/weapon-viewer.ts`).
- The viewer verification recipe uses the sandbox client port, and the tag lookup test checks resolved weapon IDs directly (`weapon-viewer.md`, `debug-viewer.test.ts`).
- The weapon viewer opens by URL (`?viewer&weapon=<tag>&skin=&aim=&reload=`), reports `viewer:ready` or `viewer:error` in the title and has a skin choice (`client/src/debug/`).
- `AGENTS.md` and the `verify-calindra-strike` skill require every weapon to be in the weapon viewer and agents to test weapon changes there.
- The Azeitadora uses dark materials with lime accents by default and keeps its gold and walnut skin in Carrapeta Dourada matches (`client/src/game/render/weapons3d.ts`).
- The AWP scope lenses on the gun model are the dark blue-green coated glass again, replacing the faint clear green one (`client/src/game/render/weapons3d.ts`).
- The Azeitadora airdrop chance outside Carrapeta Dourada went down from 30% to 20%, below the LMG (`CARRAPETA_AIRDROP_CHANCE`).
- `node --run typecheck` passes again: the `goal` helper in `tools/test/carrapeta-goals.test.ts` has an explicit return type.
- The lobby join card carries a lime “BETA” ribbon (`client/src/ui/lobby.ts`, `client/src/styles.css`).
- Added this history file, the `record-fork-changes` skill that maintains it, and the rule in `AGENTS.md` that every change gets an entry.

## Baseline: upstream `310567f` to `cba52de` (2026-11-14 to 2026-11-25)

469 commits (364 without merges), 376 files, +43900 and -2208 lines. Upstream had no commit missing from the fork. This is the net state of the two trees, so features that were added and later removed are not listed.

### Runtime and tooling

- Node 24 or newer runs the TypeScript sources directly. The server has no bundle step, `tsx`, `esbuild` and the `build:server` script are gone, and the Docker image starts `server/src/index.ts`.
- Tests moved from Vitest to `node:test` and now cover `shared`, `server`, `client` and `tools`. The typecheck includes tests and tools.
- Scripts run with `node --run`, npm is pinned in `packageManager`, and the repo has a Nix flake with a direnv shell.
- New developer scripts: `bench`, `mcp`, `tools/bot-floors.ts` (bot movement report) and `tools/sightlines.ts` (map openness).

### Maps

- New map Shopping Valhalla (`shopping`): three floors, stores, boutiques, pharmacies, food court kitchens, escalators that carry the rider, a shared glass lift in each half that works as a safe room, supply stands, cover and a water fountain.
- Every map has a day, afternoon and night cycle and is sealed so a glider cannot land outside the walls.
- Map data gained flag bases, defusion bases, restaurants, interiors, lifts, supply stands and scenery props.

### Game modes and match flow

- New modes: capture the flag (`ctf`), debug defusion (`defuse`), hora de almoçar (`almoco`, Shopping only) and Carrapeta Dourada (`carrapeta`). The default rotation went from `tdm,ffa` to all six.
- In Shopping debug defusion the attackers start on the Mirante and plant at the ground floor fountain. A bug already planted scores when the match ends, and a dead player follows living teammates.
- Respawn went from 3 s to 5 s, and 12 s in the objective modes. In Carrapeta Dourada, dying while nobody holds it adds 8 s.
- Mode twists: Black Friday rounds halve the defusion fuse, each lunch round names a target restaurant and may be a faster rush hour, and in Carrapeta Dourada only fights with the holder deal damage while somebody holds it, with a rare Batata Quente frenzy.
- Players confirm "pronto" before entering and again after each podium, idle players are kicked, and warmup has infinite reserve ammo.
- Spectator mode with team choice and camera modes.
- Optional friendly fire.

### Weapons and movement

- Sprint with stamina, slide, lean and prone. Silent walk moved from `Shift` to `Alt`.
- Aim down sights for the pistol, rifle, SMG, shotgun and machine gun. The rifle has a red dot.
- The shotgun reloads shell by shell.
- New weapon Azeitadora, a grenade launcher used by the Carrapeta holder. It also drops from airdrops in other modes (30% chance, tuning value).
- Wall and floor sprays.

### Client

- Graphics tiers (`alta`, `leve`, `desempenho`), contact shadow levels and a benchmark.
- Remappable controls, pause menu tabs, primary weapon choice on the "pronto" screen and a weapon side setting.
- Stamina bar, stance icon, role chips, objective banners and weapon icons in the kill feed.
- Animated reloads, AWP bolt, machine gun belt, casings and barrel smoke, and reworked tracers.
- Per surface impact sounds, selectable sound packs, a kill streak announcer, water splashes and ambient loops.
- Radio menus (keys Z, X, V, B and N) with synthesized speech.
- Hidden weapon viewer (Konami code), new lobby cover and a GitHub button.

### Bots

- Bots play every objective mode, patrol around objectives, use lifts, handle stairs better, visit stores and rooms, and talk in chat and radio.
- Sight range now follows `BOT_SKILL`, as aim and reaction already did, and bots turn their view smoothly. Dev bots (`tools/bots.ts`) follow `BOT_SKILL` and play the objectives too.

### AI agents

- New stdio MCP server in `tools/mcp/` that joins as an ordinary player, with line of sight and hearing limits.
- Claude Code plugin (`.claude-plugin/`, `.mcp.json`), `opencode.json`, six skills in `skills/` for playing and hosting, and one for documenting features.
- Project skills in `.claude/skills/` for playing, verifying and bumping the MCP pin.
- `AGENTS.md` and `CLAUDE.md` with the project rules.

### Protocol and server settings

- `PROTOCOL_VERSION` went from 7 to 24, so upstream clients and servers do not interoperate with the fork.
- New settings: `CTF_CAPTURE_LIMIT`, `DEFUSE_SCORE_LIMIT`, `DEFUSE_PLANT_TIMEOUT`, `DEFUSE_PLANT_TIMEOUT_SECONDS`, `CARRAPETA_PICKUP_TIMEOUT_SECONDS`, `RESPAWN_OBJECTIVE_SECONDS`, `FRIENDLY_FIRE`, `READY_KICK`, `READY_KICK_SECONDS`, `IDLE_KICK`, `IDLE_KICK_SECONDS`, `IDLE_KICK_WARMUP_SECONDS`, `RADIO_COOLDOWN_SECONDS`, `RADIO_MAX_PER_WINDOW` and `RADIO_WINDOW_SECONDS`.
