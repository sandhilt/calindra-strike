# Zombie base: escape systems, rules as built in the preview

Source: `retomada/preview/base3d.html` (inline build, 12,687 lines). Line numbers refer to it.
Design: `retomada/design.md`. Where the older text and the v23 table (design lines 290-310) differ, both are shown in section 1. v23 is the owner's latest.
Positions: `calindra-strike-zombie-map/retomada/oracle/layout.json`.

Units: `u` = world units (K = 1.4, line 7744). `s` = seconds. `%` = percent of the bar. Zombie HP = 2000 (`HP`, line 8124).

Scope: helicopter, parts, field radios, fuel, satellite, fly-overs and falls, civilians, reboot, reactor game, two-way radio, zombie talk, radio interference. Code red and debug buttons are included where they touch these.

Every system here runs in one player's browser. State is local (`me`, `walk`, `cam`, `Math.random()`). Section 19 lists what a server must own.

---

## 1. Conflicts between design and code

| # | Topic | Design says | Code says | Lines | Status |
|---|---|---|---|---|---|
| 1 | Breakdown without repair | 70 s, then blows up (design line 71) | `HELI_WAIT = 200` s from the break | 8599, 8607 | v23 keeps "200 s to repair" (design line 310). Code = v23. |
| 2 | Reboot | `survive` 45 s, then `reboot` 30 s with terminal open; USE held 3 s; release, leaving, damage or death resets (design lines 22-23) | One press starts a 3 s countdown. Stops on leaving or death. Release and damage do not stop it. No 30 s phase. | 8232, 8256 | Contradiction. |
| 3 | Round clock | Ends by clock: 45 s + 30 s, then outcome (design lines 22, 32) | Calm 18 s, dusk 70 s (line 8786). Night never ends; round ends only via `home()` after escape. | 8786, 8812, 8231 | Unclear. |
| 4 | Fuel | 70%, one can of 30%, take-off needs 100% (v23) | Same. Fuel never drains. | 11725, 11751 | Matches. |
| 5 | Rescue falls | Never first of a round, then 12% (v23) | Same | 11831, 12157 | Matches. |
| 6 | Landing | "Lands in 13 s" (design line 73) | Also waits until no player is within 95 u of the pad | 8611 | Extra rule. |
| 7 | Satellite timer | 240-400 s, 2x in bad weather (v23); older 150-260 s | 240-400 s, storm doubles speed | 11589, 11637 | Matches v23. |
| 8 | Code red wording | Text: "Travado: só depois do primeiro zumbi" | `redOk` also allows round `off` | 11107, 11109 | Contradiction. |
| 9 | Integration note | Satellite suffix ", resgate aguardando o satélite." | Code: ". O resgate espera o satélite: alinhe a antena no pátio." | 11577, 11112 | Text differs. |
| 10 | Fatal fall | Note: call `fuelDrop()` before `go('bunker')` | `me.y < -1200` goes to bunker with no `fuelDrop()` | 11587, 8261 | Code ignores note. |
| 11 | Radio lines file | Lines in `preview/v16-extra.js` (design line 52) | CALLS inline in base3d.html (8453-8460, push 8720) | 8453 | Check the two copies match. |

---

## 2. Helicopter (`HC`)

Code: `HC` (8599), `heliSet` (8600), `heliBreak` and `heliFail` (8601), `heliCall` (8602), `heliAt` (8604), `heliTick` (8605-8612), `heliUse` (8615-8616), `heliHud` (8617).
Pad: `heliAt(0)` plus y 176 (layout `heli` = [0, 176, 0]). Constants (8599): `HELI_FIX = 7` s, `HELI_WAIT = 200` s, `HELI_FLY = 13` s. Start: `HC.next = 80` s.

### 2.1 States

| State | Entered by | Lasts | Next |
|---|---|---|---|
| `gone` | `heliHold()` at round start (11118, 8794); burn ends (8609); rescue crash (12162) | until a call | `called` |
| `ok` | repair (8607); landing (8611); `roundOff` with first flag (8793) | until a breakdown roll | `broken` or `critical` |
| `broken` | `heliBreak` (8601) | repaired in 7 s, or 200 s | `ok`, or `critical` |
| `critical` | `heliFail` (8601) | 6 s | `burning` |
| `burning` | `critical` after n > 6 (8608) | 35 s | `gone` |
| `called` | `heliCall` (8602) | 12 s | `landing` (8610) |
| `landing` | `called` after n > 12 | 13 s, plus clear pad | `ok` (8611) |

`n` = seconds in the current state. Hidden in `gone` and `called`.

### 2.2 Breakdown roll

