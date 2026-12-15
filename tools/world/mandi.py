"""The old mandi at night: a monsoon market lane. Builds, previews or bakes.

  python3 tools/world/mandi.py preview   -> /tmp/mandi_preview.png (fast Cycles render from the hero camera)
  python3 tools/world/mandi.py bake      -> raw/world/mandi.glb + mandi_near_lm.png (+ far)
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
import bkit as K
from bkit import B, GROUND, box, cyl, sphere, plane, tube, sag, text, point_light, spot_light, area_light

MODE = sys.argv[1] if len(sys.argv) > 1 else 'preview'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
K.OUT_DIR = os.path.join(ROOT, 'raw', 'world')
os.makedirs(K.OUT_DIR, exist_ok=True)
rnd = random.Random(7)
K.reset()
K.night_world('#0a1130', 0.22, ('#8fa6ff', 0.05))

LX, RX = -420.0, 460.0          # facade lines: left faces +x, right faces -x
Z0, Z1 = 700.0, -3000.0         # lane extent
SW = -75.0                      # sidewalk top

# ---------------------------------------------------------------- materials
asphalt = K.mat_noisy('asphalt', '#16171c', '#24252c', scale=0.004)
puddle = K.mat_flat('puddle', '#0b0c10', rough=0.2)
curb = K.mat_noisy('curb', '#5d5a55', '#77726a', scale=0.02)
paving = K.mat_noisy('paving', '#3f3b37', '#514b45', scale=0.01)
plasters = [K.mat_noisy(f'plaster{i}', a, b, scale=0.0035) for i, (a, b) in enumerate([
    ('#6f8f8a', '#55706c'), ('#b48a52', '#8f6c3f'), ('#a8746e', '#865a55'), ('#c9b99c', '#a49478'),
    ('#7a6f9a', '#5e5679'), ('#8f9b6a', '#717b53'), ('#b65d3e', '#8e4930')])]
trim = K.mat_noisy('trim', '#d9d0bf', '#b8ae9c', scale=0.02)
darkglass = K.mat_flat('darkglass', '#0d1118', rough=0.3)
shutter = K.mat_stripes('shutter', '#8b9098', '#6c7179', scale=0.18, axis='Z')
wood = K.mat_noisy('wood', '#6b4527', '#4c301b', scale=0.03)
wood2 = K.mat_noisy('wood2', '#8a5d36', '#6b4527', scale=0.03)
metal = K.mat_flat('metal', '#5d6168', rough=0.5, metal=0.6)
black = K.mat_flat('black', '#121317', rough=0.7)
tarp = K.mat_noisy('tarp', '#1f5a9e', '#184a85', scale=0.02)
shelf_goods = [K.mat_flat(f'goods{i}', c, 0.7) for i, c in enumerate(['#c0392b', '#e1b12c', '#27ae60', '#2980b9', '#8e44ad', '#e67e22', '#ecf0f1'])]
awnings = [K.mat_stripes(f'awn{i}', a, b, scale=0.06, axis='Y') for i, (a, b) in enumerate([
    ('#b8312f', '#e8e0d0'), ('#1f6f8b', '#e8e0d0'), ('#2e7d32', '#f0e6c8'), ('#c77d16', '#f3e5c0'), ('#6a3d9a', '#efe4d2')])]
produce = {'tomato': K.mat_flat('tomato', '#c62f1d', 0.5), 'onion': K.mat_flat('onion', '#8e3a59', 0.55),
           'lime': K.mat_flat('lime', '#6aa531', 0.5), 'potato': K.mat_flat('potato', '#a37b48', 0.8),
           'chilli': K.mat_flat('chilli', '#2f8a2f', 0.5), 'carrot': K.mat_flat('carrot', '#e0661c', 0.6)}
warm_in = K.mat_emit('warm_in', '#ff9a45', 0.55)      # shop interiors seen through openings
win_lit = K.mat_emit('win_lit', '#ffb066', 0.7)      # lit upper windows
win_tv = K.mat_emit('win_tv', '#6fb4ff', 0.6)        # a blue TV glow
bulb_w = K.mat_emit('bulb_w', '#ffd08a', 30)
bulb_t = K.mat_emit('bulb_t', '#6dffd9', 30)
bulb_p = K.mat_emit('bulb_p', '#ff6fae', 30)
sodium = K.mat_emit('sodium', '#ff9d3c', 40)
neon_t = K.mat_emit('neon_t', '#5ff2e0', 14)
neon_p = K.mat_emit('neon_p', '#ff4fa0', 14)
neon_y = K.mat_emit('neon_y', '#ffd24f', 12)
flame = K.mat_emit('flame', '#5aa9ff', 20)

# ---------------------------------------------------------------- street
box((20, GROUND - 2, (Z0 + Z1) / 2), (RX - LX, 4, Z0 - Z1), asphalt)
for side, x0, x1 in (('L', LX, LX + 90), ('R', RX - 90, RX)):
    box(((x0 + x1) / 2, (GROUND + SW) / 2, (Z0 + Z1) / 2), (x1 - x0, SW - GROUND, Z0 - Z1), paving)
    xe = x1 if side == 'L' else x0
    box((xe, (GROUND + SW) / 2 + 1, (Z0 + Z1) / 2), (8, SW - GROUND + 2, Z0 - Z1), curb)
for i in range(16):  # puddles
    x = rnd.uniform(LX + 120, RX - 120)
    z = rnd.uniform(Z1 + 400, Z0 - 100)
    cyl((x, GROUND + 0.3, z), rnd.uniform(25, 70), 0.5, 'y', puddle, verts=20)
for z in range(400, -2800, -260):  # drain grates near the right curb
    box((RX - 104, GROUND + 0.4, z), (22, 0.8, 60), metal)

# ---------------------------------------------------------------- buildings
SHOP_NAMES = ['SHARMA SWEETS', 'MOBILE REPAIR', 'KIRANA STORE', 'CHAI', 'TAILOR', 'MEDICAL', 'HARDWARE', 'PAN', 'BOOKS', 'PHOTO STUDIO', 'GUPTA ELECTRIC', 'BANGLES']
NEONS = [neon_t, neon_p, neon_y]
lit_windows, lights_for_bake = [], []


def building(side, z0, z1, floors, mat_i, idx):
    """One building on the left (side=-1) or right (side=+1) of the lane, facade at LX or RX."""
    fx = LX if side < 0 else RX
    inward = -side                      # facade faces the lane
    depth = 380
    w = z0 - z1
    zc = (z0 + z1) / 2
    floor_h = 290
    h = 360 + floors * floor_h
    pm = plasters[mat_i % len(plasters)]
    cx = fx - inward * depth / 2
    box((cx, SW + h / 2, zc), (depth, h, w - 6), pm)
    box((fx + inward * 6, SW + h + 14, zc), (14, 28, w + 4), trim)                    # parapet cap
    # ground-floor shop: opening framed by pillars, lit interior, shelves, shutter, awning, sign
    op_w = w - 70
    oz0, oz1 = zc + op_w / 2, zc - op_w / 2
    back = fx - inward * 120
    box((back, SW + 140, zc), (6, 280, op_w), warm_in, group='bake')               # glowing back wall
    for sz in (z0 - 17, z1 + 17):
        box((fx + inward * 4, SW + 170, sz), (20, 340, 34), trim)                   # pillars
    box((fx + inward * 4, SW + 330, zc), (20, 60, w - 6), trim)                     # lintel
    for k in range(3):                                                              # shelves + goods
        sy = SW + 70 + k * 70
        box((back + inward * 22, sy, zc), (40, 4, op_w - 30), wood)
        for g in range(int(op_w / 34)):
            gz = oz0 - 25 - g * 34
            gm = shelf_goods[rnd.randrange(len(shelf_goods))]
            box((back + inward * 22, sy + 15, gz), (24, rnd.uniform(18, 32), 22), gm)
    box((fx + inward * 50, SW + 32, zc), (60, 64, op_w - 40), wood2)                 # counter
    sh_y = rnd.uniform(250, 300)
    box((fx + inward * 2, SW + (sh_y + 300) / 2, zc), (6, 300 - sh_y + 20, op_w), shutter)   # rolled shutter
    aw = awnings[idx % len(awnings)]
    box((fx + inward * 65, SW + 300, zc), (150, 5, w - 30), aw, rot=(0, 0, side * 14))  # sloped awning
    for k in range(int((w - 30) / 18)):                                             # scalloped fringe
        box((fx + inward * 138, SW + 278, z0 - 25 - k * 18), (2, 16, 14), aw)
    # signboard + glowing name
    box((fx + inward * 8, SW + 395, zc), (10, 64, w - 60), black)
    name = SHOP_NAMES[idx % len(SHOP_NAMES)]
    text((fx + inward * 14, SW + 395, zc), name, 30, NEONS[idx % 3], rot_y=90 * inward)
    # upper floors: windows (some lit), balconies, AC units
    for f in range(floors):
        fy = SW + 360 + f * floor_h + 140
        box((fx + inward * 3, SW + 360 + f * floor_h + 4, zc), (14, 10, w - 6), trim)          # floor band
        nwin = max(1, int(w / 140))
        for k in range(nwin):
            wz = z0 - (k + 0.5) * w / nwin
            lit = rnd.random() < 0.45
            glass = (win_tv if rnd.random() < 0.12 else win_lit) if lit else darkglass
            box((fx + inward * 1, fy, wz), (4, 120, 76), glass, group='bake')
            box((fx + inward * 4, fy + 66, wz), (12, 10, 92), trim)
            box((fx + inward * 4, fy - 66, wz), (16, 8, 96), trim)
            for gz in (-26, 0, 26):                                                     # window grille
                box((fx + inward * 6, fy, wz + gz), (2, 120, 2.5), black)
            if lit:
                lit_windows.append((fx + inward * 8, fy, wz))
            if rnd.random() < 0.3:
                box((fx + inward * 18, fy - 40, wz + 70), (34, 42, 70), K.mat_flat('ac', '#c9c6bf', 0.6))   # AC unit
        if rnd.random() < 0.55:
            box((fx + inward * 40, fy - 72, zc), (80, 8, w * 0.6), trim)                        # balcony slab
            for k in range(int(w * 0.6 / 14)):
                box((fx + inward * 78, fy - 46, zc - w * 0.3 + k * 14), (2, 50, 2), black)
            box((fx + inward * 78, fy - 20, zc), (3, 3, w * 0.6), black)
    # rooftop: water tank, dish
    rz = rnd.uniform(z1 + 60, z0 - 60)
    cyl((fx - inward * 120, SW + h + 70, rz), 55, 120, 'y', black, verts=14)
    lights_for_bake.append((fx + inward * 60, SW + 180, zc))


z = Z0 - 40
i = 0
for side in (-1, 1):
    z = Z0 - 40 if side < 0 else Z0 - 160
    while z > Z1 + 300:
        w = rnd.choice([300, 340, 380, 420])
        building(side, z, z - w, rnd.choice([1, 2, 2, 3]), rnd.randrange(7), i)
        z -= w + rnd.uniform(4, 20)
        i += 1

# shop interior light spilling onto the street
for p in lights_for_bake:
    if p[2] > -1700:
        area_light(p, (p[0] + (1 if p[0] < 0 else -1) * 300, GROUND, p[2]), '#ff9a45', 2.2e5, size=180)

# the junction at the far end, with a big neon sign
box((20, SW + 500, Z1 + 120), (1600, 1000, 200), plasters[4])
box((20, SW + 640, Z1 + 228), (760, 150, 14), black)
text((20, SW + 640, Z1 + 238), 'NAVNAGAR MANDI', 78, neon_p, rot_y=0)
for k in range(8):
    box((-560 + k * 160, SW + 300, Z1 + 224), (90, 120, 6), win_lit if k % 3 else darkglass)
point_light((20, SW + 560, Z1 + 330), '#ff4fa0', 6.0e6, 60)

# ---------------------------------------------------------------- string lights across the lane
bulbs = []
for zz in (-120, -420, -760, -1100, -1480, -1900, -2350):
    a = (LX + 4, SW + 420 + rnd.uniform(-20, 30), zz + rnd.uniform(-30, 30))
    b = (RX - 4, SW + 450 + rnd.uniform(-20, 30), zz + rnd.uniform(-60, 60))
    pts = sag(a, b, 90, 24)
    tube(pts, 0.8, black)
    for k, p in enumerate(pts[1:-1]):
        m = (bulb_w, bulb_t, bulb_p, bulb_w)[k % 4]
        sphere((p[0], p[1] - 6, p[2]), 3.2, m, group='glow', seg=8)
        bulbs.append((p[0], p[1] - 6, p[2]))
    mid = pts[len(pts) // 2]
    point_light((mid[0], mid[1] - 40, mid[2]), '#ffcf8a', 1.4e6, 80)

# tangled overhead wires and an electric pole
for k in range(14):
    za = rnd.uniform(-2400, 300)
    a = (LX + 4, SW + rnd.uniform(380, 700), za)
    b = (RX - 4, SW + rnd.uniform(380, 700), za + rnd.uniform(-300, 300))
    tube(sag(a, b, rnd.uniform(40, 140), 14), 0.9, black)
px, pz = LX + 60, -620
cyl((px, SW + 450, pz), 9, 900, 'y', K.mat_flat('pole', '#6f6a62', 0.8), verts=10)
box((px, SW + 820, pz), (12, 12, 160), wood)
cyl((px + 20, SW + 760, pz + 30), 24, 60, 'y', K.mat_flat('trafo', '#56646a', 0.6), verts=12)
for k in range(5):
    za = pz + rnd.uniform(-200, 200)
    tube(sag((px, SW + 815, pz + (k - 2) * 30), (RX - 4, SW + rnd.uniform(500, 650), za), 120, 14), 0.8, black)

# ---------------------------------------------------------------- the sodium street lamp
lx, lz = RX - 70, -260
cyl((lx, SW + 360, lz), 6, 720, 'y', metal, verts=12)
tube([(lx, SW + 700, lz), (lx - 30, SW + 735, lz), (lx - 110, SW + 740, lz)], 3.5, metal)
box((lx - 120, SW + 730, lz), (46, 14, 26), metal)
box((lx - 120, SW + 720, lz), (36, 4, 18), sodium, group='glow')
spot_light((lx - 120, SW + 715, lz), (lx - 160, GROUND, lz), '#ff9d3c', 2.4e7, angle=110, blend=0.8, radius=20)

# ---------------------------------------------------------------- the vegetable stall (behind the cart, to the right)
vx, vz = 230, -210
box((vx, GROUND + 70, vz), (240, 8, 130), wood)
for dx in (-110, 110):
    for dz in (-58, 58):
        box((vx + dx, GROUND + 35, vz + dz), (8, 70, 8), wood)
for k, (name, cnt) in enumerate([('tomato', 26), ('onion', 22), ('lime', 26), ('potato', 20), ('carrot', 16), ('chilli', 18)]):
    cxp = vx - 95 + (k % 3) * 95
    czp = vz - 30 + (k // 3) * 60
    box((cxp, GROUND + 86, czp), (80, 24, 50), wood2)
    for j in range(cnt):
        r = 5.5 if name != 'chilli' else 3.5
        sphere((cxp + rnd.uniform(-32, 32), GROUND + 100 + rnd.uniform(0, 9), czp + rnd.uniform(-18, 18)), r, produce[name], seg=8)
for dx in (-120, 120):       # bamboo poles + blue tarp
    cyl((vx + dx, GROUND + 130, vz + 65), 3, 260, 'y', K.mat_flat('bamboo', '#b49a5a', 0.7), verts=8)
    cyl((vx + dx, GROUND + 150, vz - 65), 3, 300, 'y', K.mat_flat('bamboo', '#b49a5a', 0.7), verts=8)
box((vx, GROUND + 285, vz), (270, 3, 160), tarp, rot=(-10, 0, 0))
tube([(vx, GROUND + 280, vz), (vx, GROUND + 236, vz)], 0.5, black)
sphere((vx, GROUND + 230, vz), 4.5, bulb_w, group='glow', seg=10)
bulbs.append((vx, GROUND + 230, vz))
point_light((vx, GROUND + 222, vz), '#ffd08a', 1.3e6, 20)

# ---------------------------------------------------------------- the chai stall (left)
cx_, cz_ = -250, -140
box((cx_, GROUND + 50, cz_), (150, 100, 70), wood2)
box((cx_, GROUND + 102, cz_), (160, 5, 80), wood)
cyl((cx_ - 30, GROUND + 112, cz_), 14, 16, 'y', metal, verts=16)       # burner
cyl((cx_ - 30, GROUND + 122, cz_), 11, 3, 'y', flame, group='glow', verts=16)
cyl((cx_ - 30, GROUND + 138, cz_), 13, 26, 'y', K.mat_flat('kettle', '#a7a39a', 0.35, 0.8), verts=16)
for k in range(5):
    cyl((cx_ + 20 + k * 11, GROUND + 112, cz_ + 18), 3.2, 12, 'y', K.mat_flat('glass', '#d9c7a0', 0.3), verts=10)
box((cx_ + 60, GROUND + 25, cz_ + 120), (120, 6, 34), wood)             # a bench
for dx in (-50, 50):
    box((cx_ + 60 + dx, GROUND + 12, cz_ + 120), (6, 24, 30), wood)
sphere((cx_, GROUND + 200, cz_), 4, bulb_w, group='glow', seg=10)
bulbs.append((cx_, GROUND + 200, cz_))
point_light((cx_, GROUND + 192, cz_), '#ffd08a', 1.1e6, 20)

# ---------------------------------------------------------------- Meera's handcart (the bench top is drawn by the game at y -3..0)
for dx in (-55, 75):
    for dz in (-30, 14):
        box((10 + dx, (GROUND + -3) / 2, -8 + dz), (7, -3 - GROUND, 7), wood)
box((10, -12, -8), (150, 14, 60), wood2)
for dz in (-44, 30):
    cyl((-40, GROUND + 34, -8 + dz), 34, 7, 'z', K.mat_flat('tyre', '#1b1b1f', 0.9), verts=24)
    cyl((-40, GROUND + 34, -8 + dz), 8, 9, 'z', metal, verts=12)
    for a in range(8):
        ang = a / 8 * math.tau
        box((-40 + math.cos(ang) * 16, GROUND + 34 + math.sin(ang) * 16, -8 + dz), (32, 2.5, 3), metal, rot=(0, 0, math.degrees(ang)))
cyl((150, -30, -30), 3, 120, 'x', wood, verts=8)
# Meera's lantern: a hooked pole at the cart's back corner, a warm bulb over the bench, and the soft
# spill it throws onto the cart's side and wheels.
cyl((128, 20, -34), 1.6, 120, 'y', metal, verts=8)
cyl((116, 80, -34), 1.2, 26, 'x', metal, verts=8)
sphere((104, 72, -34), 3.4, bulb_w, group='glow', seg=10)
point_light((104, 70, -34), '#ffc27a', 3.2e5, 6)
point_light((-30, -35, 95), '#ffb070', 1.6e5, 40)
cyl((150, -30, 14), 3, 120, 'x', wood, verts=8)

# ---------------------------------------------------------------- Lohdaitya, far away in the fog (moved by the game)
loh_m = K.mat_flat('loh', '#2a2426', 0.8, 0.3)
lz_ = -5200
parts = []
parts.append(box((300, 900, lz_), (520, 700, 300), loh_m, group='dyn'))             # torso
parts.append(box((300, 1370, lz_), (260, 220, 240), loh_m, group='dyn'))            # head
parts.append(box((40, 900, lz_), (140, 640, 140), loh_m, group='dyn', rot=(0, 0, -12)))
parts.append(box((560, 860, lz_), (140, 700, 140), loh_m, group='dyn', rot=(0, 0, 10)))
parts.append(box((200, 330, lz_), (160, 600, 180), loh_m, group='dyn'))
parts.append(box((400, 330, lz_), (160, 600, 180), loh_m, group='dyn'))
eye = box((300, 1380, lz_ + 125), (120, 34, 8), K.mat_emit('loh_eye', '#ff3b2a', 30), group='glow')

# ---------------------------------------------------------------- preview or bake
cam_d = bpy.data.cameras.new('cam')
cam_d.lens = 26
cam = bpy.data.objects.new('cam', cam_d)
bpy.context.scene.collection.objects.link(cam)
cam.location = B(-160, 120, 520)
tgt = B(40, 10, -500)
cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.camera = cam
cam_d.clip_end = 20000

scene = bpy.context.scene
scene.view_settings.view_transform = 'Standard'     # the game shows baked colours as-is
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(K.OUT_DIR, 'mandi.blend'))
nb = sum(len(o.data.polygons) for o in K.coll('bake').objects if o.type == 'MESH')
print('bake faces (pre-modifier)', nb, 'objects', len(K.coll('bake').objects), 'glow', len(K.coll('glow').objects))

if MODE == 'preview':
    scene.render.resolution_x, scene.render.resolution_y = 640, 360
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.render.filepath = '/tmp/mandi_preview.png'
    bpy.ops.render.render(write_still=True)
    print('preview written')
