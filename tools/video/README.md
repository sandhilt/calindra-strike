# Release videos

Agents and other harnesses: start with [AGENTS.md](AGENTS.md), a guide that needs no chat history.

Read [PREFERENCES.md](PREFERENCES.md) first. It says how these videos should look and sound. This guide says how to make them.

Start with the changes since the last video in `FORK_CHANGES.md`. Check the current game before scripting each claim. Pick one visible change per topic and put the shot on screen while the speaker names it. Leave at most three seconds between lines, including the opening and ending. A featured station song can fill a gap. The background score and effects do not count.

## Requirements

Use Node 24 or newer and the game's installed workspaces. A timing draft only needs Node and the workspace dependencies. Production uses Chromium with WebGL and CDP, FFmpeg with libx264 and AAC, and ffprobe. Override their executable names with `--browser`, `--ffmpeg` and `--ffprobe` using paths on PATH or absolute paths. The overlay uses the client's installed Fragment Mono font.

Video tooling has a narrow exception to the client dependency rule. The music step loads the client station generator and ambient presets to keep songs and sounds in sync. Film uses the client quality type and serves the client through Vite. Timing drafts load no client runtime modules.

For Windows speech use Windows PowerShell with WinRT speech voices installed, directly or from WSL with `wslpath`. The example uses Daniel. Alternatively record one WAV per line. Optional Portuguese recognition requires uv (`--uv`) and room for faster-whisper and its large-v3-turbo model. The first check downloads them. If no suitable Python is installed, uv can download a managed interpreter.

## Use it in another project

1. Copy `tools/video/` without `out/` and without episodes other than `exemplo`. PREFERENCES.md goes along.
2. Rewrite `game/`. It is the only folder that knows this game: where the client lives, its settings and selectors, how a match is recorded, and its songs and ambient sounds. `engine/` and `cli.ts` import the game only through it, and a test in `tools/test/video.test.ts` keeps it so.
3. Rewrite the shots and script of `episodes/exemplo` for the new product.
4. Install what **Requirements** lists, plus Vite in the client.
5. Add `"video": "node tools/video/cli.ts"` to the scripts in `package.json` and `tools/video/out/` to `.gitignore`.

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

Each step rebuilds its own outputs. After edits rebuild the timeline and rerun affected steps. Use `node --run video -- all novidades --voice windows --listen` for a full rebuild through verification. Without `--listen`, check verifies frame count and audio duration only. With it, compare the words heard in the final mix with each script line. In `heard.json`, `words` holds timestamped words and `lines` holds each expected line with its recognized text (`heard`) and `score`. Review scores below 0.8 (a tuning threshold), names and numbers. Listen to `video.mp4` and watch the cuts before sharing. Correct pronunciation, replace recordings or adjust timing and repeat.

## Episode format

Use named exports in five TypeScript modules. All times are seconds unless marked otherwise. Use empty arrays or objects for unused required exports. A question mark marks an optional field. Types live in `engine/timeline.ts`, `engine/film.ts` and `engine/cards.ts`.

| File | Export | Fields |
| --- | --- | --- |
| `script.ts` | `BLOCKS: Block[]` | Ordered `{id, seconds, voice?, breath?, theme?, progression?}`. Unique IDs. Blocks run back to back. |
| | `VOICES?` | Record keyed by alias. Each value is `{name, rate?, pitch?, trimEnd?}`. Name matches part of the installed WinRT display name. Positive multipliers default to 1. |
| | `SAY?` | Record of written strings to spoken strings. Literal case-sensitive replacements in property order, including inside words. Captions and recognition targets retain the written text. |
| | `LINES: Line[]` | `{id, block, at, text, voice?}`. Use the block voice or override per line. A voice is an alias or a WinRT name. |
| | `GAME: Line[]` | Same fields plus `role?`. Use `radio` for 350–3400 Hz compressed speech or `announcer` (default) for boosted speech. Game lines stay fixed and mix on a separate bus. |
| | `MAX_GAP?` | Maximum gap in seconds (default 3), including the start and end. Speech, featured music and explicit breaths count. |
| | `MUSIC: Music[]` | `{block, at, station, seconds, skip?}`. Replace score with a generated loop from `menu`, `forja`, `escritorio`, `shopping`, `shopping-natal` or `forja-vulcao`. Skip defaults to 0. |
| `cues.ts` | `CUES: Cue[]` | `{block, at, kind, seconds?}`. Start inside the block. Optional duration caps the effect, which may ring into the next block. |
| `shots.ts` | `SHOTS: Record<string, Shot>` | Each ID selects `{viewer}`, `{match}`, `{replay}`, `{stage}`, `{lobby}` or `{compose}`. Only non-composite shots accept `cam, from, slow, quality, css, actions, before`. |
| `cuts.ts` | `CUTS: Cut[]` | Ordered `{shot, seconds, inPoint?}`. Shot ID, output duration and offset into the shot (default 0). Boundaries round cumulatively to 30 fps. |
| `cards.ts` | `CARDS: Cards` | Record keyed by block ID. A string gives a chapter title for the whole block. Otherwise use an array of timed cards below. |

