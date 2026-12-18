# CLAUDE.md — Vajrabahu's Arm

Context for Claude Code working on this project. Read README.md for layout and commands.

## What this is
An interactive Grade 9 SKAI mission game (ConveGenius) built from a 22-page brief: 30 minutes, 13 screens, 5 learning outcomes on robotics and structures (degrees of freedom, reach/workspace, moment = force × distance, servo pulse → angle, signal chain and control mapping, testing and judgement). The story: Vajrabahu lost his arm; the learner builds it up Mk1 → Mk4 while Lohdaitya, a demolition robot, closes in (a 30 km distance clock).

## Non-negotiables
- **Pedagogy first.** Every number on screen must be right (see `src/config.js`): Mk1 tip is exactly 20 cm from the shoulder; S4 can never get closer than 8 cm to Anaya (12 cm away); shoulder limit 18 N·cm, load 1.2 N (16 cm → 19.2 stalls, 14 cm → 16.8 lifts). Students see angles only (0° faces Anaya, 45° is the safe grip); pulse length (angle = (ms − 1) × 180) stays in config and on the S13 kit card only (review 2). Visuals must never contradict the maths.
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
5. Published artifact: https://claude.ai/artifact/FKSE9EP58jbCTHko7dFs5q (slug 73f2e023-0fce-4fc0-9ed5-9d0b96aa2b50). Title screen shows the build label (currently "DRAFT 12 · REVIEW 2 · 18 DEC"); bump it on each release.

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

## Draft 9 (16 Dec): storm to dawn
- **S1 hero beat** (`src/core/herobeat.js`): after the entry, a sepia flashback of the bridge (`flashback()`, DOM plates `s1_bridge`/`s1_hold`), then `heroBeat()` in the world: feet in a puddle → rolled sleeve → wide reveal with the 3D robot looming at `LOOM`, stomps (shake, brownout, ripples), a streetlamp bulb blows, lightning. The brief's caption is split over the two shots, word for word.
- **3D robot everywhere outdoors:** `world.js` replaces the skyline sprite with the GLB (`initLoh3D`, scale 230); `setThreat` walks him closer, `g.stomp()` makes him stride; posed at ≤20 fps (8 on low). `R.look(yaw, claw, phase)` in loh3d.js adds head turn and claw twitch on top of a sampled pose.
- **S10 fight** (`lohFight` in act4.js): the GLB at scale 2.7 on the right of the gate plate, storm-tinted, additive eye sprite. Wrong fix → `roar()`; each right fix → `climb(i)` (stagger + the "VAJRABAHU ▲" tag pinned up foot → thigh → chest → head); end → `end()` sags him and disposes. Painted figure only if the model fails to load in 4 s.
- **Night → dawn:** `DAWN` in config.js (0 at S1–S4 → 1 at S13); `g.dawn(k, dur)` drives sky palette, stars/moon, fog, rain amount (stops at k ≥ 0.75), lane lights switching off cell by cell (halos `off`, glow meshes `dayOff`, streaks), hemi/key colour, and the `#dawn` CSS overlay.
- **Characters:** a shader puppet on sprites listed in `PUPPETS` (game.js): jaw follows the voice loudness, blinks, head sway. Loudness envelopes: `python3 tools/audio/lipsync.py` → `src/audio/vo/lips.json` (re-run after new voice lines). Meera's talk loop lasts the whole voice line; portrait bobs with the voice.
- **Lab screens in the world:** S8 and S9 use `g.backdrop()` (Meera at the handcart, blurred street) instead of the flat lab plate. A real rooftop district is still open.
- **High tier:** background blur past the focus distance (`world.blur`, mip bias, auto-focus on the camera target), light shafts under lamps and signs, puddle decals with sign smear and rain rings (all tiers), S9 wiring sparks (gold = right, red fizzle = wrong).
- **Music:** synthesised in audio.js, D minor 84 bpm, scheduled on the audio clock; `ui.setMk` sets the level (Mk1 pad+bass → Mk2 drums → Mk3 bell melody → Mk4 full), ducks under voice lines, follows the sound toggle.

