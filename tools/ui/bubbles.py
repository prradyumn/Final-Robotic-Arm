# Speech bubble skins (Draft 16): Codex PNGs (raw/art_d16/bubbles/bubble_<name>.png, on flat #00FF00) →
# src/assets/bubbles/<name>.webp + src/core/bubble_skins.js (the 9-slice and text box measured from the pixels).
#   python3 tools/ui/bubbles.py            (needs Pillow; ffmpeg-full for webp)
#
# Measured per bubble (source px): the cream interior of the body, the outline width, the accent band inside the
# outline, the hard shadow's offset, the tail (rows below the body) and its tip. Then:
#   • slice: corners big enough to hold the rounding, rivets and the whole tail (never stretched)
#   • inset: from the body's outer edge to the image edges (shadow right/below, tail below)
#   • pad:   from the body's outer edge to the words (outline + accent + breathing room), equal left and right
import json, pathlib, subprocess, sys
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
SRC = ROOT / 'raw/art_d16/bubbles'
OUT = ROOT / 'src/assets/bubbles'
FF = '/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg'
NAMES = ['meera', 'vajra', 'anaya', 'plain']
K_SRC = 0.27          # design px per source px, the same for every bubble (their outlines keep their weights)
BREATH_X, BREATH_Y = 20, 13   # room between the inside of the art and the words (design px)

def keyed(path):
    im = Image.open(path).convert('RGBA'); px = im.load(); W, H = im.size
    for y in range(H):
        for x in range(W):
            r, g, b, a = px[x, y]
            if g > 150 and g - max(r, b) > 70: px[x, y] = (0, 0, 0, 0)          # green → clear
            elif g - max(r, b) > 25: px[x, y] = (r, max(r, b), b, a)             # despill the edge
    bb = im.getbbox(); im = im.crop(bb)
    out = Image.new('RGBA', (im.width + 8, im.height + 8), (0, 0, 0, 0)); out.paste(im, (4, 4)); return out   # a clear border to measure against

def cream(p): r, g, b, a = p; return a > 200 and r > 225 and g > 215 and b > 190
def solid(p): return p[3] > 128
def dark(p): r, g, b, a = p; return a > 128 and r < 70 and g < 70 and b < 120

