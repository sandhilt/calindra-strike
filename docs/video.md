# Release videos

Start with the changes since the last video in `FORK_CHANGES.md`. Check the current game before scripting each claim. Pick one visible change per topic, put the shot on screen while the speaker names it and alternate voices between topics. Leave at most three seconds between lines, including the opening and ending. A featured station song can fill a gap. The background score and effects do not count.

## Requirements

Use Node 24 or newer and the game's installed workspaces. A timing draft only needs Node and the workspace dependencies. Production uses Chromium with WebGL and CDP, FFmpeg with libx264 and AAC, and ffprobe. Override their executable names with `--browser`, `--ffmpeg` and `--ffprobe` using paths on PATH or absolute paths. The overlay uses the client's installed Fragment Mono font.

For Windows speech use Windows PowerShell with WinRT speech voices installed, directly or from WSL with `wslpath`. The example uses Maria and Daniel. Alternatively record one WAV per line. Optional Portuguese recognition requires uv (`--uv`), system Python and room for faster-whisper and its large-v3-turbo model. The first check downloads them.

## Make an episode

Run from the repository root. Keep scripts in `tools/video/episodes/<name>/` and all media, model caches and intermediate files in the ignored `tools/video/out/<name>/`. Never film over somebody else's server. The film step starts its own loopback Vite instance and simulates scripted matches inside its own process. There is no operator server to start.

1. Run `node --run video -- new novidades`. This copies the three-block `exemplo` template and refuses an existing name. Use letters, digits, underscores and hyphens for names and IDs.
2. Edit `script.ts`. Give each block a duration in seconds. Place narration in `LINES` and character dialogue in `GAME` with unique IDs, spoken text, an optional voice override and an offset `at` in seconds from the block start. In `MUSIC` select a game station or `menu`, its duration and optionally how many seconds to skip into the song. Put effect offsets in `cues.ts` and timed cards in `cards.ts`.
3. Write the shots below and order them in `cuts.ts`. Cuts can cross blocks. Their durations must add up to the script length. Run `node --run video -- build novidades --fake 2.5` to try 2.5 seconds per line. The example gives 15 seconds and 450 frames. Fake timings are marked in `timeline.json` and cannot be used for production.
4. Put trimmed recordings in `tools/video/out/novidades/recordings/<id>.wav` and run `node --run video -- speak novidades`. For synthesis use `node --run video -- speak novidades --voice windows` instead. Both refresh `voice/`. Run `node --run video -- build novidades` to measure the WAVs. Fix overlaps, long gaps or lines extending past their block before filming.
5. Preview the first, middle and last frames with `node --run video -- film novidades --stills`. Inspect the JPEGs under `frames-<cut index>/`. Check framing, legibility and whether the right action is visible at each line. Run the remaining steps without the preview flag.

```sh
node --run video -- film novidades
node --run video -- overlay novidades
node --run video -- music novidades
node --run video -- assemble novidades
node --run video -- check novidades --listen
```

Each step rebuilds its own outputs. After edits rebuild the timeline and rerun affected steps. Use `node --run video -- all novidades --voice windows --listen` for a full rebuild through verification. Without `--listen`, check verifies frame count and audio duration only. With it, compare the words heard in the final mix with each script line. Review scores below 0.8 (a tuning threshold), names and numbers in `heard.json`. Listen to `video.mp4` and watch the cuts before sharing. Correct pronunciation, replace recordings or adjust timing and repeat.

## Episode format

Use named exports in five TypeScript modules. All times are seconds unless marked otherwise. Use empty arrays or objects for unused required exports. A question mark marks an optional field. Types live in `engine/timeline.ts`, `engine/film.ts` and `engine/cards.ts`.

| File | Export | Fields |
| --- | --- | --- |
| `script.ts` | `BLOCKS: Block[]` | Ordered `{id, seconds, voice?, theme?, progression?}`. Unique IDs. Blocks run back to back. |
| | `VOICES?` | Record keyed by alias. Each value is `{name, rate?, pitch?, trimEnd?}`. Name matches part of the installed WinRT display name. Positive multipliers default to 1. |
| | `SAY?` | Record of written strings to spoken strings. Literal case-sensitive replacements in property order, including inside words. Captions and recognition targets retain the written text. |
| | `LINES: Line[]` | `{id, block, at, text, voice?}`. Use the block voice or override per line. A voice is an alias or a WinRT name. |
| | `GAME: Line[]` | Same fields plus `role?`. Use `radio` for 350–3400 Hz compressed speech or `announcer` (default) for boosted speech. Game lines stay fixed and mix on a separate bus. |
| | `MAX_GAP?` | Maximum gap in seconds (default 3), including the start and end. Only speech and featured music count. |
| | `MUSIC: Music[]` | `{block, at, station, seconds, skip?}`. Replace score with a generated loop from `menu`, `forja`, `escritorio`, `shopping`, `shopping-natal` or `forja-vulcao`. Skip defaults to 0. |
| `cues.ts` | `CUES: Cue[]` | `{block, at, kind, seconds?}`. Start inside the block. Optional duration caps the effect, which may ring into the next block. |
| `shots.ts` | `SHOTS: Record<string, Shot>` | Each ID selects one of `{viewer}`, `{match}` or `{replay}`. Optional common fields are `cam, from, slow, quality, css, actions`. |
| `cuts.ts` | `CUTS: Cut[]` | Ordered `{shot, seconds, inPoint?}`. Shot ID, output duration and offset into the shot (default 0). Boundaries round cumulatively to 30 fps. |
| `cards.ts` | `CARDS: Cards` | Record keyed by block ID. A string gives a chapter title for the whole block. Otherwise use an array of timed cards below. |

