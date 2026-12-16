# Mouth envelopes for the recorded voice lines: loudness every 50 ms, 0-9 per step, one string per file.
# The game reads src/audio/vo/lips.json and moves the speaker's mouth by the line's current time.
#   python3 tools/audio/lipsync.py
import json, math, pathlib, struct, subprocess
ROOT = pathlib.Path(__file__).resolve().parents[2]
VO = ROOT / 'src' / 'audio' / 'vo'
RATE, STEP = 8000, 400   # 50 ms
out = {}
for f in sorted(VO.glob('*.mp3')):
    pcm = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', str(f), '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    n = len(pcm) // 2
    s = struct.unpack(f'<{n}h', pcm[: n * 2])
    rms = [math.sqrt(sum(v * v for v in s[i:i + STEP]) / max(1, len(s[i:i + STEP]))) for i in range(0, n, STEP)]
    ref = sorted(rms)[int(len(rms) * 0.95)] or 1
    floor = ref * 0.12
    out[f.name] = ''.join(str(min(9, max(0, round(9 * ((r - floor) / (ref - floor)) ** 0.7)))) if r > floor else '0' for r in rms)
(VO / 'lips.json').write_text(json.dumps(out, separators=(',', ':')))
print(len(out), 'lines,', (VO / 'lips.json').stat().st_size, 'bytes')
print('vajra_s1_build', out.get('vajra_s1_build.mp3'))
