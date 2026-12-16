# CLAUDE.md — Vajrabahu's Arm

Context for Claude Code working on this project. Read README.md for layout and commands.

## What this is
An interactive Grade 9 SKAI mission game (ConveGenius) built from a 22-page brief: 30 minutes, 13 screens, 5 learning outcomes on robotics and structures (degrees of freedom, reach/workspace, moment = force × distance, servo pulse → angle, signal chain and control mapping, testing and judgement). The story: Vajrabahu lost his arm; the learner builds it up Mk1 → Mk4 while Lohdaitya, a demolition robot, closes in (a 30 km distance clock).

## Non-negotiables
- **Pedagogy first.** Every number on screen must be right (see `src/config.js`): Mk1 tip is exactly 20 cm from the shoulder; S4 can never get closer than 8 cm to Anaya (12 cm away); servo angle = (ms − 1) × 180 for 1–2 ms pulses every 20 ms; shoulder limit 18 N·cm, load 1.2 N (16 cm → 19.2 stalls, 14 cm → 16.8 lifts). Visuals must never contradict the maths.
- **Every interaction is inevitably logical.** You touch the thing you control: drag the elbow on the arm (S6), tap a hang point under the arm (S7), levers move joints, pins connect to pins. Clickable things look clickable.
- **Clean, never crowded.** One goal visible at a time (the banner shows only the current step), dialogue fades after it's read, the design log only slides in when used. Add an element only if it is needed right now.
- **Light enough for low-end devices.** No build step: plain ES modules + vendored three.js/GSAP, served as static files (Live Server, GitHub Pages); render on demand; bloom and full rain only on the high tier; sound is synthesised, plus a few small recorded cues/voice lines in `src/audio/` that load only when sound is on and fall back to the synth.
- **Brief-locked lines** in the script doc stay word for word.

## Look (indie, not a clean simulation)
- Pixar-style 3D characters and painted plates (Gemini), layered 2.5D story panels with subtle motion, Ludo sprite loops for idle characters.
- The arm is a modelled 3D object that evolves: Mk1 scrap pipe on a bicycle sprocket → Mk2 hobby servos + aluminium rails → Mk3 reinforced yellow shoulder + counterweight → Mk4 saffron hero arm with teal LEDs. `ui.setMk('MkN')` switches the hardware; 'Rig' (S3) shows the Mk2 servo rig because one motor per joint = one DOF.
- Workshop lighting (warm key, cool rim), vignette, film grain, monsoon rain on outdoor plates.
- UI skin "comic-tech": hazard-striped console with red levers and green LCD read-outs, arcade buttons, comic-panel cards with hard shadows, portrait dialogue, yellow-tag mission banner, red Lohdaitya threat gauge.

## Working with Prady
- He sets the ambition and guardrails, then reacts to frames. Pick the techniques yourself and push the quality.
- Show contact sheets or screenshots before big changes or renders; confirm before deleting anything.
- After changes: run `tools/smoke.py` (it serves the repo itself) for the screens touched and the relevant `tools/tests/*` play-through, look at the screenshots, then deliver.

## Open items (as of 15 Dec 2026)
1. A dedicated 3D rooftop workshop scene for lab screens, with Lohdaitya on the skyline (eye glowing, growing as km drops).
2. Navnagar city map hub between acts + comic chapter cards.
3. Audio pass: better SFX (ElevenLabs connector possible, uses credits), music layers that grow with each Mk level. Character voices only if Prady approves the credits.
4. Full start-to-finish play-through of S5–S7 and S11–S13 (others have scripted tests).
5. Published artifact: https://claude.ai/artifact/FKSE9EP58jbCTHko7dFs5q (slug 73f2e023-0fce-4fc0-9ed5-9d0b96aa2b50). Title screen shows the build label (currently "BUILD 2 · INDIE · 15 DEC"); bump it on each release.

