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