## Human arm parallels (draft 10, 16 Dec)
- Feedback: show the real human arm beside the robot at each concept, with close-ups of both. At S3 (DOF), S6 (where the elbow sits, one-way hinge), S7 (moment at your shoulder, water bottle), S9 (brain → nerve → muscle) and S10 fault 3 (a "funny bone" broken link), the robot joint is framed on the left and a round scanner lens opens on the right, with a ROBOT / YOU card and a classroom "try it" (`src/screens/twin.js`). No human parallel for S8 on purpose: nerves don't set an angle by pulse length.
- Asset: a realistic **right** arm (it matches the robot, which replaces his right arm), built by ChatGPT in Blender from `tools/world/human_arm_brief.md`; delivery in `raw/world/human_arm/` (CC0 MPFB base + original work, see `CREDITS.txt`; never import Z-Anatomy/BodyParts3D meshes, they are CC BY-SA). The fist's thumb was re-keyed: `tools/world/arm_fist_search.py` (Blender) + `arm_fist_patch.py` → `human_arm_fixed.glb`. Pack: `python3 tools/world/arm_pack.py` (textures ≤1024, `_FADE` → COLOR_0 alpha because gltfpack drops custom attributes, gltfpack -cc -kn -ke) → `src/assets/human_arm.glb` (~755 KB, 18.8k tris).
- Runtime `src/core/human.js`: `HumanArm` (pose deltas on rest quaternions, limits from each bone's `rotation_limits_degrees` = [xmin,xmax,ymin,ymax,zmin,zmax], fingers sampled from `grip`/`fist`, muscle morphs from elbow/shoulder) and `Lens` (own small renderer, renders only when open and dirty, ≤30 fps / DPR 1 on low; layers skin · xray · muscle; `glow`, `pulse`, `tag`, `line`, `ring`). Lens tweens carry `data: 'lens'` so the main stage doesn't redraw for them.
- Every human number is measured from the model's markers (`J_*`, `P_*`): upper arm 30, forearm 26, wrist stop at 145° ≈ 17 cm, bottle 4.9 N at 62 cm (arm out) vs 33 cm (elbow tucked: the horizontal lever, not the 43.5 cm straight line).
- Dev: `index.html#armlens` (lens only, `window.__lens`), `#twin-dof|reach|moment|signal|nerve` (one moment on a plain set).

## S10 fight redesign (draft 10, 16 Dec)
- Layout, one place per kind of information: the rig feed is a dark monitor on the left (`MON` in act4.js: "RIG FEED · LIVE", a status LCD that reads SYMPTOM → RUNNING FIX → NO FIX / FIXED, and one instrument per fault in its bottom bar: elbow direction, moment meter vs 18 N·cm, joystick → Nano → gripper trace, 0–22 cm reach line); the choices are a strip under it (`.decide`: the question verbatim, three cards with a short title over the brief's option text; a tried card stays greyed with why it failed); Lohdaitya fills the right.
- No toasts, no log peek (`addLog(..., false)`) during the fight. The hint coach now steps aside by itself after 6 s (game.js `fail()`).
- Climb route on the robot (`lohFight`): four checkpoints (shin, thigh, chest, head) with a dashed SVG line and Vajrabahu's portrait marker; next = pulsing yellow, reached = teal. A fix: lightning on the plate, rim flare, zoom punch, eye flicker and a dimmer eye each time, sparks and an armour plate falling at the checkpoint. A wrong fix: roar, red screen edge, the marker slips and holds. While you decide he leans in slowly (`lean`); the camera never moves (it would break the monitor framing).
- The fault-4 reach ring is clipped to the monitor (material `clippingPlanes` + `renderer.localClippingEnabled`), cleared at the end.
- `twinNerve(g, { lens, card })` opens the funny-bone lens small inside the monitor in S10 so the robot stays in view.
- Tests select choices with `.decide .choice`.
- The monitor lives in `#app` just before `#gl`, never in `#plate` (the plate is scaled 1.12 and drifts for parallax). Monitor and strip are anchored to the centre on both axes (`calc(50% - 616px)`, `top: calc(50% - 200px)`) so they stay on the rig on wide and tall (4:3) windows; the ring clip is measured from the DOM rects.
- Fault 4: the rig shifts 3 cm right (restored at the end) so the folded arm stays in the feed; the core is drawn on top (`depthTest: false`). `rig.ring()` positions in root-local space.
- **Every pick is an experiment** (Prady, 16 Dec: "see it happen, not just click"): each of the 12 options runs as 1 CHANGE → 2 TEST → 3 RESULT (stepper top-left of the monitor, `mon.beat`), with tags pinned on the rig (`tag()`, sun = what changed, coral = failed, teal = worked) and the instrument updating live. Kit in `s10()`: `beefUp` (a stronger servo: housing swells gold), `stretch` (forearm grows live), `strain` (joint shivers under load), the fault-2 hatch plate, the fault-3 probe (`instChain.probe`), the Nano map cell in fault 1's instrument. A wrong result holds 1.6 s, then everything rewinds (`reset()` + `setup(w)`). Labels sit in free spots of the feed (`SLOT(x, y)`, plane cm), never above the top joint. A pick ends any coach (its dim would cover the run). Results are never previewed before the pick: S10 logs attempts as evidence.
- Not done on purpose: S2 (a sealed first guess, no wrong answer), S9 order (already pulses through), S12 (judgement, no physical outcome).

## Draft 11 (17 Dec): review fixes ("Can Students Follow It" deck)
- **Opening in 5 beats (S1):** Lohdaitya (name card) → Vajrabahu, the protector who can't stop it → flashback + his arm (pin "Right arm · can't lift", `ARM_AT` in herobeat.js) → Dr Meera (name card, who she is, the need: reach far and near, lift safely, hold a child gently) → your role. Ends on `ui.missionCard('Mk1')`; the HUD **Mission** button reopens it (WHO / HE NEEDS / YOUR JOB / Mk1–Mk4 with the current one lit). `ui.nameCard(name, role, ms)` is the lower-third.
- **Human arm first:** S3 page 1 is your own arm (`twinDOF`: elbow → wrist → forearm → shoulder, one lit chip at a time, DOF named after the elbow moves), then the rig, then `compareDOF` (7 vs 4). S6 opens with `twinElbowIntro`, S7 with `twinMoment(g,{first:true})` ("Now the beam"), S9 with `twinSignal(g,{first:true})` (skipped on `#s9d`). S8 has no human page on purpose.
- **One thing at a time:** S3 total box only after all 4 joints moved; S8 shows an ordinary motor drifting before the servo, then reveals the signal panel, patterns and task one by one; S4 shows a live dashed gap line to Anaya ("gap X cm · can't reach"), Anaya pinned as on the bench map; S5 asks with three picture cards (radius / weak / slow) instead of a sentence builder; S11 lists the tests actually run and one step order; S12 picks are icon chips; S13 lists the real kit parts and the power rule.
- **Readability:** coach rewritten (tip placed clear of the panel it points into, the panel lightly dimmed, the rest 0.55; it ends when its target leaves the DOM); banner 18 px, cards/chips/toasts ≥ 16 px; speaker button `.say-btn` on every card with an h2 (questions are read only on tap; `Speech.say` auto-plays only lines in `VOICE`).
- **Stability:** `#app`/`#overlay` use `overflow: clip` plus a scroll reset (focus was scrolling the whole view up-left: the "glitchy" shift). `Speech.whenDone()` gives up after the clip's length + 2 s (or on `error`), so a stalled clip never holds the story.
- **Banner vs dialogue:** while a line is on screen `#goal` steps right (`#say:not(.hidden) ~ #goal`, left ≥ 580 px); the coach also keeps clear of `#pins .pin` and `.twin-card`.
- **VO:** 25 new Meera lines (raw/audio/README.md "Draft 11"); brief-locked lines unchanged, new lines sit around them.
- Tests: `s3play.py` (human page → rig → compare), `s67.py` (S6/S7/S9 human pages first); waits are 150 s because voiced intros run long in headless software GL. If another heavy job runs on the machine, GSAP's lag smoothing slows every tween to a crawl in headless runs: that is load, not a hang.

## Draft 12 (18 Dec): review 2 ("Missions edits", 26 items)
- **Spotlight while speaking:** `ui.say(who, text, { focus })` dims and blurs everything except the focus (an element, an array of up to 3, a Vector3 function or `{x,y,r}`); `ui.spot(focus|null)` drives it directly. Layer `#spot` (z 8, under #say/#hud/#toast). Low tier (`#app.lowfx`) dims only, no blur. Cleared when the line fades, on hush and when the coach starts. Use it on every instruction that points at one thing.
- **Meera is an engineer** (no "Dr"): new stills `meera_34`/`meera_front` (Codex image gen, sources in `raw/art_d12/`), a jaw-only puppet (`PUPPETS.meera_34`; no painted blink because of her glasses). The Ludo talk/idle sheets are no longer loaded.
- **No pulse/ms on screen** except the S13 kit card. S8 is a top-view angle dial (0° faces Anaya) and a doll grip test (below 45° slips, above squeezes). S10 fault 3 talks about "R-X moving / D9 sending".
- **Story:** S1 narrates Vajrabahu (20 years, can't lift a stone) and the threat before the first question; S4 shows Anaya's inhaler (`anaya_inhaler`); S6 drops it by the base (wheeze cue `sfx/wheeze.mp3`); the S9 run is "inhaler to Anaya" with practice first, keys pinned on the joints, a live 5-step checklist and a snap grab.
- **Teaching changes:** chapter cards show no stage route; "rig" is "model arm"; compare card has a KEY IDEA tag; S5 wrong picks run their own experiment (strength meter, 2× replay) and end on an open question (`tryIdeas`: longer / stronger / bend, only the bend works); S6 sweeps the reach zone (`rig.ringSweep`), yellow = can grab; S7 builds the moment step by step (door → bottle → beam), predictions are Up/Down and Yes/No, hang points are labelled spots plus a drag handle, label and meter update together (`setLoad`); S9 is parts with pictures → two quick checks → wiring as I do / we do / you do → drag arrows onto joints → run.
- VO: 43 new lines (`*_d12_*`, raw/audio/README.md "Draft 12"). Text-only on purpose (budget): S7's two "why not" replies, the prediction feedback and "Longer arm, bigger moment."; S9's part captions are read under the pictures.
- Test: `tools/tests/d12play.py [s5 s6 s7 s8 s9]` plays the reworked screens and saves `/tmp/d12_*.jpg` (or `$SHOTS`); on a failure it saves `d12_<screen>_FAIL.jpg` and closes the page (a dead page keeps rendering in software GL and starves the next one).
- Gotchas found in testing: never centre an element GSAP animates with `transform` or the CSS `translate` property (GSAP folds both into its inline transform); `#goal` is centred with `margin-inline: auto`. Wire a control's handler before the line that introduces it (`const p = phase(...); await ui.say(...); await p`), or taps during the line are lost. The spotlight measures SVG targets with `getClientRects()` (SVG has no `offsetParent`). A new line ends the one-time "Stuck? Tap Hint" coach.
