"""Turn the raw Gemini exports into lightweight game assets.

Plates  -> 1600x900 WebP.
Layers  -> full-frame RGBA WebP of just the characters, found where a panel differs from its
           clean plate, refined by the rembg cut-out mask so edges are crisp.
Cut-outs-> tight RGBA WebP, 720 px tall.
"""
import json, sys, os
import numpy as np
from PIL import Image, ImageFilter
from rembg import remove, new_session

RAW = sys.argv[1]           # folder with map.json and images/
OUT = sys.argv[2]           # src/assets
m = json.load(open(os.path.join(RAW, 'map.json')))
P = lambda n: os.path.join(RAW, m[n])
sess = new_session('isnet-general-use')
W, H = 1600, 900

RENAME = {'vaj_lab': 'lab'}
PLATES = ['vaj_lab', 's1_bridge', 's1_hold', 's1_hospital', 's1_lohdaitya', 's4_mandi', 'hold_clean', 'hospital_clean',
          'lohdaitya_clean', 'vajra_floor', 'floor_clean', 's7_rickshaw', 's9_clinic', 's10_gate', 'gate_clean', 's11_ghat', 'ghat_clean']
LAYERS = {'hold_fig': ('s1_hold', 'hold_clean'), 'hospital_fig': ('s1_hospital', 'hospital_clean'),
          'lohdaitya_fig': ('s1_lohdaitya', 'lohdaitya_clean'), 'floor_fig': ('vajra_floor', 'floor_clean'),
          'gate_fig': ('s10_gate', 'gate_clean'), 'ghat_fig': ('s11_ghat', 'ghat_clean')}
CUTOUTS = ['anaya_crouch', 'vajra_mk4']
only = set(sys.argv[3:])

def want(n): return not only or n in only

def save(im, name, q=72):
    im.save(os.path.join(OUT, name + '.webp'), quality=q, method=6)

for n in PLATES:
    if n in m and want(n):
        save(Image.open(P(n)).convert('RGB').resize((W, H), Image.LANCZOS), RENAME.get(n, n))
        print('plate', n)

for name, (orig, clean) in LAYERS.items():
    if orig in m and clean in m and want(name):
        a = Image.open(P(orig)).convert('RGB').resize((W, H), Image.LANCZOS)
        b = Image.open(P(clean)).convert('RGB').resize((W, H), Image.LANCZOS)
        diff = np.abs(np.asarray(a, np.int16) - np.asarray(b, np.int16)).sum(2)
        from scipy import ndimage
        dm = (diff > 60)
        dm = ndimage.binary_opening(dm, iterations=2)
        lab_, n_ = ndimage.label(dm)
        if n_:
            sizes = ndimage.sum(dm, lab_, range(1, n_ + 1))
            dm = np.isin(lab_, 1 + np.where(sizes > 1500)[0])
        gate = ndimage.binary_fill_holes(ndimage.binary_dilation(dm, iterations=18))
        cut = np.asarray(remove(a, session=sess, only_mask=True).convert('L'), np.float32)
        mask = cut * gate
        if mask.mean() < 1.0:
            mask = gate.astype(np.float32) * 255
        alpha = Image.fromarray(mask.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
        rgba = a.copy(); rgba.putalpha(alpha)
        save(rgba, name, 80)
        print('layer', name, round(float(mask.mean()), 1))

for n in CUTOUTS:
    if n in m and want(n):
        im = Image.open(P(n)).convert('RGB')
        c = remove(im, session=sess)
        bb = c.getbbox()
        c = c.crop(bb)
        h = 720; w = round(c.width * h / c.height)
        save(c.resize((w, h), Image.LANCZOS), n, 82)
        print('cutout', n)

# Ludo sprite sheets (4 x 4, transparent) -> RGBA WebP; print each cell's aspect for SHEET_ASPECT.
for n in [k for k in m if k.startswith('sheet_')]:
    if want(n):
        im = Image.open(P(n)).convert('RGBA')
        if im.height > 1680:
            im = im.resize((round(im.width * 1680 / im.height), 1680), Image.LANCZOS)
        save(im, n, 82)
        print('sheet', n, im.size, 'aspect', round((im.width / 4) / (im.height / 4), 3), 'alpha min', im.getchannel('A').getextrema())
