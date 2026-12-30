# Base hazards: exact rules from the 3D preview

Source: `retomada/preview/base3d.html`. `L` = its line numbers.
Layout: `/home/sandhilt/workspace/calindra-strike-zombie-map/retomada/oracle/layout.json`. Layout x and z = preview x and z times `K` (1.4, `L7744`, `L8348-8353`). Layout y is not scaled.
"Computed" = my arithmetic on code values. Anything else is from the code. Units: s, u (world units), % (dose or meter), HP (player life 0-100; zombie hp 2000, `L8124`).

## 0. Shared rules

### 0.1 Player phases (`me2.ph`, `L8320-8332`)
| ph | Meaning | Acts (`act`, `L8229`) | Hurt (`hurtMe`, `L8263`) |
| --- | --- | --- | --- |
| 0 | healthy human | yes | yes |
| 1 | coughing, still human; `COUGH` 12 s | yes | yes |
| 2 | falling, eyes closed; `FALL` 1.6 s + `SHUT` 2.6 s | no | no |
| 3 | zombie | no | no |

- `act()` refuses ph > 1 with "Zumbis não sabem usar painéis" (`L8229`).
- Interaction is instant on key E (`L8238`) or the hint click (`L8240`). No holds except the reboot.
- `walk` = on foot in the base. Most timers count only while `walk`.

### 0.2 Hurt, death, regen
- `hurtMe(n, why, kind)` (`L8263`): ignored if `!walk` or ph > 1. Damage `n * (buff.vest > 0 ? 0.5 : 1)`.
- At `life <= 0`: `life = 100`, `fuelDrop()` (fuel can removed, `L11745`), `say(why, 5)`, `go('bunker')`.
- `go()` calls `cured()` (`L8209`, `L8326`): `dose = 0`, `cold = 0`, `life = 100`, infection reset.
- Regen: `life += 6*dt`, cap 100, except while standing in a burning room (`L8162`, `L8165`).
- A death is a respawn at the bunker. There is no round end (section 16, row 1).

### 0.3 Power and quiet round
- `power` = 0 during a blackout, with flicker (`stut` 1.3 s at start, 0.8 s at end, `L8179-8180`). Hazards gated by `power > .5`: auto short, auto spill, zap start and pulses, vent "choque".
- `quietRound()` = `round.st` is `calm` (18 s, `ROUND.CALM`) or `cough` (`L8792`). In it, these are held at minimums (`L8807-8808`): `spill.next >= 40`, `nextShort >= 45`, `zap.next >= 30`, `vent.next >= 12`, `nextBreak >= 25`, `gas.next >= 50`. Quake and lava timers are not held (section 15 and 17).

### 0.4 Damage icons (`L8730-8735`)
Column at the left (`#dmg`). Each shows 1.5 s after its last hit (`DMG_HOLD`). Amber = building up (level 1), red = takes life (level 2).
| key | Label (verbatim) | Set by |
| --- | --- | --- |
| granizo | Granizo | hail, section 10 |
| fogo | Fogo | fire room, wreck, vent "fogo" |
| lava | Lava | lava, section 6 |
| vapor | Queimadura | vent "vapor" |
| rad | Radiação | dose, drips, vent "rad", `dmgTick` |
| choque | Choque | shock, vent "choque" |
| raio | Raio | ground lightning |
| frio | Frio | cold > 4, vent "frio" |
| ar | Sem ar | wet and air < 6 s |
| bomba | Explosão | mine blast |
| pedra | Desabamento | rubble crush |
| garra | Infecção | claw or cough |

### 0.5 Zombie hurt (`L8126`)
- `hurt(z, d)`: `hp -= d * (ice > 0 ? 4 : 1)`. Frozen zombies take 4x.
- `zap > 0` (stun): zombie does not move (`L8338`).
- `wait > 0`: not active. `roundStart` sets `wait = 1e9` (`L8796`).