def measure(im):
    px = im.load(); W, H = im.size
    rows = [[x for x in range(W) if cream(px[x, y])] for y in range(H)]
    widths = [(r[-1] - r[0]) if r else 0 for r in rows]
    full = max(widths)
    body = [y for y in range(H) if widths[y] > 0.6 * full]
    iT, iB = body[0], body[-1]
    mid = (iT + iB) // 2
    iL, iR = rows[mid][0], rows[mid][-1]
    # outline: solid non-cream run outward from the interior, at mid-height (left) and mid-width (top)
    # (anything solid between the cream and the edge: the navy outline plus a coloured band just inside it)
    ow_l = next(d for d in range(1, 200) if not solid(px[iL - d, mid])) - 1
    cx = (iL + iR) // 2
    ow_t = next(d for d in range(1, 200) if not solid(px[cx, iT - d])) - 1
    ow = max(ow_l, ow_t)
    navy = sum(1 for d in range(1, ow + 1) if dark(px[iL - d, mid]))   # the outline alone
    # accent: from the interior edge inward, non-cream pixels before steady cream
    def accent(x0, y0, dx, dy):
        run = 0
        for d in range(0, 120):
            if cream(px[x0 + dx * d, y0 + dy * d]):
                run += 1
                if run >= 6: return d - 6
            else: run = 0
        return 0
    acc = max(accent(iL, mid, 1, 0), accent(cx, iT, 0, 1), 0)
    oL, oT, oR, oB = iL - ow, iT - ow, iR + ow, iB + ow       # the body's outer box
    right_solid = max(x for x in range(W) if solid(px[x, mid]))
    sh = max(0, right_solid - oR)                             # shadow offset
    # tail: solid rows well below the body (past its shadow)
    tail_rows = [y for y in range(oB + sh + 3, H) if any(solid(px[x, y]) for x in range(0, W // 2))]
    tail_right = max(max(x for x in range(0, W // 2) if solid(px[x, y])) for y in tail_rows) if tail_rows else oL + 200
    low = tail_rows[-1] if tail_rows else oB
    low_xs = [x for x in range(W // 2) if solid(px[x, low])]
    tip = ((sum(low_xs) / len(low_xs)) - sh, low - sh)
    # corner zone: where the top interior row reaches full width (the rounding), at least 5 outlines
    top_row = rows[iT + 2]; rad = max(top_row[0] - iL, iR - top_row[-1]) if top_row else 40
    # decorations inside the body (rivets, corner arcs): the corner zone must hold all of them, or they smear
    deco = 0
    for y in range(iT, iB + 1):
        for x in range(iL, iR + 1):
            p = px[x, y]
            if solid(p) and not cream(p):
                dx, dy = min(x - iL, iR - x), min(y - iT, iB - y)
                deco = max(deco, max(dx, dy) if min(dx, dy) < 160 else 0)
    corner = max(rad + ow + acc + 12, deco + ow + 12, 5 * ow, 70)
    return dict(W=W, H=H, ow=ow, navy=navy, deco=deco, acc=acc, sh=sh, oL=oL, oT=oT, oR=oR, oB=oB, tail_right=tail_right, tip=tip, corner=corner)

def build(name):
    src = SRC / f'bubble_{name}.png'
    im = keyed(src); m = measure(im)
    k_src = K_SRC
    scale = 2 * k_src                            # the webp holds 2× design px (sharp on retina)
    w2, h2 = round(m['W'] * scale), round(m['H'] * scale)
    OUT.mkdir(parents=True, exist_ok=True)
    tmp = OUT / f'_{name}.png'
    im.resize((w2, h2), Image.LANCZOS).save(tmp)
    subprocess.run([FF, '-loglevel', 'error', '-y', '-i', str(tmp), '-c:v', 'libwebp', '-lossless', '0', '-q:v', '88', '-alpha_quality', '100', str(OUT / f'{name}.webp')], check=True)
    tmp.unlink()
    s = lambda v: round(v * scale)               # source px → webp px
    d = lambda v: round(v * k_src, 1)            # source px → design px
    sl = dict(t=s(m['oT'] + m['corner']), b=s(m['H'] - m['oB'] + m['corner']),
              l=s(max(m['oL'] + m['corner'], m['tail_right'] + 8)), r=s(m['W'] - m['oR'] + m['corner']))
    inset = dict(t=d(m['oT']), l=d(m['oL']), r=d(m['W'] - m['oR']), b=d(m['H'] - m['oB']))
    inner = d(m['ow'] + m['acc'])
    pad = dict(x=round(inner + BREATH_X, 1), t=round(inner + BREATH_Y + 4, 1), b=round(inner + BREATH_Y, 1))
    # the smallest body the slices allow (they must not overlap)
    mn = dict(w=round((sl['l'] + sl['r']) / 2 - inset['l'] - inset['r'] + 2), h=round((sl['t'] + sl['b']) / 2 - inset['t'] - inset['b'] + 2))
    tip = dict(x=d(m['tip'][0] - m['oL']), y=d(m['tip'][1] - m['oB']))
    return dict(name=name, url=f'src/assets/bubbles/{name}.webp', k=0.5, slice=sl, inset=inset, pad=pad, min=mn, tip=tip,
                _src=dict(deco=m['deco'], ow=m['ow'], navy=m['navy'], acc=m['acc'], sh=m['sh'], corner=m['corner'], size=[m['W'], m['H']]))

skins = {}
for n in NAMES:
    if not (SRC / f'bubble_{n}.png').exists(): print('missing', n); continue
    skins[n] = build(n); print(n, json.dumps(skins[n]))
if 'plain' not in skins and skins: skins['plain'] = next(iter(skins.values()))
js = ('// Made by tools/ui/bubbles.py from the Codex bubbles in raw/art_d16/bubbles. Do not edit by hand.\n'
      '// slice: webp px (k = design px per webp px); inset, pad, min, tip: design px from the body\'s outer box.\n'
      'export const SKINS = ' + json.dumps({k: {kk: vv for kk, vv in v.items() if not kk.startswith('_')} for k, v in skins.items()}, indent=1) + ';\n')
(ROOT / 'src/core/bubble_skins.js').write_text(js)
print('wrote', len(skins), 'skins')