Block-relative `at` is measured from the start of the named block. Line IDs must be unique across both speech arrays. Build measures the entire WAV. Set a voice profile’s `trimEnd` to discard a known silent tail in seconds during measurement and mixing (default 0, use 0.5 for the prototype’s WinRT padding). Fake durations already exclude that tail. It sorts narration by requested start and delays a line by up to 0.70 s to keep a 0.22 s pause. Compare requested `at` and absolute `time` in `timeline.json`. Larger shifts, less than 0.08 s between speech events, speech or station spans outside their block and excessive silence fail the build. These pause values are tuning defaults.

### Score and effects

Choose a `theme` independently of the block ID. The repeating styles are `keys` (default), `drive`, `toy`, `snow`, `tick`, `heavy`, `chip`, `pad`, `sky` and `build`. Their `progression` is a nonempty string of chord keys from `dbgfcax`, default `dbga`, one chord every two seconds. Other presets have their own arrangements. Use `ctf`, `almoco`, `defuse`, `bf`, `fix`, `telas`, `carrapeta`, `lms`, `gincana`, `cover`, `arsenal`, `fx`, `jam`, `end` or `silent`. A `boom` stops the defuse theme, `fire` changes the carrapeta rhythm and `bolt` switches jam to heavy. Put cues in playback order.

Effect names in `engine/effects.ts` are `hit chime whoosh bell trainToot cameraBeep supplyChime typing keys boom shopBell clack success alarm fire coin register ratchet reload slowShot slowBurst ricochet woodHit sniper dryClick rap bolt burst steps slide breath cloth scope spray squelch join crickets rain thunder lava finalHit`. For typing, keys, slowBurst, steps, breath, crickets, rain and lava the default pattern length is one second. Other effects have fixed envelopes. Assembly ducks the music under speech and mixes `sfx.wav` independently.

### Cards

Each object needs `at`, `seconds` and `kind`. Arrange cards to avoid covering one another. The last card in the array paints on top. Station and tier labels are explicit editorial copy. Captions appear automatically in pages of up to two rows.

| Kind | Additional fields |
| --- | --- |
| `chapter` | `title, label?, subtitle?` |
| `steps` | `title, rows: [label, explanation][]` on a full screen |
| `versus` | `title, sides: [left, right], rows: [criterion, leftValue, rightValue][]` on a full screen |
| `station` | `title, style` |
| `tier` | `label` |

### Shots and recordings

For a viewer give the part after `?viewer&` in [debug mode](debug-mode.md). For a reproducible match supply `match: {map, actors}`. Each actor has `name` and `input(seconds)` returning `{buttons, yaw, pitch?}` with a BTN mask and angles in radians. The seeded free-for-all runs in process and writes the spectator stream to `<cut index>.json`. Reuse the same match object to render multiple angles from text alone.

For an optional external take, run `node --run video -- record novidades --id duel --port 7450 --seconds 60` against your own local server. Set `--origin` to its allowed browser origin (default `http://127.0.0.1:5273`). This connects as a spectator and replaces `out/novidades/match-duel.json`. Select it with `replay: 'duel'`. Rows are pairs of elapsed milliseconds and a server message (object or JSON string), starting with welcome. Use the same game revision for replay. This option requires the ignored recording on each machine.

The camera moves in world coordinates. Each key is `[second, eyeX, eyeY, eyeZ, targetX, targetY, targetZ, fovDegrees?]`. Use increasing times and either specify FOV throughout or omit it throughout. The camera eases between keys and holds the endpoints. Set `quality` to `performance`, `low` or `high` (default). CSS can hide the HUD. Use trusted page code in `actions: [{at, js}]`. Import `CSS` and `H` from `../../engine/actions.ts` for the clean view and viewer controls.

```ts
import type { Shot } from '../../engine/film.ts'
import { CSS, H } from '../../engine/actions.ts'

export const SHOTS: Record<string, Shot> = {
  inspect: { viewer: H.insp('awp'), css: CSS, actions: [{ at: 0, js: H.soft }] },
  tour: {
    viewer: 'map=shopping', quality: 'high', slow: 0.5, css: CSS,
    cam: [[0, 30, 560, 130, 0, 60, 0, 60], [5, 420, 190, 470, 0, 110, 0, 62]],
  },
}
```

Each cut starts fresh. The engine advances `from` seconds (default 0) before the shot. Shot time drives actions and camera keys. Simulated time is `from + shotTime * slow`, where `slow` defaults to 1. A cut with `inPoint: 2` runs two seconds of shot actions before saving its first frame. Capture is 1280 × 720 at 30 fps without live audio.

### Browser selection

Default capture uses headless Chromium with SwiftShader. On WSL add `--gpu "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe"` to `film`, `overlay` or `all` to request hardware acceleration. Windows must reach the WSL Vite server over localhost. PowerShell scripts must be permitted, with `powershell.exe` and `wslpath` on PATH. A loopback relay carries CDP over stdio. Windows uses a temporary profile under its TEMP directory. If interrupted, inspect `win-list.ps1` and run `win-end.ps1 <strike-film-tag>` for that profile only. Omit `--gpu` to return to software rendering.

Run `node --test --test-isolation=none tools/test/video*.test.ts`. Keep files under `tools/video/` to UTF-8 source text of at most 200,000 bytes each. Only `out/` holds generated media.