- Runs only in `ok`, only while `walk` (8606). Timer `HC.next` counts down only then.
- On expiry: `Math.random() < .85` gives `heliBreak()`, else `heliFail()`. So 85% breaks, 15% explodes at once.
- Timer after repair: 130 + rand x 90 s. After landing: 240 + rand x 120 s.

### 2.3 Broken

- Needed part `HC.need` from `needPart()` (section 5).
- Repair: pad prompt with `have[HC.need]` sets `HC.fix = 7` (8616). Runs while player stays within 150 u of the pad. Moving out cancels (`HC.fix = 0`).
- Done (8607): `heliSet('ok')`, `delete have[HC.need]`, `partDeal(HC.need)`. The spent part reappears at a random spot of its kind.
- Timeout: while not repairing, `n > 200` gives `heliFail()`.

### 2.4 Explosion

- Critical: 6 s warning (8608). Then `burning`, with a blast:
  - Player within 260 u of pad: `hurtMe(130 x (1 - d/300))`. Lethal within about 69 u. Cause: "O helicóptero explodiu com você perto".
  - Zombies within 220 u and 90 u vertically: `hurt(z, 900)`. Not lethal (HP 2000).
- Burning: fire `h` fades from n = 20 to 29. Player within 105 u: `hurtMe(24 x h x dt)`. Cause: "Você morreu queimado".
- Wreck sinks from n = 28 to 35. At n > 35: `gone`, text "Restou só a fumaça. Peça outro helicóptero pelo rádio." (5 s).
- Warning to gone: 41 s. Design: "gone after 35 s", which matches counting from fire start.

### 2.5 Call and landing

- `heliCall()` (8602): needs `gone` and `satBlocks()` false. Clears `talk`, plays a radio call, sets `HC.first = false`, state `called`.
- `called` 12 s, then `landing` (text "O resgate está chegando ao heliporto", 4 s).
- `landing`: approach 8 s, descent n = 6 to 13. Touchdown at n >= 13 and no player within 95 u of pad. Then `ok`, `HC.next = 240 + rand x 120`, text "O helicóptero novo pousou" (4 s).
- Rescue crash check runs on the first landing frame (section 9).

### 2.6 Who may use

- Survivors on foot. Zombies blocked in `act()` (8229), except hatch prying.
- Coughing survivors (`me2.ph = 1`) can use everything.
- Boarding needs: state `ok`, no civilian outside (`civLeft()` empty), `rebooted`, fuel >= 100 (section 6).

### 2.7 Texts (verbatim)

| Line | Text | Time |
|---|---|---|
| 8601 | `O helicóptero quebrou! Falta ` + part + ` (` + place + `).` | 6 s |
| 8601 | `O helicóptero vai explodir! Saia do heliporto!` | 5 s |
| 8607 | `Conserto interrompido: você se afastou` / `Helicóptero consertado` | 3 s / 4 s |
| 8609 | `Restou só a fumaça. Peça outro helicóptero pelo rádio.` | 5 s |
| 8610 | `O resgate está chegando ao heliporto` | 4 s |
| 8611 | `O helicóptero novo pousou` | 4 s |
| 8608, 8609 | death causes: `O helicóptero explodiu com você perto`, `Você morreu queimado` | - |
| 8602 first call | `Código vermelho! Precisamos de resgate!` / `Helicóptero a caminho, base. Aguentem firme.` | radio |
| 8602 later call | `Suporte, o helicóptero explodiu. Mandem outro, câmbio!` / `De novo, base? Vou abrir um chamado de reposição. Esse já está a caminho.` | radio |
| 8603 alert heli | `Suporte, o helicóptero não liga.` / `Base, alguém precisa ir lá com uma chave inglesa.` | radio |
| 8603 alert boom | `O helicóptero explodiu!` / `Base, isso não estava coberto pela garantia. Peça outro pelo rádio.` | radio |
| 8616 prompts | `Consertando… N`; `E conserta o helicóptero`; `Falta a peça: ` + part + ` (` + place + `)`; `Vai explodir, corra!`; `O helicóptero está em chamas`; `O helicóptero só vem com o código vermelho`; `Sem helicóptero: peça outro pelo rádio`; `O resgate está a caminho`; `Afaste-se para o pouso`; `Só decola com todos os civis (` + aboard + `/` + total + `)`; `E embarca no helicóptero` | prompt |
| 8617 HUD | `Sem helicóptero: acione o código vermelho`; `Helicóptero quebrado: ` + part + ` (` + place + `) em N s`; `Helicóptero vai explodir!`; `Helicóptero em chamas`; `Sem helicóptero: peça outro no rádio`; `Resgate a caminho`; `Resgate pousando` | HUD |
| 8618 debug | `Ele não está disponível para quebrar` / `… para explodir` / `O heliporto ainda está ocupado` | 2 s |