## 1. Short circuit and sealed fire
Code: `rooms` (`L8152-8154`), state (`L8158`), `short` (`L8159`), `heat` (`L8160`), `fires` (`L8161-8169`), shot (`L8226`), debug (`L8219`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| warning | s | `SEAL` = 6 | L8158 |
| sealed until release | s | `END` = 28 (22 s sealed) | L8158 |
| rain in room | s | `WET` = 9 to `END-1` | L8158, L8168 |
| first auto short | s | `nextShort` = 75 (initial) | L8158 |
| next auto short | s | `100 + rand*50` | L8161 |
| heat | 0-1 | 0 at t<2; (t-2)/6 to t=8; 1 to t=17; (26-t)/9 to t=26 | L8160 |
| player damage | HP/s x heat | standing `14`, crouched `5` (`H === 34`), from t>6 | L8165 |
| zombie damage | hp/s x heat | `170` from t>6, inside room | L8165 |

- Computed: heat integral 6 to 26 s = 15.2. Standing player takes about 212 (dies). Crouched about 76 (about 24 left). Zombie about 2,580 (dies from 2,000) if it stays.
- Sprinklers: 6 roof meshes per room (`L8154`). No code effect on the fire.

**Rooms** (layout `rooms`, 6; fuse box x,z): reator (no; 1636.6, -252; h 176), enfermaria (na; 84, -1589; h 144), armazém (no; 2037, -280; h 160), laboratório (no; -1636.6, 252; h 176), necrotério (na; -84, 1589; h 144), arsenal (no; -2037, 280; h 160). Room box in layout keys `rooms[i].a/d/c/f`. Room doors: those within 2 u of the box (`L8153`), including the fire shutters (`kind: 'fire'`, layout `doors`).

**States**: idle -> warning (0-6 s, lamp flicker, text) -> sealed (6-28 s, doors `want = 0`, `seal = room`) -> idle (28 s; fire shutters `want = 1`, others back to previous `want`, `L8164`, `L8169`).

**Triggers**
- Auto (`fires`, `L8161`): on foot, no fire, `power > .5`, not flooding. Room uniform among 6.
- Shot (`L8226`): a shot that hits nothing else, fuse box within 900 u with clear line -> `short(q)`.
- Debug button "Curto-circuito" (`L8219`).
- `short()` refuses if a fire burns, `spill.q` is set, or `power < .5`.

**Who**: nobody can start or stop it by action. Sealed doors cannot be operated by anyone (`it('porta')`, `L8257`). Zombies in the room are hurt. Fire does not change radiation, ducts or hatches.

**Texts (verbatim)**
- Warning (`L8159`, 6 s): `CURTO-CIRCUITO <on> <nm>! As portas vão lacrar em 6 segundos. Saia já!` (e.g. `CURTO-CIRCUITO no reator!`)
- Seal (`L8164`, 7 s): `Contenção de incêndio: <nm> lacrado. Quem ficou dentro só sai pelos dutos.` (`lacrada` when `on` is `na`)
- Death (`L8166`, 5 s): `Você não escapou do incêndio`
- End (`L8169`, 5 s): `Incêndio controlado. Portas liberadas.`
- Refusals (`L8219`, 3 s): `Já existe um incêndio em andamento`, `Sem energia não há curto-circuito`
- HUD (`L8187`): `Portas lacram em N s`; `Incêndio <on> <nm>: N s`.
- Radio (`ALERT.fire`, `L8461`): base `Curto-circuito, as portas vão lacrar!` / suporte `Quem está dentro, corre. Quem está fora, não abre.`

## 2. Radiation spill
Code: state (`L8158`), `SPILL_WASH/SPILL_END` (`L8559`), `leakRoom` (`L8560`), `spillTick` (`L8561-8568`), button (`L8569`), radio (`L8570`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| first auto spill | s | `spill.next` = 110 (initial) | L8158 |
| next auto spill | s | `120 + rand*70` | L8561 |
| warning / seal | s | 6 | L8560, L8563 |
| full radiation | s | `spill.p = v*1.7`; `v` ramps over 9 s, falls 23 to 29 s | L8562 |
| wash | s | 21 to 28.5 (rain) | L8559, L8567 |
| doors open | s | `SPILL_END` = 29 | L8559, L8568 |

- Radiation inside the room = 1.7: dose +15.3 %/s (`L8295`), HUD 81.6 mSv/h.
- Triggers: auto (on foot, `power > .5`, not flooding; room uniform among 6). Reactor overload calls `leakRoom(reator)` (`L11145`).
- `leakRoom` refuses if a spill or a fire runs. Fire and spill never overlap.
- Doors seal at 6 s like the fire: the way out is the ducts (`L8563`).
- Zombies take no radiation damage (section 3.5).

**Texts (verbatim)**
- Start (`L8560`, 6 s): `VAZAMENTO RADIOATIVO <on> <nm>! As portas vão lacrar em 6 segundos. Saia já!`
- Seal (`L8563`, 6 s): `Quarentena: <nm> lacrado. Quem ficou dentro só sai pelos dutos.` (`lacrada` when `na`)
- Wash (`L8564`, 4 s): `Lavagem de descontaminação`
- End (`L8568`, 5 s): `Descontaminação concluída. Portas liberadas.`
- Refusal (`L8569`, 3 s): `Já há uma sala lacrada`
- HUD (`L8187`): `Vazamento radioativo <on> <nm>: N s` (29 - t)
- Radio (`ALERT.spill`, `L8570`): base `Suporte, tem uma coisa verde escorrendo da parede!` / suporte `Base, não encoste. E, por favor, não prove.`

## 3. Radiation dose
Code: `hotspots` (`L8292`), `radAt` (`L8293`), `geiger` (`L8294`), `radiate` (`L8295`), seeps (`L8537-8541`, `L8597`), drips (`L8542-8546`), casks (`L8573-8588`), dead ends (`L8415`), S3 pools (`L8395-8396`), reactor (`L11158`), contamination (`L8803`).

### 3.1 Rule
- `radAt(p)` = max of `spill.p` (if inside the spill room) and, for each hotspot with `|p.y - h.y| < 120`, `h.p * (1 - dist/h.r)^1.3`.
- `rad = max(radAt(me), open() ? SKY[sky].rad : 0)` on foot with ph < 3, else 0 (`L8295`). `open()` = outdoors.
- `rad > 0`: `dose += rad * dt * 9` (cap 100). Else `dose -= dt * 3` (floor 0).
- `dose >= 100`: `hurtMe(16*dt, 'Você morreu por radiação', 'rad')`, 16 HP/s.
- Geiger click chance per frame `dt * (1.5 + 34*rad^2)`, own client only (`L8294`).
- HUD (`L8187`): `Radiação: X,X mSv/h, dose N%`, mSv/h = `rad * 48`, decimal comma.

### 3.2 Hotspots (layout `hotspots`, 40 entries; values at start)
| Group | y | r (u) | p | Layout x,z | When |
| --- | --- | --- | --- | --- | --- |
| Reactor | 0 | 406 | .55 to .95 (`.55 + heat*.4`, `L11158`) | 1411.2, 0 | always |
| S3 fuel pool | -640 | 330 | .9 | 700, 28 and -700, -28 | always |
| S3 side | -640 | 260 | .12 | 602, 399 and -602, -399 | always |
| S3 side | -640 | 240 | .12 | 896, -406 and -896, 406 | always |
| Mine dead ends | -860 | 200 | .7 | 1960, 280 and -1960, -280 | always |
| Wall seeps (rad) | seep y | 170 | 0, then `.6*v` | layout entries at y -200, -420, -640, -860 | cycle |
| Drip puddles | varies | 105 | 0, then up to `.5` | 12 slots, 9999 at start | per drop |
| Casks (tipped) | cask y | 150 | 0, then `.95*v` | 38 casks (`layout casks`) | per tip |

### 3.3 Wall seeps
- Only rad seeps have a hotspot. Period `per = 80 + 7*i` s, phase `23*i` (`L8537`).
- `v = smooth(n/5) * (1 - smooth((n-24)/7))`, `n = (t+ph) % per` (`L8597`). Active about 24 to 31 s per cycle.

### 3.4 Drips (underground only, `me.y < -150`, `L8544-8546`)
- Interval `0.9 + rand*2.6` s. Each drop: up to 12 random spots `30 + rand*330` u away, in a level area, not over lake or solid.
- Fall: speed `v += 520*dt` u/s^2.
- Hit: passes within 17 u horizontal and between `me.y` and `me.y + 68`: `dose = min(99, dose + 7)`, `hitBy('rad', 1)`, text `Pingou radiação em você` (1.6 s).
- Landing: puddle for 24 s, radius 105, `p = 0.5*min(1, (1 - t/24)*2)`.

### 3.5 Who
- Only the player takes radiation damage. No zombie radiation damage in code (section 17).
- Players do not operate radiation sources. Shots at casks do not leak them (`L8226` only tanks, section 11).

### 3.6 Casks (drums named `drumRad`, `L8573`)
- Drums of kind `rad` with a solid below them. `toxic` drums (`drumToxic`) are not casks.
- Tip: `tip()` (`L8576`) from `accidents` only (section 12). Needs one of 3 free slots and a clear spot 40 u around the drum.
- Timeline (`L8587-8588`): tips 0 to 0.7 s; upright at `CASK_UP` 32 s; stands over 32 to 33.6 s. Puddle `v = smooth((n-0.7)/5) * (1 - smooth((n-26)/6))` (dries from 26 s, `CASK_DRY`).
- A person within 46 u horizontal and 60 u vertical at 32 s holds it down (`c.t = 31.99` each frame, `L8587`).

### 3.7 Contamination by dose (`L8803`)
- Only on foot, ph 0, not ill, not in a quiet round.
- Chance per frame `dt * 0.05 * (dose-30)/70` when `dose > 35`: about 0.0036/s at 35, 0.05/s at 100.
- Result: `fallIll('Contaminação por radiação.')`, section 14.

**Texts**: drip `Pingou radiação em você` (1.6 s, `L8545`); death `Você morreu por radiação` (`L8295`); duct death `Você morreu por radiação no duto` (`L8752`); contamination `Contaminação por radiação.` + ` Você adoeceu e começou a tossir. Tome o antídoto na enfermaria!` (6 s).

## 4. Flood and swimming
Code: pools (`L8171-8174`), `flood` (`L8186`), `setFlood` (`L8179`), `surfaceAt` (`L8178`), `wade` (`L8555`), `waterTick` (`L8556`), LAKE/SHEET2 (`L8549-8554`), movement (`L8251-8253`), air (`L8261`), valve (`L8257`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| fill to full | s | `flood += dt/24` while `filling` | L8186 |
| drain to empty | s | `flood -= dt/13` while not filling | L8186 |
| pool surface | u | `y0 + flood*max` | L8186 |
| air capacity | s | `air2` = 10 (initial, reset) | L8188, L8261 |
| air refill | s/s | +5 when not wet, cap 10 | L8261 |
| wet test | u | `me.y + eye < surfaceAt(...)` | L8261 |
| eye | u | 60 standing, 27 crouched | L8209, L8251 |
| deep water speed | x | 0.55 when surface - feet > 18 | L8251 |
| LAKE speed | x | 0.5 when `me.y < -879` in lake | L8555 |
| shallow mine speed | x | 0.72 when `-870 < me.y < -850` in SHEET2 | L8555 |
| zombie water speed | x | 0.5 when pool surface > `z.y0 + 16` | L8339 |
| swim | u/s | `vy`: 95 (space), 0 (grounded), -28 (sinking) when surface > feet + 40, standing | L8253 |

**Pools** (preview units; `both()` = mirrored): centre -250..250 x -346..346, y0 -200, max 140 (one, not mirrored). S1 hall 250..756 x 234..346, y0 -200, max 140 (both). Ground pools, y0 0: 312..816 x -48..48 (46, both); 504..600 x -432..-48 (46, both); -672..672 x -1056..-960 (46, both); 312..816 x 150..194 (33, both); 1200..1424 x 110..154 (33, both); -900..-856 x -1290..-1008 (33, both); -856..-300 x -1290..-1246 (33, both). Pool surfaces show when `flood > .004`.
- Computed: a ground pool with max 46 is wet for a crouched player (eye 27) when `flood > 0.59`. Standing (eye 60) needs surface > 60; none exists.

**LAKE and SHEET2 are not pools.** LAKE (S4 cave, layout `lakes`: x 98..329, z 238..399 and mirror) at y -873, rises 8 u per flood. SHEET2 (outer mine) at y -849, rises 24 u per flood. Both slow only; neither drowns.

**Valve**: `it('valve', 0, 0, -200, 80, ...)` (`L8257`). Any human within 80 u of the pump room centre at S1. Zombies refused. Toggles `filling` (`setFlood`). No automatic flood exists in code. Debug button "Floodout" (`L8219`).

**Drowning** (`L8261`): wet drains air at 1/s; dry refills 5/s. At 0: air = 10, `play('drown')`, `fuelDrop()`, `say('Você se afogou', 4)`, `go('bunker')`. `me.y < -1200` also sends to bunker.

**Swim**: `dep = surface - feet`. Above 18: speed x0.55. Above 40 and standing: float or sink (`L8253`). Step up 18 u in water when `dep > 8`.

**Reactions**: `filling` stops auto short and auto spill (`L8161`, `L8561`). Standing water widens the cable radius to 270 (section 7). Flood above .15 during lava 10 to 26 s cools lava (section 6). New round sets `filling = false`; `flood` itself drains (section 15).

**Texts (verbatim)**: flood on (`L8179`, 7 s) `FLOODOUT! Dutos e subsolo estão enchendo de água. Feche a válvula na casa de bombas.`; off (7 s) `Válvula fechada. A água está baixando.`; valve prompt `E abre a válvula e inunda tudo` / `E fecha a válvula`; drown `Você se afogou` (4 s); HUD `Água: N%`, `Ar: N s`; radio (`ALERT.flood`, `L8461`) base `Tem água subindo no subsolo, câmbio!` / suporte `Feche a válvula, base. A válvula!`

## 5. Earthquake and rubble
Code: `LV`, `ev` (`L8277`), rubble (`L8278`), `quake` (`L8279`), timers and rubble (`L8283`, `L8289`), dig (`L8290`, `L8257`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| quake length | s | `LV.quake` = 4.5 | L8277 |
| first quake | s | `ev.nq` = 140 (initial, counts on foot) | L8277, L8283 |
| next quake | s | `130 + rand*110` | L8283 |
| rubble falls | s | at t = 1.2 | L8283 |
| rubble solid on | s | t > 0.7 | L8289 |
| digs to clear | count | 5 (shared `ev.dug`) | L8290 |
| crush | HP | 45, then player moved 96 u in x | L8289 |

- Sites: 2 mirrored, preview box x 262..372 (x k), z 234..346 (x k), y -200 to -58, centre (317k, 290k). Scaled by `K` (`L8352`).
- States: calm -> shaking (4.5 s) -> rubble on one site (side chosen at quake start) -> dug (5 presses) -> open. `quake()` refuses while a quake runs.
- Side: if no site blocked, random 50/50; if one blocked, `side = -1` (no rubble). So at most one blocked.
- Dig: prompt `E escava os escombros (N)` (N = 5 - `ev.dug`), any human, instant. Clear: `Passagem liberada` (3 s).
- Crush (`L8289`): player inside the box (+-14 u) at `me.y < -90` when the solid turns on: moved 96 u in x and `hurtMe(45, 'Você foi soterrado', 'pedra')`. No check that the new spot is free.
- Quake does not hurt zombies. Rubble only blocks movement.
- Timers count only on foot. Not gated by quiet round (section 15 and 17).

**Texts (verbatim)**: quake (`L8279`, 5 s) `TERREMOTO! Passagem do subsolo desabando.`; crush `Você foi soterrado`; refusal (`L8219`, 2 s) `O chão já está tremendo`; radio (`ALERT.quake`) base `O teto do subsolo está caindo!` / suporte `Aqui não caiu nada, base. Pode mandar um print?`

## 6. Lava
Code: `LV`, `REACH` (`L8277`), `PITY` and `drainsAt` (`L8267`), `erupt` (`L8280`), `lavaAt` (`L8282`), lava block (`L8285-8288`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| timeline start | s | `ev.t = 4.5` on erupt | L8280 |
| warn / rise / hold / end | s | 10 / 16 / 26 / 32 | L8277 |
| reach | u | `REACH` = 320 | L8277 |
| reach rising | u | `320 * ((t-10)/6)^1.5` | L8285 |
| reach falling | u | `320 * (1 - (t-26)/6)` | L8285 |
| player damage | HP/s | 46 (not cooled, on foot, not within 46*K of a lift) | L8288 |
| zombie damage | hp/s | 220 (not cooled, awake, in lava) | L8288 |
| next erupt | s | `ev.nl` = 200 (initial), then `170 + rand*130` | L8283 |

- Floor level `PITY` = -200. Drains (layout `drains`, 6): (658, 406), (-658, -406), (238, -84), (-238, 84), (0, 301), (0, -301). Lava is a disc of radius `ev.R - 6` around each drain, only for y -210 to -192 (`lavaAt`).
- States: off -> rise (4.5-10 s, no reach) -> rise (10-16 s) -> hold (16-26 s, reach 320) -> fall (26-32 s) -> off. `erupt()` refuses while lava runs.
- Water: flood above .15 at t in (10, 26) sets `ev.cool = 1`, jumps `t` to 26 (`L8284`). Cool lava does no damage, reach stays 320 until 32.
- Quake and lava are independent. Both may run together.

**Texts (verbatim)**: erupt (`L8280`, 6 s) `A lava está subindo pelas bocas de lobo! Suba numa plataforma ou no elevador.`; hiss (`L8284`, 4 s) `A água endureceu a lava`; death `Você caiu na lava`; refusal `A lava já está subindo` (2 s); HUD `Lava em N s` (t < 10) then `Lava no subsolo: N s`; radio (`ALERT.lava`) base `Suporte, tem lava saindo do ralo.` / suporte `Base, isso não está na documentação.`

## 7. Loose cable shock
Code: `ZAP` (`L8638`), spots (`L8639-8655`), `zapTick` (`L8670-8679`), `zapStart` (`L8666`), `zapCut` (`L8667`), `zapUse` (`L8669`), `fuseFor` (`L8644-8647`), button (`L8680`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| warn | s | `ZAP.WARN` = 3 | L8638 |
| live until | s | `ZAP.END` = 30 | L8638 |
| reset | s | `ZAP.BACK` = 33 | L8638 |
| pulse on / gap | s | 1.7 / 1.1 | L8638 |
| radius dry / wet | u | 105 / 270 (wet = `surfaceAt(s.x, s.z, s.y+1) > s.y+3`) | L8638, L8673 |
| radius during warn | u | times `min(1, 0.2 + t/3*0.8)` | L8673 |
| player hit | HP | 10 per hit, hits 0.45 s apart while pulsing | L8677 |
| zombie | hp/s | 240 while pulsing; stun 0.12 s (`z.zap`) | L8678 |
| after hit | s | `zap.sh = 0.5` (speed x0.38) | L8677, L8668 |
| first auto | s | `zap.next` = 55 (initial, on foot) | L8638 |
| next auto | s | `50 + rand*45` | L8670 |

- Computed: in pulse the player takes about 22 HP/s. Pulses are 61% of the time.
- States: idle -> warn (0-3 s, radius grows, no hits) -> live (3-30 s, pulse `(t-3) % 2.8 < 1.7`) -> cut (`t = 30` by breaker, fades to 32.6 s) or end -> idle (t >= 33).
- Live needs `power > .5`, not cut (`L8673`). Start refused if `power < .5` or a cable is loose.
- Spots (layout `zapSpots`, 28, 14 per side): ceiling box, cable, breaker at `bx, bz` (the room fuse box, or a wall box with no room). Levels: ground rooms and S1 to S4 (y -200, -420, -640, -860).
- Start picks the nearest spot, random among the 3 closest of 4 (`nearest`).

**Who**
- Hit: any human (ph < 2) inside r*0.9 with `me.y < lv + 7` and `me.y > s.y - 20`. Jumping above avoids it (`L8677`).
- Zombies: any with `wait <= 0`, awake, `|z.y0 - s.y| < 40`, inside the circle (`L8678`).
- Breaker: humans only; radius 72, `|dy| < 60` (`L8669`). Prompt `E desliga o disjuntor na caixa`; zombies see `Só humanos mexem no disjuntor`.
- Fuse box door swings to -1.9 while loose, -0.7 when done (`L8671`, `L8679`).

**Reactions**: blackout stops start and pulses (cable stays loose, `Cabo solto sem energia`). Standing water widens to 270. Duct "choque" becomes vapour when power is low (`L8745`).

**Texts (verbatim)**: start (`L8666`, 4 s) `CABO SOLTO! Saia da poça e desligue a caixa de disjuntores na parede`; cut (`L8667`, 4 s) `Disjuntor desligado. A poça está segura.`; death `Você levou um choque fatal`; button `Cabo solto (choque)`; refusals `Sem energia não há choque`, `Já há um cabo solto`; HUD `Cabo solto sem energia`, `Risco de choque: N s`; radio (`ALERT.shock`) base `Suporte, tem um cabo solto dando choque aqui!` / suporte `Base, desligue da tomada e ligue de novo. Com luva, por favor.`

## 8. Duct events
Code: `VENT` (`L8737`), spots (`L8738`), `ventIn` (`L8739`), `inDuct` (`L8740`), `ventStart` (`L8745`), `ventTick` (`L8747-8754`), button (`L8755`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| warn / end | s | 2.6 / 20 | L8737 |
| on / gap | s | 1.5 / 1.9 (pulse `(n-2.6) % 3.4 < 1.5`) | L8737, L8748 |
| half length | u | 62 along the duct; 34 across; 44 vertical | L8737, L8739 |
| first auto | s | `vent.next` = 7 (only counts while crouched in a duct) | L8737, L8740 |
| next auto | s | `9 + rand*13` | L8747 |
| ahead spot | u | 95 to 560, aligned within 40, `|dy| < 240` | L8747 |
| kind | — | uniform among 5 for auto | L8747 |

| Kind | Label (verbatim) | HP/s | Extra |
| --- | --- | --- | --- |
| fogo | Jato de fogo | 26 | |
| vapor | Vapor fervendo | 18 | |
| choque | Duto eletrificado | 22 | `zap.sh >= 0.3`; needs power |
| frio | Nitrogênio | 7 | cold +62/s |
| rad | Poeira radioativa | 9 | dose +34/s |

- States: idle -> warn (2.6 s, glow, no damage) -> on (pulses to 20 s) -> idle (21 s).
- Auto start: on foot, crouched (`H === 34`), in a duct (`blocked(me.x, me.y+30, me.z)`), timer.
- Button "Perigo no duto" (`L8755`): nearest spot not containing the player.
- Player: hurt only while on and inside `ventIn`, `dps*dt` through `hurtMe` (vest halves). Zombies inside: `190*dt` (`L8753`); choque stuns them.
- 32 spots (layout `ventSpots`): 16 per side. Each with `ax` x or z and `rise` (slopes 0.42 or -0.42 on sloping ducts).
- Duct grilles (hatches) are a separate system and are not changed here.

**Texts (verbatim)**: start (`L8746`, 3.5 s, only if in a duct or not on foot) `<Label> no duto! Espere o intervalo para passar`; deaths (`L8752`) `Você morreu queimado no duto`, `O vapor cozinhou você no duto`, `Você levou um choque fatal no duto`, `Você congelou no duto`, `Você morreu por radiação no duto`; button `Perigo no duto` / refusal `Já há um duto em perigo`.

## 9. Minefield
Code: `mines` and constants (`L8472-8473`), `setMine` (`L8479`), `mineTick` (`L8489-8490`), `explode` (`L8487-8488`), shot (`L8226`), HUD (`L8187`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| trigger radius | u | `MINE_R` = 26 | L8472 |
| fuse, player | s | 0.28 | L8489 |
| fuse, zombie | s | 0.1 | L8490 |
| fuse, shot | s | 0.01 | L8226 |
| blast radius | u | `MINE_BLAST` = 190 | L8472 |
| player damage | HP | `130*(1 - d/190)` if on foot, `|me.y| < 80` | L8488 |
| zombie damage | hp | `1500*(1 - d/190)` for awake surface zombies | L8488 |
| chain | s | mines within 120 u: `0.18 + rand*0.15` | L8488 |
| rearm | s | `REARM` = 60 (hidden) | L8472, L8487 |
| LED | s | `t % 1.6 < 0.18`, one mine in three | L8491 |

- Placement: fixed hash, not random (`L8473`). 150 mines, 90 to 690 u outside the base box, 150 u from the free zones (`V.minas`, `V.deserto`, `V.portao`), 105 u apart, 24 u clear of solids over 2 u.
- Layout `mines`: 150, `dig` 0 to 3.4 u (buried), `ry` yaw.
- States: armed -> fuse -> blast (hidden 60 s) -> armed.
- Player on foot and at `|me.y| < 14` sets it off (`L8489`). Zombies set it off only outside the base walls (`|x| > 2459`), at surface level (`L8490`). Underground zombies never trigger it. Zombies in the blast take damage only if awake and on the surface (`L8488`).
- A shot at a mine: fuse 0.01 s.

**Texts**: death `Você pisou numa mina. Reiniciando você...` (`L8488`); HUD `MINA NO SEU PÉ!` (< 75 u), `Mina por perto. Olhe para o chão.` (< 170 u). No radio alert.

## 10. Storm, lightning and climates
Code: `rods` (`L8297`), `wx` and `bolt` (`L8302-8305`), `strike` (`L8306`), `weather` (`L8317-8319`), `SKY` (`L8213`), `climate` (`L8311-8315`), `skyTick` (`L8858-8867`), `DEVIL` (`L8856`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| strike interval | s | `4 + rand*4` in `chuva` | L8319 |
| glow before strike | s | `wx.wait = 0.9` | L8306 |
| ground strike | — | every 4th strike; random spot +-310 u, roof-free (30 tries), else a rod | L8306 |
| blast radius | u | `BLAST` = 150 | L8302 |
| player damage | HP | `85*(1 - d/150) + 10` on foot, `-20 < me.y < 150`, roof-free | L8305 |
| zombie damage | hp | 900 flat, awake, surface, in 150 u | L8305 |

- Rods (layout `rods`, 6): (2366, 544, -1828.4), (2366, 544, 1828.4), (1414, 544, -336), (-2366, 544, 1828.4), (-2366, 544, -1828.4), (-1414, 544, 336). A rod strike does no damage.

**Climates** (`SKY`, `L8213`; `setSky` only from debug buttons; round start sets `limpo`):
| key | Name (verbatim) | Fog | Notes | Say (verbatim, 4 s) |
| --- | --- | --- | --- | --- |
| limpo | Céu limpo | .00023 | | O tempo abriu |
| chuva | Chuva e raios | .0005 | rain, bolts | Tempestade! Longe do chão aberto quando ele brilhar. |
| neve | Neve | .0009 | snow cover | Está nevando no deserto. O chão aberto fica mais lento. |
| areia | Tempestade de areia | .0021 (top .00034) | sight .55 for turrets | Tempestade de areia! Procure abrigo, não dá para ver nada lá fora. |
| neblina | Neblina | .0036 (top .00026) | sight .5 for turrets | A neblina desceu. As torretas enxergam só metade da distância. |
| granizo | Granizo | .0006 | hail | Granizo! Entre num prédio ou se abaixe. |
| toxica | Chuva radioativa | .0011 | rad .5 outdoors | Chuva radioativa! Procure um teto, a dose sobe rápido. |
| redemoinho | Redemoinhos | .0006 | dust devils | Redemoinhos de poeira no pátio. Eles puxam quem chega perto. |

- Fog: outdoors on foot `q.fog`; outdoors off foot `top ?? fog*0.3`; indoors `min(fog, .0004)` (`L8311`).
- Hail (`L8861-8864`): outdoors. Players `hurtMe(3 crouched / 5, 'O granizo derrubou você', 'granizo')` every 0.55 to 1.25 s. Surface zombies 25 every 0.8 s.
- Radioactive rain: `rad = 0.5` outdoors, dose +4.5 %/s, geiger about 10/s.
- Dust devils (`L8865-8867`): 3 devils, radius `R = 120`, pull `PULL = 150` u/s, x0.35 crouched, falls off with distance. Players on foot, outdoors, `me.y < 90`. Zombies unaffected.
- Snow cover: builds 1/40 per s; melts 1/150 per s (3/150 in a storm, 10/150 under another cover climate) (`L8312`).

**Texts**: lightning death `Você foi atingido por um raio` (`L8305`); no radio alert for storms.

## 11. Nitrogen leaks and cold
Code: `gas` (`L8117`), `coldRooms` (`L8422`), `leak` (`L8423`), tick (`L8437-8438`), tanks (`L8386-8391`), shot (`L8226`), HUD (`L8187`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| first leak | s | `gas.next` = 80 (initial, counts always) | L8117 |
| next leak | s | `90 + rand*60` | L8437 |
| cloud | s | ramp in 1.5 to 4.5; full; ramp out 15 to 18; ends at 18 | L8437 |
| cold rise | %/s | +16 when in cloud | L8438 |
| cold fall | %/s | -9 outside | L8438 |
| cold slows | x | `1 - 0.55*cold/100` | L8251 |
| cold damage | HP/s | 28 at cold >= 100 | L8438 |
| zombie freeze | s | `ice = 7` each frame in cloud | L8437 |

- Two S2 rooms at y -420, x `X1(266)..X1(772)`, z ±346*K (`L8387`). Tanks: 11 per room, 22 total (layout `cryoTanks`).
- Leak start: `leak()` in the room where the player is (S2 band), else random of 2. A shot at a tank (y -380 to -320, clear line) leaks (`L8226`).
- Player in cloud: on foot, `|me.y - y| < 120`, inside the room, cloud level > .3. Zombies in the room (`|dy| < 110`) freeze.
- Nobody starts a leak by action. Zombies do not affect it.
- Not related: flood, blackout, shock.

**Texts**: leak (`L8423`, 5 s) `VAZAMENTO DE NITROGÊNIO no S2! Saia da sala de resfriamento.`; refusal `Já há um vazamento` (2 s); death `Você congelou na sala de resfriamento`; duct cold `Você congelou no duto`; HUD `Frio: N%`, `Vazamento de nitrogênio no S2: N s` (18 - t); radio (`ALERT.gas`) base `Vazamento de nitrogênio no S2!` / suporte `Saia daí agora, base. Deixe os zumbis congelarem.`

## 12. Accidents and fires in the open
Code: `wrecks` (`L8578-8581`), `site` (`L8579`), `wreck` (`L8584`), `blaze` (`L8583`), `drawFire` (`L8582`), `accidents` (`L8586-8594`), timer (`L8585`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| first accident | s | `nextBreak` = 14 (initial, on foot) | L8585 |
| next accident | s | `22 + rand*26` (22 to 48) | L8586 |
| flames | s | ramp 0.8 to 3.2; out from 15 to 22 | L8589 |
| smoke | s | 1 to 3 ramp; out 22 to 29 (black then white) | L8589 |
| wreck falls | s | 0 to 0.65 | L8589 |
| wreck stands | s | 30 to 32.2; reset at 32.2 | L8589, L8594 |
| damage radius | u | 42 | L8593 |
| player damage | HP/s | `22*h*dt` (h = flame 0-1), `-20 < me.y < 60` | L8593 |
| zombie damage | hp/s | `120*h*dt`, awake, above ground | L8593 |

- Each accident (`L8586`): above ground (`me.y > -150`) 60% chance `wreck()`, else `tip()` (cask). Underground always `tip()`.
- `wreck()`: nearest of 3 closest of 4 that is not burning and not within `h.r+80` of an active hotspot (`h.p > .05`, `|h.y| < 60`).
- Transformers (`L8580`): 8 spots x 2 mirrored, times `k*K`. Cooling units (`L8581`): outer walls of tall buildings (120 < e < 270), at 22% and 78% of each wall. Placement checks: no new wreck within 420 u of another, or near a hotspot or cask (`hot`, `L8578`). Cap 15 total.
- Blazes: 4. `wreck` uses 0 to 2; the helicopter uses 3.
- States: idle -> fall (0-0.65 s) -> burn (0.8 to 22 s) -> stand (30 to 32.2 s) -> idle.
- Soot decal visible about 1 to 29 s (looks only).
- Nobody starts a wreck by action. No link to blackout. No fire on an active leak (above). `tip` avoids spots within 260 u of a burning wreck (`L8576`).

**Texts**: death `Você morreu queimado` (`L8593`). No `say` for the wreck itself; no radio alert.

## 13. Mine lights
Code: `lanterns` (`L8409`), `mineOut` (`L8722`), `mineFail` (`L8723`), `mineLight` (`L8724-8726`), button (`L8727`), `MINE` rectangles (`L7829`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| first failure check | s | `mineOut.next` = 40 (initial, in mine) | L8722 |
| next failure | s | `35 + rand*40` | L8724 |
| reach | u | 1100 | L8723 |
| wait before dark | s | `0.15 + d/520` | L8723 |
| dark | s | `6 + rand*3` | L8723 |
| flicker back | s | `0.5 + rand*1.1` | L8725 |
| flicker (kind 0 / 1-2) | s | 0.12 / `0.35 + rand*1.3` | L8725 |
| on again | s | kind 0: 12-24; kind 1: 2.5-8.5; kind 2: 2.5-14.5 | L8725 |
| kind 2 dark | s | 70% chance, `3 + rand*8` | L8725 |

- 16 lamps (layout `lanterns`). Kind from `h = (i*0.618) % 1`: kind 0 if < .25, kind 1 if < .65, else kind 2 (`L8722`).
- Trigger: player underground (`me.y < -800`), on foot, inside a MINE rectangle (12 rectangles). Failure: every lamp within 1100 u goes to wait, then dark, flickers, back on.
- Nobody uses lamps. No damage. Button `Falhar luzes da mina` (`L8727`, 3 s): `As luzes da mina falharam` / `Vá até a mina para ver as luzes falharem`.

## 14. Infection
Code: `ROUND.ILL` (`L8786`), `fallIll` (`L8802`), `illTick` (`L8803-8804`), `catchIt` and `cured` (`L8326`), claw (`L8329`), constants (`L8321`), `pace` (`L8325`), `slow` (`L8327`), antidote (`L8257`).

| Value | Unit | Variable | Line |
| --- | --- | --- | --- |
| contamination rate | %/s | `ROUND.ILL` = 1.7 | L8786 |
| contamination start | % | 12 (`max(m, 12)`), full at 100 (about 52 s) | L8802, L8804 |
| cough interval (contamination) | s | `5.5 - 3.5*m/100` | L8804 |
| claw add | % | `CLAW` = 18 (0 with `buff.imune`) | L8321, L8329 |
| claw check | s | 1.2 per zombie; within 50 u (70 low) | L8329 |
| cough | s | `COUGH` = 12 | L8321 |
| cough interval (claw) | s | `pace(t) = 3.2 - 2.7*min(1, t/12)` | L8325 |
| fall then turn | s | `FALL` 1.6 + `SHUT` 2.6 = 4.2 after fall starts | L8331 |
| speed while coughing | x | `1 - 0.45*t/12` (ph 1); 0 (ph 2) | L8327 |

- States: healthy -> (dose or dive) contaminated (`round.ill`, meter climbs) -> cough at 100 (ph 1, 12 s) -> fall (ph 2, 4.2 s) -> zombie (ph 3). Claws go straight to cough at 100 (`catchIt`, `m = 100`).
- Antidote: `it('cura', 243*K, -1262*K, 0, 80, 'E toma o antídoto')` (`L8257`). Works while `m > 0` and `ph < 2`, so through the whole cough. Resets dose, cold, life, ph (`cured`).
- Contamination runs only on foot, ph 0, outside quiet rounds.
- Who: radiation and claws infect players. Fire, lava, cold, shock, mines and drowning do not infect.
- Dive path (`'A água da mina está contaminada.'`): unreachable (section 4).

**Texts (verbatim)**: contaminated (`fallIll`, 6 s) `<why> Você adoeceu e começou a tossir. Tome o antídoto na enfermaria!` (why: `Contaminação por radiação.`); caught (`catchIt`, 6 s) `Você está infectado! Tome o antídoto na enfermaria antes de cair.`; cured (3 s) `Infecção curada`; HUD `Doente: procure o antídoto na enfermaria`, `Infecção: N%`, `Você cai em N s`; turn (6 s) `Você voltou. Agora você é do Tsunami de zumbis.`

## 15. New round and cross-system reactions

**Blackout** (`setBlack`, `L8179`): 45 s (`black = 45`), or a panel restores it (`it('painel', ...)`, humans only, `L8255`). Stops: auto short, auto spill, zap start and pulses, duct choque. Does not stop: quake, lava, flood, wrecks, mines, drips, gas, duct damage (non-choque), cold. Texts: `BLACKOUT! Energia do complexo desligada. Religue num painel de energia.` (7 s), `Energia religada` (3 s). Radio (`ALERT.black`): base `Suporte, ficamos sem luz!` / suporte `Base, religue num painel de energia. E não abra a porta.`

**Radio on onset** (`radioTick`, `L8464`): when a hazard flag turns on (black, flood, quake, lava, gas, heli, boom, fire, spill, shock, sat), on foot and ph < 2, its alert is queued with a 3.5 s delay (`was.wait`).

**Round start** (`roundStart`, `L8794-8796`): `roundOff()` hides zombies (`wait = 1 + i*0.3`). Resets: `black = 0`, `filling = false`, `sky = 'limpo'`, `wx.on = false`, `go('patio')` (cures dose, cold, life, infection). Not reset: running fire, spill, cable, duct, quake, lava, gas, wrecks, casks, mines, `flood`. They run into the new round (section 17).

## 16. Design and code: contradictions

Owner design: `retomada/design.md`. Both reported.

| # | Topic | Design says | Code says | Lines |
| --- | --- | --- | --- | --- |
| 1 | Death | "one life per round" (Teams and roles) | respawn at bunker, `life = 100`, cure, fuel can removed; no round end | L8263, L8326, L11745 |
| 2 | Antidote | "cures them while the meter is not full" | cures while `ph < 2`: through the whole 12 s cough, with the meter at 100 | L8257, L8326 |
| 3 | Quake and lava in calm | day is "lovely, everything in order" | code comment (`L8807`) says nothing breaks, but quake and lava timers are not held | L8283, L8807 |
| 4 | Lava damage | 40 HP/s (Hazards) | 46 HP/s for players; 220 hp/s for zombies | L8288 |
| 5 | Nitrogen cloud | "pushes the air out, slows, then hurts; freezes zombies" | slows, hurts at 100, freezes zombies 7 s; no air change | L8437-8438 |
| 6 | Strong radiation | "strong zones only while something leaks" | S3 pool (.9), mine dead ends (.7) and reactor (.55 to .95) always on | L8292, L8395, L8415 |
| 7 | Flooded mine | v18: "four dives", 10 s of air | no dives; LAKE and SHEET2 slow only | L8178, L8549-8554 |
| 8 | Weather | `WEATHER_POOLS` "desert" pool with random climates | climates change only by debug buttons | L8213 |
| 9 | Smoke timing | smoke black then white "until 30 s" | smoke fades 22 to 29 s; wreck stands 30 to 32.2 s | L8589, L8594 |

## 17. Unclear

- Whether running events should end at a new round. Code keeps them running (`L8794-8796`).
- Whether duct grilles stay open in a seal. Design: "crawl vents stay open"; also "duct hatches are shut by default" (v21). Code: a seal does not touch hatches.
- Whether sprinklers should stop a fire early. Code: roof meshes only, fire ends on its timer (`L8154`, `L8169`).
- Whether zombies take radiation damage (design open question 6). Code: no.
- Whether the nitrogen cloud should push air out. Code: no air change (`L8437`).
- Whether the antidote works only before the meter is full (design) or through the cough (code).
- Whether outdoor pools count as wet for crouched players. Computed only (section 4).
- Shots at fuse boxes, tanks and mines come from the local player's gun. No zombie-initiated shot exists in code.
