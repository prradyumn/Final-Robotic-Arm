"""Lohdaitya, the demolition robot, as a rigged 3D model.

  blender -b -P tools/world/loh.py -- build     -> raw/world/loh.blend + src/assets/lohdaitya.glb
  blender -b -P tools/world/loh.py -- preview   -> /tmp/loh_*.png (front 3/4, side, back, low hero)

Modelled from the painted character (src/assets/lohdaitya_cut.webp): a rust-maroon riveted mech with a
faceted chest, a small head set into its upper left with one red eye, box pauldrons, a three-fingered saw
claw on the right arm, a smaller hand on the left, piston-braced legs on block feet, two crane booms and
two smokestacks on the back.

Built in Blender units with the body 10 tall (Z up, front is -Y); the game scales it to centimetres.
Every part follows exactly one bone (a mech is rigid), so the whole robot is one skinned mesh with two
materials: the baked body (albedo + roughness/metal atlas) and the emissive eye.
Clips: fall, land, rise, idle, walk.
"""
import math
import os
import random
import sys

import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

ARGV = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODE = ARGV[0] if ARGV else 'preview'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'raw', 'world')
os.makedirs(RAW, exist_ok=True)
rnd = random.Random(11)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.render.fps = 30

# ---------------------------------------------------------------- materials (procedural, baked later)
def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)


def _mix(nt, fac, a, b):
    m = nt.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'
    ins = {s.identifier: s for s in m.inputs}
    for sock, v in (('A_Color', a), ('B_Color', b)):
        if isinstance(v, tuple): ins[sock].default_value = v
        else: nt.links.new(v, ins[sock])
    if isinstance(fac, float): ins['Factor_Float'].default_value = fac
    else: nt.links.new(fac, ins['Factor_Float'])
    return [s for s in m.outputs if s.identifier == 'Result_Color'][0]


def _noise(nt, scale, detail=6.0, rough=0.55, stretch=(1, 1, 1)):
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    nt.links.new(mp.outputs['Vector'], n.inputs['Vector'])
    return n.outputs['Fac']


def _ramp(nt, inp, a, b):
    r = nt.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = a; r.inputs['From Max'].default_value = b
    nt.links.new(inp, r.inputs['Value'])
    return r.outputs['Result']


def _math(nt, op, a, b):
    m = nt.nodes.new('ShaderNodeMath'); m.operation = op
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)): m.inputs[i].default_value = v
        else: nt.links.new(v, m.inputs[i])
    return m.outputs[0]


MATS = {}


def surface(name, base, base2, wear, rust=None, rough=(0.7, 0.45), metal=(0.3, 0.9), grime=0.55, noise=3.0, streaks=True):
    """A painted/metal surface. Two outputs are wired at bake time: albedo (with AO and grime) and ORM."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    # paint: two tones broken up by noise
    col = _mix(nt, _ramp(nt, _noise(nt, noise, 8), 0.35, 0.65), srgb(base), srgb(base2))
    if rust:   # rust blooms in patches, and runs down in streaks
        patch = _ramp(nt, _noise(nt, 1.4, 10, 0.6), 0.55, 0.68)
        col = _mix(nt, patch, col, srgb(rust))
        spots = _ramp(nt, _noise(nt, 6, 8, 0.7), 0.66, 0.74)
        col = _mix(nt, _math(nt, 'MULTIPLY', spots, 0.8), col, srgb('#7a3c1e'))
        if streaks:
            st = _ramp(nt, _noise(nt, 2.5, 4, 0.5, stretch=(6, 6, 0.35)), 0.58, 0.75)
            col = _mix(nt, _math(nt, 'MULTIPLY', st, 0.7), col, srgb(rust))
    # edge wear: convex edges show bare metal
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    chip = _math(nt, 'MULTIPLY', _ramp(nt, geo.outputs['Pointiness'], 0.51, 0.56), _ramp(nt, _noise(nt, 14, 6), 0.3, 0.55))
    col = _mix(nt, chip, col, srgb(wear))
    # ambient occlusion and grime in the creases
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.samples = 24; ao.inputs['Distance'].default_value = 0.9
    aof = _ramp(nt, ao.outputs['AO'], 0.0, 1.0)
    shade = _math(nt, 'ADD', _math(nt, 'MULTIPLY', aof, 1 - (1 - grime)), 1 - grime)  # grime..1
    mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
    ins = {s.identifier: s for s in mul.inputs}
    ins['Factor_Float'].default_value = 1.0
    nt.links.new(col, ins['A_Color'])
    cs = nt.nodes.new('ShaderNodeCombineColor')
    for k in range(3): nt.links.new(shade, cs.inputs[k])
    nt.links.new(cs.outputs[0], ins['B_Color'])
    albedo = [s for s in mul.outputs if s.identifier == 'Result_Color'][0]
    # roughness / metal follow the wear
    r = _math(nt, 'ADD', _math(nt, 'MULTIPLY', chip, rough[1] - rough[0]), rough[0])
    mt = _math(nt, 'ADD', _math(nt, 'MULTIPLY', chip, metal[1] - metal[0]), metal[0])
    orm = nt.nodes.new('ShaderNodeCombineColor')
    orm.inputs[0].default_value = 1.0
    nt.links.new(r, orm.inputs[1]); nt.links.new(mt, orm.inputs[2])
    nt.links.new(albedo, em.inputs['Color'])
    m['albedo'] = True
    MATS[name] = (m, em, albedo, orm.outputs[0])
    return m


paint = surface('paint', '#5a221d', '#6c2a22', '#93786a', rust='#3e2216', rough=(0.72, 0.42), metal=(0.25, 0.85), grime=0.7)
paint2 = surface('paint2', '#4c1e1a', '#5d2520', '#876e62', rust='#381f17', rough=(0.75, 0.45), metal=(0.25, 0.85), grime=0.65, noise=5)
dark = surface('dark', '#1c1c1f', '#28282b', '#77736d', rust='#2e2219', rough=(0.6, 0.4), metal=(0.75, 0.95), grime=0.7, streaks=False)
steel = surface('steel', '#6b6964', '#807d76', '#b5b1a8', rust=None, rough=(0.38, 0.3), metal=(0.95, 1.0), grime=0.65)
rubber = surface('rubber', '#141414', '#1c1b1a', '#3a3835', rust=None, rough=(0.9, 0.8), metal=(0.0, 0.1), grime=0.6)
eye_m = bpy.data.materials.new('loh_eye'); eye_m.use_nodes = True
_e = eye_m.node_tree.nodes.get('Principled BSDF')
_e.inputs['Base Color'].default_value = srgb('#ff3b2a'); _e.inputs['Emission Color'].default_value = srgb('#ff3b2a'); _e.inputs['Emission Strength'].default_value = 12

# ---------------------------------------------------------------- geometry helpers
PARTS = []   # (object, bone)


def _obj(name, bm, mat, bone):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    o.data.materials.append(mat)
    PARTS.append((o, bone))
    return o


def _bevel(bm, w, seg=2, angle=30):
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle)]
    if w > 0 and edges:
        bmesh.ops.bevel(bm, geom=edges, offset=w, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)


def box(c, s, mat, bone, bevel=0.05, rot=(0, 0, 0), seg=2, taper=None):
    """Box at centre c with size s; optional taper=(sx, sy) scales the top face (+Z)."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        if taper and v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
        v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
    _bevel(bm, bevel, seg)
    R = Euler(rot).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(c)) @ R, verts=bm.verts)
    return _obj('box', bm, mat, bone)


