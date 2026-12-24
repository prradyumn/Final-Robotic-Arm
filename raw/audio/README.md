# Generated audio (ElevenLabs)

All takes made with the ElevenLabs connector, flow `0UDhKvzZ6Vb9Hegjx4GY` (one canvas for the whole game).
Every take is kept here; the game uses the processed pick in `src/audio/` (mono, loudness-matched with ffmpeg
`loudnorm`, 96 kbps SFX / 64 kbps voice). To swap a take, re-run the ffmpeg line below on another file.

Licence: ElevenLabs output may be used commercially on a paid plan; on the free plan it needs attribution and
is non-commercial. Check the account's plan before shipping.

| Game file | Pick | Others | Model | Prompt / line |
|---|---|---|---|---|
| sfx/loh_skytear.mp3 | skytear_4 (builds −41 → −25 dB) | 1–3 | eleven_text_to_sound_v3 | Sky tearing open: a huge burning object falling fast toward the listener, roaring whoosh rising in pitch over two seconds, deep low rumble underneath, cuts off abruptly |
| sfx/loh_impact.mp3 | impact_2, first 5 s (hit at 0.1 s) | 1, 3, 4 | eleven_text_to_sound_v3 | Giant metal robot lands on a concrete city street: enormous sub-bass boom, ground cracking, heavy debris and gravel raining down, long low rumbling tail, cinematic impact |
| sfx/loh_eye.mp3 | eyesting_3 (swells, then cuts) | 1, 2, 4 | eleven_text_to_sound_v3 | Robot eye powering on: menacing low electrical hum swelling up, two detuned synth tones gliding downward, short dark cinematic sting, about one and a half seconds |
| vo/meera_s1_hacked.mp3 | meera_s1_hacked_1 | 2 | eleven_v4, voice "AB – Warm and Precious Indian voice" (JSZ6mrlwqYAjKBo9OVaS) | [urgent, out of breath] Lohdaitya's been hacked. It's walking to the old city. |

Cast (voice_id from the ElevenLabs library): Dr Meera JSZ6mrlwqYAjKBo9OVaS · Vajrabahu 2Pn556wLX4SxlaY4Bp5S (Vedant, deep warm) ·
Anaya e3FEEanj39p8QCSMe8iV (Gudiya, child) · Driver 8ABsPdQorsXG1SXabhKH (Biju).

```bash
ffmpeg -i raw/audio/skytear_4.mp3 -af "loudnorm=I=-16:TP=-1.5,afade=t=out:st=1.8:d=0.2" -ac 1 -ar 44100 -b:a 96k src/audio/sfx/loh_skytear.mp3
ffmpeg -i raw/audio/impact_2.mp3 -t 5 -af "loudnorm=I=-14:TP=-1,afade=t=out:st=3.5:d=1.5" -ac 1 -ar 44100 -b:a 96k src/audio/sfx/loh_impact.mp3
ffmpeg -i raw/audio/eyesting_3.mp3 -af "loudnorm=I=-16:TP=-1.5" -ac 1 -ar 44100 -b:a 96k src/audio/sfx/loh_eye.mp3
ffmpeg -i raw/audio/meera_s1_hacked_1.mp3 -af "loudnorm=I=-18:TP=-1.5" -ac 1 -ar 44100 -b:a 64k src/audio/vo/meera_s1_hacked.mp3
```

## Full pass (16 Dec 2026)

**Voice:** 48 character lines, 2 takes each (eleven_v4, same flow and cast). The list (id, speaker, direction, on-screen text, spoken form) is `vo_lines.json`;
the on-screen text is the key in `VOICE` (audio.js), and the spoken form spells out units ("twenty centimetres", "forty-five degrees", "Mark One").
Takes are in `vo/<id>_<n>.mp3`; picks are in `vo_picks.json`, chosen by speaking rate and silence and checked with whisper.cpp transcripts.
Lines that are built at runtime (S4 "x cm: the closest Mk1 can ever get", S12 envelope, card text, hints) still use the device voice.

```bash
# re-encode one pick
ffmpeg -i raw/audio/vo/<id>_<n>.mp3 -af "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.15,areverse,loudnorm=I=-18:TP=-1.5" -ac 1 -ar 44100 -b:a 64k src/audio/vo/<id>.mp3
```