Debug buttons: `Quebrar helicóptero`, `Explodir helicóptero`, `Pedir outro helicóptero` (8618).
Randomness: break roll (85/15), break timer (uniform), part kind (weights), part spot.

---

## 3. Boarding and take-off (`board`, `fly`, `mission`)

Code: `board` (8230), `mission` (8232-8235), `home` (8231). `SPOOL = 5` (8228).

| Time from board | Event | Line |
|---|---|---|
| 0 | `fly = 0`, `walk = false`, "Todo mundo a bordo. Ligando o motor..." (4 s) | 8230 |
| 0-5 | Spool. Rotor target 26 (rad/s), reached about 5.5 s | 8233 |
| 5-10 | Climb to 330 u (`air = fly - 5`) | 8234 |
| 9+ | Forward flight, offset `f^2 x 34` u | 8234 |
| 14 | "Missão cumprida. O cachorro ficou com a base." (5 s) | 8235 |
| 19 | `home()`: `roundOff()`, `civReset()`, `go('geral')` | 8235, 8231 |

- Helicopter state forced `ok` while flying (8605). No damage in flight.
- Board checks (8616): state `ok`; no civilian outside, else "Só decola com todos os civis" and `civMsg()` (5 s); `rebooted`, else "Reinicie o sistema no terminal antes de fugir" (4 s); fuel >= 100 (`fuelBlocks()`, 8230).
- Debug `Ver a fuga` (8219): sets `rebooted` and calls `board()`. Skips the civilian check and the reboot. Does not check `HC.s`.

---

## 4. Reboot (`boot`, `rebooted`)

- Prompt `boot` at (0, 0, 0), radius 95 u (8256). No `boot` key in layout.json.
- Shown only while `!rebooted`. Refused in blackout: "Sem energia: religue antes de reiniciar".
- E starts `boot = 3` s (8256). Countdown runs while `near.id === 'boot'` (8232).
- Leaving: `boot = 0`, "Reinício cancelado: você saiu do terminal" (3 s).
- Done: `rebooted = true`, then (9 s) "Sistema reiniciado! Chame o helicóptero com o código vermelho." if heli `gone`, else "Sistema reiniciado! Suba ao heliporto, o helicóptero está esperando".
- Countdown text: "Reiniciando… N".
- Reset: `go()` while flying (8209), `home()`, `roundStart()` (8794).
- Survivors only.

---

## 5. Spare parts (`PART`, `parts`, `have`, `partDeal`, `needPart`)

Code 11010-11014. Pickup radius 78 u (11033).

| Key | Name | Weight | Spots (x, z, y, place) from layout |
|---|---|---|---|
| `pa` | pá do rotor | 0.4 | (2184, 20, 0) armazém |
| `bateria` | bateria | 0.2 | (-1480, -1130, 0) alojamento oeste; (1480, 1130, 0) alojamento leste; (1032, 296, -420) S2 |
| `mangueira` | mangueira hidráulica | 0.2 | (-442, -458, -200) S1; (98, 442, -200) S1; (-2200, -30, 0) arsenal |
| `vela` | vela de ignição | 0.2 | (1066, 769, -860) mina leste; (-1072, -740, -860) mina oeste; (-740, 456, -640) S3 |

- One of each kind in the world. `partDeal(k)` picks one spot at random, then `spot()` moves it to the nearest free spot.
- `needPart()` (11014): weighted draw, fallback `pa`.
- Carried: `have[k] = 1`. Cleared and re-dealt at round start (11040).
- Texts: `E pega: ` + name + ` do helicóptero`; `Peça guardada: ` + name (3 s); HUD `Peças: `; place text `você já tem` when carried.
- Survivors only (`lootUse` returns if `me2.ph > 1`).

---

## 6. Fuel (`FUEL`, `tankF`, `fuelTick`, `fuelUse`, `fuelBlocks`)

Constants (11725): `START = 70`, `FULL = 100`, `CAN = 30`, `TIME = 4` s, `REACH = 110` u (tank), `PAD = 150` u (pad).
State: `tankF.v` (%), `tankF.can`, `tankF.job` = { site, pour, left }.
Tanks: layout `tanks` (1500, 0, -620) and (-1500, 0, 620). Solid 116 x 60 u.