def hull(points, mat, bone, bevel=0.05, seg=2):
    bm = bmesh.new()
    for p in points: bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _bevel(bm, bevel, seg)
    return _obj('hull', bm, mat, bone)


def _orient(a, b):
    a, b = Vector(a), Vector(b)
    d = b - a
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return a, b, d, q


def cyl(a, b, r, mat, bone, verts=16, r2=None, bevel=0.0):
    """Cylinder from point a to point b."""
    a, b, d, q = _orient(a, b)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    _bevel(bm, bevel, 1, 40)
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4(), verts=bm.verts)
    return _obj('cyl', bm, mat, bone)


def beam(a, b, w, dpt, mat, bone, bevel=0.05, up=(0, -1, 0), taper=1.0):
    """A box running from a to b, w wide (x-ish) and dpt deep (along `up`, default the front)."""
    a, b = Vector(a), Vector(b)
    d = (b - a)
    z = d.normalized(); y = Vector(up); y = (y - z * y.dot(z)).normalized(); x = y.cross(z)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1.0
        v.co = Vector((v.co.x * w * k, v.co.y * dpt * k, v.co.z * d.length))
    _bevel(bm, bevel, 2)
    M = Matrix((x, y, z)).transposed().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ M, verts=bm.verts)
    return _obj('beam', bm, mat, bone)


def gear(c, r, thick, axis, mat, bone, teeth=14, hub=None):
    """A toothed disc around `axis` ('X' or 'Y' or 'Z'), plus a hub cap."""
    bm = bmesh.new()
    n = teeth * 2
    ring = []
    for i in range(n * 2):
        a = i / (n * 2) * math.tau
        rr = r if (i // 2) % 2 == 0 else r * 0.86
        ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, -thick / 2)))
    f = bm.faces.new(ring)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    R = {'X': Euler((0, math.pi / 2, 0)), 'Y': Euler((math.pi / 2, 0, 0)), 'Z': Euler((0, 0, 0))}[axis].to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(c)) @ R, verts=bm.verts)
    o = _obj('gear', bm, mat, bone)
    ax = {'X': Vector((1, 0, 0)), 'Y': Vector((0, 1, 0)), 'Z': Vector((0, 0, 1))}[axis]
    h = hub or r * 0.45
    cyl(Vector(c) - ax * (thick * 0.9), Vector(c) + ax * (thick * 0.9), h, steel, bone, 14, bevel=0.02)
    return o


def rivets(a, b, n, normal, bone, r=0.055, mat=None):
    a, b, nrm = Vector(a), Vector(b), Vector(normal).normalized()
    for i in range(n):
        p = a.lerp(b, (i + 0.5) / n)
        cyl(p - nrm * 0.02, p + nrm * 0.05, r, mat or dark, bone, 8, r2=r * 0.6)


def piston(a, b, r, bone, sleeve=0.55):
    a, b = Vector(a), Vector(b)
    m = a.lerp(b, sleeve)
    cyl(a, m, r, dark, bone, 12, bevel=0.015)
    cyl(m - (m - a) * 0.15, b, r * 0.55, steel, bone, 10)
    cyl(a - (b - a).normalized() * 0.08, a + (b - a).normalized() * 0.08, r * 1.35, dark, bone, 10)


def lattice(a, b, w, bone, bays=7):
    """A crane boom: four chords and zig-zag bracing."""
    a, b = Vector(a), Vector(b)
    z = (b - a).normalized(); x = z.cross(Vector((0, 1, 0)) if abs(z.y) < 0.9 else Vector((1, 0, 0))).normalized(); y = z.cross(x)
    corners = [(x + y), (x - y), (-x - y), (-x + y)]
    for c in corners:
        cyl(a + c * w * 0.5, b + c * w * 0.3, 0.045, paint2, bone, 6)
    for i in range(bays):
        t0, t1 = i / bays, (i + 1) / bays
        p0, p1 = a.lerp(b, t0), a.lerp(b, t1)
        k0, k1 = 0.5 - 0.2 * t0, 0.5 - 0.2 * t1
        for j in range(4):
            c0, c1 = corners[j], corners[(j + 1) % 4]
            cyl(p0 + c0 * w * k0, p1 + c1 * w * k1, 0.03, paint2, bone, 5)


# ---------------------------------------------------------------- the robot (rest pose)
S = {'R': -1, 'L': 1}