**SFX:** 15 cues, 4 variations each (eleven_text_to_sound_v3), takes in `sfx/<name>_<n>.mp3`, picks in `sfx_picks.json`:
click → 2, good → 3, soft → 2, buzz → 1, drum → 4, chime → 4, whoosh → 4, crowd → 3, thud → 2, stomp → 4, groan → 1, splat → 1, splash → 2, snap → 4, rain → 4.
Each game file is trimmed and loudness-matched (UI cues −20 to −18 LUFS, hits −16). `rain.mp3` is a 9 s seamless loop: the last second is crossfaded into the first.
`audio.click()` and the other cues play the recording once it has loaded, else the synth. `whirr()` stays synthesised because its pitch follows joint speed.

Spend for this pass: about 1,900 credits voice + 480 SFX.

## Draft 11 (17 Dec 2026): review fixes

**Voice:** 25 new Dr Meera lines, 2 takes each, on the same flow (opening beats, the human-arm pages in S3/S6/S7/S9, S4 trap and nudge, S6 Mk2 and reach zone, S8 servo, S10 rig-feed bridge, S13 next class, the hint "Here's the fix" line).
They are in `vo_lines.json` / `vo_sessions.json` / `vo_picks.json` like the others (ids `meera_s1_vajra` … `meera_hint_fix`); all 50 takes were checked against whisper.cpp transcripts.
The spoken form says "D-O-F" and "Mark One/Two" where the screen shows DOF and Mk1/Mk2. Spend: about 2,350 credits.

## Draft 12 (18 Dec 2026): review 2

**Voice:** 43 new lines (39 Meera, 4 Vajrabahu), 2 takes each, same flow and voices; ids `meera_d12_*` / `vaj_d12_*` in `vo_lines.json`, `vo_sessions.json`, `vo_picks.json`.
They cover the new S1 narration, Meera's new intro ("I'm Meera, an engineer…", replaces `meera_s1_intro`), the S3 "model arm" and compare lines, the S5 wrong-answer experiments and ideas, the S6 inhaler and reach zone, the S7 moment build-up, the S8 angle lines (no pulse), the S9 wiring and inhaler run, and the human-arm pages (door, bottle, brain → nerve → muscle).
Every take was transcribed with whisper.cpp (base.en) and scored against the text: all ≥ 0.88 after unit spelling. Picks: take 1 unless take 2 scored higher; forced: `meera_d12_threat` → 1, `vaj_d12_years` → 2 ("Navnagar" clearer), `meera_d12_zero` → 1 (take 2 says "arms"). Same encode line as above.
Text-only on purpose, to stay inside the ~4,000-credit budget: S7's "why not" replies (motor / faster), the prediction feedback ("You called both…" / "Closer made it smaller…"), "Longer arm, bigger moment.", and the S9 part captions.

