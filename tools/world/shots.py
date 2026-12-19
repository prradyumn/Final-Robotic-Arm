"""Suit-up camera paths, authored in Blender (Draft 13).

  blender -b -P tools/world/shots.py -- build     # stand-in bench + arm, one keyed camera per shot → raw/world/shots.blend, then export
  blender -b -P tools/world/shots.py -- export    # re-export after you edit the keys in raw/world/shots.blend (open it, move cameras/targets)
  blender -b -P tools/world/shots.py -- preview   # workbench stills, 4 per shot → /tmp/shots_<name>_<i>.png

Units are cm, measured from the arm's SHOULDER pivot with the arm in the suit-up pose (base 0, shoulder 35°, elbow −45°,
kit lengths 8 + 12). Each shot is a camera object `SHOT_<name>` with a target empty `AIM_<name>` (Track To) and its
vertical field of view keyed on the camera's lens. Export samples every shot at 24 fps into src/assets/shots.json in
three.js axes (Y up): { name: { dur, fps, f: [[px,py,pz, tx,ty,tz, fov], ...] } }. The game interpolates between
samples (src/core/suitup.js), so editing a key in Blender changes the game with no code change.
"""
import bpy, json, math, os, sys
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BLEND = os.path.join(ROOT, 'raw', 'world', 'shots.blend')
OUT = os.path.join(ROOT, 'src', 'assets', 'shots.json')
FPS = 24

# The arm in the suit-up pose (three.js axes, cm from the shoulder pivot)
E = (8 * math.cos(math.radians(35)), 8 * math.sin(math.radians(35)), 0)          # elbow
T = (E[0] + 12 * math.cos(math.radians(-10)), E[1] + 12 * math.sin(math.radians(-10)), 0)   # gripper tip
C = (7, 4, 0)   # orbit centre (the flexed arm reaches ~18 cm above the shoulder)

def orbit_keys(dur=3.2, R=55, h0=0, h1=16, end_deg=-36.9, sweep=270, n=7):
    keys = []
    for i in range(n):
        k = i / (n - 1)
        a = math.radians(end_deg + sweep * (1 - k))
        e = k * k * (3 - 2 * k)   # smoothstep on the crane
        keys.append((dur * k, (C[0] + R * math.sin(a), C[1] + h0 + (h1 - h0) * e, C[2] + R * math.cos(a)), (C[0], C[1] + 2, C[2]), 30))
    return keys

def ins(at, d, d0, d1, f0, f1, dur=1.4):   # a close-up insert: push in along direction d toward point `at`
    n = math.sqrt(sum(x * x for x in d)); d = [x / n for x in d]
    return [(0, tuple(at[i] + d[i] * d0 for i in range(3)), at, f0), (dur, tuple(at[i] + d[i] * d1 for i in range(3)), at, f1)]

# name: [(t, camera pos, aim point, vertical fov°), ...]  — three.js axes
SHOTS = {
    'hero_in':      [(0, (-28, -2, 46), (9, 1, 0), 34), (1.0, (-19, -3, 35), (9, 1, 0), 30)],
    'ins_elbow':    ins(E, (0.45, 0.35, 0.82), 30, 21, 26, 24),
    'ins_shoulder': ins((0, 0, 0), (-0.45, 0.3, 0.84), 30, 21, 26, 24),
    'ins_hand':     ins(T, (0.5, 0.3, 0.81), 30, 21, 26, 24),
    'ins_led':      [(0, (2, 12, 26), (5, 3, 0), 26), (1.0, (16, 11, 26), (15, 2, 0), 26)],
    'ins_base':     ins((0, -3.5, 0), (-0.5, 0.2, 0.84), 28, 20, 26, 24, 1.0),
    'orbit':        orbit_keys(),
}

def b(v):   # three.js (x, y up, z) → Blender (x, -z, y up)
    return Vector((v[0], -v[2], v[1]))
