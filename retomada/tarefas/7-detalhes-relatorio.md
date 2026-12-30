# Stage 7d report: Base Militar small looks

## 1. Status against the preview (what was already there vs added)

| # | Preview feature | Already in real map / client? | What Stage 7d added |
|---|---|---|---|
| 1 | **Door panel lights** (`base3d.html` 8145–8148, 8184, 8843) | **Partial.** `BarrierView` (`client/src/game/render/barriers.ts`) already builds every keypad, card reader, card colour stripe, overhead sensor, fire header and `'lamp'` mesh. However, shut `panel` doors glowed **green** (`ready`) instead of **red**, there was **no 0.9 s red refusal blink**, **no sealed red blink**, and **no zombie-broken amber**. | New `client/src/game/render/base-door-lamps.ts`: pure `doorPanelLampColor` + `DoorPanelLamps` controller that binds directly to `BarrierView`'s existing `'lamp'` materials (0 extra meshes, 0 extra draw calls, 0 coplanar faces). |
| 2 | **Lamp stutter on power loss and restore** (`regras/access-power-defence.md` 4.1–4.3; `base3d.html` 8179–8180) | **No.** `client/src/game/base/blackout.ts`, `world.ts` (`setBlackout`) and `base-scenery.ts` (`SceneryView.update`) switched instantaneously between powered (`1.0`) and blackout (`0.05` / `0.35`). (`base-scenery.ts`'s per-lamp `'stutter'` is a local ballast flicker, not a whole-base power transition.) | New `client/src/game/render/base-power-stutter.ts`: pure `stutterPowerAt` / `powerLightShare` / `powerAmbientShare`, stateful `PowerStutter` (`1.3 s` on blackout start, `0.8 s` on power restore, alternating `power` between `1` and `0.1` via `sin(41t) * sin(17t)`, silent on initial snapshot), and `applyPowerStutterToScenery` for exact `14.5%` dips on ceiling lamps without editing `base-scenery.ts`. |
| 3 | **S2 nitrogen rooms** (`v21-cryo.js`, `v22-cryo.js`, `v22.mjs` line 11) | **Partial.** `base-hazard-nitrogen-accidents.ts` already draws the 22 tank bodies, domes, blue bands, 3 legs, top neck, basic frost sleeve, 1 stub pipe/disc, and active leak cloud/sheet; `underground.ts` has one ceiling bar along `z = ±477.4`. Missing: striped tank bases, dual brass valve manifolds & spoked red handwheels, `NÍVEL` dial gauges, NFPA `N₂ LÍQUIDO −196 °C` placards, weld seams, top relief valve & riser, overhead frosted header pipes with cladding rings, brackets, icicles and `v22.mjs` ceiling elbows/risers, cooling units, epoxy floor + drain + safety lines + floor frost, live wall O₂ monitors, and ambient floor cold mist. | New `client/src/game/render/base-cryo.ts` (`BaseCryoView`): brings over all missing S2 details aligned to `BASE_HAZARDS.nitrogenTanks` and `base-hazard-nitrogen-accidents.ts`'s `r = 31.5` tank shells, with wall-mounted frosted ambient vaporizer cooling banks (`15.4 u` deep inside `PLAYER_RADIUS = 16` wall clearance), epoxy floor cut around both the lift shafts and the S2→S3 crawl duct floor openings, clipped floor frost, live O₂ monitors, and `profile.ventSmoke`-gated ambient mist. |
| 4 | **Barracks furniture** (`preview/dorm/codex.txt`, `v22-dorm.js`, `RM.bunkBed`) | **Mostly missing.** `shared/src/maps/base/rooms.ts` has only the 3 solid metal locker blocks and 2 bare floating olive bunk slabs (`y = 22..30`, `68..76`) per barracks. None of `v22-dorm.js` / `codex.txt` or the bunk frames exist. | New `client/src/game/render/base-dorm.ts` (`BaseDormView`): draws every piece that stands against a wall or mounts onto existing solids across both barracks (notice board, map table with tactical plan / rotary phone / mug / banker's lamp, washstand with cracked mirror, kit pile with duffel / boots / helmet / acoustic guitar, and steel frames / guard rails / ladders / pillows on the 4 existing north bunk beds), packed into 4 merged draw calls. Open-floor items without solids are omitted and exported in `DORM_PENDING_SOLIDS`. |

---

## 2. Files created

- `client/src/game/render/base-door-lamps.ts`
- `client/src/game/render/base-power-stutter.ts`
- `client/src/game/render/base-cryo.ts`
- `client/src/game/render/base-dorm.ts`
- `client/test/base-details-view.test.ts`
- `retomada/tarefas/7-detalhes-relatorio.md` (this report)

No forbidden files (`client.ts`, `game.ts`, `hud.ts`, `base-scenery.ts`, `base-hazard-*.ts`, `shared/src/maps/base/*`) or any other existing files were modified.

---

## 3. Exported signatures

### `client/src/game/render/base-door-lamps.ts`
```ts
export const DOOR_LAMP_COLORS: { readonly open: 0x58ff8a; readonly shut: 0xff3426; readonly blinkDark: 0x330000; readonly broken: 0xffb020; readonly off: 0x222211 };
export const REFUSED_BLINK_SECONDS = 0.9;
export const REFUSED_BLINK_RAD_PER_SEC = 30;
export const SEALED_BLINK_RAD_PER_SEC = 12;

export interface DoorLampInput { readonly open: boolean; readonly sealed: boolean; readonly health: number }

export function doorPanelLampColor(
  state: DoorLampInput,
  powered: boolean,
  seconds: number,
  refusedUntilSeconds?: number,
  broken?: boolean,
): number;

export class DoorPanelLamps {
  constructor(defs: readonly BarrierDef[], barrierGroup: THREE.Object3D);
  get boundCount(): number;
  refuse(index: number, seconds: number): void;
  markBroken(index: number): void;
  isRefused(index: number, seconds: number): boolean;
  colorAt(index: number): number | null;
  update(states: readonly BarrierState[], seconds: number, powered: boolean): void;
  reset(): void;
  dispose(): void;
}
```

### `client/src/game/render/base-power-stutter.ts`
```ts
export const POWER_DOWN_STUTTER_SECONDS = 1.3;
export const POWER_UP_STUTTER_SECONDS = 0.8;
export const STUTTER_DIP_POWER = 0.1;
export const POWER_ON_THRESHOLD = 0.5;
export const STUTTER_WAVE_A_RAD_PER_SEC = 41;
export const STUTTER_WAVE_B_RAD_PER_SEC = 17;

export interface PowerStutterFrame {
  readonly power: number;
  readonly powered: boolean;
  readonly lightShare: number;
  readonly ambientShare: number;
  readonly stuttering: boolean;
  readonly remaining: number;
}

export function stutterPowerAt(seconds: number): number;
export function powerLightShare(power: number): number;
export function powerAmbientShare(power: number): number;
export function powerFrameOf(power: number, remaining: number): PowerStutterFrame;

export class PowerStutter {
  trigger(powered: boolean): void;
  update(blackoutMs: number, dt: number, seconds: number): PowerStutterFrame;
  reset(powered?: boolean): void;
}

export function applyPowerStutterToScenery(
  sceneryGroup: THREE.Object3D,
  lamps: readonly BaseLampDef[],
  frame: PowerStutterFrame,
): void;
```

### `client/src/game/render/base-cryo.ts`
```ts
export class BaseCryoView {
  readonly group: THREE.Group;
  constructor(hazards: BaseHazards, profile?: QualityProfile);
  setQuality(profile: QualityProfile): void;
  update(nitrogen: NitrogenState | undefined, dt: number, seconds: number): void;
  oxygenAt(roomIndex: number): number | null;
  dispose(): void;
}
```

### `client/src/game/render/base-dorm.ts`
```ts
export interface PendingFurnitureSolid {
  readonly kind: 'cardTable' | 'footlocker' | 'bunkSouth';
  readonly side: 'west' | 'east';
  readonly minX: number; readonly minY: number; readonly minZ: number;
  readonly maxX: number; readonly maxY: number; readonly maxZ: number;
}

export const DORM_PENDING_SOLIDS: readonly PendingFurnitureSolid[];

export class BaseDormView {
  readonly group: THREE.Group;
  constructor();
  update(powered: boolean, lightShare?: number): void;
  dispose(): void;
}
```

---

## 4. Calls to add when wiring into `world.ts` and `client.ts`

### In `client/src/game/render/world.ts`
1. **Imports**:
   ```ts
   import { DoorPanelLamps } from './base-door-lamps.ts';
   import { PowerStutter, applyPowerStutterToScenery } from './base-power-stutter.ts';
   import { BaseCryoView } from './base-cryo.ts';
   import { BaseDormView } from './base-dorm.ts';
   ```
2. **Extend `WorldView` interface** (around line 185):
   ```ts
   refuseBarrier(index: number, seconds: number): void;
   markBarrierBroken(index: number): void;
   triggerPowerStutter(powered: boolean): void;
   setBlackout(ms: number, dt?: number, seconds?: number): void;
   setBarriers(states: readonly BarrierState[], serverTick: number, powered: boolean, seconds?: number): void;
   setNitrogen(nitrogen: NitrogenState | undefined, dt: number, seconds: number): void;
   ```
3. **In `buildWorld`** (next to `barriers` / `signsAndLamps`, around line 535):
   ```ts
   const doorLamps = map.barriers && barriers ? new DoorPanelLamps(map.barriers, barriers.group) : undefined;
   const powerStutter = map.access ? new PowerStutter() : undefined;
   const cryo = map.hazards ? new BaseCryoView(map.hazards, profile) : undefined;
   const dorm = map.id === 'base' ? new BaseDormView() : undefined;
   if (cryo) group.add(cryo.group);
   if (dorm) group.add(dorm.group);
   let lastPowerFrame = powerStutter?.update(0, 0, 0);
   ```
4. **In `WorldView` methods**:
   - `setBlackout(ms, dt = 0, seconds = 0)`:
     ```ts
     const frame = powerStutter ? powerStutter.update(ms, dt, seconds) : undefined;
     lastPowerFrame = frame;
     const share = frame ? frame.lightShare : lightShare(ms);
     const nextAmbient = frame ? frame.ambientShare : ambientLightShare(ms);
     dorm?.update(frame ? frame.powered : ms <= 0, share);
     if (share === blackoutShare && nextAmbient === ambientShare) return;
     blackoutShare = share;
     ambientShare = nextAmbient;
     if (lastLook) writeGlows(lastLook);
     ```
   - `setBarriers(states, serverTick, powered, seconds = serverTick / TICK_RATE)`:
     ```ts
     const effectivePowered = lastPowerFrame ? lastPowerFrame.powered : powered;
     barriers?.update(states, serverTick, effectivePowered);
     doorLamps?.update(states, seconds, effectivePowered);
     vehicles?.update(serverTick, effectivePowered);
     signsAndLamps?.update(serverTick, effectivePowered);
     if (signsAndLamps && map.scenery && lastPowerFrame) {
       applyPowerStutterToScenery(signsAndLamps.group, map.scenery.lamps, lastPowerFrame);
     }
     ```
   - `refuseBarrier(index, seconds)`: `doorLamps?.refuse(index, seconds);`
   - `markBarrierBroken(index)`: `doorLamps?.markBroken(index);`
   - `triggerPowerStutter(powered)`: `powerStutter?.trigger(powered);`
   - `setNitrogen(nitrogen, dt, seconds)`: `cryo?.update(nitrogen, dt, seconds);`
   - `setQuality(next)`: add `cryo?.setQuality(next);`
   - `dispose()`: add `doorLamps?.dispose(); cryo?.dispose(); dorm?.dispose();`

### In `client/src/game/client.ts`
1. **In `onBaseEvent(e: BaseEvent)`** (around line 2314):
   - Under `case 'power'`: call `this.world?.triggerPowerStutter(e.on === 1);`
   - Under `case 'door'`: call `this.world?.markBarrierBroken(e.index);`
   - Under `case 'denied'`: before `if (e.id !== this.myId) return;` (or inside `onDenied`), if `e.door !== undefined`, call `this.world?.refuseBarrier(e.door, this.elapsed);`
2. **In the per-frame render loop** (around line 3466, where `this.world.setBarriers` / `this.world.setBlackout` run):
   - Call `setBlackout` **before** `setBarriers` so the stutter frame feeds both lights and doors on the same frame:
     ```ts
     this.world.setBlackout(this.base.blackoutMs, dt, frameSeconds);
     this.world.setBarriers(this.collision.barriers, this.liftTick(), this.base.blackoutMs === 0, frameSeconds);
     ```
   - In the hazard wiring (where `HazardsView.update` receives `HazardPictures`):
     ```ts
     this.world?.setNitrogen(pictures.nitrogen, dt, frameSeconds);
     ```

---

## 5. Draw calls, lights and quality gating

All four modules add **0 `THREE.Light`s** and **0 shadow casters** on every quality tier.

| Module | `high` draw calls | `low` draw calls | `performance` draw calls | Breakdown |
|---|---:|---:|---:|---|
| `base-door-lamps.ts` | 0 | 0 | 0 | Mutates `BarrierView`'s existing `'lamp'` `MeshBasicMaterial` colours in place. |
| `base-power-stutter.ts` | 0 | 0 | 0 | Pure/stateful power curve + in-place `SceneryView` lamp colour refinement. |
| `base-cryo.ts` | 16 | 16 | 15 | 6 `InstancedMesh(22)` for tank fittings/frost/icicles/kerbs/gauges/plates, 3 merged static meshes (`cryo-pipes-and-coolers` incl. wall cooling units & floor drain/stripes, `cryo-pipes-frost`, `cryo-pipes-icicles`), 2 merged floor meshes (`cryo-floor-epoxy`, `cryo-floor-frost`), 2 O₂ screens, 2 O₂ emissive beacons; +1 `Points` (`cryo-ambient-mist`, 32 pts) gated on `profile.ventSmoke` (high/low only, never built on `performance`). |
| `base-dorm.ts` | 4 | 4 | 4 | 4 merged static meshes covering both barracks (`dorm-matte`, `dorm-metal`, `dorm-lamp-glow`, `dorm-prints` via one 2048×1024 procedural atlas). |
| **Total added** | **20** | **20** | **19** | **0 lights, 0 shadows, 0 external assets, 0 coplanar faces.** |

---

## 6. Solids audit (what was drawn vs what needs solids in `shared/src/maps/base/`)

No solids were added to `shared/src/maps/base/`.

### Drawn now (against walls, overhead, flush on floor, or on existing solids)
- **S2 (`base-cryo.ts`)**:
  - Striped tank plinths & kerbs, valve manifolds, gauges, NFPA plates, weld seams, top relief valves & risers: attached to the 22 already-drawn tank shells (`BASE_HAZARDS.nitrogenTanks`).
  - Overhead insulated header pipes, cladding rings, brackets, icicles, ceiling elbows & risers: overhead at `y = -272..-260.2` (lowest icicle tip `-294.95`, `125 u` above floor `-420`).
  - Wall-mounted ambient vaporizer cooling units (2 per S2 room on outer wall `z = ±484.4`, `x = ±450, ±550`): `15.4 u` deep, strictly inside `PLAYER_RADIUS = 16` wall clearance.
  - Epoxy floor sheen (cut around lift shafts and S2→S3 crawl duct holes), safety line, floor drain & grate bars, clipped tank floor frost: flush on floor (`<= 1.75 u` thick).
  - Wall-mounted O₂ monitors (`x = ±372.5, y = -344, z = ±145.6`): flat on partition wall (`7.5 u` deep, well above floor).
- **Barracks (`base-dorm.ts`)**:
  - Notice boards (`x = ±1790, z = ±1130`): flush on outer wall (`1.1 u` gap, `y = 56..100`, needs no solid).
  - Existing north bunk beds (`(±1691.2, ±1309)`, `(±1565.2, ±1309)`): frames, guard rails, ladders and pillows fitted onto the 4 existing solid bunk slabs in `shared/src/maps/base/rooms.ts`.
  - Washstands (`(±1178, ±985)`): flush against east/west wall (`0.2 u` gap; mirror `1.6 u` deep, basin extends `25 u`).
  - Map tables (`(±1769, ±1130)`): backed directly against outer wall (`3.0 u` gap) beneath the notice boards (extends `40 u`).
  - Kit piles (`(±1326, ±1366)`): tucked against north/south wall (`8.8 u` gap, flush with locker row front, low `h = 13 u`).

### Omitted — needs solids in `shared/src/maps/base/` before drawing
1. **Barracks open-floor furniture (`shared/src/maps/base/rooms.ts`, mirrored for `k = +1` west and `k = -1` east, also exported as `DORM_PENDING_SOLIDS`)**:
   - **Card table + 2 chairs** (2 total): centre `(±1335, ±965)`, solid `hx = 22, hz = 22, y = 0..28`.
   - **Footlockers** (6 total, 3 per barracks): centres `(±1691, ±1240)` (`hx = 18, hz = 10, y = 0..15`), `(±1565, ±1240)` (`hx = 18, hz = 11, y = 0..15`), `(±1752, ±1012)` (`hx = 18, hz = 10, y = 0..15`).
   - **Additional 2 south bunk beds per barracks** (4 total): centres `(±1752, ±944)` and `(±1652, ±944)`, each needing two slabs `hx = 32, hz = 45, y = 22..30` and `y = 68..76`.
2. **S2 freestanding mid-room vaporizers (`shared/src/maps/base/underground.ts`)**:
   - Preview `v21-cryo.js` places 4 freestanding `64 × 44 × 120` vaporizers in open S2 floor at `(±658, ∓182)` and `(±826, ±168)` (solid `hx = 32, hz = 22, y = -420..-300`). Not drawn in open floor; wall-mounted cooling banks stand on the bare outer walls instead.
3. **Optional solids already missing from base map (noted for map owner)**:
   - **22 S2 nitrogen tanks** (`BASE_HAZARDS.nitrogenTanks`): already drawn by `base-hazard-nitrogen-accidents.ts`, currently have no solids in `underground.ts` (preview used `hx = 34, hz = 34, y = -420..-300`).
   - **Wall-backed barracks furniture front overhang** (if strict collision beyond `PLAYER_RADIUS = 16` is desired): `mapTable` `(±1769, ±1130, hx = 21, hz = 41, y = 0..33)`, `washstand` `(±1178, ±985, hx = 14, hz = 31, y = 0..36)`, `kitPile` `(±1326, ±1366, hx = 22, hz = 14, y = 0..13)`.

---

## 7. Choices left open by the brief

- **Shut `auto` door & non-refused `card` door lamp colour**: Used uniform red (`0xff3426`) for all shut / card-needed doors to match the brief verbatim ("green open, red shut or card needed, blinking when somebody is refused, off in a blackout"); `BarrierView`'s `card-stripe` already carries each card's colour (`#2f8bff`, `#e8352a`, `#e0a800`, `#a35bff`). If preview line 8184's cyan standby (`#4fb4ff`) on `auto` sensor doors or card-coloured LED is later preferred, it is a one-line change in `doorPanelLampColor`.
- **S2 cooling units placement**: Placed the 4 frosted star-finned vaporizer banks flush against the bare S2 outer walls (`z = ±484.4`, `x = ±450, ±550`, depth `15.4 u < PLAYER_RADIUS`) rather than mid-room so they appear in S2 without players walking through them, and listed the 4 mid-room `v21-cryo.js` solid footprints above.
- **Overhead pipe ceiling risers (`v22.mjs`)**: Stopped risers cleanly `0.2 u` under S2's ceiling (`y = -260.2`) with a weld flange instead of extending `74 u` upward (which poked `2 u` through the S1 floor at `-200` in the preview).

---

## 8. Verification run

Executed:
- `node --run typecheck` — **passed (exit 0)** across `shared`, `shared/test`, `server`, `client`, `client/test`, `tools`.
- `node --test --test-concurrency=2 client/test/base-details-view.test.ts client/test/barrier-view.test.ts client/test/base-scenery.test.ts client/test/base-hazards-view.test.ts` — **30/30 passed (0 failed)**, verifying:
  - Door panel lamp states (open, shut, card, 0.9 s refusal blink, sealed blink, broken amber, blackout off) and binding onto `BarrierView(BASE_BARRIERS)`.
  - Power stutter durations (`1.3 s` down, `0.8 s` up), oscillation (`1` / `0.1`), `lightShare` / `ambientShare`, silent late-join, and `SceneryView` ceiling lamp dip refinement.
  - `BaseCryoView` across all 3 quality tiers, `ventSmoke` source gating and mid-match `setQuality` disposal, live O₂ monitor leak reaction per room, finite geometry/matrices, zero lights/shadows, DOM-less fallback, idempotent disposal.
  - `BaseDormView` 4-draw-call batching, blackout desk lamp dimming, finite geometry, zero lights/shadows, DOM-less fallback, idempotent disposal, and zero drawn vertices inside `DORM_PENDING_SOLIDS`.
  - Zero coplanar faces (`coplanarFaces`) for both `BaseCryoView` (standalone, combined with `HazardsView`, and combined with real S2 map geometry) and `BaseDormView` (standalone and combined with real barracks walls, floor and existing bunk solids).
  - 100% vertex room containment inside S2 and barracks walls/floor/ceiling.

## 9. What was not verified

- **Live WebGL rendering & visual inspection in a browser** (forbidden by kickoff limits: no server, no browser). Procedural canvas readability (`NÍVEL`, `N₂ LÍQUIDO −196 °C`, `O₂`, `BASE 04 / PLANTA GERAL`, `ESCALA DE SERVIÇO`, cracked mirror) and lighting contrast in the real dark Base Militar scene were only verified structurally with stubbed 2D canvas calls, not by visual screenshot.
- **Runtime integration inside `world.ts` and `client.ts`** (forbidden by kickoff limits: other agents hold those files), including end-to-end server-to-client `denied` / `power` events and live blackout stutter alongside `DayLook` / `writeGlows`.
- **Full repository test suite** (ran `typecheck` across all workspaces plus the 4 directly related client render test suites with `--test-concurrency=2`).
