# Access, power and defence rules (zombie base preview)

Source: `retomada/preview/base3d.html` (12,687 lines, the v23 build that `oracle/layout.json` was exported from). Read only. Line numbers refer to that file.

Not covered in depth: civilians, helicopter, reactor game, shock, earthquake and lava, radiation, mines, radio. Only their links to the systems below are listed.

## 0. Conventions

- Units: world units (u), seconds (s), speeds in u/s or travel fraction per s. Numbers are as coded; the design calls most of them tuning values.
- `K = 1.4` (line 7744). Doors, lifts, turrets, grilles and consoles are multiplied by K at build time (8348-8354) or written with `*K`. Card spots are multiplied by K in `cardsDeal` (8837). Some tables are not scaled (section 17).
- `layout.json` values are final world units (K applied). Cited as `layout.doors[i]`, `layout.hatches[i]` and so on.
- Player infection `me2.ph`: 0 healthy, 1 coughing, 2 falling (1.6 s, then 2.6 s more before standing as zombie), 3 zombie (8321, 8331). "Down" = ph 2. The prompt code tests `ph > 1` for "down or zombie".
- Zombie fields: `y0` floor height (0 = ground, negative = underground), `low` = crawler, `pipe` = duct zombie, `wait > 0` = not active, `dead`, `ice` = frozen (x4 damage taken, 8126).

## 1. Doors

### 1.1 Kinds

| Kind | Operated by | Opens | Closes | Locked when | Zombies |
|---|---|---|---|---|---|
| panel | person within 112 u (8258) | player toggle | player toggle, refused within 24 u of the door (8258) | power < 0.5, or sealed | refused at prompt (8229); break it (8339) |
| gate | person within 230 u (8258) | player toggle | player toggle, same 24 u rule | power < 0.5, or sealed | refused; break it (8339) |
| auto (sensor) | nobody | any person or zombie within 115 u and abs(dy) < 40, or power < 0.5 (8182) | 1.4 s after nobody is sensed (8182) | not locked: power off opens it; sealed doors ignore the sensor | open for zombies; never broken (8339) |
| card | person with card, or person inside the room | card scan (8843) | 5 s after nobody is within 130 u and abs(dy) < 40 (8850) | power < 0.5, or sealed (8843, 8850) | refused; break it (8339) |
| fire | nobody | open by default; open again when its room's seal ends (8169) | when its room seals (8164) | sealed | cannot be broken: closed only while sealed (8339) |

- Player reach uses `it()` (8254): horizontal distance under the radius and abs(dy) < 60. All doors sit at floor 0.
- The nearest usable prompt wins (8260).

### 1.2 Motion and blocking (8183)

- `open` (0 to 1) moves toward `want` at 1.6/s (panel, card, fire; full travel 0.63 s), 2.6/s (auto; 0.38 s), 0.45/s (gate, not sealed; 2.2 s), 3.2/s (sealed; 0.31 s).
- Solid (blocks walking, bullets, sight, and turret lines) while `open <= 0.7`.
- A player inside a solid door box is pushed out to 18.5 u from the door centre (8183).
- Gate leaves slide by `base` 91 u (layout `doors[11]`, `doors[23]`). Other doors have `base` 0.

### 1.3 Door list (layout.json `doors`, all 24)

| idx | kind | name | key | x | z | w | h | axis |
|---|---|---|---|---|---|---|---|---|
| 0 | panel | do bunker | - | -168 | -352.8 | 134.4 | 112 | x |
| 12 | panel | do bunker | - | 168 | 352.8 | 134.4 | 112 | x |
| 1 | auto | do reator | - | 1411.2 | -459.2 | 134.4 | 112 | x |
| 2 | auto | do reator | - | 1411.2 | 459.2 | 134.4 | 112 | x |
| 3 | auto | do reator | - | 1668.8 | 0 | 134.4 | 112 | z |
| 4 | fire | do reator | - | 1153.6 | 0 | 134.4 | 96 | z |
| 13 | auto | do laboratório | - | -1411.2 | 459.2 | 134.4 | 112 | x |
| 14 | auto | do laboratório | - | -1411.2 | -459.2 | 134.4 | 112 | x |
| 15 | auto | do laboratório | - | -1668.8 | 0 | 134.4 | 112 | z |
| 16 | fire | do laboratório | - | -1153.6 | 0 | 134.4 | 96 | z |
| 5 | card | da enfermaria | vermelho | 408.8 | -1646.4 | 112 | 112 | z |
| 6 | card | da enfermaria | vermelho | -408.8 | -1646.4 | 112 | 112 | z |
| 17 | card | do necrotério | amarelo | -408.8 | 1646.4 | 112 | 112 | z |
| 18 | card | do necrotério | amarelo | 408.8 | 1646.4 | 112 | 112 | z |
| 7 | card | do armazém | azul | 2004.8 | 0 | 134.4 | 112 | z |
| 8 | card | do armazém | azul | 2184 | -492.8 | 140 | 112 | x |
| 19 | card | do arsenal | azul | -2004.8 | 0 | 134.4 | 112 | z |
| 20 | card | do arsenal | azul | -2184 | 492.8 | 140 | 112 | x |
| 9 | auto | do alojamento | - | -1153.6 | -1142.4 | 134.4 | 112 | z |
| 10 | auto | do alojamento | - | -1478.4 | -884.8 | 134.4 | 112 | x |
| 21 | auto | do alojamento | - | 1153.6 | 1142.4 | 134.4 | 112 | z |
| 22 | auto | do alojamento | - | 1478.4 | 884.8 | 134.4 | 112 | x |
| 11 | gate | (none) | - | 2441.6 | 1120 | 364 | 236 | z |
| 23 | gate | (none) | - | -2441.6 | -1120 | 364 | 236 | z |

