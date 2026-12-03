# Weapon viewer

Check a weapon's model, skin and poses in the real first-person view. Use it for every change to a weapon. The parameters are described under "Debug mode" in `AGENTS.md`.

## Steps

Only the Vite client is needed. The MCP browser has no WebGL, so use headless Chromium. Set `VERIFY_CLIENT_PORT` and `VERIFY_DIR` to the values `up.sh` ran with, if you changed them. `aim=1` holds the ADS pose on guns with ADS. Scope levels are checked in a match.

```bash
ART=${VERIFY_DIR:-${TMPDIR:-/tmp}/calindra-strike-verify}/artifacts/weapon-viewer
CLIENT=http://127.0.0.1:${VERIFY_CLIENT_PORT:-5273}
mkdir -p "$ART"
shot() {
  chromium --headless=new --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader \
    --ignore-gpu-blocklist --window-size=1400,850 --virtual-time-budget=30000 \
    --screenshot="$ART/$1.png" "$CLIENT/?viewer&$2"
}
shot azt 'weapon=azt'
shot azt-carrapeta 'weapon=azt&skin=carrapeta'
shot azt-reload 'weapon=azt&reload=0.4'
shot corvos 'weapon=corvos'
shot corvos-reload 'weapon=corvos&reload=0.4'
shot escudo 'weapon=escudo'
```

Capture each weapon, skin and pose the change touches. For Corvos, check that both pistols are visible at rest and inspect both guns during reload. Use the fire control to check the alternating animation. Use Skuld G18 or Freyr F2 to check the staggered burst effects.

Open `?viewer` and check that the Azeitadora is selected. Open `?viewer&weapon=awp` and check that the **Precisão** category and Mjölnir are selected. Pick another category and weapon in the **arma** panel and verify the rendered model follows the weapon selection. Repeat in **cenário** and check that choosing a weapon turns on **mostrar arma**.

Add the gameplay row and its `RenderSpec` together. Open the new tag with `?viewer&weapon=<tag>` and confirm the readout shows the intended model family. Check the idle, aim and applicable reload poses with the weapon’s skins. `client/test/weapon-render-spec.test.ts` covers family rig parts and the original models’ bounds and anchors.

## Proof

- Open each picture and say what it shows. A file on disk is not a proof.
- Run the same URL with `--dump-dom` and check for `<title>viewer:ready</title>`. `viewer:error` means no WebGL.
- Motion cannot be judged from still frames. Report it as unverified.