- E at a tank within 110 u: 4 s job, then `can = true`, "Galão cheio. Leve-o ao helicóptero." (3 s).
- E at pad with can, state `ok`, within 150 u: 4 s pour, then `v = min(100, v + 30)`, `can = false`, "Combustível do helicóptero: N%." (3 s).
- Moving away cancels: "Você se afastou do tanque. Enchimento cancelado." / "Abastecimento cancelado. Você ainda está com o galão." (3 s). State leaving `ok` cancels the pour.
- No can at pad: "Falta gasolina: N%. Pegue um galão no tanque".
- `fuelBlocks()` (11751): if `v < 100`, "Falta gasolina: N%. Abasteça antes de decolar." (4 s).
- Prompts: "Abastecendo… N s", "E abastece", "Você já está com um galão", "Enchendo o galão… N s", "E enche um galão". HUD: "Combustível do helicóptero: N%", "Galão cheio".
- Can dropped (`fuelDrop`, 11745): on damage death (8263), fire death (8166), drowning (8261), every frame while `me2.ph > 1` (11790). Not on `me.y < -1200`.
- No drain. `v` changes only by pouring, round start (`airReset`: `v = 70`) and debug (`Encher o tanque`, 11835, "Tanque do helicóptero cheio.").
- Replacement helicopter keeps `v` (v23 matches). Survivors only. No randomness.

---

## 7. Satellite (`SAT`, `sat`, `satTick`, `satUse`, `satBlocks`)

Constants (11589): `MIN = 240` s, `MAX = 400` s, `REACH = 120` u, `SCREEN = 500` u, `SWEEP = 2.6` s. Dish layout `satellite` (-540, 240).

- Timer `sat.next` (random 240-400 s) runs only while `walk && ok`. Storm (bolts or `wx.on`) runs it 2x.
- Zero: `satDown('mau tempo')` in storm, else `satDown('falha no sinal')`. Inside-base crash: `satDown('queda')` with 35% (12007). Debug `Derrubar o satélite` (11834).
- Alignment: E starts it. Signal `sig = 1 - |2 x phase - 1|`, phase over 2.6 s. Lock axis at `sig > 0.8` (about 0.52 s of each 2.6 s cycle).
- Failed lock (sig <= 0.8): back to axis 1. "Sinal fraco. Travas perdidas. Volte ao primeiro eixo." (3 s).
- Axis 1 lock: "Primeiro eixo travado. Alinhe o segundo." (3 s). Axis 2 lock: `ok`, new timer, "Sinal do satélite restabelecido." (4 s). If `pending` and heli `gone`, `heliCall()` runs.
- Cancelled if player 120 u or more from dish, or `|me.y| >= 60`, or `me2.ph >= 2`: "Alinhamento cancelado: você se afastou da antena." (3 s).
- Prompts: "Satélite operacional", "E trava o eixo N/2: P%", "E inicia o alinhamento da antena", "Trave cada eixo quando o sinal passar de 80%." (4 s).
- Screen: `LINK ATIVO`, `EIXO N/2`, `SEM SINAL`, `TRAVE > 80%`.
- Down: "Satélite fora do ar (" + reason + "). Alinhe a antena no pátio." (5 s). Pending: "Pedido de resgate em espera. Restabeleça o sinal na antena do satélite." (5 s). HUD: "Resgate em espera: alinhe a antena do satélite" / "Satélite fora do ar: alinhe a antena no pátio".
- Blocks `heliCall()` while down (8602). RFI +0.45 while down (12549). Radio alert (8603): "Suporte, perdemos o satélite!" / "Base, abra um chamado pelo portal." / "O portal precisa de internet!"
- Survivors only.

---

## 8. Fly-overs and falling aircraft (`air1`, `airTick`, `CRASH`, `crash`)

### 8.1 Fly-over (8427-8431)
- Jet pair: 2300 u/s, path 6500 u, pass 5.65 s. Chopper (`chop`): 430 u/s, path 4300 u, pass 20 s.
- Timer: jet first 28 s, then 50 + rand x 50 s. Heli first 55 s, then 70 + rand x 60 s.
- Debug `Caças passando`, `Helicóptero passando` (8219).

### 8.2 Crash roll (12109)
- Once per pass, only on foot, when the pass reaches u = -1400 for the first time. Only if no crash of that kind is running.
- Jet 15%, heli 12%.

### 8.3 Site (11894-11914)
- Inside base: 50% when not forced (11919).
- Inside: |x| < 2419.2 and |z| < 1881.6 u (`CRASH.x = 1728 x K`, `CRASH.z = 1344 x K`). At least 420 u from player, 350 u from origin, 300 u from the other wreck, clear floor, room 150 u.
- Desert: outside that box, up to 900 u beyond it.
- 256 random tries, then a grid. No site, no crash.