# pelvis + waist
hull([(x, y, z) for x in (-1.3, 1.3) for y in (-0.9, 0.9) for z in (4.95, 5.6)] + [(x, -1.05, z) for x in (-0.9, 0.9) for z in (5.0, 5.5)], paint, 'pelvis', 0.08)
hull([(-0.55, -1.0, 5.1), (0.55, -1.0, 5.1), (-0.35, -1.2, 4.55), (0.35, -1.2, 4.55), (-0.55, -0.5, 5.1), (0.55, -0.5, 5.1), (-0.35, -0.6, 4.55), (0.35, -0.6, 4.55)], paint2, 'pelvis', 0.05)
rivets((-0.45, -1.22, 4.95), (0.45, -1.22, 4.95), 4, (0, -1, 0), 'pelvis')
for i, (w, z) in enumerate([(1.9, 5.72), (1.7, 5.95), (1.55, 6.18)]):
    box((0, 0.05, z), (w, 1.5, 0.2), dark, 'spine', 0.04)
    box((0, 0.05, z + 0.11), (w * 0.86, 1.3, 0.06), steel, 'spine', 0.0)
for sx in (-1, 1):
    piston((sx * 0.75, -0.55, 5.45), (sx * 0.95, -0.7, 6.55), 0.11, 'spine')
cyl((0, 0.05, 5.6), (0, 0.05, 6.5), 0.55, dark, 'spine', 16)

# chest: a faceted armoured shell, wider at the shoulders, chamfered below
def ring(y, k, dz=0.0):
    pts = [(-1.55, 8.75), (1.55, 8.75), (2.2, 8.3), (2.25, 7.3), (1.6, 6.45), (0.95, 6.25), (-0.95, 6.25), (-1.6, 6.45), (-2.25, 7.3), (-2.2, 8.3)]
    return [(x * k, y, 7.5 + (z - 7.5) * k + dz) for x, z in pts]

hull(ring(-1.1, 1.0) + ring(-1.55, 0.84) + ring(1.0, 1.0) + ring(1.45, 0.8), paint, 'chest', 0.1, 2)
# raised front plates with seams and rivets
box((-0.75, -1.6, 7.85), (1.3, 0.12, 1.15), paint2, 'chest', 0.04, rot=(0, 0, 0))
box((0.0, -1.58, 6.85), (2.2, 0.12, 0.55), paint2, 'chest', 0.04)
rivets((-1.35, -1.68, 8.38), (-0.15, -1.68, 8.38), 5, (0, -1, 0), 'chest')
rivets((-1.35, -1.68, 7.32), (-0.15, -1.68, 7.32), 5, (0, -1, 0), 'chest')
rivets((-1.0, -1.66, 6.62), (1.0, -1.66, 6.62), 7, (0, -1, 0), 'chest')
for (a, b) in (((-1.55, -1.57, 7.3), (1.55, -1.57, 7.3)), ((0.15, -1.57, 6.3), (0.15, -1.57, 8.7))):
    beam(a, b, 0.05, 0.04, dark, 'chest', 0.0)
# vent slats (upper left) and a round port (lower centre)
box((-0.75, -1.67, 7.9), (0.7, 0.04, 0.42), dark, 'chest', 0.01)
for i in range(4):
    box((-0.75, -1.7, 7.75 + i * 0.1), (0.66, 0.05, 0.035), steel, 'chest', 0.0)
cyl((-0.05, -1.62, 7.05), (-0.05, -1.78, 7.05), 0.26, dark, 'chest', 18, bevel=0.02)
for i in range(3):
    box((-0.05, -1.79, 6.95 + i * 0.1), (0.36, 0.03, 0.03), steel, 'chest', 0.0)
# side and top armour
for sx in (-1, 1):
    box((sx * 2.05, 0.0, 7.75), (0.35, 1.9, 1.2), paint2, 'chest', 0.05, rot=(0, sx * -0.12, 0))
    rivets((sx * 2.25, -0.85, 8.25), (sx * 2.25, 0.85, 8.25), 6, (sx, 0, 0), 'chest')
box((0, 0.1, 8.82), (2.9, 2.1, 0.18), paint2, 'chest', 0.05)
# back: engine hump with vents
box((0, 1.55, 7.6), (2.4, 0.7, 1.7), paint2, 'chest', 0.08)
for i in range(5):
    box((0, 1.92, 7.05 + i * 0.25), (1.9, 0.06, 0.08), dark, 'chest', 0.0)
# smokestacks
for (x, y, r, top) in ((-0.75, 1.05, 0.2, 9.95), (0.35, 1.25, 0.16, 9.6)):
    cyl((x, y, 8.6), (x, y, top), r, dark, 'chest', 14, bevel=0.02)
    cyl((x, y, top - 0.12), (x, y, top + 0.05), r * 1.3, steel, 'chest', 14)
    cyl((x, y, 8.95), (x, y, 9.1), r * 1.25, paint2, 'chest', 14)

# head: a helmet set into the chest's upper left, rising above its top line, one red eye
HC = Vector((1.05, -1.5, 8.55))
hull([HC + Vector((x, y, z)) for x in (-0.72, 0.72) for y in (-0.62, 0.6) for z in (-0.55, 0.5)]
     + [HC + Vector((x, -0.75, z)) for x in (-0.55, 0.55) for z in (-0.35, 0.3)], paint, 'head', 0.1)
box(HC + Vector((0, 0.05, 0.55)), (1.5, 1.3, 0.16), paint2, 'head', 0.05)        # brow plate
box(HC + Vector((0, -0.7, -0.4)), (1.2, 0.18, 0.3), paint2, 'head', 0.04)        # jaw plate
box(HC + Vector((-0.28, -0.79, 0.05)), (0.5, 0.06, 0.16), dark, 'head', 0.02)    # visor slit
for i in range(3):
    box(HC + Vector((-0.25, -0.82, -0.42 + i * 0.08)), (0.62, 0.04, 0.03), dark, 'head', 0.0)
for sx in (-1, 1):
    box(HC + Vector((sx * 0.78, 0, -0.05)), (0.14, 0.9, 0.7), dark, 'head', 0.03)  # cheek vents
