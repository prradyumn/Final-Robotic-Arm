# Vajrabahu's Arm — SKAI Mission, Grade 9

A 30-minute browser game (13 screens, 5 learning outcomes: robotics + structures). The learner engineers a robotic arm for Vajrabahu, from a scrap-built Mk1 to the hero Mk4, while the demolition robot Lohdaitya closes in.

Plain HTML + CSS + JavaScript modules with three.js: **no build step, no install**. three.js and GSAP are copied into `vendor/`, so it also runs offline on low-end school devices.

## Run it

- **VS Code:** install the **Live Server** extension, open this folder, right-click `index.html` → **Open with Live Server** (or click **Go Live**).
- **Terminal:** `npm start` (or `python3 -m http.server 5500`), then open http://localhost:5500
- **GitHub Pages:** push, then Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`. The game is at `https://<user>.github.io/<repo>/`.

Double-clicking `index.html` (file://) does not work: browsers do not run JS modules from file://. The page says so instead of staying blank.

Useful URL hashes:

- `#s4` (any of `#s1`…`#s13`): jump straight to a screen
- `#s9d`: jump straight to the S9 inhaler run (test shortcut)
- `?tier=high` or `?tier=low`: force the graphics tier (bloom and full rain are high only)

Teacher menu in game: **Ctrl + Shift + T**.

## Project layout

```
index.html              page shell + import map (where `three` and `gsap` live): plate, vignette, rain, grain, 3D canvas, UI overlay
vendor/                 three.js (core + the addons used) and GSAP, copied from npm by tools/vendor.mjs
src/
  main.js               start-up, image list (IMAGES: add new art there), title screen, play loop
  config.js             all numbers the lessons depend on (lengths, limits, timings)
  style.css             all UI styles; the "GAME SKIN" block at the end is the indie look
  fonts/                Chakra Petch, Nunito, JetBrains Mono (woff2)
  core/
    stage.js            Three.js renderer, cameras, render-on-demand, bloom (high tier), shake
    rig.js              the arm: pivots, IK-friendly angles, Mk1–Mk4 modelled parts, glow, sparks, ceremonies
    game.js             shared game services: bench, plates, rain, hints, slider/lever helper, clock, stomps
    ui.js               HUD, dialogue, goal banner, console tray, cards, pins, story panels, sprites
    audio.js            all sound is synthesised (Web Audio), no audio files
    log.js              evidence log (localStorage) + export
    save.js             file saves (uses the Claude artifact "downloads" capability, falls back to a normal download)
  screens/
    common.js           helpers + props (IK, crate, I-beam, clinic)
    act1.js             S1–S6   act3.js  S7–S9   act4.js  S10–S13
  assets/               processed art (WebP plates/layers, Ludo sprite sheets, arm.glb)
raw/                    source art: Gemini exports, character sheet, arm_raw.glb
tools/
  serve.py              local HTTP server for the test scripts
  vendor.mjs            refresh vendor/ after updating three or gsap: npm install && npm run vendor
  arm_build.py          builds the Mk1–Mk4 arm in Blender (bpy) → raw/arm_raw.glb
  arm_pack.sh           arm_build + gltfpack compression → src/assets/arm.glb
  process.py            Gemini images → plates, cut-out layers, sprite sheets
  lookdev/              arm look-dev pages + render scripts (contact sheets)
  smoke.py              screenshot + error check for any screens
  tests/                scripted play-throughs (S3, S4, S6/S7, S8, S9, S10 …)
```

## Rebuilding the arm model

```bash
pip install bpy               # Blender as a Python module
./tools/arm_pack.sh           # builds, bakes AO into vertex colours, compresses
```

Each Mk level has named parts (`mk3_shoulder`, `mk4_upperBody` …) that the rig snaps onto its pivots. Link bodies are modelled at 10 cm and stretched in game, so link lengths can change (the S6 elbow slider).

## Tests

```bash
pip install playwright && python -m playwright install chromium
python tools/smoke.py title s3@15 s4@14         # screenshots in /tmp, errors printed
python tools/tests/s4play.py                    # plays S4 through to S5
```

The scripts serve the repo themselves. Set `GAME_URL` to test a running server or GitHub Pages instead, and `CHROME_PATH` to use an installed Chrome.