def t3(v):  # Blender → three.js
    return [round(v.x, 2), round(v.z, 2), round(-v.y, 2)]

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def proxies():
    sc = bpy.context.scene
    def box(name, size, loc):
        bpy.ops.mesh.primitive_cube_add(size=1, location=b(loc)); o = bpy.context.object; o.name = name
        o.scale = (size[0], size[2], size[1]); return o
    def cyl(name, r, h, a, z_to, loc):
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=b(loc)); o = bpy.context.object; o.name = name
        if a: o.rotation_euler = a
        return o
    box('PROXY_bench', (60, 2, 30), (6, -7, 0))
    cyl('PROXY_base', 6, 1.2, None, None, (0, -5.4, 0))
    box('PROXY_tower', (4.2, 4.8, 4.2), (0, -3.6, 0))
    def link(name, a, c, w):
        mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 0); L = math.dist(a[:2], c[:2])
        o = box(name, (L, w, w), mid); o.rotation_euler = (0, -math.atan2(c[1] - a[1], c[0] - a[0]), 0); return o
    link('PROXY_upper', (0, 0, 0), E, 1.7); link('PROXY_fore', E, T, 1.4)
    for n, p in (('PROXY_shoulder', (0, 0, 0)), ('PROXY_elbow', E), ('PROXY_tip', T)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1.6, location=b(p)); bpy.context.object.name = n
    sc.render.fps = FPS

def build():
    clear(); proxies()
    sc = bpy.context.scene
    for name, keys in SHOTS.items():
        cam = bpy.data.objects.new(f'SHOT_{name}', bpy.data.cameras.new(f'SHOT_{name}'))
        aim = bpy.data.objects.new(f'AIM_{name}', None); aim.empty_display_size = 1.5
        sc.collection.objects.link(cam); sc.collection.objects.link(aim)
        cam.data.sensor_fit = 'VERTICAL'; cam.data.clip_start = 0.5; cam.data.clip_end = 5000
        tr = cam.constraints.new('TRACK_TO'); tr.target = aim; tr.track_axis = 'TRACK_NEGATIVE_Z'; tr.up_axis = 'UP_Y'
        for t, p, a, fov in keys:
            f = 1 + round(t * FPS)
            cam.location = b(p); cam.keyframe_insert('location', frame=f)
            aim.location = b(a); aim.keyframe_insert('location', frame=f)
            cam.data.angle = math.radians(fov); cam.data.keyframe_insert('lens', frame=f)
        cam['dur'] = keys[-1][0]
    os.makedirs(os.path.dirname(BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND)
    print('saved', BLEND)

def export():
    sc = bpy.context.scene
    out = {}
    for cam in [o for o in bpy.data.objects if o.name.startswith('SHOT_')]:
        name = cam.name[5:]; aim = bpy.data.objects.get(f'AIM_{name}')
        dur = float(cam.get('dur', 1.0)); n = max(2, round(dur * FPS) + 1)
        fr = []
        for i in range(n):
            sc.frame_set(1 + i)
            fov = math.degrees(cam.data.angle)
            fr.append(t3(cam.matrix_world.translation) + t3(aim.matrix_world.translation) + [round(fov, 2)])
        out[name] = {'dur': round(dur, 3), 'fps': FPS, 'f': fr}
    with open(OUT, 'w') as fh: json.dump(out, fh, separators=(',', ':'))
    print('exported', OUT, os.path.getsize(OUT), 'bytes', list(out))

def preview():
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.render.resolution_x = 480; sc.render.resolution_y = 270
    for cam in [o for o in bpy.data.objects if o.name.startswith('SHOT_')]:
        name = cam.name[5:]; dur = float(cam.get('dur', 1.0)); sc.camera = cam
        for i in range(4):
            sc.frame_set(1 + round(dur * FPS * i / 3))
            sc.render.filepath = f'/tmp/shots_{name}_{i}.png'; bpy.ops.render.render(write_still=True)

cmd = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'build'
if cmd == 'build': build(); export()
elif cmd == 'export': bpy.ops.wm.open_mainfile(filepath=BLEND); export()
elif cmd == 'preview': bpy.ops.wm.open_mainfile(filepath=BLEND); preview()