EYE_C = tuple(HC + Vector((0.3, -0.86, 0.02)))
cyl(Vector(EYE_C) + Vector((0, 0.12, 0)), Vector(EYE_C) + Vector((0, -0.04, 0)), 0.3, dark, 'head', 20, bevel=0.02)   # socket
cyl(Vector(EYE_C) + Vector((0, 0.1, 0)), Vector(EYE_C) + Vector((0, -0.07, 0)), 0.2, eye_m, 'head', 20)
cyl(HC + Vector((-0.4, 0.2, 0.6)), HC + Vector((-0.4, 0.2, 1.0)), 0.06, steel, 'head', 8)   # antenna stub
rivets(HC + Vector((-0.6, -0.68, 0.42)), HC + Vector((0.6, -0.68, 0.42)), 5, (0, -1, 0), 'head')

# arms
for side, sx in S.items():
    sh = Vector((sx * 2.6, 0.0, 7.85))
    el = Vector((sx * 3.35, -0.05, 6.25))
    # shoulder: gear joint and a big layered box pauldron
    gear(sh + Vector((-sx * 0.05, 0, -0.35)), 0.78, 0.45, 'X', dark, f'upperarm.{side}', 18)
    hull([(sh.x + sx * dx, dy, sh.z + dz) for dx in (-0.65, 0.95) for dy in (-1.15, 1.1) for dz in (0.1, 1.05)]
         + [(sh.x + sx * 1.15, dy, sh.z - 0.3) for dy in (-1.0, 0.95)] + [(sh.x - sx * 0.7, dy, sh.z - 0.15) for dy in (-1.0, 1.0)],
         paint, f'upperarm.{side}', 0.1)
    box((sh.x + sx * 1.15, -0.05, sh.z - 0.15), (0.3, 1.9, 1.3), paint2, f'upperarm.{side}', 0.05)
    rivets((sh.x - sx * 0.4, -1.2, sh.z + 0.95), (sh.x + sx * 0.8, -1.2, sh.z + 0.95), 5, (0, -1, 0), f'upperarm.{side}')
    rivets((sh.x + sx * 1.32, -0.8, sh.z - 0.1), (sh.x + sx * 1.32, 0.8, sh.z - 0.1), 5, (sx, 0, 0), f'upperarm.{side}')
    # upper arm: dark core, armour shell, a piston
    cyl(sh, el, 0.42, dark, f'upperarm.{side}', 14)
    beam(sh.lerp(el, 0.3), sh.lerp(el, 0.82), 1.0, 1.1, paint2, f'upperarm.{side}', 0.07)
    piston(sh + Vector((0, -0.55, -0.4)), el + Vector((0, -0.5, 0.2)), 0.1, f'upperarm.{side}')
    gear(el, 0.62, 0.95, 'X', dark, f'forearm.{side}', 16)

# right forearm: the heavy claw arm
fa = Vector((-3.5, -0.1, 5.0))
box(fa, (1.85, 2.1, 2.3), paint, 'forearm.R', 0.12, taper=(1.0, 1.06))
box(fa + Vector((-0.95, 0, 0.1)), (0.2, 1.85, 1.9), paint2, 'forearm.R', 0.05)
box(fa + Vector((0, -1.08, 0.35)), (1.4, 0.15, 1.0), paint2, 'forearm.R', 0.04)
rivets(fa + Vector((-0.6, -1.17, 0.8)), fa + Vector((0.6, -1.17, 0.8)), 5, (0, -1, 0), 'forearm.R')
rivets(fa + Vector((-0.6, -1.17, -0.1)), fa + Vector((0.6, -1.17, -0.1)), 5, (0, -1, 0), 'forearm.R')
rivets(fa + Vector((-1.06, -0.8, 0.95)), fa + Vector((-1.06, 0.8, 0.95)), 6, (-1, 0, 0), 'forearm.R')
for dx in (-0.45, 0.45):
    piston(fa + Vector((dx, -0.85, -0.7)), Vector((-3.5 + dx * 0.8, -0.6, 3.7)), 0.12, 'forearm.R')
# claw hub and three saw-toothed fingers
HUB = Vector((-3.5, -0.05, 3.55))
cyl(HUB + Vector((0, 0, 0.35)), HUB - Vector((0, 0, 0.18)), 0.85, dark, 'hand.R', 18, bevel=0.03)
gear(HUB + Vector((0, 0, 0.08)), 0.95, 0.14, 'Z', steel, 'hand.R', 20, hub=0.35)
CLAW = []
for i, ang in enumerate((-110, 10, 130)):   # degrees around the hub; 0 = +X
    a = math.radians(ang)
    d = Vector((math.cos(a), math.sin(a), 0))
    base = HUB + d * 0.6 + Vector((0, 0, -0.18))
    k1 = base + d * 0.55 + Vector((0, 0, -1.0))
    tip = k1 - d * 0.5 + Vector((0, 0, -0.95))
    CLAW.append((i, d, base, k1, tip))
    bn = f'claw{i}.R'
    gear(base, 0.2, 0.25, 'X' if abs(d.x) < 0.5 else 'Y', dark, bn, 8)
    beam(base, k1, 0.5, 0.42, paint, bn, 0.05, up=tuple(d))
    beam(k1, tip, 0.44, 0.38, paint, f'claw{i}b.R', 0.04, up=tuple(d), taper=0.5)
    cyl(k1 + d.cross(Vector((0, 0, 1))) * 0.25, k1 - d.cross(Vector((0, 0, 1))) * 0.25, 0.17, dark, f'claw{i}b.R', 10)
    for t in range(4):   # saw teeth on the inner edge
        p = k1.lerp(tip, 0.12 + t * 0.2) - d * 0.2
        q = p + (tip - k1).normalized() * 0.2 - d * 0.2
        beam(p, q, 0.28, 0.14, steel, f'claw{i}b.R', 0.0, up=tuple(d), taper=0.3)

