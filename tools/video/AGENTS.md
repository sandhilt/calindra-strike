# Release videos: guide for agents

This guide is for any agent or person who makes, reviews or shows a release video. It assumes no chat history. Mechanics are in [README.md](README.md). Taste is in [PREFERENCES.md](PREFERENCES.md). Read both before you write a script.

## 1. Start here

Read in this order: this file, [PREFERENCES.md](PREFERENCES.md) (look and sound), [README.md](README.md) (commands, episode format), then `cli.ts` and the episodes `exemplo` (short template) and `novidades-upstream` (full).

The module turns an episode folder into one MP4 (1080p, 30 fps). The inputs are text files in `tools/video/episodes/<name>/`: narration, game lines, music cues, effects, cards and camera shots. Recorded game footage, WAVs and MP4s go to `tools/video/out/<name>/`, which git ignores.

Smoke test, about one minute, from the repository root:

```sh
node --run video -- new my-test
node --run video -- build my-test --fake 2.5
node --run video -- film my-test --stills --fake 2.5
```

- `new` copies the template (it refuses an existing name). `build --fake` writes a timeline marked `"fake": true`, never for delivery. Pass the same `--fake` value to `film --stills`, which needs no WAVs then.
- `film --stills` writes first, middle and last JPEG frames per cut under `out/my-test/frames-<cut>/`. Delete `episodes/my-test/` and `out/my-test/` afterwards.

Requirements:

- Node 24 or newer, and `npm install` at the root.
- FFmpeg (libx264, AAC) and ffprobe: `film`, `overlay`, `music`, `assemble`, `check`. Paths: `--ffmpeg`, `--ffprobe`.
- Chromium with WebGL: `film`, `overlay`. Path: `--browser`. WSL hardware rendering: `--gpu <Windows Chrome path>`.
- Windows PowerShell with WinRT voices (Daniel), only for `speak --voice windows`. Or one WAV per line in `out/<name>/recordings/<id>.wav` (the default `--voice wav`).
- uv, only for `check --listen`. The first run downloads faster-whisper and its model.

## 2. Workflow from request to delivery

Each step has a check. Do not start a step until the check before it passes.

1. **Find what changed.** Read the newest entries in `FORK_CHANGES.md` since the last video. Pick one visible change per topic. Check: every topic has a named change.
2. **Check claims in code.** Find the code for each claim, and see it in the game (a viewer URL, see [debug mode](../../docs/debug-mode.md)). Check: each sentence can be traced to a line you read.
3. **Script.** Write `script.ts`: blocks, `LINES`, `GAME`, `MUSIC`, `SAY`. Check: `build <name> --fake 2.5` passes and no line runs past its block.
4. **Cues, cards, shots, cuts.** Write `cues.ts`, `cards.ts`, `shots.ts`, and order the cuts in `cuts.ts`. A moment no match recorded can be staged by hand, and an older version of the game filmed beside the new one ([README.md](README.md), Staging a scene and Before and after). A camera shot of the scenery can be made by hand in the debug studio: **copiar para o vídeo** gives the entry ([debug mode](../../docs/debug-mode.md), Estúdio). Check: `build --fake` validates every shot, and the cut seconds add up to the script length.
5. **Timing draft.** Record or synthesize the lines (`speak`), then `build <name>` without `--fake`. Check: measured lengths, no overlap or gap error.
6. **Stills.** Run `film <name> --stills` and look at the JPEGs. Check: framing, legibility, and the right action visible at each spoken time. Fix and repeat.
7. **Film.** `film <name>`. Check: `<cut>.mp4` exists for every cut and has the frame count in `timeline.json`.
8. **Overlay.** `overlay <name>`. Check: cards and captions show on a contact sheet (section 4).
9. **Music.** `music <name>`. Check: loudness of each section (section 4).
10. **Assemble.** `assemble <name>`. Check: `video.mp4` exists and plays from start to end.
11. **Verify.** `check <name> --listen`. Check: `heard.json` has a score for every line. Review each score below 0.8, and every name and number.
12. **Review.** Section 4. Check: every finding has a timestamp.
13. **Deliver.** Section 5.

After any edit, run `build <name>` again and rerun the steps that read the changed file. `all <name> --voice windows --listen` runs speak through check.

## 3. Splitting the work

Units that can run at the same time:

- **One shot group per agent.** Each agent writes its shots in its own file, for example `episodes/<name>/shots-<group>.ts`, exporting a `SHOTS` record. The owner merges them into `shots.ts` with spread. The CLI loads only `shots.ts`, so the merge is required.
- **Facts check.** One agent compares each script line with the code and reports the line ID and the file.
- **First viewer review.** One agent reviews the stills and a contact sheet and reports timestamps.
- **Listening.** One agent with an audio-capable model listens to MP3 slices.

One owner holds `script.ts`, `cues.ts`, `cards.ts` and `cuts.ts`. Helpers send suggested text in their report instead.

Brief template. Every brief has six parts: **goal** (one sentence), **shots or lines** it owns, **files it may write** (explicit list), **preview** (the command), **limits** (no commit, push or PR; no media in git; one browser; stop only its own processes), **report** (under 200 words, timestamps, absolute paths).

Parallel films need separate output directories (README.md, Filming in parallel), and their cuts are scanned for foreign frames (section 4). At most five browsers at once. Each recorder takes its own port, 7461 to 7469 (`record --port`).

## 4. Review without playing the video

Run these in `out/<name>/` when the reviewer cannot play or hear the video. Quote the numbers in the report.

Contact sheet, 20 frames at one per second:

```sh
ffmpeg -hide_banner -loglevel error -y -i video.mp4 -vf "fps=1,scale=480:-1,tile=5x4" -frames:v 1 -update 1 sheet.jpg
```

For a range, put `-ss 60 -t 10` before `-i` and use `fps=2`. The tile must hold every frame (seconds times fps), the rest is dropped.

Still at a spoken time (use the absolute `time` from `timeline.json`):

```sh
ffmpeg -hide_banner -loglevel error -y -ss 3.5 -i video.mp4 -frames:v 1 -q:v 2 -update 1 at-3.5.jpg
```

Loudness for a range, integrated (I), loudness range (LRA) and true peak:

```sh
ffmpeg -hide_banner -nostats -ss 10 -t 5 -i video.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "^ +(I|LRA|Peak):"
```

Add `highpass=f=200,` before `ebur128` for laptop speakers. Targets: PREFERENCES.md (narration near −16 LUFS, music at or below −26.5 under speech).

Silence longer than the `d` value (3 s here):

```sh
ffmpeg -hide_banner -nostats -i video.mp4 -af silencedetect=noise=-50dB:d=3 -f null - 2>&1 | grep silence_
```

Frozen picture (a 1 s freeze here):

```sh
ffmpeg -hide_banner -nostats -i video.mp4 -vf freezedetect=n=-60dB:d=1 -map 0:v:0 -f null - 2>&1 | grep freeze_
```

Frame difference, one value per frame in `diff.txt`. A run of values at or near 0 means repeated frames (a stretched or stuttering clip):

```sh
ffmpeg -hide_banner -nostats -i video.mp4 -vf "tblend=all_mode=difference,signalstats,metadata=mode=print:key=lavfi.signalstats.YAVG:file=diff.txt" -f null -
```

Cut times and foreign frames. Compare with `timeline.json`: a change that is neither a cut nor something the shot does is a frame from another scene, which parallel filming can leave behind:

```sh
ffmpeg -hide_banner -nostats -i video.mp4 -vf "select='gt(scene,0.4)',showinfo" -f null - 2>&1 | grep -o "pts_time:[0-9.]*"
```

Hearing the mix: `check <name> --listen` writes `heard.json` (`words` with times, `lines` with `heard` and `score`). Or cut a slice for an audio-capable reviewer:

```sh
ffmpeg -hide_banner -loglevel error -y -ss 10 -t 15 -i video.mp4 -vn -c:a libmp3lame -q:a 4 slice-10.mp3
```

Quote times as `mm:ss` from the start of `video.mp4`.

If a capability is missing, say so and keep the review partial. No shell: ask the owner to run the commands. No image viewing: use the frame-difference, freeze and cut numbers, and mark visual checks not done. No audio: use `check --listen` or the loudness numbers, and mark the words not heard. No file writes: put the text in the report.

## 5. Showing the video or a draft to the owner

- Copy the final MP4 to the owner's Downloads folder under a new version number, such as `video-v8.mp4`. Never overwrite an earlier file. On WSL the Windows Downloads folder is `/mnt/c/Users/<windows-user>/Downloads`. Look under `/mnt/c/Users/` for the name.
- For a quick look, give a contact sheet or a 30-second range re-encoded with `-c:v libx264 -crf 23`.
- Give a chapter list (`mm:ss title`) from the chapter cards in `cards.ts` and the block starts in `timeline.json`.
- Label drafts as drafts. Do not upload the video, frames or audio to any outside service (video host, chat, cloud drive or a model API) without the owner's permission for that upload.