Block-relative `at` is measured from the start of the named block. Line IDs must be unique across both speech arrays. Build measures the entire WAV. Set a voice profile’s `trimEnd` to discard a known silent tail in seconds during measurement and mixing (default 0, use 0.5 for the prototype’s WinRT padding). Fake durations already exclude that tail. It sorts narration by requested start and delays a line by up to 0.70 s to keep a 0.22 s pause. Compare requested `at` and absolute `time` in `timeline.json`. Larger shifts, less than 0.08 s between speech events, speech or station spans outside their block and excessive silence fail the build. These pause values are tuning defaults.

### Score and effects

Reference tracks are inspiration only.

Choose a `theme` independently of the block ID. The repeating styles are `keys` (default), `drive`, `toy`, `snow`, `tick`, `chip` and `pad`. Their `progression` is a nonempty string of chord keys from `dbgfcax`, default `dbga`, one chord every two seconds. Other presets have their own arrangements. Use `heavy`, `heavyRush`, `heavyMetal`, `heavySurge`, `heavyLow`, `sky`, `build`, `ctf`, `almoco`, `defuse`, `bf`, `fix`, `telas`, `carrapeta`, `lms`, `gincana`, `cover`, `arsenal`, `fx`, `jam`, `end`, `reveal`, `anthem`, `anthemBed` or `silent`. The last three before `silent` open a video: `reveal` holds a thin pulse, hits at the middle of the block and starts the anthem (use it under a cover that dissolves from old to new), `anthem` is the energetic theme alone and `anthemBed` the same theme under a voice. A `boom` stops the defuse theme, `fire` changes the carrapeta rhythm and `bolt` switches jam to a fast march. Put cues in playback order.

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
| `html` | `render(seconds)` returns trusted markup |

### Shots and recordings

For a viewer give the part after `?viewer&` in [debug mode](../../docs/debug-mode.md). For a reproducible match supply `match: {map, actors}`. Each actor has `name` and `input(seconds)` returning `{buttons, yaw, pitch?}` with a BTN mask and angles in radians. The seeded free-for-all runs in process and writes the spectator stream to `<cut index>.json`. Reuse the same match object to render multiple angles from text alone.

For an optional external take, run `node --run video -- record novidades --id duel --port 7450 --seconds 60` against your own local server. Set `--origin` to its allowed browser origin (default `http://127.0.0.1:5273`). This connects as a spectator and replaces `out/novidades/match-duel.json`. Select it with `replay: 'duel'`. Rows are pairs of elapsed milliseconds and a server message (object or JSON string), starting with welcome. Use the same game revision for replay. This option requires the ignored recording on each machine.

The camera moves in world coordinates. Each key is `[second, eyeX, eyeY, eyeZ, targetX, targetY, targetZ, fovDegrees?]`. Use increasing times and either specify FOV throughout or omit it throughout. The camera eases between keys and holds the endpoints. With three or more keys, set `flow: true` for one path that does not stop at the middle ones. Set `quality` to `performance`, `low` or `high` (default). CSS can hide the HUD. Use trusted page code in `actions: [{at, js}]`. Import `CSS` and `H` from `../../engine/actions.ts` for the clean view and viewer controls.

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

Each cut starts fresh. The following timing controls apply to source shots only. The engine advances `from` seconds (default 0) before the shot. Shot time drives actions and camera keys. Simulated time is `from + shotTime * slow`, where `slow` defaults to 1. A cut with `inPoint: 2` runs two seconds of shot actions before saving its first frame. Capture is 1920 × 1080 at 30 fps without live audio.

### Browser selection