- Creation at 8137-8148. Mirror copies come from `both()` (7746). The k = +1 copy is named reator, armazém, enfermaria; the k = -1 copy laboratório, arsenal, necrotério.

### 1.4 Breaking by zombies (8339)

- Counts only ground zombies (`y0 == 0`, not `low`) whose next 20 u of path hits a closed panel, card, fire or gate door that is not sealed.
- Each such zombie subtracts `dt` from `hp` every tick. Start value 25 (8148).
- At `hp <= 0`, if the door is not wanted open: `want = 1` (the door opens). Messages in section 15.
- Every zombie in contact runs the same branch. N zombies break a door N times faster. One zombie: 25 s.
- `hp` resets to 25 only when a player closes the door from more than 24 u (8258, 8843) or when a card door auto-closes (8850).
- A broken card door (`hp <= 0`) never auto-closes (8850).
- Auto doors are never broken. Sealed doors are never broken (8339).
- Shots do not damage doors. `hurt()` is only called for zombies (8226).

## 2. Duct grilles (`hatches`)

- 9 positions per side, 18 total: `layout.hatches[0..17]`. Names and positions:

| idx | name | x | y | z | rotation y |
|---|---|---|---|---|---|
| 0 | do subsolo | 730.8 | 0 | 975.8 | 0 |
| 1 | do S2 | 131.6 | -200 | -240.8 | -1.57 |
| 2 | do S3 | -131.6 | -420 | -240.8 | -1.57 |
| 3 | do S4 | 131.6 | -640 | -240.8 | -1.57 |
| 4 | de ventilação | 446.6 | 0 | 240.8 | -1.57 |
| 5 | de ventilação | 1689.8 | 0 | 184.8 | -1.57 |
| 6 | de ventilação | -1229.2 | 0 | -1401.4 | 0 |
| 7 | de ventilação | -410.2 | 0 | -1775.2 | -1.57 |
| 8 | da galeria | 240.8 | 0 | -1509.2 | 0 |
| 9 | do subsolo | -730.8 | 0 | -975.8 | 0 |
| 10 | do S2 | -131.6 | -200 | 240.8 | -1.57 |
| 11 | do S3 | 131.6 | -420 | 240.8 | -1.57 |
| 12 | do S4 | -131.6 | -640 | 240.8 | -1.57 |
| 13 | de ventilação | -446.6 | 0 | -240.8 | -1.57 |
| 14 | de ventilação | -1689.8 | 0 | -184.8 | -1.57 |
| 15 | de ventilação | 1229.2 | 0 | 1401.4 | 0 |
| 16 | de ventilação | 410.2 | 0 | 1775.2 | -1.57 |
| 17 | da galeria | -240.8 | 0 | 1509.2 | 0 |

- Constant `HATCH_HP = 25` (8627).
- Collision box is solid while `open <= 0.4`. Opening speed 3/s, so 0.33 s (8630-8631).
- Default: shut (`want = 0`, layout `hatches[*].want = 0`).
- Player toggle (8632): any time, no power check. Prompt radius 78. Refused within 22 u of the grille ("Saia da frente da grade para fechar"). Each toggle resets hp to 25.
- Zombie player (`ph > 1`): each E press pries 2 hp (8229), so 13 presses.
- Zombie AI with `low` or `pipe` only (8339): grille within 20 u of its path and `abs(z.y0 - o.y) < 40` (8634). Pries 1 hp/s, so 25 s.
- Other ground zombies ignore grilles (8339).
- When pried to `hp <= 0` and not open: `want = 1` and the message (8633).
- Code red shuts grilles except those within 24 u and abs(dy) < 40 of the presser (11110).
- Round start shuts all grilles and resets hp (`lootReset`, 11040).

## 3. Access cards

### 3.1 Card table (8132-8135)

| key | name in text | symbol | colour | opens (text) | spawn spots: text (raw x, z → world x, z; y; h) |
|---|---|---|---|---|---|
| azul | azul | ■ | #2f8bff | armazém e arsenal | no reator (880, -262 → 1232, -366.8; 0; 58); no laboratório (-880, 262 → -1232, 366.8; 0; 58) |
| vermelho | vermelho | ✚ | #e8352a | enfermaria | no S1, lado leste (400, 110 → 560, 154; -200; 50); no S1, lado oeste (-400, -110 → -560, -154; -200; 50) |
| amarelo | amarelo | ▲ | #e0a800 | necrotério e elevador até o S3 | no armazém (1560, 100 → 2184, 140; 0; 50); no arsenal (-1560, -100 → -2184, -140; 0; 50); no S2, lado leste (300, -250 → 420, -350; -420; 50); no S2, lado oeste (-300, 250 → -420, 350; -420; 50) |
| comando | de comando | ★ | #a35bff | todas as portas e o elevador até o S4 | no necrotério (-120, 1190 → -168, 1666; 0; 50); no S3, lado leste (350, 200 → 490, 280; -640; 50); no S3, lado oeste (-350, -200 → -490, -280; -640; 50) |

- "Spawn spot" names are the text shown when a card is seen elsewhere.
- Comando has no door key. It is a master key (8831, 8841).

### 3.2 Dealing (8837; called at init 8852 and in `roundStart` 8794)

