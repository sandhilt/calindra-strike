# Production studio for v12

This is the original Portuguese release edit. The episode CLI in the parent
directory has a separate reconstruction of v8. Run the commands below from
`tools/video/studio` with Node 24, the installed workspaces,
FFmpeg with libx264 and AAC, and ffprobe.

## Prepare a working copy

`node paths.ts` prints the media root. It defaults to the ignored
`tools/video/out/studio/`. Set `VIDEO_STUDIO_MEDIA` to an absolute directory
or a path relative to this studio. Keep overrides outside Git or under
`out/`. Use a writable copy because each run replaces outputs, including
`daniel/final12.mp4`. Never point a render at the archive.

Preserve these paths under the media root.

- `clips/*.mp4` contains the existing cuts named by `CUT` in
  `assembly/assemble.mjs`, including the e00f opening and the paired w clips.
  The original older edits and performances need these rendered inputs.
- `daniel/ba/` holds the old and new weapon MP4 pairs and the top, mgl, bag,
  col, lap, man, trio and gold WebP sheets. Supply `inter.woff2` at the root
  and `daniel/capa.jpg` for the attached cover.
- `stations/*.wav` supplies the station excerpts. Keep the original mastered
  `daniel/music/music.v12a.wav` for the exact closing splice. Keep
  `daniel/voice3/*.wav` for the original timing.
- Refilming needs `probe/match-*.json`. Copy the complete set because the
  imported montage computes cameras even for shots outside the requested
  subset. Git alone cannot recover the captures, voices, original mastering,
  font, images or prior clips.

## Rebuild in order

1. Use the existing voices or run `node narration/speak.mjs` under WSL with
   wslpath, powershell.exe and the Windows Daniel voice. Then run
   `node narration/build.mjs`. It measures the WAVs, checks line spacing and
   writes narration.json and timeline.json under daniel. Edit script.mjs
   for lines and blocks and cues.mjs for effects.
2. Reuse the clips or replace selected shots as below. Finish filming before
   assembly. The scripts do not wait for other jobs.
3. Run `node overlay/parts.mjs` with Chromium on PATH. It draws the HTML cards,
   weapon order and captions into six transparent MOVs under daniel/ov.
   After a partial run, FROM=3 resumes at part three if earlier parts exist.
4. Run `node audio/music.v12a.mjs` for the original score, sfx and cover.
   If the mastered reference is missing, run `node audio/level.mjs` once
   now to make a substitute from the raw music.wav. Then run
   `node audio/music.mjs` for the closing edit and `node audio/stations.mjs`
   for stations and ambience. See [closing notes](audio/closing-check.md).
5. Run `node assembly/v12.mjs`. It cuts and checks segments, builds body.mp4,
   splits audio with stems.mjs, balances it with ride.mjs and muxes
   daniel/final12.mp4. Review daniel/rev12 with [the brief](rev12-brief.md).
   After sound-only changes use `node assembly/v12.mjs --audio-only` with the existing
   body, segment list, overlay and updated audio. It skips review sheets.

## Replace footage

Use an isolated local Vite client with WebGL, setting PORT to its port.
Chromium uses software rendering by default. Optional GPU=1 uses WSL with
chrome.exe and powershell.exe on PATH. The game adapter loads shot tables
from film. For example, with the client on port 5273, preview then film
the kitchen and the volcano transition input.

```sh
export PORT=5273 EXTRA=extra-v12.mjs
node ../game/studio/film-port.mjs still v12fry v12fb
node ../game/studio/film-port.mjs film v12fry v12fb
node film/vulcao12.mjs
```

Use the keys in film/extra-v12.mjs as shot IDs. Stills go to probe and clips
to clips. The transition combines v12fb with v8fa. Other retained helpers
compose the opening (cover8), frozen fountain (gelo10) and weather grids
(telas10) from earlier assets. The game folder also holds the weapon
comparison, sprite sheet and golden launcher captures. Those take-specific
scripts assume the corresponding original viewers and ports. Older numbered
files here supply distinct shots or dependencies still used by v12.