### 8.4 Fall and impact (11975)
- Starts from the passing aircraft if visible, else 950 u (heli) or 1350 u (jet) away at height 660 or 960. Duration 4 + rand x 2 s.
- Warning 3 s before impact (12129): "Caça atingido. Vai cair dentro da base!" / "Caça atingido. Vai cair no deserto!" / "Helicóptero atingido. Vai cair dentro da base!" / "Helicóptero atingido. Vai cair no deserto!"
- Impact: wreck solid 0-48 u high. Player within 330 u (3D): `hurtMe(140 x (1 - d/330))`, lethal within about 94 u, cause "Você morreu na queda da aeronave". Zombies within 300 u and |y| < 35: `hurt(z, 2000)` (killed).
- Radio if no talk: "Suporte, caiu um caça." or "Suporte, caiu um helicóptero." then "Registrado. O chamado também pode ser encerrado por queda."
- Fire 45 s: player within 110 u takes 24/s (cause "Você morreu queimado nos destroços"). Smoke until 57 s. Sink 57-59 s, solid removed at 59 s.
- Timeline pauses while player is not on foot (12101).
- Debug `Derrubar caça`, `Derrubar helicóptero` (12167-12174).
- Randomness: roll, site, angle, duration, roll direction, smoke.

---

## 9. Rescue helicopter crash (`rescueFalls`, `rescueCrash`)

- Checked on the first frame of each landing (8611). `rescueFalls()` (12156): the first landing of a round never falls (`firstRescue`, set in `airReset`, 11831). Later landings: 12%.
- If it falls: `crash.start('heli', false, true)` in the desert, from the landing helicopter, then `heliSet('gone')` (12162). Landing stops.
- No site found: landing continues. Player must call again.

---

## 10. Civilians (`civs`, `civTick`, `civUse`, `civLeft`, `civMsg`, `civWait`)

- 8 scientists (8697; layout `civilians`). Four on the ground (layout (1716, -270), (-1597, 343), (85, -1762), (-116, 1743)). One each on S1-S4 (layout (x, y): (532, -200), (-731, -420), (882, -640), (715, -860)).
- Start spot: `home()` search. Round start: `civReset()` puts them back in `wait`.

| State | Enter | Leave |
|---|---|---|
| `wait` | start, dropped from heli | E call (`civUse`) |
| `follow` | call (player on foot, `me2.ph <= 1`) | at heli: `aboard`; bitten: `lost`; left at lift: `wait` |
| `aboard` | heli `ok`, within 85 u | heli not `ok`: back to `wait` |
| `lost` | bite | hidden after 9 s |

- Call text: `Civil: "Estou com você!" Leve ao heliporto.` (3 s). Prompt: `E chama o civil` (radius 85 u).
- Trail: point each time player moves more than 13 u (8707), max 900. Follower speed `min(400, 215 + 9 x backlog)` u/s (8714). Gap 3 trail points.
- Player teleports more than 140 u: followers go to `wait` (8706).
- Boarding: heli `ok`, not flying, civilian within 270 u horizontally and |dy| < 40, walks at 210 u/s; aboard within 85 u. Text "Civil a bordo. " + `civMsg()`, or "Todos os civis estão a bordo!" + " Embarque!" or " Reinicie o sistema e embarque." (4 s).
- Heli not `ok` with civilians aboard: all placed around heli at 188 u, `wait`. Text "Os civis saíram do helicóptero" (4 s).
- Bite: zombie within 46 u, |dy| < 40, not frozen or shocked. At 2.5 s: `lost`, text "Um civil morreu. " + `civMsg()` (4 s). First bite: "Um zumbi está atacando um civil!" (2 s). Decay 0.5 per s.
- Left at lift: "Um civil ficou para trás no " + floor (3 s). Lift wait: "Espere os civis entrarem no elevador" (2 s).
- `civMsg()` (8700): `Falta` + (`m ` if >1) + count + (` civis: ` or ` civil: `) + items `N com você` or `N no ` + floor. Floors: `térreo`, `S1`-`S4`. Example: "Faltam 3 civis: 1 com você, 2 no térreo".
- Blocked for `me2.ph > 1`. No randomness.

---

## 11. Reactor game (`CORE`, `core`, `coreTick`, `coreUse`)

Constants (11139): `RISE = 0.85` %/s, `HITS = 3`, `ZONE = 0.2`, `WIDE = 0.32`, `MISS = 7` %, `CALM = 130` s.