# left forearm and hand
fl = Vector((3.5, -0.05, 5.15))
box(fl, (1.4, 1.6, 2.0), paint, 'forearm.L', 0.1, taper=(0.95, 0.95))
box(fl + Vector((0.72, 0, 0.1)), (0.15, 1.4, 1.6), paint2, 'forearm.L', 0.04)
rivets(fl + Vector((0.8, -0.55, 0.7)), fl + Vector((0.8, 0.55, 0.7)), 5, (1, 0, 0), 'forearm.L')
piston(fl + Vector((0, -0.7, -0.65)), Vector((3.55, -0.4, 3.9)), 0.1, 'forearm.L')
palm = Vector((3.6, -0.1, 3.65))
cyl(fl + Vector((0, 0, -0.85)), palm + Vector((0, 0, 0.2)), 0.3, dark, 'hand.L', 12)
box(palm, (0.95, 1.1, 0.75), paint2, 'hand.L', 0.08)
FING = []
for i, (dx, dy) in enumerate(((0.2, -0.32), (0.25, 0.0), (0.2, 0.32))):
    b = palm + Vector((dx, dy * 1.15, -0.35)); m = b + Vector((0.14, dy * 0.2, -0.6)); t = m + Vector((-0.16, dy * 0.1, -0.55))
    beam(b, m, 0.3, 0.28, dark, f'fing{i}.L', 0.03, up=(1, 0, 0)); beam(m, t, 0.26, 0.26, paint2, f'fing{i}.L', 0.03, up=(1, 0, 0), taper=0.7)
    gear(m, 0.16, 0.34, 'Y', steel, f'fing{i}.L', 6)
    FING.append((i, b))
tb = palm + Vector((-0.3, -0.42, -0.15))
beam(tb, tb + Vector((-0.1, -0.35, -0.45)), 0.22, 0.22, paint2, 'thumb.L', 0.03)

# legs
for side, sx in S.items():
    hip = Vector((sx * 1.35, 0, 5.1)); knee = Vector((sx * 2.0, -0.1, 3.5)); ank = Vector((sx * 2.25, 0.05, 1.0))
    gear(hip + Vector((sx * 0.2, 0, 0)), 0.72, 0.5, 'X', dark, f'thigh.{side}', 18)
    cyl(hip, knee, 0.46, dark, f'thigh.{side}', 14)
    beam(hip.lerp(knee, 0.18), hip.lerp(knee, 0.86), 1.25, 1.25, paint, f'thigh.{side}', 0.09, taper=0.88)
    beam(hip.lerp(knee, 0.25) + Vector((sx * 0.62, 0, 0)), hip.lerp(knee, 0.82) + Vector((sx * 0.6, 0, 0)), 0.16, 1.0, paint2, f'thigh.{side}', 0.04)
    piston(hip + Vector((0, 0.6, -0.3)), knee + Vector((0, 0.55, 0.25)), 0.11, f'thigh.{side}')
    gear(knee, 0.66, 1.75, 'X', dark, f'shin.{side}', 16)
    box(knee + Vector((0, -0.78, 0.05)), (1.05, 0.4, 0.95), paint2, f'shin.{side}', 0.08, rot=(0.2, 0, 0))
    beam(knee.lerp(ank, 0.16), knee.lerp(ank, 0.92), 1.5, 1.6, paint, f'shin.{side}', 0.11, taper=1.12)
    beam(knee.lerp(ank, 0.22) + Vector((0, -0.86, 0)), knee.lerp(ank, 0.86) + Vector((0, -0.9, 0)), 1.1, 0.15, paint2, f'shin.{side}', 0.04)
    rivets(knee.lerp(ank, 0.27) + Vector((-0.44, -0.98, 0)), knee.lerp(ank, 0.83) + Vector((-0.44, -0.98, 0)), 6, (0, -1, 0), f'shin.{side}')
    rivets(knee.lerp(ank, 0.27) + Vector((0.44, -0.98, 0)), knee.lerp(ank, 0.83) + Vector((0.44, -0.98, 0)), 6, (0, -1, 0), f'shin.{side}')
    for dx in (-0.35, 0.35):
        piston(knee + Vector((dx, 0.88, -0.3)), ank + Vector((dx, 0.85, 0.3)), 0.11, f'shin.{side}')
    cyl(ank - Vector((0.6, 0, 0)), ank + Vector((0.6, 0, 0)), 0.36, dark, f'foot.{side}', 14)
    # foot: block with a chamfered toe, three toe pads, heel spur, dark sole
    fx, fy = ank.x, 0.05
    hull([(fx + dx, y, z) for dx in (-1.0, 1.0) for (y, z) in ((-1.25, 0.12), (-1.25, 0.6), (-0.55, 1.05), (1.0, 1.05), (1.1, 0.12))], paint, f'foot.{side}', 0.09)
    box((fx, fy - 0.1, 0.07), (2.05, 2.5, 0.14), rubber, f'foot.{side}', 0.03)
    for i, dx in enumerate((-0.68, 0.0, 0.68)):
        box((fx + dx, -1.5, 0.25), (0.6, 0.65, 0.5), paint2, f'foot.{side}', 0.06, taper=(0.85, 0.7))
        box((fx + dx, -1.78, 0.09), (0.58, 0.24, 0.18), steel, f'foot.{side}', 0.02)
    box((fx, 1.25, 0.32), (1.05, 0.5, 0.55), paint2, f'foot.{side}', 0.05)
    rivets((fx - 0.7, -0.9, 0.62), (fx + 0.7, -0.9, 0.62), 5, (0, -0.6, 0.8), f'foot.{side}')

# cranes on the back
for side, sx, a, b, w in (('R', -1, (-1.35, 1.05, 8.6), (-2.6, 2.35, 11.1), 0.42), ('L', 1, (1.4, 1.15, 8.55), (2.4, 2.0, 10.4), 0.36)):
    bn = f'crane.{side}'
    box(a, (0.6, 0.6, 0.35), dark, bn, 0.04)
    lattice(Vector(a) + Vector((0, 0, 0.15)), b, w, bn, 8)
    tip = Vector(b)
    cyl(tip + Vector((-0.12, 0, 0)), tip + Vector((0.12, 0, 0)), 0.14, steel, bn, 12)
    cyl(tip, tip - Vector((0, 0, 1.0)), 0.018, dark, bn, 5)
    hk = tip - Vector((0, 0, 1.0))
    box(hk - Vector((0, 0, 0.08)), (0.16, 0.12, 0.18), dark, bn, 0.02)
    beam(hk - Vector((0, 0, 0.16)), hk + Vector((0.12 * sx, 0, -0.38)), 0.07, 0.07, steel, bn, 0.0)
    beam(hk + Vector((0.12 * sx, 0, -0.38)), hk + Vector((-0.06 * sx, 0, -0.42)), 0.07, 0.07, steel, bn, 0.0)

