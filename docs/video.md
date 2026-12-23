# Release videos

Start with the changes since the last video in `FORK_CHANGES.md`. Check the current game before scripting each claim. Pick one visible change per topic, put the shot on screen while the speaker names it and alternate voices between topics. Leave at most three seconds between lines, including the opening and ending. A featured station song can fill a gap. The background score and effects do not count.

## Requirements

Use Node 24 or newer and the game's installed workspaces. A timing draft only needs Node and the workspace dependencies. Production uses Chromium with WebGL and CDP, FFmpeg with libx264 and AAC, and ffprobe. Override their executable names with `--browser`, `--ffmpeg` and `--ffprobe` using paths on PATH or absolute paths. The overlay uses the client's installed Fragment Mono font.

For Windows speech use Windows PowerShell with WinRT speech voices installed, directly or from WSL with `wslpath`. The example uses Maria and Daniel. Alternatively record one WAV per line. Optional Portuguese recognition requires uv (`--uv`), system Python and room for faster-whisper and its large-v3-turbo model. The first check downloads them.

## Make an episode

Run from the repository root. Keep scripts in `tools/video/episodes/<name>/` and all media, model caches, browser profiles and intermediate files in the ignored `tools/video/out/<name>/`. Never film over somebody else's server. The film step starts its own loopback Vite instance and simulates scripted matches inside its own process. There is no operator server to start.

1. Run `node --run video -- new novidades`. This copies the three-block `exemplo` template and refuses an existing name. Use letters, digits, underscores and hyphens for names and IDs.
2. Edit `script.ts`. Give each block a duration in seconds. Place narration in `LINES` and character dialogue in `GAME` with unique IDs, spoken text, a voice and an offset `at` in seconds from the block start. In `MUSIC` select a game station or `menu`, its duration and optionally how many seconds to skip into the song. Put hit and chime offsets in `cues.ts` and short block titles in `cards.ts`.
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

## Shots

Each entry in `shots.ts` is a viewer query or a scripted match. For a viewer use the part after `?viewer&` in [debug mode](debug-mode.md), for example `viewer: 'weapon=awp&reload=0.35'`. Optional `css` hides controls. Optional `actions: [{ at: 1, js: 'document.querySelector("button")?.click()' }]` runs trusted page code at a shot-relative second. Use a specific selector for the intended control.

For a match choose a map ID and actors. Each actor supplies a name and an input function of elapsed seconds returning a button mask from `BTN`, yaw and optional pitch in radians. The engine runs a seeded free-for-all, records spectator messages in the numbered JSON file and plays them back through the client. Each cut starts fresh. The browser clock advances at 30 frames per second and captures 1280 × 720. Captures have no live audio. Voice, synthesized score, cue effects and the game's generated station music are mixed separately.

Keep episode data out of `tools/video/engine/`. The timeline and caption tests live in `tools/test/video.test.ts`. Source files under `tools/video/` must stay within 200 kB each.