## 6. Traps already hit

Symptom, cause, fix for each.

1. **A clip stretched after filming stutters.** Symptom: motion judders in a shot that was slowed in the edit. Cause: the shot was filmed at one length and retimed afterwards, so frames repeat. Fix: film each cut at its final `seconds` in `cuts.ts` and rebuild. Check: the frame-difference command shows runs at or near 0.
2. **Weather drawn as cubes.** Symptom: rain or snow fills a box around the view in a film, and the particles do not surround the picture. Cause: `WeatherView` and `SnowView` gather particles around the game camera, which the client passes as `this.camera.position` (`client/src/game/client.ts:2536`). The film moves only the filming camera, through `window.__cam` (`tools/video/engine/film.ts:99`) and the hook in `tools/video/engine/camera.ts`. Fix: the film hook must pass the filming camera to `WeatherView` and `SnowView`. Also, the browser keeps only 250 resource timing entries. The lookup of Three.js by URL in `camera.ts` needs the larger buffer that `gameSetup` sets (`tools/video/game/browser.ts`, `setResourceTimingBufferSize(3000)`) before the page runs. Check: a still with rain shows particles around the filming camera.
3. **Replayed first person oscillates.** Symptom: the view wobbles during a first-person replay. Cause: client prediction fights the recorded inputs. Fix: film as a spectator in first person, or hold the same key for the whole take.
4. **Bots stare at the floor after a kill.** Cause: the bot has no aim target and no hunt intent. Fix: script the aim in the match input (`yaw`, `pitch`), not with an intent.
5. **The same clip appears twice.** Symptom: one scene shows in a pause between modes and again in the scene. Cause: one shot ID in two cuts. Fix: scan the `CUTS` table for repeated shot IDs before filming. Show each scene once.
6. **A pickup nobody sees.** Cause: the cut leaves before the pickup is visible. Fix: one continuous take that shows the fall, the walk and the take.
7. **Graphics tiers look alike.** Cause: the chosen scenes do not differ between tiers. Fix: pick scenes where the rows of `client/src/game/render/quality.ts` differ between `high` and `low`. Compare the stills side by side.
8. **Music and voice levels overlap.** Symptom: the narrator is hard to hear over the score. Cause: the score is louder than PREFERENCES.md allows. Fix: measure each section (section 4), then lower the score under speech using the `MIX` values in the episode script.

9. **A replay draws players at the wrong time.** Symptom: shots and falls miss their moment in a replayed or staged scene. Cause: the page clock ran while the take was loading, so the client's server time drifted. Fix: the film resyncs with pongs (`window.__sync` in `game/scripted-players.ts`). A player script that answers `ping` must keep it. A view button clicked during a take moves the page clock too, so click before the take starts.
10. **Frames of another scene.** Symptom: one scene flashes inside another after filming in parallel. Cause: two runs writing the same `frames-<cut>/`, or sharing a browser. Fix: one output directory per run, and the scene change scan of section 4.
11. **A letter fills the frame.** Symptom: a huge A or B covers a close camera in a defuse map. Cause: the bomb site letters float at head height. The film hook hides them (`engine/camera.ts`), and a test ties its size to the game's.

## 7. Rules

- No media in git. `out/` stays ignored. No MP4, WAV, MP3 or JPEG under `episodes/`.
- No commit, push or pull request without the owner's permission for that action.
- No personal data (names, e-mail addresses, user names in paths, tokens) in requests to outside services.
- Stop only the processes you started, by PID. Film runs its own loopback server; never point it at someone else's.
- As soon as you are done filming or testing, check that none of your browsers is left: `pgrep -af chrom` in Linux, `engine/win-list.ps1` for Windows Chrome. The engine closes its own; after a `SIGKILL` close yours by tag or PID, never somebody else's.

## 8. Maintaining the v12 studio

Follow [studio/README.md](studio/README.md) for the original production.
Keep the episode CLI independent. Put game imports and browser hooks that load
game modules in `game/studio/`. Use `studio/paths.ts` for the media root and a
writable copy for rebuilds. Keep the archive read-only. Never commit media,
generated timelines, profiles or fonts.