# ---------------------------------------------------------------- armature
BONES = {   # name: (head, parent)
    'root': ((0, 0, 0), None), 'pelvis': ((0, 0, 5.25), 'root'), 'spine': ((0, 0, 5.75), 'pelvis'), 'chest': ((0, 0, 6.5), 'spine'),
    'head': ((1.05, -1.4, 8.0), 'chest'), 'eye': (EYE_C, 'head'),
    'crane.R': ((-1.35, 1.05, 8.6), 'chest'), 'crane.L': ((1.4, 1.15, 8.55), 'chest'),
}
for side, sx in S.items():
    BONES[f'upperarm.{side}'] = ((sx * 2.55, 0, 7.5), 'chest')
    BONES[f'forearm.{side}'] = ((sx * 3.35, -0.05, 6.25), f'upperarm.{side}')
    BONES[f'thigh.{side}'] = ((sx * 1.35, 0, 5.1), 'pelvis')
    BONES[f'shin.{side}'] = ((sx * 2.0, -0.1, 3.5), f'thigh.{side}')
    BONES[f'foot.{side}'] = ((sx * 2.25, 0.05, 1.0), f'shin.{side}')
BONES['hand.R'] = (tuple(HUB + Vector((0, 0, 0.3))), 'forearm.R')
for i, d, base, k1, tip in CLAW:
    BONES[f'claw{i}.R'] = (tuple(base), 'hand.R'); BONES[f'claw{i}b.R'] = (tuple(k1), f'claw{i}.R')
BONES['hand.L'] = (tuple(palm + Vector((0, 0, 0.35))), 'forearm.L')
for i, b in FING:
    BONES[f'fing{i}.L'] = (tuple(b), 'hand.L')
BONES['thumb.L'] = (tuple(tb), 'hand.L')

arm_d = bpy.data.armatures.new('LohRig')
rig = bpy.data.objects.new('Lohdaitya', arm_d); scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')
for name, (h, _) in BONES.items():
    eb = arm_d.edit_bones.new(name); eb.head = Vector(h); eb.tail = Vector(h) + Vector((0, 0, 0.5)); eb.roll = 0   # all bones point up: X pitch, Y twist, Z roll
for name, (_, p) in BONES.items():
    if p: arm_d.edit_bones[name].parent = arm_d.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')

# ---------------------------------------------------------------- join into one skinned mesh
for o, bone in PARTS:
    vg = o.vertex_groups.new(name=bone); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
bpy.ops.object.select_all(action='DESELECT')
for o, _ in PARTS: o.select_set(True)
bpy.context.view_layer.objects.active = PARTS[0][0]
bpy.ops.object.join()
body = bpy.context.active_object; body.name = 'LohBody'; body.data.name = 'LohBody'
for p in body.data.polygons: p.use_smooth = False
tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
print('triangles', tris, 'bones', len(BONES))

# ---------------------------------------------------------------- bake: albedo + roughness/metal atlas
def bake(size_a=2048, size_o=1024):
    bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.003, area_weight=0.0, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    sc = scene; sc.cycles.samples = 32; sc.cycles.use_denoising = False; sc.render.bake.margin = 8
    out = {}
    for key, size in (('albedo', size_a), ('orm', size_o)):
        img = bpy.data.images.new(f'loh_{key}', size, size, alpha=False)
        if key == 'orm': img.colorspace_settings.name = 'Non-Color'
        for m in body.data.materials:
            nt = m.node_tree
            n = nt.nodes.new('ShaderNodeTexImage'); n.image = img
            for x in nt.nodes: x.select = False
            n.select = True; nt.nodes.active = n
            if m.name in MATS:
                _, em, alb, orm = MATS[m.name]
                nt.links.new(alb if key == 'albedo' else orm, em.inputs['Color'])
        bpy.ops.object.bake(type='EMIT')
        img.filepath_raw = os.path.join(RAW, f'loh_{key}.png'); img.file_format = 'PNG'; img.save()
        out[key] = img
    return out


def final_material(maps):
    """Swap the procedural surfaces for one baked PBR material; keep the eye."""
    m = bpy.data.materials.new('loh_body'); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes.get('Principled BSDF')
    ta = nt.nodes.new('ShaderNodeTexImage'); ta.image = maps['albedo']
    to = nt.nodes.new('ShaderNodeTexImage'); to.image = maps['orm']
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(ta.outputs['Color'], p.inputs['Base Color'])
    nt.links.new(to.outputs['Color'], sep.inputs[0])
    nt.links.new(sep.outputs[1], p.inputs['Roughness']); nt.links.new(sep.outputs[2], p.inputs['Metallic'])
    mats = body.data.materials
    eye_i = [i for i, x in enumerate(mats) if x.name == 'loh_eye'][0]
    for poly in body.data.polygons: poly.material_index = 1 if poly.material_index == eye_i else 0
    mats.clear(); mats.append(m); mats.append(eye_m)


# ---------------------------------------------------------------- parent + poses + clips
body.parent = rig
mod = body.modifiers.new('Armature', 'ARMATURE'); mod.object = rig

P0 = {}
def pose(**kw):
    d = dict(P0); d.update(kw); return d

STAND = {'thigh.R': (-0.15, 0, -0.12), 'shin.R': (0.3, 0, 0), 'foot.R': (-0.15, 0, 0.12),
         'thigh.L': (-0.15, 0, 0.12), 'shin.L': (0.3, 0, 0), 'foot.L': (-0.15, 0, -0.12),
         'spine': (0.05, 0, 0), 'chest': (-0.05, 0, 0), 'head': (0.1, 0, 0),
         'upperarm.R': (0, 0, -0.22), 'forearm.R': (-0.35, 0, 0), 'upperarm.L': (0, 0, 0.18), 'forearm.L': (-0.4, 0, 0)}


def claw(open_k, b_k=None):
    out = {}
    for i, d, *_ in CLAW:
        out[f'claw{i}.R'] = (d.y * open_k, 0, d.x * open_k)
        bk = -open_k * 0.6 if b_k is None else b_k
        out[f'claw{i}b.R'] = (d.y * bk, 0, d.x * bk)
    return out