## Night world (draft 3, in progress)
- Outdoor screens move from painted plates into baked 3D districts at night. 1 unit = 1 cm; bench top y=0 (the arm stands on Meera's handcart), street y=-90.
- Build a district in Blender: `python3 tools/world/mandi.py build` (≈6 min) → `raw/world/mandi.blend`. Quick look: `tools/world/preview.py`.
- Bake + export: `python3 tools/world/bake.py mandi area=0.7 sky=2.6 sun=3 amin=1200 mat_tyre=#3c3a40` (≈12 min). Big surfaces get a lightmap atlas (near 2048 / far 1024), small props get vertex colour. Then `python3 tools/world/lights_json.py mandi` for halos.
- Runtime `src/core/world.js`: MeshBasic + lightmap with a live grade (`world.uGain`, `uCurve`, `uLift`), Points halos, instanced wet-road streaks, one-draw rain, sky/moon/skyline, FogExp2, Lohdaitya walks in as km drops, Ludo sprite billboards (`g.person(sheet, {pos, height, aspect, tint, rim})`).
- `g.enterWorld('mandi')` / `g.leaveWorld()` (setPlate leaves automatically). S4 is the first screen in the world, with a crane-down hero entry.
- Sprites: Ludo Griffin 5 s, 16 frames 4×4, downscaled to 480 px frames → `src/assets/sheet_<name>.webp`.
- Look-dev without playing: `python3 tools/tests/worldlook.py '[[gain,curve]]'`; flow capture: `tools/tests/worldshots.py high|low`.

## Lohdaitya entry (S1)
- `src/core/entry.js` → `lohdaityaEntry(g, beat)`: ~7 s hero entry (sky tear → rooftop track → impact → rise, eye ignites), then Meera's line. Returns `{ end() }`; S1 calls it before `setThreat(30)`.
- The baked lane is ~4.5 m wide and closed by a ~10 m wall at z = −2780, so he lands in the junction beyond it (LAND z = −5000) on an entry-only ground plane; the impact camera looks down over the wall.
- One paused master timeline + a real-time driver with a closed-form slow-mo warp (never tween a timeline's timeScale: it rewinds the playhead). Skip = kill both and settle.
- Fallback only (if the 3D model fails to load in 4 s): frames from `sheet_loh_land.webp` (4×4) chosen by the timeline (`sprite({ fps: 0 })` + `userData.frame(n)`); eye and foot offsets per frame are measured tables in entry.js.
- **3D Lohdaitya (draft 8):** a rigged, textured robot replaces the sprite in the entry. Built procedurally in Blender: `blender -b -P tools/world/loh.py -- build` (`preview` renders a pose sheet) → `src/assets/lohdaitya.glb` (raw copy `raw/world/lohdaitya_raw.glb`, gitignored), then `npx gltfpack -i raw/world/lohdaitya_raw.glb -o src/assets/lohdaitya.glb -cc -kn -ke`. ~22k tris, 30 bones, one skinned mesh, 2048 albedo + 1024 ORM (WEBP), ~1.26 MB. Clips: fall, land, rise, idle, walk.
- Runtime `src/core/loh3d.js`: `makeLoh({ env })` (SkeletonUtils clone per instance), `LOH_SCALE` 200 (≈20 m), poses are sampled (`pose(clip, t)`), never played, so stepping and Skip stay exact. Night tint `color (0.5, 0.27, 0.3)` + red fresnel rim + `hot` burn-in glow; fog thinned like the sprites. `SHOT3D` in entry.js reframes impact and rise for the model. The skyline in `world.js` is still the sprite.
- Dev: `index.html#lohentry` plays only the entry; `?step` lets `tools/tests/lohentry.py` step GSAP's clock (it also patches `gsap.ticker.wake`, since new tweens wake a sleeping ticker) and checks Skip.

## QA mode
- Press **Q** (outside text boxes) for a level list. A jump reloads the page and starts that screen fresh behind one click, keeping sound on if it was on (`src/core/qa.js`).

## Audio (ElevenLabs)
- Full pass done 16 Dec: 49 voiced lines (every fixed character line) + 18 recorded cues incl. a rain loop. Sound is **on by default** (Prady, 16 Dec, overriding the brief's sound-off start); the first click or key press unlocks audio, and switching it off (title or HUD button) is remembered in localStorage `skai_sound`. A voiced line holds the dialogue until it finishes.
- Recorded cues in `src/audio/sfx`, voice lines in `src/audio/vo` (mapped by exact line text in `VOICE`, audio.js). All takes, prompts, voice ids and ffmpeg lines: `raw/audio/README.md`. Generations spend credits: estimate first.


## Visual pass (draft 7, 16 Dec)
- Responsive: `fit()` in main.js keeps a ≥1280×720 design space that follows the window's aspect; `stage.resize()` zooms the camera so 16:9 coverage is kept on narrower screens. Portrait phones get a "turn sideways" notice (CSS only). UI placed with px must stay clear of the dialogue (top-left, ~96 px face + 3 lines).
- Lighting: `stage.envRoom` (lab plates) / `stage.envNight` (world, custom PMREM scene); bench has a work lamp (`g.lamp`) and `g.mood('lab'|'street')` tweens world gain + lamp.
- Arm surface detail: `addDetail()` in rig.js (object-space noise, grime, brushed roughness, min roughness 0.18). Never use a dark texture as a roughness map: near-zero roughness gives HDR specks that bloom into a screen-wide glare.
- Per-act colour grade (`#grade`, soft-light, main.js `GRADE`), comic chapter card with the act route on each act change (`ui.chapter`), comic slash wipe, success burst (`ui.burst`), stall shake on `audio.buzz`, level-up rays, rain splashes.