- Next trigger: `core.next` (110 s at load, 120 s at round start, then 130 + rand x 60 s). Runs on foot when not `quietRound()`. Debug `Reator instável` (11163).
- `coreHot()` (11144): state `hot`, heat >= 12, "O reator está esquentando e o ser acordou! Pegue boro e reagente." (8 s).
- Calm: heat -2 %/s. Hot: +0.85 %/s, x0.35 during a game, only on foot. At 100: `coreEnd(false)`.
- Win (`coreEnd(true)`): heat 0, `buff.core = 120` s (turrets do not overheat, line 8773), `buff.imune = 60` s. "Reator estável! Torretas sem superaquecer por 120 s e você imune por 60 s." (7 s).
- Loss: heat 35, `setBlack(true)` (45 s), `leakRoom` in reactor. "O reator passou do limite! Blackout e vazamento radioativo." (7 s).

### 11.1 Items (picked only while hot, `coreUse` 11150)
- `boro` = "barras de boro", in armazém (2184, -200). `reagente` = "reagente azul", in laboratório (-1260, -330).
- Prompts: "E pega: " + name. Pickup: "Você pegou: " + name (2.5 s). HUD: "Reator instável: N%", "Contenção: " + names, "Reator estável: N s".
- `amostra` is made by the game, not picked.

### 11.2 Mini game (radius 200 u)
- `ser` (lab, `L0`): needs `reagente`, no `amostra`. Prompts: "E injeta o reagente no tanque"; "O ser está calmo: leve a amostra ao reator"; "O ser está agitado: falta o reagente azul (no laboratório)"; running: "E para o ponteiro no verde".
- `nucleo` (reactor, `R0`): needs `amostra` and `boro`. Prompts: "Falta a amostra do ser (no laboratório)"; "Faltam as barras de boro (no armazém)"; "E encaixa as barras no reator".
- Needle `u = 0.5 + 0.5 x sin(t x (2.1 + 1.5 x h + 0.35 x hits))`, `h = heat/100` (11161). Green zone 0.2 of bar (`core.manual` never true, so 0.32 unused). Zone start random, new after each press.
- Hit: `a <= u <= a + w`. Three hits. Miss: heat +7 (cap 99).
- `ser` win: `reagente` used, `amostra = 1`, heat -25 (min 5). "O ser se acalmou. Leve a amostra e o boro ao reator." (5 s).
- `nucleo` win: `coreEnd(true)`.
- Game stops, no penalty, if player > 215 u away, off foot, `me2.ph > 1`, or not `hot`. Labels: "Injete no ritmo do ser" / "Desça as barras de controle".
- Blocks: turret overheat (`buff.core`). Radio random calls stop at `me2.ph >= 2`.
- Multiplayer: needle is client-driven. Server must own it.

---

## 12. Field radios (`radios`, `heliUse`)

- Layout `radios`: (190, 0, -60) by the terminal, (190, 176, 120) on the heliport. Radius 85 u.
- Prompts: "Rádio em uso: ouça o suporte" (talking); "E pede outro helicóptero pelo rádio" (`gone`, not first); "E fala com o suporte pelo rádio".
- Action: heli `gone` and not first: `heliCall()`. Talking: nothing. Else a random CALLS line.
- Refused button: "O rádio está ocupado" (2 s), `Chamar o suporte` (8469).
- Speaker label: "Rádio, Base: " or "Rádio, Suporte: ".

---

## 13. Two-way radio (`CALLS`, `call`, `radioTick`, `ALERT`)

### 13.1 CALLS
- Count: **8** exchanges. Lines 8454-8460 (7), plus one pushed at line 8720 (civilians).
- Samples (speaker, first line): 8454 base `Suporte, aqui é a base. Os zumbis tomaram o pátio, câmbio.`; 8456 base `Suporte, preciso de resgate no heliporto.`; 8458 suporte `Base, o helicóptero só sai depois que o sistema reiniciar.`

### 13.2 ALERT
- **11** keys: `black`, `flood`, `quake`, `lava`, `gas`, `fire` (8461); `spill` (8570); `sat`, `heli`, `boom` (8603); `shock` (8681). Two lines each unless noted.
- Samples: `black`: "Suporte, ficamos sem luz!" / "Base, religue num painel de energia. E não abra a porta."; `gas`: "Vazamento de nitrogênio no S2!" / "Saia daí agora, base. Deixe os zumbis congelarem."; `shock`: "Suporte, tem um cabo solto dando choque aqui!" / "Base, desligue da tomada e ligue de novo. Com luva, por favor."
- Trigger: condition turns on, player on foot, `me2.ph < 2`. Wait 3.5 s, then play if still on. Sets next idle call to at least 30 s away.

### 13.3 Pacing
- First idle call at 14 s (8462). After each call: 30 + rand x 30 s (8468). No immediate repeat.
- `rfi.v > 0.3`: 50% roll picks RFI_CALLS (8466).
- Line time: speech duration, or `1.2 + 0.055 x length` s, plus 0.45 s gap. Death ends talk.
- One voice at a time (`talk`). Music ducks while talking (8450).
- Randomness: idle timer, call choice, RFI roll.