**SFX:** `sfx/wheeze.mp3` (S6, Anaya's inhaler falls): eleven_text_to_sound_v3, 2 takes (`sfx/sfx_wheeze_<n>.mp3`), pick 2.
Prompt: "A young girl wheezing from an asthma attack: two short strained breaths in with a whistling tight chest, a small cough, close and dry, no music, about two seconds".
`ffmpeg -i raw/audio/sfx/sfx_wheeze_2.mp3 -af "loudnorm=I=-20:TP=-2,afade=t=out:st=1.75:d=0.25" -ac 1 -ar 44100 -b:a 96k src/audio/sfx/wheeze.mp3`

Spend: about 3,990 credits (86 voice takes + 2 SFX).

## Draft 13 (18 Dec 2026): no "DOF"

Prady: say "degree of freedom" in full everywhere. Three Meera lines were re-voiced with the same voice (JSZ6mrlwqYAjKBo9OVaS), model eleven_v4 and tag `[clear teacher]`, 2 takes each, on flow TLcI3fdAyivUaby5TCxN:
- `meera_s3_base`: "The base turns left and right. One movement. One degree of freedom."
- `meera_s3_dof`: "One way a joint can move on its own is one degree of freedom." (the trailing "One DOF." is gone)
- `meera_s3_shoulder`: "Your shoulder is one joint that moves three ways. So it has three degrees of freedom."

Raw takes: `vo/<id>_d13_<n>.mp3` (the older `<id>_<n>.mp3` takes say "D-O-F"). All six matched the text in whisper.cpp; picks are take 1 of each (shoulder take 2 pauses after "Your"). `vo_lines.json`, `vo_sessions.json` and `vo_picks.json` now point at these takes. Same encode line as above, input `_d13_1`. Spend: about 260 credits.


## Draft 16 (22 Dec): the S1 captions are narrated
Prady: the bridge flashback had no voice. The two S1 caption lines are now spoken by Meera (JSZ6mrlwqYAjKBo9OVaS, eleven_v4), 2 takes each, flow HW5szVRa4NE9BmJAprLQ (~125 credits). Take 1 picked for both (ElevenLabs word timings matched every word; no whisper model on disk this time). Same encode line as above.
- `meera_d16_bridge`: "[softly, remembering] He held up the falling bridge until the bus got off."
- `meera_d16_arm`: "[quiet, heavy] His right arm will never lift again."
The S1 `caption()` (act1.js) plays any caption that has a `VOICE` entry and ducks music and rain under it; Skip stops it.

## Draft 18 (24 Dec 2026): on-screen text read aloud

Prady: "for each and every card label and where we are telling things and voiceover are missing, there should be voiceover".
179 lines in Meera's voice (JSZ6mrlwqYAjKBo9OVaS, eleven_v4, tag `[clear teacher]`), 1 take each, flow 3F0nGOKLMRTMMibl5n1W:
card questions with the line under them, results and feedback, toasts, coach tips, hints, the comparison explanations and
"try it" lines, S10's questions and verdicts, plus five bubble lines that had none (S3 "Your turn…", S7's two "why not"
replies and two prediction replies). List: `vo_lines_d18.json` (id, speaker, direction, on-screen key, spoken form; the
spoken form spells out units and symbols). Takes: `vo_d18/<id>_1.mp3` with ElevenLabs word timings in `<id>_1.words.json`
(every take matched its words exactly). Sessions: `vo_sessions_d18.json`. Same encode line as above, input
`vo_d18/<id>_1.mp3`. The game plays them through `src/core/reader.js` (keys are the exact on-screen text).
Spend: about 6,525 credits.

## Draft 19 (24 Dec): meet Mk1
Two Meera lines, 1 take each, eleven_v4, JSZ6mrlwqYAjKBo9OVaS, flow 3F0nGOKLMRTMMibl5n1W; takes in `vo_d19/`, encoded with the Draft 18 chain; about 112 credits.
| id | tag | line |
| meera_d19_s4_mk1intro | [warm, friendly] | This is Mk1 ("Mark One"): a scrap pipe on a bicycle sprocket. Only two joints are ready tonight. |
| meera_d19_s4_mk1joints | [clear teacher] | The base turns it left and right. The shoulder lifts it up and down. Only the orange tip can touch her. |

## Draft 20 (24 Dec): S3 compare cue words
16 Meera takes, 1 each, eleven_v4, JSZ6mrlwqYAjKBo9OVaS, `[clear teacher]`, flow 3F0nGOKLMRTMMibl5n1W; takes in `vo_d20/`; about 343 credits. Each take starts with a ~0.5 s breath: the cue clips are cut at the first silence (so the word lands on the move), then the Draft 18 chain. The count take ("One. Two. … Seven.") is split at its silences into `meera_d20_s3_n1`…`n7`.
| id | line |
| lift / swing / twist | Lift. · Swing out. · Twist. |
| bend / forearm / wristud / wristss | Bend and straighten. · Your forearm twists. · Wrist: up and down. · Side to side. |
| rbase / rshoulder / relbow / rgrip | The base turns. · The shoulder lifts. · The elbow bends. · The gripper opens and closes. |
| countwith, n1–n7 | Now count with me. · One. … Seven. |
| sumshoulder | Your shoulder moves three ways. The model arm moves two: its base turns and its shoulder lifts. |
| sumelbow | Both elbows move one way: bend and straighten. |
| sumhand | Your forearm and wrist move three ways. The gripper moves just one. |
