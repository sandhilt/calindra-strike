# Processo Zumbi — Sala de Servidores

**Team 0 — Task Manager Force.** Survive the outbreak and reboot the system.  
**Team 1 — Tsunami de zumbis.** Kill every survivor or prevent the reboot.

All proposed numbers below are tuning values.

## 1. Round state machine

Keep the existing match lifecycle and extend `EliminationRound` with a mode-specific playing state. Put the pure transition function in `shared/src/zombie.ts`.

```ts
type ZombieRound = { number: number } & (
  | { kind: 'waiting' }
  | { kind: 'playing'; endsAt: number; phase:
      | { kind: 'survive'; unlockTick: number }
      | { kind: 'reboot'; progress:
          { by: number; doneTick: number } | null }
    }
  | { kind: 'pause'; winner: 0 | 1 | null; nextAt: number }
);
```

- **Warmup:** normal practice, unlimited respawns, no scoring. Require two ready participants, including bots, and one confirmed human.
- **Waiting → playing:** assign roles, clear inputs, spawn everyone, reset first blood. Survive 45 seconds, then allow 30 seconds for reboot.
- **Tick priority:** match expiry first, leaving an unfinished round unscored. Otherwise process commands and deaths, check survivor extinction, validate reboot completion, check timeout, then respawn eligible zombies. Concurrent lethal damage cancels reboot. Valid completion beats round timeout.
- **Pause:** award one round, wait four seconds, restart. First to five or highest score at match expiry wins.
- **Disconnect:** a departing survivor counts as lost. If the last zombie disconnects, replace with a bot when enabled, otherwise abort the round without scoring. Last human leaving resets warmup.
- **Late joins/reconnects:** wait until next round. Freeze participating roster and defer bot replacement/culling until round boundaries.
- **Solo:** with `BOT_FILL ≥ 2`, assign the human survivor and at least one zombie bot. Without bots, wait.

Evidence: `shared/src/elimination.ts:3–54`, `shared/src/constants.ts:349–352`, `server/src/game.ts:1152–1166,1255–1264,1298–1323,1594–1658,2369–2446`, `server/src/config.ts:132–143`.

## 2. Combat and balance

**No infection.** Keep teams stable throughout the match, adjusting vacancies between rounds. Avoid conversion snowballs and ambiguous podium ownership.

| Players | Survivors | Zombies |
|---:|---:|---:|
| 2 | 1 | 1 |
| 4 | 2 | 2 |
| 10 | 4 | 6 |

Use `max(1, floor(0.6 × N))` zombies.

- Survivors get 100 HP, standard R7, pistol and hammer, one life.
- Zombies get 180 HP, zero armour, existing hammer exclusively, five-second respawns. Disable friendly fire and weapon jams.

The hammer already supplies 280 speed against the rifle’s 221, 72-unit reach and 55 damage every 27 ticks. A duel rewards accurate shooting, pairs can cover reloads, and six zombies can flank four defenders. The respawn delay creates a solo reboot opportunity.

`shared/src/weapons.ts:211–236,267–290`, `shared/src/sim.ts:444–448`. Balance remains untested.

## 3. Reboot

One central terminal `(0,0,0)`. Hold **a tecla de usar** for three uninterrupted seconds within 64 units, grounded, with clear sight. Release, movement outside range, damage, death, disconnect or stale input resets progress. One operator, lowest eligible ID breaks simultaneous starts. No stacking.

Reuse held `p.using`, checking once per server tick. `server/src/game.ts:2400–2424`, `shared/src/defuse.ts:151–185`.

## 4. Integration audit

The following paths require explicit treatment. Abbreviations use `G` = `server/src/game.ts`, `B` = `server/src/bot.ts`, `C` = `client/src/game/client.ts`.