---

## 14. Radio interference (`rfi`, `rfiTick`, `rfiGarble`, `rfiDip`, `RFI_CALLS`)

### 14.1 Level `rfi.v` (per player, 0-1)
Goal (12544-12564), clamped:
- storm or rain weather +0.35 (12545)
- depth y < 0: +(-y/200) x 0.15 (y = -860 gives +0.645) (12546)
- radiation: +min(1, rad) x 0.4 (12547)
- blackout +0.2 (12548); satellite down +0.45 (12549); air event +0.2 (12550: pass running, heli burning or critical, crash busy)
- spike on foot: +0.4 to 0.9 for 0.4 to 2.0 s; spike timer first 8 + rand x 14 s (12539), then 10 + rand x 20 s
- Rises 5.5/s, falls 2.8/s (12565). Debug `Interferência no rádio` (12675): spike 0.85 for 6 s, level >= 0.72.

### 14.2 Effects
- Radio gain `rfiDip()` (12666): `(1 - 0.62 v) x (0.7 + 0.3 wave)`, min 0.12. Music dips above v = 0.55 (8450).
- Static audible while talking or within 260 u of a field radio.
- Garble (12614-12664): letters become `·`, `▒`, `#`, budget 38% x v. Above v = 0.3 whole words drop to `…` (cap 65% of budget). Deterministic hash per text.
- RFI_CALLS: **8** exchanges, lines 12529-12536. Samples: 12529 `Suporte, precisamos de um helicóptero agora!` / `HELICÓPTERO! Com hélice!`; 12533 `Suporte, o cachorro que come branch mordeu o cabo!` / `O CACHORRO! Ele tá no S4!`; 12536 `Suporte, o terminal pediu senha de administrador!` / `Cortou bem na senha! Repete!`
- Refused button call: "Interferência forte no rádio" (3 s).
- Multiplayer: level from local state. Server would compute it per player.

---

## 15. Zombie talk (`ZTALK`, `ztalk`, `ztalkStart`, `ztalkTick`)

- **26** dialogues, lines 12178-12203, of 2, 3 or 4 lines (3, 20, 3 rows). Samples (rows 1, 2, 26): `Você ainda tá respondendo?` / `Tô há três horas travado num loading.` / `Relaxa, o usuário já desistiu de esperar.`; `Estão tentando reiniciar o servidor no bunker.` / `Se reiniciar, eu volto no boot automático.` / `Melhor coisa que inventaram foi o cron.`; `Guardei um pedaço de RAM atrás do reator.` / `Tá radioativa? Fica melhor quentinha.` / `Tá brilhando verde. Bem fresquinha.` / `Guarda um pente pra mim depois da ronda.`
- **8** reaction lines (12279-12286). Samples: `Eita, finalizaram ele na marra.`; `Foi de kill -9 bem na minha frente.`; `Segmentation fault… coitado.`
- Pair (12436-12452): two live zombies, |dy| < 80, at most 520 u apart, the nearer within 900 u of the local player (or camera) and |dy| < 110. Random among candidates. Button `Zumbis conversando` (12674) forces the closest pair; else "Não há dois zumbis juntos agora" (2.5 s).
- Pacing: one conversation for the whole map. Cooldown 9 + rand x 11 s (12302). Retry every 2.5 s if no pair (12472). Line time `max(1.6, min(3.0, 1.15 + 0.036 x length))` s + 0.35 s (12307).
- Speaker dies: partner reacts once, then ends.
- Voice: synthesized babble (formants, base 62-95 Hz). Bubble 192 x 57.6 u above the speaker (124 u, or 64 u low).
- Randomness: pair, dialogue, cooldown, pitch jitter. Survivors never speak.
- Multiplayer: pairing uses local distance. Needs one server-side conversation.

---

## 16. Code red (`codeRed`, `redUse`, `redTick`)

- Posts: bunker, reactor, laboratório (11114). Radius 84 u.
- Cooldown 150 s (`CRED.COOL`), alarm 24 s (`CRED.LIVE`).
- Allowed in round `off`, `dusk`, `night` (`redOk`, 11107). Otherwise: "Travado: só depois do primeiro zumbi" (3 s). Cooling: "Código vermelho recarregando: N s" (3 s).
- Effects (11110-11112): closes duct hatches (except next to player within 24 u and 40 u height); turrets cooled and armed; `heliCall()` if `gone`.
- Text (8 s): "CÓDIGO VERMELHO! Dutos fechados, torretas armando" + ", helicóptero a caminho." / ". O resgate espera o satélite: alinhe a antena no pátio." / "." Voice: "Código vermelho! O cachorro que come branch está solto!"
- Prompts: "Código vermelho travado: espere o primeiro zumbi", "Código vermelho recarrega em N s", "E aciona o CÓDIGO VERMELHO".