def fingers(curl):
    out = {f'fing{i}.L': (0, 0, -curl) for i, _ in FING}
    out['thumb.L'] = (curl * 0.5, 0, 0)
    return out


def P(*parts, **kw):
    d = {}
    for p in parts: d.update(p)
    d.update(kw)
    return d

POSES = {
    'stand': P(STAND, claw(0.1), fingers(0.2)),
    'breathe': P(STAND, claw(0.16), fingers(0.28), chest=(-0.1, 0, 0), head=(0.05, 0, 0), **{'crane.R': (0.04, 0, 0.03), 'crane.L': (0.05, 0, -0.03), 'upperarm.R': (0, 0, -0.26), 'upperarm.L': (0, 0, 0.22)}),
    'dive': P(claw(0.55), fingers(-0.1), {
        'thigh.R': (-0.95, 0, -0.1), 'shin.R': (1.35, 0, 0), 'foot.R': (-0.3, 0, 0),
        'thigh.L': (0.3, 0, 0.15), 'shin.L': (0.95, 0, 0), 'foot.L': (0.35, 0, 0),
        'spine': (0.1, 0, 0), 'chest': (-0.15, 0, 0), 'head': (0.3, 0, 0),
        'upperarm.R': (0.3, 0, -1.85), 'forearm.R': (-0.6, 0, 0), 'upperarm.L': (0.4, 0, 1.7), 'forearm.L': (-0.5, 0, 0),
        'crane.R': (-0.2, 0, 0.1), 'crane.L': (-0.22, 0, -0.1)}),
    'dive2': P(claw(0.65), fingers(-0.15), {
        'thigh.R': (-1.0, 0, -0.12), 'shin.R': (1.4, 0, 0), 'foot.R': (-0.35, 0, 0),
        'thigh.L': (0.35, 0, 0.17), 'shin.L': (1.0, 0, 0), 'foot.L': (0.3, 0, 0),
        'spine': (0.12, 0, 0), 'chest': (-0.18, 0, 0), 'head': (0.32, 0, 0),
        'upperarm.R': (0.35, 0, -1.95), 'forearm.R': (-0.55, 0, 0), 'upperarm.L': (0.45, 0, 1.8), 'forearm.L': (-0.45, 0, 0),
        'crane.R': (-0.26, 0, 0.12), 'crane.L': (-0.28, 0, -0.12)}),
    'hit': P(claw(0.5), fingers(0.1), {
        'thigh.R': (-1.55, 0, -0.15), 'shin.R': (1.95, 0, 0), 'foot.R': (-0.4, 0, 0.15),
        'thigh.L': (-0.35, 0, 0.3), 'shin.L': (2.05, 0, 0), 'foot.L': (0.25, 0, -0.3),
        'spine': (0.35, 0, 0), 'chest': (0.25, 0, 0), 'head': (-0.55, 0, 0),
        'upperarm.R': (-0.75, 0, -0.3), 'forearm.R': (-0.35, 0, 0), 'hand.R': (0.1, 0, 0),
        'upperarm.L': (0.3, 0, 1.15), 'forearm.L': (-0.7, 0, 0),
        'crane.R': (0.35, 0, 0.1), 'crane.L': (0.38, 0, -0.1)}),
    'deep': P(claw(0.65), fingers(0.1), {
        'thigh.R': (-1.65, 0, -0.17), 'shin.R': (2.1, 0, 0), 'foot.R': (-0.45, 0, 0.17),
        'thigh.L': (-0.4, 0, 0.32), 'shin.L': (2.15, 0, 0), 'foot.L': (0.25, 0, -0.32),
        'spine': (0.45, 0, 0), 'chest': (0.32, 0, 0), 'head': (-0.65, 0, 0),
        'upperarm.R': (-0.8, 0, -0.35), 'forearm.R': (-0.3, 0, 0), 'hand.R': (0.15, 0, 0),
        'upperarm.L': (0.35, 0, 1.25), 'forearm.L': (-0.75, 0, 0),
        'crane.R': (0.5, 0, 0.15), 'crane.L': (0.55, 0, -0.15)}),
    'rise': P(claw(0.3), fingers(0.3), {
        'thigh.R': (-0.9, 0, -0.15), 'shin.R': (1.2, 0, 0), 'foot.R': (-0.3, 0, 0.15),
        'thigh.L': (-0.45, 0, 0.2), 'shin.L': (0.95, 0, 0), 'foot.L': (-0.5, 0, -0.2),
        'spine': (0.22, 0, 0), 'chest': (0.05, 0, 0), 'head': (-0.3, 0, 0),
        'upperarm.R': (-0.25, 0, -0.5), 'forearm.R': (-0.65, 0, 0), 'upperarm.L': (0, 0, 0.65), 'forearm.L': (-0.6, 0, 0)}),
    'roar': P(claw(0.75), fingers(-0.2), {
        'thigh.R': (-0.1, 0, -0.2), 'shin.R': (0.22, 0, 0), 'foot.R': (-0.12, 0, 0.2),
        'thigh.L': (-0.1, 0, 0.2), 'shin.L': (0.22, 0, 0), 'foot.L': (-0.12, 0, -0.2),
        'spine': (-0.1, 0, 0), 'chest': (-0.25, 0, 0), 'head': (-0.35, 0, 0),
        'upperarm.R': (-0.25, 0, -0.75), 'forearm.R': (-1.05, 0, 0), 'upperarm.L': (-0.1, 0, 0.65), 'forearm.L': (-0.85, 0, 0),
        'crane.R': (-0.12, 0, 0.08), 'crane.L': (-0.12, 0, -0.08)}),
}