Default capture uses headless Chromium with SwiftShader. On WSL add `--gpu "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe"` to `film`, `overlay` or `all` to request hardware acceleration. Windows must reach the WSL Vite server over localhost. The engine starts its own PowerShell scripts with a per-process `-ExecutionPolicy Bypass`, which leaves the system setting alone (a group policy can still refuse them), with `powershell.exe` and `wslpath` on PATH. A loopback relay carries CDP over stdio. Windows uses a temporary profile under its TEMP directory. The engine closes its browser, on both paths, after success, a failure, Ctrl+C, SIGTERM or an uncaught error (`engine/closing.ts`). Only a `SIGKILL` leaves one behind: then `win-list.ps1` lists each film browser with its tag, and `win-end.ps1 <tag>` closes that one. Close only the ones you started. Omit `--gpu` to return to software rendering.

Run `node --test --test-isolation=none tools/test/video*.test.ts`. Keep files under `tools/video/` to UTF-8 source text of at most 200,000 bytes each. Only `out/` holds generated media.

### Sound demonstrations and musical transitions

In script.ts export optional `SOUNDS: Sound[]` with `{block, at, seconds, kind, label?}`.
Use fryer, griddle, boil, charcoal, toyTrain, fan, water or air. The music step
filters seeded white noise through the game’s AMBIENT_VOICES filters and LFO
with FFmpeg. An unlabelled sound plays under the score. Adding a label replaces
the score for that interval and shows an animated sound card. The tuning targets
are −31 and −21 dB RMS respectively. Avoid overlapping a featured song and a
labelled demonstration.

Use `breath: true` on an unvoiced block immediately before a narrated block.
The next theme starts at the beginning of the breath and continues across the
boundary. Gap checking skips the breath. A breath cannot end an episode.
Set `MIX = { volume: 1.35, threshold: 0.045, ratio: 2.6 }` to override the
music multiplier and sidechain settings individually. These are the defaults.
Before adding stations and ambience, the engine levels each score block.
The optional MIX tuning values are `bedDb` (−23.5 dB RMS), `breathDb` (−19 dB RMS)
and `maxGainDb` (14 dB maximum boost). Silence, station intervals and labelled
sounds are excluded from measurement. Blocks with less than 0.25 s of audible
score keep unity gain. Gain changes ramp over 0.35 s before soft limiting.
Assembly compresses the ducked bed (`BED_CEILING`) so it does not swell past the
narrator between sentences, ducks effects under speech (`EFFECTS_DUCK`), and limits
the final mix to 0.81 of full scale. Both are tuning values in `engine/assemble.ts`.

A GAME line with `spill: true` can finish in the next block unless it overlaps a breath. Overlap and
episode end checks still apply.

### Custom cards and composite shots

An HTML card receives seconds since its own start. For example,
`{kind: 'html', at: 0, seconds: 2, render: t => \`<div style="position:absolute;inset:0;background:black">\${t.toFixed(1)}</div>\`}`.
HTML and shot actions are trusted episode code. The overlay samples animations
at 30 fps and draws captions above the cards.

A composite shot accepts only `compose`. Build rejects top-level `slow`, `from`, `actions`, `cam` and other source options. Put them on the referenced shots or use layer timing below. A composition references other shot IDs in paint order. Crop and destination
rectangles use [left, top, width, height] in pixels, defaulting to the full
1920 × 1080 frame. A grid uses one layer per cell with an optional label.
A single crop fills the frame for a zoom. An empty layer list gives a dark
background. Use an overlay returning HTML or inline SVG for arrows or stills.

```ts
const comparison = { compose: {
  layers: [
    { shot: 'left', crop: [480,0,960,1080], box: [0,0,960,1080], label: 'Antes' },
    { shot: 'right', crop: [480,0,960,1080], box: [960,0,960,1080], label: 'Depois',
      at: 0.2, from: 1, speed: 0.5, seconds: 2 },
  ],
  overlay: (t: number) => t < 1 ? '' : '<span style="font-size:80px">→</span>',
} }
```

A layer with `fade` takes that many seconds to fade in, from its `at`, so two
stills and a delayed layer make a slow dissolve. `background` colours what the
layers leave empty (default `#17181c`).

A composition can set `grade: { gamma: 1.35, contrast: 1.05 }` to apply FFmpeg’s `eq` filter to the completed frames, including stills. On a replay, `transform: 'flaglessTdm'` presents a CTF take as team deathmatch without flags.

A layer appears at `at`, samples from source time `from` and advances at
`speed` (defaults 0, 0 and 1). Supply `seconds` to limit the source range.
Its last frame holds until the cut ends unless `loop: true` repeats the range.
Even preview renders need the underlying source frames. Allow disk space for
the frame directories. Use `lobby: true` for a lobby capture, or `player: true`
on a replay of a player's own connection. On camera shots, `setup` runs once
before `warmup` seconds of settling. `each` runs after every step with
`window.shotTime` in seconds.