| Area | Required treatment and evidence |
|---|---|
| Registration | Add `zombie`, Portuguese label, teams enabled, killScore/economy/objective disabled, loot off, elimination classification. `shared/src/protocol.ts:141–176`. |
| Rotation | Require terminal metadata through `shared/src/lunch.ts:37`. Update explicit lists `.env.example:16`, `compose.yaml:20`. |
| Teams | Override shuffled balance, smaller-team selection, ghost restoration, bot culling, emergency split, respawn balancing and manual switches. `G:992–1026,1152–1166,1305–1315,1628–1633,1704,1818–1832`, `C:946–962`. |
| Identity | Mode-aware fixed `TeamPair` for HUD, avatars, watch controls, podium and MCP. Random realms otherwise replace both names. `G:1688`, `shared/src/realms.ts:140–147`, `C:2033,2111`, `tools/mcp/view.ts:442–443`. |
| Equipment | Lock loadouts independently of economy. Enforce hammer across primary, secondary and last-weapon slots in shared prediction. `G:1492–1502,2138–2140,2200–2207`, `shared/src/sim.ts:265–273,818–848`, `C:746,2223`. |
| Drops | Disable both airdrop schedules and pickup. Economy off otherwise enables guns, armour and healing. Disable supplies and bags. `G:2240–2276,2310–2358`. |
| Scoring | Replace elimination winner/timeout calculation. Preserve first-blood reset, team scores, lead and podium. `G:1646–1675,1738–1755,2102–2112`. |
| Respawn | Permit only rostered zombies during play. Override generic death timers, skydives and landing protection with grounded spawns. `G:1871–1884,2083–2093,2445`, `shared/src/sim.ts:255,475`. |
| Idle/spectators | Distinguish eliminated survivors, waiting entrants and respawning zombies. Keep survivor cameras teammate-only. `shared/src/idle.ts:17`, `G:1245`, `C:2443,2529,2991–3035,3382–3401`. |
| HUD | Add role, countdown, progress, ground-spawn brief and round units. `C:1198–1225,1269–1278,1972–1984,3332–3369`, `client/src/game/{mode-brief.ts:26,bomb.ts:147}`, `client/src/debug/scenario-mode.ts:19`. |
| Bots | Override nearest-rival hunting for survivors, assign operator/guards, retain zombie pursuit, suppress gun fallback, extend USE handling. `B:245–247,766,991,1044,1107–1125,1172–1213`. Dev bots need `tools/brains.ts:32`. |
| MCP | Expose objective, roles and progress, extend hunt, loadout restrictions, respawn reset and USE completion before elimination’s loot rejection. `tools/mcp/{view.ts:333–366,pilot.ts:104–133,session.ts:362,467–475,817,857,tools.ts:85,132,156,258}`. |
| Wire | Extend `el`, serialize deadlines/progress, bump protocol 62→63 for map compatibility. `shared/src/{protocol.ts:298,constants.ts:5}`, `G:2608–2618`. |

Team radio, enemy filtering and spectator roster already use generic team logic. `G:1059–1093,1530–1534,1971`, `B:700`.

## 5. Duct clearance

**Confirmed correction:** standing 72, crouching **36**, prone 20, diameter 32. `shared/src/constants.ts:63–68`, `shared/src/stance.ts:38–62`.

In-memory `NavGrid` probes confirmed:

| Clear dimensions | Routing |
|---|---|
| 96 × 36 | No nodes |
| 96 × 72.1 | Nodes, disconnected |
| 32 × 72.5 | Works exactly aligned |
| 80 × 73 | Works at worst grid offset |
| **96 × 96** | Recommended |

Grid spacing 48, node clearance +0.1, edge clearance +0.5. `server/src/nav.ts:20,72–75,104,169–175`. Build solid metal boxes because `MapBuilder.duct()` is non-solid (`shared/src/maps/builder.ts:98–125`).

## 6. Map sketch

```text
Bounds X ±960, Z ±1152, floor Y=0
             Survivors (0,-960)
   ┌───────────────┬───────────────┐
   │ Duct       Firewall       Duct│
   │  │       Rack    Rack       │ │
   │  ├──────── REBOOT ──────────┤ │
   │  │       Rack    Rack       │ │
   │ Duct       Firewall       Duct│
   └───────────────┴───────────────┘
              Zombies (0,960)
```

Ducts `x=±792`, `z=±720` endpoints, central exits. Racks `(±240,±264)`, firewalls `(0,±552)`. In-memory navigation confirmed both ducts and central connections.

At outbreak and reboot unlock, synthesize sirens and Portuguese speech with captions: **“Atenção! O cachorro que come branch está solto!”** `client/src/game/speech.ts:61–74`.

Register sixth map, speakers/station, mirrored sites, six deliveries, five drops, semantic landmarks, roof clips and `sealOutside`. Default combinations become **45** if existing non-lunch modes remain supported. `docs/maps.md:36`, `shared/test/{maps.test.ts:11–150,deliveries.test.ts:27}`, `server/test/config.test.ts:29–32`.

## 7. Biggest risks

1. Zombie equipment bypass through shared weapon switching or automatic pickups.
2. Ranged camping and unreachable hiding places undermining melee pressure.
3. Mixed respawn semantics breaking round scoring, spectator cameras and bot replacement.

Read-only review completed. No files changed. Navigation probes used temporary in-memory geometry. Full gameplay, rendering and balance remain unverified.