def walk_pose(lead, phase):
    """lead: side whose foot is forward; phase 'contact' or 'pass'."""
    s, o = lead, ('L' if lead == 'R' else 'R')
    sgn = 1 if lead == 'R' else -1
    base = P(STAND, claw(0.15), fingers(0.25))
    if phase == 'contact':
        base.update({f'thigh.{s}': (-0.5, 0, 0), f'shin.{s}': (0.2, 0, 0), f'foot.{s}': (0.3, 0, 0),
                     f'thigh.{o}': (0.35, 0, 0), f'shin.{o}': (0.45, 0, 0), f'foot.{o}': (-0.15, 0, 0),
                     'pelvis': (0, 0.08 * sgn, 0), 'chest': (-0.05, -0.12 * sgn, 0),
                     f'upperarm.{s}': (0.3, 0, S[s] * 0.22), f'upperarm.{o}': (-0.35, 0, S[o] * 0.22)})
    else:
        base.update({f'thigh.{s}': (0.05, 0, 0), f'shin.{s}': (0.25, 0, 0), f'foot.{s}': (-0.3, 0, 0),
                     f'thigh.{o}': (-0.6, 0, 0), f'shin.{o}': (1.2, 0, 0), f'foot.{o}': (-0.55, 0, 0),
                     'pelvis': (0, 0, -0.05 * sgn), 'chest': (-0.05, 0, 0.04 * sgn)})
    return base


def soles():
    pts = []
    for side in ('R', 'L'):
        pb = rig.pose.bones[f'foot.{side}']
        h = Vector(BONES[f'foot.{side}'][0])
        for dx in (-1.0, 1.0):
            for y in (-1.8, 1.25):
                local = Vector((h.x + dx, y, 0.0)) - h
                M = rig.matrix_world @ pb.matrix @ pb.bone.matrix_local.inverted() @ Matrix.Translation(h)
                pts.append(M @ local)
    return pts


def set_pose(d, ground=True, lift=0.0, fwd=0.0):
    for pb in rig.pose.bones:
        pb.rotation_mode = 'XYZ'; pb.rotation_euler = d.get(pb.name, (0, 0, 0)); pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
    dz = 0.0
    if ground:
        dz = -min(p.z for p in soles())
    # root bone axes: local Y = world up, local Z = world -Y (front)
    rig.pose.bones['root'].location = (0, dz + lift, fwd)
    bpy.context.view_layer.update()


def key(frame):
    for pb in rig.pose.bones:
        pb.keyframe_insert('rotation_euler', frame=frame)
        pb.keyframe_insert('location', frame=frame)


CLIPS = {
    'fall': [(0, 'dive', False), (15, 'dive2', False), (30, 'dive', False)],
    'land': [(0, 'hit', True), (4, 'deep', True), (15, 'hit', True)],
    'rise': [(0, 'hit', True), (14, 'rise', True), (32, 'roar', True), (48, 'stand', True)],
    'idle': [(0, 'stand', True), (60, 'breathe', True), (120, 'stand', True)],
}
rig.animation_data_create()
for name, keys in CLIPS.items():
    act = bpy.data.actions.new(name); act.use_fake_user = True
    rig.animation_data.action = act
    for f, pn, g in keys:
        set_pose(POSES[pn], ground=g); key(f)
WALK = [(0, 'R', 'contact', 0.0), (18, 'R', 'pass', 0.12), (36, 'L', 'contact', 0.0), (54, 'L', 'pass', 0.12), (72, 'R', 'contact', 0.0)]
act = bpy.data.actions.new('walk'); act.use_fake_user = True
rig.animation_data.action = act
for f, lead, ph, lift in WALK:
    set_pose(walk_pose(lead, ph), ground=True, lift=lift); key(f)
rig.animation_data.action = bpy.data.actions['idle']
set_pose(POSES['stand'])

# ---------------------------------------------------------------- preview / build
def stage_preview():
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = srgb('#0d1430'); bg.inputs[1].default_value = 0.6
    def light(kind, loc, energy, col, size=4):
        d = bpy.data.lights.new(kind, kind); d.energy = energy; d.color = srgb(col)[:3]
        if kind == 'AREA': d.size = size
        o = bpy.data.objects.new(kind, d); scene.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 5)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    light('AREA', (-12, -14, 16), 7000, '#fff0e0', 8)     # key
    light('AREA', (14, 10, 12), 5000, '#ff9a7a', 6)       # rim
    light('AREA', (6, -16, 2), 2500, '#7d95ff', 10)       # cool fill from the street
    gp = bpy.data.meshes.new('ground'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=40); bm.to_mesh(gp)
    g = bpy.data.objects.new('ground', gp); scene.collection.objects.link(g)
    gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = srgb('#1a1a20'); gp.materials.append(gm)
    cd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cd); scene.collection.objects.link(cam); scene.camera = cam
    scene.view_settings.view_transform = 'AgX'
    return cam, cd


def shoot(cam, cd, loc, look, lens, path, res=(900, 1100)):
    cam.location = loc; cam.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); cd.lens = lens
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path; bpy.ops.render.render(write_still=True)


if MODE in ('build', 'preview'):
    maps = bake()
    final_material(maps)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(RAW, 'loh.blend'))
    if MODE == 'build' or 'glb' in ARGV:
        bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); body.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(ROOT, 'src', 'assets', 'lohdaitya.glb'), export_format='GLB', use_selection=True,
                                  export_yup=True, export_skins=True, export_animations=True, export_animation_mode='ACTIONS',
                                  export_image_format='WEBP', export_image_quality=82, export_materials='EXPORT', export_normals=True,
                                  export_texcoords=True, export_apply=False, export_force_sampling=True, export_def_bones=False)
        print('glb written')
    scene.render.engine = 'BLENDER_EEVEE'
    cam, cd = stage_preview()
    poses = ARGV[1].split(',') if len(ARGV) > 1 and ARGV[1] != 'glb' else ['stand']
    rig.animation_data.action = None
    for pn in poses:
        if pn in POSES: set_pose(POSES[pn])
        elif pn.startswith('walk'): set_pose(walk_pose('R', 'contact'))
        shoot(cam, cd, (-9, -24, 3.5), (0, 0, 5.6), 50, f'/tmp/loh_{pn}_front.png')
        if pn == poses[0]:
            shoot(cam, cd, (-26, -2, 6), (0, 0, 5.6), 55, f'/tmp/loh_{pn}_side.png')
            shoot(cam, cd, (14, 22, 9), (0, 0, 6), 50, f'/tmp/loh_{pn}_back.png')
    print('preview written')