---

## 17. Debug buttons (`opts` panel)

| Button | Line | Skips |
|---|---|---|
| `Ver a fuga` | 8219 | reboot and civilian check; does not check heli state |
| `Quebrar helicóptero`, `Explodir helicóptero`, `Pedir outro helicóptero` | 8618 | breakdown timer |
| `Caças passando`, `Helicóptero passando` | 8219 | fly-over timer |
| `Derrubar o satélite` | 11834 | timer |
| `Encher o tanque` | 11835 | pour |
| `Derrubar caça`, `Derrubar helicóptero` | 12167 | roll |
| `Zumbis conversando` | 12674 | cooldown, pairing |
| `Interferência no rádio` | 12675 | level rule |
| `Reator instável` | 11163 | timer |
| `Chamar o suporte` | 8469 | prompt |
| `Código vermelho` | 8219 | nothing (same rules) |

---

## 18. Interaction matrix

| Event | Heli | Parts | Fuel | Satellite | Civilians | Reactor | Radio / RFI |
|---|---|---|---|---|---|---|---|
| Blackout | boarding unaffected; boot refused | none | none | none | none | none | ALERT black; RFI +0.2 |
| Code red | calls heli if `gone` | none | none | blocks call if down | none | none | text |
| Room fire seal | none (`short()` checks rooms only, 8159) | none | none | none | none | none | ALERT fire |
| Heli blast / crash fire | damage within 260 / 110 u | none | none | none | none | none | ALERT boom; RFI +0.2 |
| Flood | none | none | drowning drops can (8261) | none | none | none | ALERT flood |
| Quake / lava | none | none | none | none | none | none | ALERT |
| Radiation spill | none | none | none | none | none | leak (11145) | ALERT spill; RFI up to +0.4 |
| Death (`go('bunker')`) | none | none | can dropped (8263) | none | none | none | talk ends |
| Infection (`me2.ph >= 2`) | none | none | none | none | no calls | no game | calls stop |
| Round start | `gone`, first | parts re-dealt | `v = 70`, can dropped | ok, new timer | reset | reset, next 120 s | talk cleared; start call (8796) |
| Round off | first flag: `ok` | none | none | none | none | none | none |

Round start call: "Suporte, tudo tranquilo por aqui. Que dia lindo!" / "Base, nunca diga isso." (8796).

---

## 19. Multiplayer notes

| System | Today | Server must own |
|---|---|---|
| Heli state and timers | one per map; timers tick only for local player on foot | state, timers, "any player on foot" |
| Fly-overs, crash roll | local, on foot | schedule, roll, site |
| Satellite | timer ticks for local player on foot | state, timer |
| Fuel | local `tankF` | per-player can, shared pad |
| Parts | local `have` | per-player carry |
| Civilians | local trail and states | trail per player, states |
| Reactor | local needle, heat, items | heat, items, needle |
| Radio talk | one local `talk` | one global conversation |
| RFI | local level | per-player level |
| Zombie talk | local distance | one global conversation |

- Every draw uses `Math.random()`. Shared rules need a seeded source.
- Checks use local `walk`, `me`, `cam`. Move them to server state.

---

## 20. Unclear points

1. Reboot: 3 s press-once (code) vs 30 s reboot with hold (design).
2. Round end: no clock, no outcome; night never ends (design: 45 s + 30 s).
3. Escape window: no timer in code (open in design).
4. Fuel never drains. Intended?
5. `core.manual` never set; wide zone (0.32) unused.
6. Code red text vs `redOk` (round `off` allowed).
7. Landing waits for clear pad (95 u). Not in design.
8. Fatal fall drops no fuel, against note at 11587.
9. `Ver a fuga` boards with civilians outside and without checking the helicopter state.
10. Blast damage (900) does not kill zombies (HP 2000). Intended?
11. Radio lines: base3d.html and `preview/v16-extra.js` may differ.
12. Boarding prompt checks height 60 u; repair checks 120 u.
13. Repair-consumed part respawns at random. Not in design.
14. Crash timeline pauses off foot; a rescue crash while flying may stall.

Line index: heli 8599-8618; flight 8227-8235; boot 8256; parts 11008-11046; fuel 11725-11839; satellite 11589-11723; fly-overs 8427-8431; crash 11845-12174; civilians 8690-8720; code red 11106-11115; reactor 11138-11163; radio 8452-8470; RFI 12527-12680; zombie talk 12176-12525.