- One card per kind. Each kind picks one of its spots uniformly at random. Spot names are unique, so the `used` list never removes a spot. Layouts: 2 × 2 × 4 × 3 = 48, independent.
- Cards with h = 50 are moved to the nearest free point on a spiral (`n < 400`, radius `sqrt(n) * 12`, so at most about 240 u). A free point is one that `roomy(x, z, y, 26)` accepts.
- The deal clears the player's cards first (8837).
- Cards are held per player (`cards`, one player in the preview).

### 3.3 Pickup (8849)

- A person (`ph < 2`) within 62 u and abs(dy) < 40 of the card takes it. Beep 880/1320 Hz. Caption "Cartão <nm>. Abre: <opens>" for 5 s.

### 3.4 Use (8841, 8843)

- Card door with `d.key`, not sealed:
  - Power < 0.5: no action.
  - To open: the player holds the key card or comando, or the player is inside the room (`inRoomOf`, 8842: inside the room box inset by 6 u, and the door is in that room's door list). Leaving a room never needs a card.
  - To close: refused within 24 u of the door. Otherwise closes and resets hp.
  - Refused: beep 190/150 Hz (8841), caption "Acesso negado: <what> pede o cartão <nm>. Ele foi visto <spot>." for 4 s. Door LED blinks red for 0.9 s (`d.no = 0.9`).
  - Accepted: beep 1240/1660 Hz, caption "Acesso liberado: cartão <nm>" for 1.6 s, swipe animation 0.6 s.
- Zombies (`ph > 1`): refused by `act()` (8229).

### 3.5 Lift cards (8831, 8844, 8259)

- `LIFT_CARD = { 3: 'amarelo', 4: 'comando' }`.
- A step down **into** S3 needs yellow (or comando). A step down **into** S4 needs comando.
- Up steps need nothing. Steps S1 to S2 need nothing.
- The check runs only when a person presses Q/E/F inside the cab (8259, `liftPass`). The F call is not checked (see section 17).

### 3.6 Card doors in the layout

- vermelho: `doors[5]`, `doors[6]` (both infirmary doors).
- amarelo: `doors[17]`, `doors[18]` (morgue).
- azul: `doors[7]`, `doors[8]` (warehouse), `doors[19]`, `doors[20]` (armoury).
- Reactor, laboratory, dorms and bunker have no card doors. The infirmary has no automatic door (both doors need red).

## 4. Power and blackout

### 4.1 States

- Normal: `power = 1`. The code tests "no power" as `power < 0.5`.
- Blackout: `black > 0` (seconds left). Power is 0 (8180).
- Stutter: `stut > 0` after a change: 1.3 s when blackout starts, 0.8 s when restored (8179). During stutter, `power` alternates between 1 and 0.1 (8180).

### 4.2 Start, timer, restore

- Starts only through `setBlack(true)`: the debug button "Blackout" (8219) and the reactor overheat (11145). No random blackout found.
- Lasts 45 s (`black = 45`, 8179). Counts down in `systems()` (8180). At 0 it calls `setBlack(false)`.
- Restore: a person at the power panel "painel" (8255), at (1610, 322) and (-1610, -322), radius 90, abs(dy) < 60. Zombies refused (8229).
- Round start sets `black = 0` and `filling = false` (8794).

### 4.3 Effects

| Target | Effect | Line |
|---|---|---|
| auto doors | forced open (`hold = 1.4` every tick) | 8182 |
| panel, gate, card doors | no toggle, no card use, no auto-close | 8258, 8843, 8850 |
| lift calls | refused ("Elevador sem energia") | 8259 |
| lift in motion | keeps moving (no power test) | 8185 |
| turrets | not live (`armed = on && power > 0.5`). Side switch stays on, so they return with power. Arming pauses, does not reset | 8773, 8782 |
| console screen | "SEM ENERGIA" | 8775 |
| short circuits | cannot start (`short()` returns false) | 8159 |
| code red, grilles | still work (no power check) | 11109, 8632 |
| lights | 28 emergency lamps stay lit (19 red, 8 blinking, flagged at 8131); other lamps dim to 5% | 8131, 8180 |

- HUD: "Sem energia: <n> s" (8187).
- Caption on start: "BLACKOUT! Energia do complexo desligada. Religue num painel de energia." (7 s). On restore: "Energia religada" (3 s).

## 5. Called lifts (`lifts`)

- 2 cabs: `layout.lifts[0]` at (980, 406), `layout.lifts[1]` at (-980, -406). Both start at y 0.
- Floors (`STOP`, 7748): 0 térreo, -200 S1, -420 S2, -640 S3, -860 S4. Layout `STOP` matches.
- Speed 130 u/s (8185). Ride time per floor: about 1.5 s, 1.7 s, 1.7 s, 1.7 s. Ground to S4: 6.6 s.
- Carry box: horizontal distance under 46 × K (8185). "In the cab" (`here`, 8259): horizontal distance under 62 × K and abs(l.y - me.y) < 12.
- Keys (11055-11056): Q up one floor, E down one floor, F call the lift to the player's floor. Buttons on screen for touch and mouse.
- Button labels: "Sobe ao <floor>", "Desce ao <floor>" with " (cartão <nm>)" appended when the card is missing (8844), "Já é o térreo", "Último andar", "Chama o elevador". Floor names: térreo, S1, S2, S3, S4.
- Prompts at the cab (radius 175, 8259): "Zumbi não usa elevador: vá pelos dutos" (ph > 1), "Elevador sem energia", "Entre no elevador", "O elevador está vindo", "F chama o elevador".
- A call needs `me2.ph < 2`, power > 0.5, and `!civWait(l)` (8259). `civWait` holds the call while followers are not inside (8704; text "Espere os civis entrarem no elevador").
- Carry: a person inside the cab box with `y` in [l.y - 6, l.y + 8] rides the lift while it moves (8185).
- Lava damage is skipped inside a cab's footprint (8288).

## 6. Turret consoles (`consoles`)

- 2 consoles: east at (1626.8, 322), west at (-1626.8, -322) (8757). Each has one power/switch panel "painel" (section 4.2) and a radar screen.
- Initial state at page load: east switched on, west off (`on = { leste: true, oeste: false }`, 8190). Round start switches all of them off (8794).
- `flip(side)` (8774): toggles the wanted state. On: arming starts (1.8 s, `ARM`). Off: immediate. Turrets with `jam == -1` are cleared on switch-off (8774).
- Arming (8782) runs only while `power > 0.5`. When done, `on[side] = true`.
- Prompts at the panel (8255): "E religa a energia" (blackout), "E desliga as torretas do lado <side>" (armed), "E arma as torretas do lado <side>" (off). Zombies refused (8229).
- Radar (8778): draws each turret's field of fire. Shows zombies in view as red dots only for ground zombies (`!z.y0`).

## 7. Turrets (`tur`)

| idx | position (head pivot, layout.turrets) | side | range (u) | half-arc (rad / deg) |
|---|---|---|---|---|
| A | (1545.6, 138, -1142.4) | leste | 896 (raw 640) | 0.56 / 32.1 |
| B | (350, 218, -330.4) | leste | 700 (raw 500) | 0.72 / 41.3 |
| C | (-1545.6, 138, 1142.4) | oeste | 896 | 0.56 |
| D | (-350, 218, 330.4) | oeste | 700 | 0.72 |

- The pivot is the head: base y + 42 (8190, `org` is the head's world position).
- Range is `u.r` (8354 scales it by K).
- Who it shoots: the nearest zombie in `zs` that is active (`wait <= 0`), not dead, within range and within the half-arc of home, with a clear line (`clear(org, aim)`, 8340). Aim point height `42 + z.y0`. Underground zombies are targets if the line is clear.
- Players are never targeted (no code path, 8340-8342).
- Range under a roof: full range when a roof covers the turret (`under(org) > org.y`). Otherwise range × `SKY.see`: fog (neblina) 0.5, sandstorm (areia) 0.55, other climates 1 (8340, 8213).
- Turning speed 2.6 rad/s (8341). Pitch follows at rate 6/s.
- Fires when the yaw error is under 0.06 rad and cooldown `u.cool <= 0`. Cooldown 0.11 s, so 9.1 shots/s at most (8342).
- Every shot hits its chosen target, no miss roll (8342). Kill count per turret: `kl` (8773).
- Damage: 30 per hit (`TURRET`, 8124). Frozen zombies take x4 (8126). A zombie has 2000 HP (`HP`, 8124): 67 hits, about 7.4 s at the cooldown rate.
- Idle: when armed and no target, yaw sweeps `home ± 0.8 × half` at `sin(0.6 t + i)`. No target and not live: yaw stays at home, pitch -0.45 (8341).
- Not live when: side off, power off, or jammed (`armed` check, 8340).

## 8. Turret overheating (`turJam`, `turCool`)

- `u.heat` 0 to 100. Each shot adds 2.2 (`HEAT.SHOT`, 8773). No heat while `buff.core > 0` (reactor win, 120 s, 11145).
- Cools at 5/s whenever not jammed, also while firing (11045). Smoke starts at heat 55 (11045).
- At heat 100 (`turJam`, 11038): `jam = 8` s (`HEAT.WAIT`), heat set to 100, message, burst sound.
- `jam` counts down (11045). At 0 it becomes -1 (ready, still shut). Turret is not live while `jam` is non-zero (8340).
- Restart: a person within 150 u of the turret and `me.y > -20` (11036). Prompt "Torreta fervendo: espere <n> s" while counting, then "E religa a torreta". Restart calls `turCool` (heat 0, jam 0). Message "Torreta religada".
- Other restarts: switch-off of a side clears turrets with `jam == -1` (8774). Code red clears all turrets, including those still counting (11110-11111). Round start clears all (`lootReset`, 11040).
- Net heat rise at maximum fire: 2.2 per 0.11 s minus 5/s = 15/s, so jam after 6.7 s. Owner design says about 9 s (section 17).
- Debug button "Superaquecer torreta" (11050).
- `airV` (11048) is the fly-over sound state, not turret heat.

## 9. Code red (`red`, `codeRed`)

- Three buttons: posts "bunker", "reator", "laboratório" (11114). Radius 84, persons only (11115).
- Post positions: bunker at spot(-170, 120) (raw, not scaled), reator at spot(1751.8, 280), laboratório at spot(-1751.8, -280). Spot nudges to a free point.
- Available when `round.st` is "off", "dusk" or "night" (`redOk`, 11107). Refused in "calm" and "cough" (before the first zombie stands).
- Cooldown 150 s (`CRED.COOL`, 11107). Alarm 24 s (`CRED.LIVE`, sets `alarm`, sirens follow `alarm`, 8344).
- Effects (11110-11111): grilles shut (section 2 exception); both sides' turrets cleared (`turCool`) and switched on if off (arming 1.8 s); helicopter called if gone (`heliCall`, not read). Doors are not changed.
- No power check, works during blackout. Caption 8 s (11112). Voice line via speech synthesis, pt-BR, client only (11108).
- Post glow: pulses when ready, flashes during alarm (11116).
- Round start sets `red.cool = 0` (8794).

## 10. Equipment, guns and room rewards

### 10.1 Start and weapons

- `roundOff` wields the rifle, then `roundStart` wields the pistol (8793, 8794). A round starts with the pistol only.
- Weapon table `GUNS` (10998): name, damage per hit, rate (s between shots), pellets, spread (radians):

| key | name | dmg | rate s | pellets | spread |
|---|---|---|---|---|---|
| PISTOL | Faísca P9 | 28 | 0.2 | 1 | 0.01 |
| RIFLE | Forja R7 | 35 | 0.1 | 1 | 0 |
| SMG | Brokkr SMG | 24 | 0.06 | 1 | 0.035 |
| SHOTGUN | Trovão 12 | 30 | 0.8 | 9 | 0.11 |
| SNIPER | Mjölnir | 480 | 1.3 | 1 | 0 |
| LMG | Ragnarök | 42 | 0.085 | 1 | 0.03 |
| GUNGNIR | Gungnir .50 | 130 | 0.38 | 1 | 0.008 |
| SKADI | Skadi P90 | 26 | 0.055 | 1 | 0.03 |
| BERSERKER | Berserker AK | 46 | 0.115 | 1 | 0.018 |
| FENRIR | Fenrir G3 | 62 | 0.15 | 1 | 0.012 |
| SLEIPNIR | Sleipnir 12 | 26 | 0.28 | 7 | 0.12 |
| DRAUPNIR | Draupnir .44 | 150 | 0.5 | 1 | 0.006 |

- Hit damage (8226): `dmg × (head ? 140/35 : 1) × (ammo buff ? 2 : 1)`. Headshot x4. Ammo buff x2.
- Each pellet is a separate ray (8224). A ray that hits no zombie and passes a fuse box starts a short circuit in that room (8226, `short(q)`). A shot never hurts doors or grilles.
- Firing is blocked while flying or down (`me2.ph > 1`, 8224).

### 10.2 Guns in the world (fixed, not random)

- Arsenal wall (`layout.slots[0..3]`): SNIPER (-2342, 0, 114), LMG (-2342, 0, 6), BERSERKER (-2342, 0, 60), SHOTGUN (-2342, 0, -48).
- Dorm lockers (`layout.slots[4..9]`): SMG (-1479.8, 0, -1366.4), DRAUPNIR (-1430.8, 0, -1366.4), FENRIR (-1381.8, 0, -1366.4), SKADI (1479.8, 0, 1366.4), GUNGNIR (1430.8, 0, 1366.4), SLEIPNIR (1381.8, 0, 1366.4).
- Swap prompt (11032, radius 74): "E troca <your gun> por <slot gun>". Your gun goes into the slot. Persons only (`lootUse` returns for `ph > 1`).
- Caption on swap: "Arma: <name>" (2.5 s).

### 10.3 Stash (fixed caches, 11019)

| item | at (layout.stash) | effect | cooldown after pickup |
|---|---|---|---|
| municao | (-2200, -230) | ammo buff 60 s | 150 s (RESTOCK) |
| soro | (-60, 1700) | immune 90 s and cure | 150 s |
| colete | (1480, 1010) | vest 240 s, and rifle if pistol | 4 s |
| colete | (-1480, -1010) | same | 4 s |

- Pickup radius 72, persons only (11034). Round start makes all available (11040). Coordinates are used as written (section 17).

### 10.4 Buffs (`buff`, 11016-11017, 11041)

| buff | seconds | effect | text |
|---|---|---|---|
| ammo | 60 | damage x2 (8226) | "Munição perfurante: dano dobrado" |
| imune | 90 | claws add nothing (8329); item also cures (`fx`: `me2.m = 0`, `me2.ph = 0`, `round.ill = 0`) | "Soro experimental: imune à infecção" |
| vest | 240 | damage taken x0.5 (`hurtMe`, 8263); item also swaps pistol for rifle | "Equipado: fuzil e colete, metade do dano" |
| luz | 60 | walk speed x1.3 (8251) | "Cristal azul: você corre mais" |
| dog | 75 | companion (section 10.5) | "O cachorro que come branch virou seu amigo" |
| core | 120 | turrets do not heat (reactor, 11145) | "Reator estável" |
| (nascente, no timer) | 0 | `life = 100`, `dose = 0`, `cold = 0` | "Nascente limpa: vida cheia e radiação lavada" |

- Each buff counts down every tick (11041). Round start zeroes all (`lootReset`, 11040).

### 10.5 Dog companion (`pal`, 11024-11030)

- Active while `buff.dog > 0` and walking. Message when it leaves: "O cachorro farejou outra branch e foi embora".
- Target: nearest active zombie within 300 u and abs(dy) < 60 of the player.
- Speed 430 u/s to a zombie, 330 u/s when following. Stops 34 u from a zombie, 62 u from the player.
- Bite: 420 damage/s to the target in contact.

### 10.6 Hidden finds ("boon", 11022-11023, 11035, 11044)

- Kinds (`HID`): municao, soro, nascente, cristal, cachorro. Uniform, not repeating the last one.
- Spawn: while walking and not in calm or cough (11044). Timer `boon.next`: 50 s at load (11022), 60 s at round start (11040), 60 + rand × 50 after a pickup (11035), 40 + rand × 40 after expiry (11044).
- Place: uniform among the 14 `layout.nook` entries that are more than 350 u away (horizontal) or 60 u away (vertical) from the player (11023). `spot()` nudges it to a free point within about 268 u (11009).
- NOOK list (`layout.nook`, raw): S1 (-874, -458, -200), (-334, 442, -200), (314, -458, -200); S2 (-1056, 440, -420), (-768, -460, -420), (1032, -352, -420); S3 (-1064, 456, -640), (-1064, -300, -640), (1060, -444, -640); mina (1390, 769, -860), (-1396, -740, -860), (1642, -275, -860), (-1648, 16, -860), (-28, 736, -860).
- Lifetime 150 s, but it only expires when the player is more than 300 u away (11044).
- Radio call when no talk is active (11023): "Base, o sensor pegou algo estranho no <floor>. Não parece perigoso." (mina variant: section 15), then "Entendido. Vamos procurar pelos cantos."
- Chime every 2.6 s within 900 u on the same floor (abs(dy) < 110). Volume (1 - d/900)² × 0.16. Sound only (11044).
- Pickup radius 84, persons only (11035). Caption: the item name, with the buff.

### 10.7 Helicopter parts found in the base (`PART`, 11010-11014, 11033)

| part | where (layout.parts) | weight (`needPart`) |
|---|---|---|
| pá do rotor | armazém (2184, 20, 0) only | 0.4 |
| bateria | alojamento oeste (-1480, -1130, 0), alojamento leste (1480, 1130, 0), S2 (1032, 296, -420) | 0.2 |
| mangueira hidráulica | S1 (-442, -458, -200), S1 (98, 442, -200), arsenal (-2200, -30, 0) | 0.2 |
| vela de ignição | mina leste (1066, 769, -860), mina oeste (-1072, -740, -860), S3 (-740, 456, -640) | 0.2 |

- `partDeal` picks one `at` entry uniformly each round (11012).
- Weights in `needPart` (11014) choose which part a breakdown needs (helicopter system, not read).
- Pickup radius 78, persons only (11033). "Peça guardada: <name>".

## 11. Patients (`ward`, 11120-11123)

- 8 beds: layout `ward[0..3]` infirmary (sick), z = -1765.4; `ward[4..7]` morgue, z = +1765.4. Each round, per group: `n = floor(random × 5)`, uniform in 0..4. The first n beds of a shuffled list are occupied (11122).
- Visible while walking within 1100 u and `y > -30` (11123).
- Scenery only. No prompt, no infection, no zombie conversion (no code path). Sick ones breathe (scale z 1 + 0.045 sin).

## 12. Who may use what

| System | Persons (ph < 2) | Down or zombie (ph > 1 or zombie AI) |
|---|---|---|
| Panel doors, gate | toggle (power on) | refused at prompt; zombie AI breaks them |
| Auto doors | nothing (sensor) | open for them too (sensor) |
| Card doors | with card, or from inside room | refused; zombie AI breaks them |
| Fire shutters | nothing (seal only) | nothing |
| Grilles | toggle any time | ph > 1 pries 2 hp per E; low/pipe AI pries 25 s |
| Cards | pick up (ph < 2) | no pickup, no use |
| Power panel | restore only during blackout | refused |
| Turret panel | switch (not during blackout; during blackout it restores power) | refused |
| Turret restart | yes (150 u, above ground, 11036) | no (lootUse returns for ph > 1) |
| Code red | yes (ph < 2) | no |
| Lift cab | Q/E/F | refused |
| Guns and swaps | yes | no |
| Stash, boon, parts | yes | no |
| Turrets | automatic, zombies only | - |
| Patients | nothing | nothing |

## 13. Reactions between systems

| System | Blackout | Code red | Fire seal (room) | Flood | Round start | Quake and lava |
|---|---|---|---|---|---|---|
| Doors | auto open; panel, gate, card locked | none | room doors closed and locked; fire shutters reopen at end; others go back to `d.back` | none found | not reset (section 17) | none found |
| Grilles | none (no power test) | all shut except near presser | none found | none found | all shut, hp 25 | none found |
| Card doors | locked, no auto-close | none | locked; after seal, reopen at `back`, then auto-close | none found | cards re-dealt, player cards cleared | none found |
| Lifts | calls refused; moving lift continues | none | none found | none found | not reset (section 17) | cab footprint safe from lava |
| Turrets | not live; arming pauses | heat and jam cleared; switched on | none found | none found | all cleared; switched off | none found |
| Consoles | "SEM ENERGIA"; restore only | switched on | none found | none found | switched off | none found |
| Code red | works | - | none found | none found | `red.cool = 0` | none found |
| Fire (short circuit) | cannot start | none | the seal runs from 6 s to 28 s after the fire starts (8158, 8164, 8169) | none found | fire state not reset (unclear) | none found |
| Hidden finds, stash | none found | none found | none found | none found | reset | none found |

- Fire seal details: a room's doors are those whose centre lies in its box, plus 2 u (8153). Membership from layout boxes: reator 1, 2, 3, 4; laboratório 13, 14, 15, 16; enfermaria 5, 6; necrotério 17, 18; armazém 7, 8; arsenal 19, 20. Bunker, dorms and gates are in no room.
- Seal does not change grilles or lifts. "None found": no code path in the relevant functions (flood checked by searching `filling` in door, grille, lift, card and turret lines).

## 14. Randomness and odds

| Item | Random part | Odds / range | Line |
|---|---|---|---|
| Card spots | one spot per kind | uniform; 2 / 2 / 4 / 3 options (48 combinations) | 8837 |
| Card spiral | moves h = 50 cards to a free point | first free point on spiral, up to about 240 u | 8837 |
| Patients | count per group | floor(random × 5): 0 to 4, uniform | 11122 |
| Parts | location per part | uniform among its `at` list | 11012 |
| Part needed | breakdown part | 0.4 / 0.2 / 0.2 / 0.2 | 11014 |
| Hidden find kind | which good item | uniform among 5 kinds, not repeating | 11022 |
| Hidden find spot | where | uniform among 14 NOOK, filtered by distance | 11023 |
| Hidden find timer | when next | 60 + rand × 50, or 40 + rand × 40 | 11035, 11044 |
| Fire start | which room, when | room uniform among 6; first check at 75 s, then 100 + rand × 50 s apart; only while walking, powered, not flooding, not in calm or cough | 8158, 8161, 8808 |

## 15. Texts shown (Portuguese, verbatim)

Placeholders: `<nm>` door name, `<card>` azul, vermelho, amarelo or de comando, `<spot>` card spot (section 3.1), `<floor>` térreo or S1 to S4, `<n>` seconds, `<side>` leste or oeste, `<what>` the door or floor asking. Caption time in brackets.

Doors and grilles:
- "Os zumbis arrombaram a porta <nm>" (4 s); "Os zumbis derrubaram o portão externo" (4 s)
- Prompts: "Porta lacrada: sala em contenção"; "Porta <nm> sem energia"; "Portão externo sem energia"; "E fecha a porta <nm>" / "E abre a porta <nm>"; "E fecha o portão externo" / "E abre o portão externo"
- "Contenção de incêndio: <nm> lacrado" (lacrada for "na" rooms) + ". Quem ficou dentro só sai pelos dutos." (7 s)
- "Incêndio controlado. Portas liberadas." (5 s); sign "PORTA CORTA-FOGO"; "CURTO-CIRCUITO <on> <nm>! As portas vão lacrar em 6 segundos. Saia já!" (6 s)
- HUD: "Portas lacram em <n> s"; "Incêndio <on> <nm>: <n> s"
- Grilles: "E força a grade" (down or zombie); "E fecha a grade <nm>" / "E abre a grade <nm>"; "Saia da frente da grade para fechar" (2 s); "Os zumbis arrombaram a grade <nm>" (3 s)

Cards:
- "E abre a porta <nm> por dentro"; "E passa o cartão na porta <nm>"; "Porta <nm>: precisa do cartão <card> (visto <spot>)"
- "Acesso negado: <what> pede o cartão <card>. Ele foi visto <spot>." (4 s); "Acesso liberado: cartão <card>" (1.6 s); "Cartão <card>. Abre: <opens>" (5 s, pickup)

Power and lifts:
- "BLACKOUT! Energia do complexo desligada. Religue num painel de energia." (7 s); "Energia religada" (3 s); "E religa a energia"; HUD "Sem energia: <n> s"
- "Zumbi não usa elevador: vá pelos dutos"; "Zumbis não sabem usar painéis" (prompts)
- "Entre no elevador"; "O elevador está vindo"; "F chama o elevador"; "Chama o elevador"; "Elevador sem energia"
- Cab buttons: "Sobe ao <floor>"; "Desce ao <floor>"; "Já é o térreo"; "Último andar"; "Espere os civis entrarem no elevador" (2 s)

Turrets:
- Panel prompt: "E desliga as torretas do lado <side>" / "E arma as torretas do lado <side>" (template, 8255)
- "Armando as torretas do lado <side>..." (2 s); "Torretas do lado <side> desligadas" (2 s); "Torretas do lado <side> armadas" (2.5 s)
- "Uma torreta do lado <side> superaqueceu! Alguém precisa religar." (4 s); "Torreta fervendo: espere <n> s"; "E religa a torreta"; "Torreta religada" (2.5 s)
- HUD: "1 torreta superaquecida: religue"; "<n> torretas superaquecidas: religue"
- Console screen: "TORRETAS LESTE" / "TORRETAS OESTE", "ARMADAS", "ARMANDO <n>%", "DESLIGADAS", "SEM ENERGIA", "Religue pela chave", "Superaquecida", "Armando", "Parada", "Atirando", "Vigiando", "<n> abate" / "<n> abates", "TORRETA <i>", "<n> zumbi à vista" / "<n> zumbis à vista", "Área livre", "Radar desligado", "Aguarde...", "E desliga", "E arma as torretas"

Code red:
- "Travado: só depois do primeiro zumbi" (3 s); "Código vermelho recarregando: <n> s" (3 s)
- "CÓDIGO VERMELHO! Dutos fechados, torretas armando" + ", helicóptero a caminho." or ". O resgate espera o satélite: alinhe a antena no pátio." or "." (8 s)
- Voice (client only): "Código vermelho! O cachorro que come branch está solto!"
- Posts: "Código vermelho travado: espere o primeiro zumbi"; "Código vermelho recarrega em <n> s"; "E aciona o CÓDIGO VERMELHO"; sign "CÓDIGO VERMELHO"; HUD "Código vermelho recarrega em <n> s"

Equipment, rewards, infection:
- "Só com a pistola: equipe-se num alojamento" (HUD); "Arma: <name>"; "E troca <gun> por <gun>"
- "Peça guardada: <part>" (3 s); "E pega: <part> do helicóptero"; HUD "Peças: <parts>"
- Item prompts: "E pega a munição perfurante"; "E toma o soro"; "E se equipa: fuzil e colete"; "E bebe da nascente"; "E toca no cristal"; "E faz carinho no cachorro"
- Buff names and HUD: section 10.4 (e.g. "Dano dobrado", "Imune à infecção", "Colete", "Corrida rápida", "Cachorro com você")
- Radio: "Base, o sensor pegou algo estranho no <floor>. Não parece perigoso." (mina: "... na mina. ..."); "Entendido. Vamos procurar pelos cantos."
- "O cachorro farejou outra branch e foi embora" (4 s)
- "Você está infectado! Tome o antídoto na enfermaria antes de cair." (6 s); "Você voltou. Agora você é do Tsunami de zumbis." (6 s)

## 16. Scope in multiplayer (state owner as coded)

- Map-wide (one copy in code): doors, grilles, lifts, turrets, consoles, blackout, code red, stash, parts, hidden finds, patients.
- Per player: cards, buffs, infection, weapon, radiation (`cards`, `buff`, `me2`, `dose`, `WPN`, `round.ill`).
- Unclear: `have` (parts carried) and `red.cool` are single copies in the preview. Owner decides (section 17).

## 17. Unclear and contradictory

Design versus code (both shown):
1. **Blue card spots.** Design v21: "The reactor and the laboratory have no card." Code 8132: blue spawns at "no reator" and "no laboratório". Code is used.
2. **Infirmary door.** Design v20: "one automatic door, so the antidote never needs a card." Design v21: card at every door. Code: both infirmary doors are red card doors (layout `doors[5]`, `doors[6]`). v21 wins in code.
3. **Code red availability.** Design: "available after the first zombie". Code `redOk` (11107) also allows round state "off" (before any round). Unclear whether free play should allow it.
4. **Zombie door breaking.** Design: "about 25 s". Code: 25 s per zombie in contact. Two zombies take 12.5 s, three take about 8.3 s (8339).
5. **Turret targets.** Design open question 3 asks whether it shoots "zombies only, players too". Code: zombies only (8340-8342). Players are never shot.
6. **Turret heat.** Design: "about 9 s of sustained fire". Code at the fastest fire rate: 6.7 s to jam, longer when turning (section 8). The design figure is not reproduced.
7. **Blackout.** Design: "Turrets, lifts and panels are dead while it lasts." Code: turrets stop, call buttons stop, but a moving lift keeps moving and the power panel restores power. A switched-on side returns on its own when power returns (no re-arm), which the design does not say.
7b. **Fire shutter.** Design: "closes when a room seals or a fire starts." Code: closes only at the seal, 6 s after the fire starts (8164).
8. **Code red and turrets.** Code clears jams still counting (`jam > 0`) (11111). Unclear if intended.
9. **Switch-off clears a ready turret.** Code (8774) turns off a side and clears turrets with `jam == -1`. Looks like a free restart. Unclear if intended.

Code gaps and oddities:
10. **Doors across rounds.** `roundStart` (8794) resets grilles, cards, turrets, power, sky and lift timers, but not doors. Panel, auto and fire states, `seal`, and `hp` carry over. A broken card door stays open (8850), and a broken panel door stays open until a player closes it from more than 24 u. Unclear whether intended.
11. **Fire state across rounds.** Fire timer `q.t` and seal state are not reset. Unclear.
12. **Lifts across rounds.** `l.y` and `l.to` are not reset. Unclear.
13. **Crawlers and underground zombies ignore doors.** The door check (8339) skips `low` and `y0 != 0`. The movement line (8339) does not test walls either: zombies follow fixed waypoints `z.p`. Unclear whether those paths keep them out of walls and closed doors.
14. **F call bypasses the lift card check.** Only down steps inside the cab are checked (8259). A player who reaches S3 or S4 by duct can call the lift to their floor for free and ride up. Unclear if intended.
15. **Stash and NOOK coordinates are not scaled by K.** Stash (11019), NOOK (11021), parts (11010), and the bunker code red post (11114, `spot(-170, 120)`) use raw numbers as final. Doors, lifts, turrets and card spots use K. `layout.nook` and `layout.stash` show the raw values. The 350 u filter in `boonStart` compares a raw NOOK position with the scaled player position. Check against the built map before porting.
16. **Grilles and zombies.** Standard ground zombies never pry grilles (8339). Only low and pipe zombies do. Unclear whether standard zombies should ever be stopped by a grille.
17. **Dog numbers.** The design gives no numbers for the dog. Code: 420 damage/s (11028). Turret: 30 per hit, the same as the design.
18. **Stutter.** During stutter, `power` can be 0.1 for some checks (8180). Effect on door and panel input is small but real. Unclear if intended.
19. **Hidden find expiry.** Lifetime is 150 s but only when more than 300 u away (11044). A find can stay forever near the player. Matches the design? Unclear.

## 18. Source lines

- Constants: 8124 (HP, TURRET, BODY, HEAD); 8321 (COUGH, CLAW, me2)
- K, both, STOP: 7744-7748. Round start and roles: 8786-8796. Ticks order: 12683-12686
- Doors: build 8137-8148; logic 8182-8184; zombie breaking 8339; prompts 8258. Fire and seal: 8152-8169; short circuit start 8158-8161
- Power and blackout: 8129-8131, 8179-8187; restore 8255; reactor trigger 11145
- Lifts: 8170, 8185, 8259, 8704, 11053-11056. Lava skip 8288
- Grilles: 8627-8634. Cards: 8132-8135, 8831-8852
- Turrets: 8189-8192, 8340-8342, 8354, 8773-8784; turret heat 11036-11050
- Guns, stash, good items, dog, hidden finds, parts: 10998-11030. Equipment use and loot ticks: 11031-11046
- Code red: 11106-11116. Patients: 11120-11123. Infection ladder: 8321-8335