### Before and after

A shot with `before: true` is filmed from another checkout of the game, the one
to compare with. Pass it to `film` (and `all`) as `--before <path>`:

```sh
git worktree add --detach .worktrees/game-before upstream/main
npm ci --prefix .worktrees/game-before
node --run video -- film <episode> --before .worktrees/game-before
```

Only shots that the older client can run work there: `lobby` and page scripts
in `setup`, not viewer screens or features it does not have. Put the two
versions in one composition, side by side or one fading into the other. Remove
the worktree afterwards.

### Staging a scene

When no recorded match has the moment, write it by hand. `game/stage.ts` turns a
`Scene` into the spectator messages of a match, and `stagedShot(scene)` returns
the `Shot`. A scene names a map and a mode, players with a position (and an aim
or a yaw) as functions of the clip second, shots fired (`kill`, `headshot`,
`blast`), who dies and when, and a camera. `slow: 0.4` plays the moment in slow
motion. `localFrame` gives a scene its own forward and sideways axes and
`lookAt` puts a point at a chosen place of the screen.

Check every scene before filming: `stageProblems(scene)` returns the moments
where the camera is inside a wall or under the floor, a player is outside the
map, on lava, hidden behind the map or out of the frame. An empty list is
required, and a test can assert it for all scenes, as
`tools/test/video-episode.test.ts` does. Then look at stills. Keep the players
moving, place the camera close and let it glide, and make the death fall inside
the frame.

Replays and staged scenes share the client's clock sync: the film sends the
pongs itself after the page has loaded, so the client draws the players at the
time the rows say.

### Filming in parallel

`film` writes `frames-<cut index>/` under the output directory, so two runs of
one episode must not share it. A script that calls `film()` with a subset of the
cuts needs its own `out`. Each browser takes its own debugging port and
temporary profile. After filming in parallel, still look for frames of one scene
inside another: list the scene changes of each cut (see AGENTS.md, section 4)
and check every change that the shot does not explain.

### Rebuilding novidades-upstream

Follow the [recording table](episodes/novidades-upstream/recorders/README.md)
first. Use the commands above with `novidades-upstream`, the Windows voice
Daniel, and `--before` with a checkout of `upstream/main` (see **Before and
after**), which films the old start screen on the cover and the old models in the
gun comparison. Temporary servers use explicit scene settings and refuse occupied
ports. Recording waits for the child to confirm its bind and stops if it exits.
Successful takes replace the previous JSON by rename.

The episode follows the v8 cut: an eight second cover and 830.9 seconds of body.
The timing fixture uses measured lengths for every line. Production measures the
new WAVs. The cover has music only, which the episode's gap allowance accounts
for. The fixed 2.5-second draft runs past the end of the sons block.

The staged closing scenes are in `stages-v8.ts`, the split screens, the gun
boards and the turntables in `takes-v8.ts` and `layouts.ts`.

The prototype supplied only rendered versions for some edits. The episode
reconstructs kd1 with lobby key presses, y24 and y24a with fountain cameras, and
e19c, y35az, y20m and y29x from the corresponding unedited takes. The y27 split
approximates the finished framing. The agenda uses system sans-serif when Inter
is unavailable.

Read the printed event times before filming. Repeat failed takes and check
the actor names, camera targets and `from` in takes.ts against the new rows.
For example, set y29 to the buy time minus 4.4 seconds. The original y23c camera
follows the original crate path. Reframe it for the new drop. A different player
name can also make the spectator follow action fail. Review the stills before the
full run.

## Parts that differ from the delivered cut

- The death comparison in the particles scene shows only the current fall. The
  script that composed its old half was not kept, and the older game has no debug
  viewer to film it with.
- The closing shots v8g3 and v8g5 came from recorded matches that were not kept.
  Takes of the xctf and h12-forja recordings stand in.
- The Forja to Forja: Vulcão change is a fade with an orange flash, not the burn
  edge.
- The turntables of the Carrapeta cards are shots under the card instead of
  rendered sheets, on the sheet's own colour.
- The delivered mix rides the level of each scene by hand and writes numbers in
  captions as digits. Neither step is in the engine.

## Original v12 production

The [studio](studio/README.md) keeps the production scripts and edit for v12.
It runs separately from the episode CLI. Its media defaults to `out/studio/`.
Omit `studio/` and `game/studio/` when copying the engine to another project.
