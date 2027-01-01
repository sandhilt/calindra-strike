# Hosting, server settings and security

## Builds and hosting

```bash
node --run build:client
```

Serve `client/dist` as static files and start the game server with `node --run start:server` (Node.js 24 or newer, it runs the TypeScript sources directly with no build step and reads `.env` if present), or use the included Dockerfile and Compose template. Configure the server environment using `.env.example`; `ALLOWED_ORIGINS` must contain the exact frontend origins. Use TLS for public connections. Hosting configuration and credentials belong to the operator's environment.

`vercel.json` is a generic static hosting template with a same-origin Content Security Policy. When using a backend on a different origin, configure both `VITE_GAME_SERVER` and the CSP `connect-src` for that origin in your deployment configuration. This repository does not select a production backend or contain production administration instructions.

## Server settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `GAME_MODES` | `tdm,ffa,ctf,defuse,almoco,carrapeta,lms,gincana,zumbi` | Rotation and vote modes: `tdm`, `ffa`, `ctf`, `defuse`, `almoco`, `carrapeta`, `lms`, `gincana`, `zumbi`, or `all`. The default is every mode (empty means `all` too). `almoco` only pairs with maps that have a food court (`shopping`, `shopping-natal`), and `zumbi` only with a map that has a reboot terminal (`servidores`) |
| `GAME_MAPS` | all | Map IDs: `forja`, `forja-vulcao`, `escritorio`, `shopping`, `shopping-natal`, `servidores`, `base` |
| `CTF_CAPTURE_LIMIT` | `3` | Capture points to win; `0` uses the timer only |
| `DEATH_BANNER_SECONDS` | `8` | Seconds the "eliminado" banner stays up after a death when there is no respawn countdown, as in LMS and Gincana (1–120) |
| `CARRAPETA_PICKUP_TIMEOUT_SECONDS` | `20` | Seconds before reassigning a dropped Carrapeta Dourada (5–300) |
| `DEFUSE_SCORE_LIMIT` | `5` | Rounds to win debug defusion; `0` uses the timer only |
| `SHIELD_ENABLED` | `1` | `0` takes the tactical shield (Svalinn Firewall) out of the ZPC buy menu (the server refuses it as not for sale and the client lists no offer) and out of the airdrop pool, whose other guns keep their weights. The match info carries `shield: false`, so an older client still lists the offer and the server refuses it |
| `LOOT_BAG_SECONDS` | `10` | How long a fallen player's gun lies on the floor as a loot bag in Eu Entrego, debug defusion, hora de almoçar, LMS and Gincana (5-600). In LMS and Gincana the end of the round clears it sooner |
| `WEATHER_VOLUME_MAX` | `55` | The loudest the weather sounds (rain, wind, hush and thunder) may reach, in percent of their old full level (0–100). `100` is the old level, `0` silences them. A tuning value: every climate is scaled, so a storm stays louder than a drizzle. Sent to the clients in the welcome |
| `WEAPON_JAM` | `1` | `1` lets guns jam now and then (about one trigger pull in 330 from a gun that can jam; the hammer, Azeitadora, shield and Draupnir never do). A jammed gun fires nothing until six taps of fire clear it. `0` turns jams off |
| `COMBAT_LOG` | `0` | `1` prints one line per combat event to stdout, `combat {json}`, for measuring spawn protection. Every line has `ev`, `t` (server tick), `mode` and `map`; events: `spawn` (also every respawn), `land`, `shot` (for a bot, `target` is `{id, protect, inCab}` of the enemy it was aiming at, `null` when none or for humans), `protectEnd` (`reason` `expired` or `shot`), `hit` and `kill` (the victim's live `protect`, lift cab state, what the last snapshot sent flagged as `RF_PROTECT`, and ticks since landing and since protection ended). `victimSnapProtect` is the bit of the last snapshot sent, up to 3 ticks old, and events go out before that tick's snapshot, so to know whether the victim was protected read `victimProtect`; a kill with `victimSnapProtect` true and `victimProtect` 0 is a legal kill just after protection ended. A death with no killer (`cause` `lava`, or `bounds` for a death at the map limit in an elimination round) logs `by: null` and `dmg` 0, so a consumer that counts per killer does not count the world as a player; a self-explosion keeps `by` equal to `to`, since the player is the shooter there (the game's `kill` event is unchanged). Players carry `id`, `name` and `bot`. A landing and a shot in the same command log `land`, `shot` and a `protectEnd` with reason `shot`. Off by default; costs nothing when off |
| `FRIENDLY_FIRE` | `0` | `1` lets bullets hurt teammates in team modes (a teamkill earns no kill or score); only this setting turns it on. While it is on, a red “fogo amigo” chip sits beside your team badge in team modes (not for spectators or on the podium), so nobody learns it by shooting a friend |
| `READY_KICK` / `READY_KICK_SECONDS` | `1` / `180` | Players wait on the "pronto" screen, out of the map and untouchable, when they join and again when each new match starts after the podium (the click that grabs the mouse back confirms it, and so do Enter and Space; the weapon box on that screen ends with a lime `↵ Jogar` row). With `1`, whoever has not confirmed after `READY_KICK_SECONDS` (5-600), or when the match ends, goes back to the lobby; `0` never kicks |
| `IDLE_KICK` / `IDLE_KICK_SECONDS` / `IDLE_KICK_WARMUP_SECONDS` | `1` / `60` / `300` | With `1`, a player with no input (keys, mouse, weapon change; for MCP agents, any tool call) for `IDLE_KICK_SECONDS` (10-3600) goes back to the lobby, warned 10 s before; during the warmup the limit is `IDLE_KICK_WARMUP_SECONDS` (10-3600) instead, and the clock restarts when the match starts; the podium does not count. `0` never kicks |
| `RADIO_COOLDOWN_SECONDS` / `RADIO_MAX_PER_WINDOW` / `RADIO_WINDOW_SECONDS` | `1.5` / `3` / `10` | Radio spam guard per player: minimum gap between lines (0-30 s, decimals allowed, like CS 1.6 `mp_radio_timeout`), then at most `RADIO_MAX_PER_WINDOW` lines (0-100, 0 = no cap) in any `RADIO_WINDOW_SECONDS` (1-600). Extra lines are dropped silently |
| `DEFUSE_PLANT_TIMEOUT` / `DEFUSE_PLANT_TIMEOUT_SECONDS` | `1` / `60` | With `1`, the laptop goes to the other team with a new variation when the attackers have not planted after `DEFUSE_PLANT_TIMEOUT_SECONDS` (0-3600, `0` means no limit). `0` turns the timeout off |
| `RESPAWN_OBJECTIVE_SECONDS` | `12` | Seconds a death costs in Eu Entrego, debug defusion, hora de almoçar and Carrapeta Dourada (1-60). The two deathmatches always use 5. The server sends the value in the match info, so the respawn countdown matches |
| `ZPC_ENABLED` / `ZPC_START` / `ZPC_CAP` / `ZPC_BUY_WINDOW_SECONDS` / `ZPC_BALANCE_SECONDS` | `1` / `800` / `16000` / `30` / `5` | ZupoCoin (ZPC) buy menu in Eu Entrego, debug defusion and hora de almoçar. `0` switches it off and gives those modes their airdrops back. `ZPC_START` is the balance each match starts with (0-1000000), `ZPC_CAP` the most a player can hold (1-1000000, not below `ZPC_START`), and `ZPC_BUY_WINDOW_SECONDS` how long after a spawn a player can still buy, skydive included (1-600), and `ZPC_BALANCE_SECONDS` the window in seconds for which the spendable balance holds one quote factor before it steps (1-60; the quote line itself keeps moving). Clients learn the window from the match info (`balanceStepMs`); an older client falls back to 5 s |
| `TDM_SCORE_LIMIT` | `120` | Team kill target; `0` uses the timer only |
| `MATCH_SECONDS` / `PODIUM_SECONDS` | `300` / `15` | Match and podium duration |
| `WARMUP_MIN_PLAYERS` | `2` | Players needed to start a match; until then the server plays the warmup, which the game calls **homolog** (the lobby, the timer and the announcement say so) |
| `MAX_PLAYERS` | `24` | Human player limit |
| `BOT_FILL` | `0` | Optional server bot population target |
| `BOT_SKILL` | `50` | Bot skill, 0–100: reaction time, first-shot aim error and turn speed. The dev bots (`node --run bots`, which reads `.env`) use it too |
| `BOT_RECONNECT` | `1` | With `1`, each dev bot (`node --run bots`) reconnects when the server restarts or drops it, waiting 1 s, then 2 s, up to 5 s between tries. `0` leaves it gone after the first drop. A protocol mismatch or a join code still stops a bot for good (`tools/bot-reconnect.ts`) |
| `JOIN_CODE` | empty | Optional access code |
| `AIRDROP_FIRST_SECONDS` | `25` | Seconds into a match before the first weapon airdrop (1-600) |
| `MAX_PER_IP` | `32` | Connections allowed from one IP at once (1-128) |
| `TRUST_PROXY` | `0` | `1` reads the client IP from `X-Forwarded-For`; set it only behind a trusted reverse proxy (the Compose template does) |
| `HOST` / `PORT` | `127.0.0.1` / `7350` | Listen address and port for `node --run start:server`; the Docker image uses `0.0.0.0` / `7350` |

## Security

The game validates client messages, limits traffic and commands, sanitizes names and chat, checks exact origins, and supports an optional access code. The container runs as non-root with a read-only filesystem, dropped capabilities and resource limits. The Compose template publishes the game port on loopback for use behind a reverse proxy.
