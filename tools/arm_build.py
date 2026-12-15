"""Build Vajrabahu's arm, Mk1 to Mk4, as one GLB of named parts that slot onto the game rig's pivots.

Run: python3 tools/arm_build.py  ->  src/assets/arm.glb

Coordinates: everything is written in glTF/three.js terms (x along the link, y up, z toward the camera)
and converted to Blender's Z-up on the way in. 1 unit = 1 cm, matching the rig.

Slots (each one object, origin at its pivot):
  base       static, on the bench (y 0..1.2)
  yaw        turns with the base (y 1.2 .. 6), shoulder pivot at y = 6
  shoulder   at the shoulder pivot, pitches with it
  upperBody  link body, nominal 10 cm along +x, stretched in game to the real length
  elbow      at the elbow pivot
  foreBody   link body, nominal 10 cm, stretched
  wrist      at the wrist (gripper base / pipe end)
  finger     one jaw at its hinge, extends +x 0..2.4, pad on -y (game mirrors it for the lower jaw)
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

OUT = os.path.join(os.path.dirname(__file__), '..', 'raw', 'arm_raw.glb')
BAKE = '--no-bake' not in sys.argv


def B(x, y, z):  # glTF -> Blender
    return Vector((x, -z, y))


# ---------------------------------------------------------------- scene + materials
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

MATS = {}


def material(name, color, metal=0.0, rough=0.5, emit=None, emit_strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if emit:
        p.inputs['Emission Color'].default_value = (*emit, 1)
        p.inputs['Emission Strength'].default_value = emit_strength
    MATS[name] = m
    return m


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


material('rust', srgb('#6b4a36'), metal=0.55, rough=0.78)
material('tape', srgb('#9a9ca4'), metal=0.0, rough=0.62)
material('wood', srgb('#8a5a32'), metal=0.0, rough=0.8)
material('darksteel', srgb('#3a3d44'), metal=0.85, rough=0.45)
material('alu', srgb('#c9ced8'), metal=0.9, rough=0.45)
material('steel', srgb('#a7adb8'), metal=0.95, rough=0.38)
material('servo', srgb('#1c1e26'), metal=0.0, rough=0.45)
material('label', srgb('#2f6fd6'), metal=0.0, rough=0.4)
material('brass', srgb('#c99a3a'), metal=0.95, rough=0.3)
material('yellow', srgb('#ffc12e'), metal=0.1, rough=0.55)
material('iron', srgb('#2a2b30'), metal=0.7, rough=0.65)
material('saffron', srgb('#f26a00'), metal=0.2, rough=0.38)
material('navy', srgb('#23284a'), metal=0.2, rough=0.4)
material('led', srgb('#5fe0cf'), metal=0.0, rough=0.3, emit=srgb('#5fe0cf'), emit_strength=1.4)
material('rubber', srgb('#16171b'), metal=0.0, rough=0.85)
material('coral', srgb('#f0644a'), metal=0.0, rough=0.55)
material('wireR', srgb('#d23b2b'), metal=0.0, rough=0.5)
material('wireY', srgb('#f2c230'), metal=0.0, rough=0.5)
material('zip', srgb('#111111'), metal=0.0, rough=0.6)


# ---------------------------------------------------------------- primitive helpers (glTF coords)
PARTS = []  # objects of the slot being built


def _finish(obj, mat, bevel=0.0, seg=2):
    obj.data.materials.append(MATS[mat])
    if bevel > 0:
        mod = obj.modifiers.new('bev', 'BEVEL')
        mod.width = bevel
        mod.segments = seg
        mod.limit_method = 'ANGLE'
    PARTS.append(obj)
    return obj


def box(c, s, mat, bevel=0.12, seg=2, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(*c))
    o = bpy.context.active_object
    o.scale = (s[0], s[2], s[1])
    if rot:  # rotation about glTF z (the hinge axis) in degrees
        o.rotation_euler = (0, math.radians(rot), 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _finish(o, mat, bevel, seg)


def cyl(c, r, length, axis, mat, verts=24, bevel=0.06, seg=1, r2=None):
    """Cylinder centred at c, along glTF axis 'x' | 'y' | 'z'."""
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=length, location=B(*c))
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=r2, depth=length, location=B(*c))
    o = bpy.context.active_object
    if axis == 'x':
        o.rotation_euler = (0, math.radians(90), 0)
    elif axis == 'z':
        o.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _finish(o, mat, bevel, seg)


def torus(c, R, r, axis, mat, maj=28, mnr=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mnr, location=B(*c))
    o = bpy.context.active_object
    if axis == 'x':
        o.rotation_euler = (0, math.radians(90), 0)
    elif axis == 'z':
        o.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _finish(o, mat)


def hexnut(c, r, t, axis, mat='steel'):
    return cyl(c, r, t, axis, mat, verts=6, bevel=0.04)


def bolt_ring(cy, R, n, r=0.22, axis='y', mat='steel'):
    for i in range(n):
        a = i / n * math.tau
        hexnut((math.cos(a) * R, cy, math.sin(a) * R), r, 0.18, axis, mat)


def tube_path(points, r, mat, verts=8):
    """A cable through glTF points (a curve converted to mesh)."""
    cu = bpy.data.curves.new('cable', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = 2
    cu.resolution_u = 6
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = B(*p)
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('cable', cu)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.active_object
    return _finish(o, mat)


def slot(name):
    """Join everything built since the last slot into one object named `name`, origin at 0."""
    global PARTS
    for o in PARTS:
        for m in o.modifiers:
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in PARTS:
        o.select_set(True)
    bpy.context.view_layer.objects.active = PARTS[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')   # pivot at the slot origin, not the first piece
    o.name = name
    o.data.name = name
    bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
    PARTS = []
    return o


# ================================================================ MK1: scrap-built
# base: a plank with a bicycle sprocket for a turntable
box((0, 0.35, 0), (13, 0.7, 11), 'wood', bevel=0.15)
for x in (-5.4, 5.4):
    for z in (-4.2, 4.2):
        hexnut((x, 0.75, z), 0.32, 0.14, 'y', 'darksteel')
cyl((0, 0.85, 0), 4.6, 0.3, 'y', 'darksteel', verts=40)
for i in range(36):  # sprocket teeth
    a = i / 36 * math.tau
    box((math.cos(a) * 4.85, 0.85, math.sin(a) * 4.85), (0.5, 0.3, 0.32), 'darksteel', bevel=0.04, rot=None)
cyl((0, 1.05, 0), 1.6, 0.2, 'y', 'rust')
slot('mk1_base')

# yaw: vertical pipe, a tee fitting at the top, tape and zip ties
cyl((0, 3.3, 0), 1.0, 4.2, 'y', 'rust', verts=20)
torus((0, 2.2, 0), 1.03, 0.16, 'y', 'tape')
torus((0, 2.6, 0), 1.03, 0.16, 'y', 'tape')
cyl((0, 6.0, 0), 1.25, 3.0, 'z', 'rust', verts=20)  # tee crossbar along the hinge axis
cyl((0, 5.0, 0), 1.25, 1.0, 'y', 'rust', verts=20)
torus((0, 6.0, 1.2), 1.28, 0.12, 'z', 'zip')
slot('mk1_yaw')

# shoulder: a bolt through the tee, hex nuts, a hose clamp holding the pipe on
cyl((0, 0, 0), 0.45, 4.4, 'z', 'steel', verts=12)
hexnut((0, 0, 2.15), 0.75, 0.45, 'z')
hexnut((0, 0, -2.15), 0.75, 0.45, 'z')
torus((1.6, 0, 0), 0.98, 0.18, 'x', 'steel')
box((1.6, 1.0, 0), (0.7, 0.4, 0.5), 'steel', bevel=0.05)
slot('mk1_shoulder')

# upper body: the 20 cm pipe (nominal 10, stretched), tape wraps near the middle
cyl((5, 0, 0), 0.85, 10, 'x', 'rust', verts=20)
torus((4.2, 0, 0), 0.88, 0.14, 'x', 'tape')
torus((4.6, 0, 0), 0.88, 0.14, 'x', 'tape')
slot('mk1_upperBody')

# wrist: pipe end cap and a coral rubber bumper as the "tip"
cyl((0.0, 0, 0), 1.05, 0.9, 'x', 'rust', verts=20)          # end cap over the pipe end at 20 cm
cyl((0.6, 0, 0), 0.95, 0.4, 'x', 'coral', verts=20, bevel=0.15, seg=2)  # thin rubber tip: reach stays 20 cm
torus((0.0, 0, 0), 1.06, 0.12, 'x', 'zip')
slot('mk1_wrist')

# ================================================================ shared servo builder
def servo(cx, size=(3.4, 3.8, 2.4), horn=1.45, label=True):
    """A hobby servo: body, mounting tabs, output horn on the +z face (the hinge axis)."""
    sx, sy, sz = size
    box((cx, 0, 0), (sx, sy, sz), 'servo', bevel=0.18, seg=3)
    box((cx, sy / 2 + 0.25, 0), (sx * 1.35, 0.25, sz * 0.9), 'servo', bevel=0.06)
    box((cx, -sy / 2 - 0.25, 0), (sx * 1.35, 0.25, sz * 0.9), 'servo', bevel=0.06)
    for y in (sy / 2 + 0.25, -sy / 2 - 0.25):
        for x in (cx - sx * 0.55, cx + sx * 0.55):
            hexnut((x, y + 0.2, 0), 0.18, 0.12, 'y')
    if label:
        box((cx, 0, -sz / 2 - 0.02), (sx * 0.7, sy * 0.45, 0.05), 'label', bevel=0.0)
    cyl((0, 0, sz / 2 + 0.25), 0.55, 0.5, 'z', 'brass', verts=16)           # output spline
    cyl((0, 0, sz / 2 + 0.55), horn, 0.18, 'z', 'alu', verts=28, bevel=0.04)  # round horn
    for i in range(4):
        a = i / 4 * math.tau + 0.4
        hexnut((math.cos(a) * horn * 0.65, math.sin(a) * horn * 0.65, sz / 2 + 0.7), 0.14, 0.1, 'z')
    tube_path([(cx - sx / 2, -0.6, 0.4), (cx - sx / 2 - 1.0, -1.4, 0.6), (cx - sx / 2 - 1.8, -2.6, 0.2)], 0.14, 'wireR')
    tube_path([(cx - sx / 2, -0.6, 0.0), (cx - sx / 2 - 1.0, -1.5, 0.1), (cx - sx / 2 - 1.8, -2.7, -0.3)], 0.14, 'wireY')


def steel_turntable(mat_top='alu', ring=None):
    cyl((0, 0.6, 0), 6.0, 1.2, 'y', 'darksteel', verts=48, bevel=0.15, seg=2)
    cyl((0, 1.25, 0), 5.2, 0.1, 'y', mat_top, verts=48, bevel=0.02)
    bolt_ring(1.32, 4.6, 12)
    if ring:
        torus((0, 1.25, 0), 5.75, 0.12, 'y', ring, maj=48)


def bracket_tower(h0=1.2, h1=7.0, w=2.6, mat='alu'):
    cyl((0, h0 + 0.45, 0), 2.7, 0.9, 'y', mat, verts=32, bevel=0.1)
    for z in (w, -w):
        box((0, (h0 + h1) / 2 + 0.2, z), (3.6, h1 - h0, 0.35), mat, bevel=0.1)
        cyl((0, 6.0, z), 1.0, 0.4, 'z', 'steel', verts=20)  # bearing boss at the hinge
    box((0, h0 + 1.1, 0), (3.6, 0.35, 2 * w), mat, bevel=0.08)


def rails(h, gap, thick, mat, length=10):
    for z in (gap, -gap):
        box((length / 2, 0, z), (length, h, thick), mat, bevel=0.08)
    box((length / 2, -h / 2 + 0.2, 0), (length * 0.96, 0.25, 2 * gap), mat, bevel=0.05)  # spine


# ================================================================ MK2: first real joints
steel_turntable()
slot('mk2_base')
bracket_tower()
slot('mk2_yaw')
servo(-0.6)
slot('mk2_shoulder')
rails(1.9, 1.0, 0.28, 'alu')
for x in (1.5, 8.5):
    cyl((x, 0, 0), 0.18, 2.4, 'z', 'steel', verts=8)
slot('mk2_upperBody')
servo(-0.4, size=(3.0, 3.2, 2.1), horn=1.2)
slot('mk2_elbow')
rails(1.6, 0.85, 0.25, 'alu')
slot('mk2_foreBody')
box((0.4, 0, 0), (1.4, 2.8, 2.4), 'alu', bevel=0.15)
box((-0.5, 0, 0), (0.6, 2.0, 1.8), 'servo', bevel=0.1)
slot('mk2_wrist')
box((1.2, 0, 0), (2.4, 0.45, 1.5), 'alu', bevel=0.1)
box((1.5, -0.3, 0), (1.6, 0.18, 1.3), 'rubber', bevel=0.05)
slot('mk2_finger')

# ================================================================ MK3: reinforced shoulder
steel_turntable(ring='yellow')
slot('mk3_base')
bracket_tower(mat='yellow')
slot('mk3_yaw')
servo(-0.8, size=(4.2, 4.6, 2.9), horn=1.8)
def plate(pts, z, t, mat):
    """A flat plate in the xy plane (the arm's swing plane), thickness t along z."""
    me = bpy.data.meshes.new('plate'); bm = bmesh.new()
    top = [bm.verts.new(B(x, y, z + t / 2)) for x, y in pts]
    bot = [bm.verts.new(B(x, y, z - t / 2)) for x, y in pts]
    bm.faces.new(top); bm.faces.new(list(reversed(bot)))
    n = len(pts)
    for i in range(n):
        bm.faces.new([top[i], top[(i + 1) % n], bot[(i + 1) % n], bot[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('plate', me); bpy.context.collection.objects.link(o)
    return _finish(o, mat, 0.05)


for z in (1.9, -1.9):  # gusset plates bracing the shoulder into the upper link
    plate([(-1.6, -2.2), (5.5, -0.7), (5.5, 0.7), (-1.6, 2.2)], z, 0.3, 'yellow')
    for x, y in ((-0.6, 1.3), (-0.6, -1.3), (4.6, 0)):
        hexnut((x, y, z * 1.1), 0.22, 0.14, 'z')
box((-4.4, -0.3, 0), (2.6, 2.6, 2.6), 'iron', bevel=0.25, seg=3)  # counterweight
for z in (0.9, -0.9):
    cyl((-4.4, 1.05, z), 0.3, 0.2, 'y', 'steel', verts=6)
slot('mk3_shoulder')
rails(2.3, 1.05, 0.36, 'yellow')
for x in (1.5, 5, 8.5):
    cyl((x, 0, 0), 0.2, 2.5, 'z', 'steel', verts=8)
slot('mk3_upperBody')
servo(-0.4, size=(3.0, 3.2, 2.1), horn=1.2)
slot('mk3_elbow')
rails(1.7, 0.9, 0.28, 'alu')
slot('mk3_foreBody')
box((0.4, 0, 0), (1.4, 2.8, 2.4), 'alu', bevel=0.15)
box((-0.5, 0, 0), (0.6, 2.0, 1.8), 'servo', bevel=0.1)
slot('mk3_wrist')
box((1.2, 0, 0), (2.4, 0.45, 1.5), 'alu', bevel=0.1)
box((1.5, -0.3, 0), (1.6, 0.18, 1.3), 'rubber', bevel=0.05)
slot('mk3_finger')

# ================================================================ MK4: Vajrabahu's hero arm
steel_turntable(mat_top='navy', ring='led')
cyl((0, 0.15, 0), 6.4, 0.3, 'y', 'saffron', verts=48, bevel=0.08)
slot('mk4_base')
cyl((0, 2.0, 0), 2.9, 1.6, 'y', 'navy', verts=40, bevel=0.15)
box((0, 4.2, 0), (4.4, 3.4, 4.6), 'saffron', bevel=0.6, seg=4)
box((-2.25, 4.2, 0), (0.15, 2.2, 3.0), 'navy', bevel=0.05)
for z in (1.6, -1.6):
    box((2.28, 4.0, z), (0.1, 1.6, 0.18), 'led', bevel=0.0)
slot('mk4_yaw')
cyl((0, 0, 0), 2.7, 4.6, 'z', 'saffron', verts=40, bevel=0.3, seg=3)
for z in (2.4, -2.4):
    cyl((0, 0, z), 2.2, 0.3, 'z', 'navy', verts=40, bevel=0.06)
    torus((0, 0, z * 1.07), 1.5, 0.1, 'z', 'led', maj=40)
    hexnut((0, 0, z * 1.1), 0.5, 0.25, 'z', 'steel')
slot('mk4_shoulder')
box((5, 0, 0), (10, 2.2, 2.0), 'saffron', bevel=0.45, seg=3)
box((5, 1.12, 0), (8.6, 0.08, 0.7), 'navy', bevel=0.0)
box((5, 0.2, 1.02), (7.0, 0.4, 0.06), 'led', bevel=0.0)
cyl((5, -1.3, 0.4), 0.32, 9.6, 'x', 'rubber', verts=10)
slot('mk4_upperBody')
cyl((0, 0, 0), 2.15, 3.9, 'z', 'saffron', verts=40, bevel=0.25, seg=3)
for z in (2.0, -2.0):
    cyl((0, 0, z), 1.7, 0.26, 'z', 'navy', verts=40, bevel=0.05)
    torus((0, 0, z * 1.08), 1.15, 0.09, 'z', 'led', maj=36)
slot('mk4_elbow')
box((5, 0, 0), (10, 1.8, 1.7), 'saffron', bevel=0.4, seg=3)
box((5, 0.92, 0), (8.6, 0.08, 0.6), 'navy', bevel=0.0)
cyl((5, -1.05, 0.35), 0.28, 9.6, 'x', 'rubber', verts=10)
slot('mk4_foreBody')
box((0.2, 0, 0), (1.8, 3.0, 2.6), 'navy', bevel=0.35, seg=3)
box((0.3, 0, 1.32), (1.2, 2.0, 0.08), 'saffron', bevel=0.02)
cyl((-0.9, 0, 0), 1.2, 0.6, 'x', 'saffron', verts=28, bevel=0.1)
slot('mk4_wrist')
box((1.0, 0, 0), (2.0, 0.55, 1.6), 'saffron', bevel=0.2, seg=3)
box((2.2, -0.2, 0), (0.6, 0.9, 1.6), 'navy', bevel=0.2, seg=2)
box((1.3, -0.33, 0), (1.8, 0.16, 1.3), 'rubber', bevel=0.05)
slot('mk4_finger')

# ---------------------------------------------------------------- AO bake into vertex colours
objs = [o for o in bpy.data.objects if o.type == 'MESH']
print('slots', len(objs), 'tris', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs))
if BAKE:
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 24
    for o in objs:
        for other in objs:
            other.hide_render = other is not o
        if not o.data.color_attributes.get('AO'):
            o.data.color_attributes.new('AO', 'BYTE_COLOR', 'CORNER')
        o.data.color_attributes.active_color = o.data.color_attributes['AO']
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o in objs:
        o.hide_render = False

bpy.ops.export_scene.gltf(
    filepath=os.path.abspath(OUT), export_format='GLB', use_selection=False,
    export_apply=True, export_texcoords=False, export_normals=True,
    export_vertex_color='ACTIVE' if BAKE else 'NONE', export_all_vertex_colors=False,
    export_yup=True, export_materials='EXPORT')
print('wrote', os.path.abspath(OUT), os.path.getsize(OUT))
