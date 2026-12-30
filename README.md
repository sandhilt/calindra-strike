# Calindra Strike

![Calindra Strike, pôster tático](client/public/brand/cover.jpg)

> Tiro tático com alma de CS 1.6, direto no navegador. Salte do céu, pouse onde quiser e dispute o pódio.

An original browser FPS with Counter-Strike 1.6 style gameplay, made for the Calindra office:

- **Arena match**: 5 minute rounds with a live leaderboard and a 3D **top-3 podium** at the end. The rotation cycles through every enabled map and mode, and everyone votes for the next match during the podium.
- **Maps**: Forja, Escritório and the three-floor Shopping Valhalla, with Christmas and volcano variants. They change from day to night, and the open-sky maps have weather.
- **Game modes**: Team Deathmatch (two of the nine Norse realms, such as **Asgard** against **Helheim**), free-for-all, capture the flag (Eu Entrego), debug defusion, hostage rescue (Hora de almoçar), Carrapeta Dourada, last man standing, Gincana and Zombie process (survive the zombies, then reboot the system).
- **Air drop**: you skydive into the arena on every (re)spawn and steer to land anywhere. Supply crates parachute in with legendary weapons, usually the **Mjölnir AWP**.
- **Arsenal**: the original eight guns, 21 Norse-themed weapons and a tactical shield. Eu Entrego, debug defusion and Hora de almoçar have a ZupoCoin (ZPC) buy menu.
- **CS feel**: GoldSrc movement, spray patterns, first-shot accuracy, 4x headshots and armour penetration.
- **Bots** (off by default, enable with `BOT_FILL`): server-side bots fill empty slots and leave as people join.
- **Netcode**: authoritative server at 60 Hz, client-side prediction, lag-compensated hitscan.
- **Calindra × Eitri** look: `#131312` charcoal, `#A5FA00` lime, Inter + Fragment Mono, glass tiles. All art, models and sounds are generated at runtime (no copyrighted assets).

The full list is in [docs/features.md](docs/features.md).

Inspired by the LAN-party approach of [cs16-web](https://github.com/Elkhan-Isayev/cs16-web) (one server container, open a link, type a nickname, play), rebuilt from scratch as an original game so it can be hosted publicly without shipping Valve's game files.

## Architecture

The static browser client connects over WebSocket to an authoritative Node.js game server.

| Path | Purpose |
| --- | --- |
| `client/` | Vite + Three.js rendering, prediction and interface |
| `server/` | WebSocket server, match lifecycle, bots and lag compensation |
| `shared/` | Deterministic movement, collision, weapons, maps and protocol |
| `tools/` | Development bots and performance tools |

## Development

```bash
npm install
node --run dev:server
node --run dev:client
node --run test
node --run typecheck
```

The local client uses `ws://127.0.0.1:7350/ws`. Set `VITE_GAME_SERVER` at build time to use a different backend. Outside localhost, the default is `/ws` on the same origin as the frontend. More notes (map speakers, sound packs, radio lines) are in [docs/development.md](docs/development.md).

## Builds and hosting

```bash
node --run build:client
```

Serve `client/dist` as static files and start the game server with `node --run start:server` (Node.js 24 or newer, no build step), or use the included Dockerfile and Compose template. Configure the server environment using `.env.example`; `ALLOWED_ORIGINS` must contain the exact frontend origins. Use TLS for public connections. See [docs/hosting.md](docs/hosting.md) for the details.

## Server settings

The main settings are below. Every setting, with its range and effect, is in [docs/hosting.md](docs/hosting.md#server-settings).

| Variable | Default | Purpose |
| --- | --- | --- |
| `GAME_MODES` | all | Rotation and vote modes, or `all` |
| `GAME_MAPS` | all | Map IDs: `forja`, `forja-vulcao`, `escritorio`, `shopping`, `shopping-natal`, `servidores`, `base` |
| `MATCH_SECONDS` / `PODIUM_SECONDS` | `300` / `15` | Match and podium duration |
| `WARMUP_MIN_PLAYERS` | `2` | Players needed to start a match |
| `MAX_PLAYERS` | `24` | Human player limit |
| `BOT_FILL` | `0` | Optional server bot population target |
| `BOT_SKILL` | `50` | Bot skill, 0–100 |
| `JOIN_CODE` | empty | Optional access code |

## Security

The game validates client messages, limits traffic and commands, sanitizes names and chat, checks exact origins, and supports an optional access code. The container runs as non-root with a read-only filesystem, dropped capabilities and resource limits. The Compose template publishes the game port on loopback for use behind a reverse proxy.

## Controls

`WASD` move · `Space` jump · `Ctrl`/`C` crouch (dive while skydiving) · `Alt` walk silently · `1 2 3` / wheel / `Q` weapons · `R` reload · `Mouse 2` aim or scope · `B` buy menu · `Tab` scoreboard · `Y` chat · `Esc` menu. Gameplay keys can be changed in the lobby. The full list, sprint, slide, lean and prone, graphics tiers and debug mode are in [docs/controls.md](docs/controls.md).

## Play with an AI agent (MCP)

`tools/mcp/` is a zero-dependency stdio [MCP](https://modelcontextprotocol.io) server that joins the game as an ordinary player. It needs Node 24 or newer and a running server.

Run these from the repository root:

```bash
claude mcp add calindra-strike -- node tools/mcp/launch.ts
codex mcp add calindra-strike -- node tools/mcp/launch.ts
```

The tools, the `get_state` fields and the Claude Code plugin are in [docs/play-with-ai.md](docs/play-with-ai.md).

## Documentation

| File | What it covers |
| --- | --- |
| [docs/features.md](docs/features.md) | Every feature, by area |
| [docs/controls.md](docs/controls.md) | Controls, graphics tiers, debug mode, spectating |
| [docs/hosting.md](docs/hosting.md) | Builds, hosting, every server setting, security |
| [docs/play-with-ai.md](docs/play-with-ai.md) | MCP tools and the Claude Code plugin |
| [docs/development.md](docs/development.md) | Map speakers, sound packs, radio lines |
| [docs/maps.md](docs/maps.md), [docs/weapons.md](docs/weapons.md), [docs/game-modes.md](docs/game-modes.md), [docs/bots-and-mcp.md](docs/bots-and-mcp.md), [docs/protocol.md](docs/protocol.md), [docs/client.md](docs/client.md), [docs/debug-mode.md](docs/debug-mode.md) | Developer notes per subsystem |
