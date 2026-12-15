"""Blender kit for the Navnagar night districts.

Everything is written in game (three.js) coordinates: x across, y up, z toward the camera.
1 unit = 1 cm. The test bench top is at y = 0, the street is at y = -90.

Three kinds of objects end up in a district GLB:
  bake_*   static geometry; lighting (direct + bounced + emission) is baked into one atlas texture
  glow_*   emissive parts drawn bright in game (bulbs, neon, lit windows); not baked, never lit
  dyn_*    things the game moves (Lohdaitya); exported with plain colours
"""
import math
import os

import bpy
import bmesh
from mathutils import Vector

GROUND = -90.0


def B(x, y, z):  # game -> Blender (Z up)
    return Vector((x, -z, y))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.unit_settings.system = 'NONE'
    return s


# ---------------------------------------------------------------- materials
MATS = {}


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def _nodes(m):
    m.use_nodes = True
    nt = m.node_tree
    return nt, nt.nodes['Principled BSDF']


def mat_flat(name, hexcol, rough=0.8, metal=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    nt, p = _nodes(m)
    p.inputs['Base Color'].default_value = (*srgb(hexcol), 1)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    MATS[name] = m
    return m


def mat_noisy(name, hexcol, hexcol2, scale=0.02, rough=0.85, detail=6.0):
    """Base colour varied by noise: plaster stains, asphalt, worn paint."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    nt, p = _nodes(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = scale
    nz.inputs['Detail'].default_value = detail
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (*srgb(hexcol), 1)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (*srgb(hexcol2), 1)
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough
    MATS[name] = m
    return m


def mat_stripes(name, hexa, hexb, scale=0.05, axis='X'):
    """Awning stripes / shutter ribs."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    nt, p = _nodes(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    w = nt.nodes.new('ShaderNodeTexWave')
    w.wave_type = 'BANDS'
    w.bands_direction = axis
    w.inputs['Scale'].default_value = scale
    w.inputs['Distortion'].default_value = 0
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    ramp.color_ramp.elements[0].color = (*srgb(hexa), 1)
    ramp.color_ramp.elements[1].position = 0.5
    ramp.color_ramp.elements[1].color = (*srgb(hexb), 1)
    nt.links.new(tc.outputs['Object'], w.inputs['Vector'])
    nt.links.new(w.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = 0.8
    MATS[name] = m
    return m


def mat_emit(name, hexcol, strength=8.0):
    """Light-giving surface: bulbs, neon, lit windows. Lights the bake; drawn bright in game."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    nt, p = _nodes(m)
    p.inputs['Base Color'].default_value = (*srgb(hexcol), 1)
    p.inputs['Emission Color'].default_value = (*srgb(hexcol), 1)
    p.inputs['Emission Strength'].default_value = strength
    m['glow'] = hexcol
    m['glowStrength'] = strength
    MATS[name] = m
    return m


# ---------------------------------------------------------------- primitives
COLL = {}


def coll(name):
    if name not in COLL:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
        COLL[name] = c
    return COLL[name]


def _place(o, mat, group, bevel=0.0, seg=1):
    if mat is not None:
        o.data.materials.clear()
        o.data.materials.append(mat)
    if bevel > 0:
        mod = o.modifiers.new('bev', 'BEVEL')
        mod.width = bevel
        mod.segments = seg
        mod.limit_method = 'ANGLE'
    for c in o.users_collection:
        c.objects.unlink(o)
    coll(group).objects.link(o)
    return o


def box(c, s, mat, group='bake', bevel=0.0, seg=1, rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(*c))
    o = bpy.context.active_object
    o.scale = (s[0], s[2], s[1])
    if rot:  # (rx, ry, rz) degrees about game axes
        o.rotation_euler = (math.radians(rot[0]), -math.radians(rot[2]), math.radians(rot[1]))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _place(o, mat, group, bevel, seg)


def cyl(c, r, length, axis, mat, group='bake', verts=16, r2=None, bevel=0.0):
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
    return _place(o, mat, group, bevel)


def sphere(c, r, mat, group='bake', seg=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(4, seg // 2), radius=r, location=B(*c))
    o = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    return _place(o, mat, group)


def plane(c, s, mat, group='bake', axis='y'):
    """A rectangle: axis 'y' = lying flat (size x by z); 'z' = facing the camera (x by y); 'x' = facing sideways (z by y)."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=B(*c))
    o = bpy.context.active_object
    if axis == 'y':
        o.scale = (s[0], s[1], 1)
    elif axis == 'z':
        o.scale = (s[0], s[1], 1)
        o.rotation_euler = (math.radians(90), 0, 0)
    else:
        o.scale = (s[0], s[1], 1)
        o.rotation_euler = (math.radians(90), 0, math.radians(90))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return _place(o, mat, group)


def tube(points, r, mat, group='bake', res=6, bevel_res=1):
    cu = bpy.data.curves.new('tube', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = bevel_res
    cu.resolution_u = res
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = B(*p)
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('tube', cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.active_object
    return _place(o, mat, group)


def sag(a, b, drop, n=9):
    """Points along a hanging wire from a to b."""
    pts = []
    for i in range(n + 1):
        t = i / n
        p = [a[k] + (b[k] - a[k]) * t for k in range(3)]
        p[1] -= drop * 4 * t * (1 - t)
        pts.append(tuple(p))
    return pts


def text(c, s, size, mat, group='glow', rot_y=0.0, extrude=0.6, align='CENTER'):
    bpy.ops.object.text_add(location=B(*c))
    o = bpy.context.active_object
    o.data.body = s
    o.data.size = size
    o.data.extrude = extrude
    o.data.align_x = align
    o.data.align_y = 'CENTER'
    o.rotation_euler = (math.radians(90), 0, math.radians(rot_y))
    bpy.ops.object.convert(target='MESH')
    o = bpy.context.active_object
    return _place(o, mat, group)


def point_light(c, color, power, radius=10):
    ld = bpy.data.lights.new('pl', 'POINT')
    ld.color = srgb(color)
    ld.energy = power
    ld.shadow_soft_size = radius
    o = bpy.data.objects.new('pl', ld)
    o.location = B(*c)
    coll('lights').objects.link(o)
    return o


def spot_light(c, target, color, power, angle=70, blend=0.6, radius=8):
    ld = bpy.data.lights.new('sl', 'SPOT')
    ld.color = srgb(color)
    ld.energy = power
    ld.spot_size = math.radians(angle)
    ld.spot_blend = blend
    ld.shadow_soft_size = radius
    o = bpy.data.objects.new('sl', ld)
    o.location = B(*c)
    d = (B(*target) - o.location).normalized()
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    coll('lights').objects.link(o)
    return o


def area_light(c, target, color, power, size=60):
    ld = bpy.data.lights.new('al', 'AREA')
    ld.color = srgb(color)
    ld.energy = power
    ld.size = size
    o = bpy.data.objects.new('al', ld)
    o.location = B(*c)
    d = (B(*target) - o.location).normalized()
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    coll('lights').objects.link(o)
    return o


def night_world(sky='#0b1230', strength=1.0, moon=('#9fb4ff', 0.25)):
    w = bpy.data.worlds.new('night')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*srgb(sky), 1)
    bg.inputs['Strength'].default_value = strength
    bpy.context.scene.world = w
    if moon:
        ld = bpy.data.lights.new('moon', 'SUN')
        ld.color = srgb(moon[0])
        ld.energy = moon[1]
        ld.angle = math.radians(3)
        o = bpy.data.objects.new('moon', ld)
        o.rotation_euler = (math.radians(50), math.radians(-25), math.radians(35))
        coll('lights').objects.link(o)


# ---------------------------------------------------------------- bake + export
def _apply_mods(objs):
    for o in objs:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)


def join(objs, name):
    _apply_mods(objs)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    o.data.name = name
    return o


def bake_atlas(objs, name, size=2048, samples=48, margin=6):
    """Join, unwrap and bake diffuse lighting + emission into one atlas. Returns (object, image path)."""
    o = join(objs, name)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0015, area_weight=0.0, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(name + '_lm', size, size, alpha=False, float_buffer=False)
    for m in o.data.materials:
        nt = m.node_tree
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = img
        for x in nt.nodes:
            x.select = False
        n.select = True
        nt.nodes.active = n
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.bake.margin = margin
    sc.render.bake.use_pass_direct = True
    sc.render.bake.use_pass_indirect = True
    sc.render.bake.use_pass_diffuse = True
    sc.render.bake.use_pass_glossy = False
    sc.render.bake.use_pass_transmission = True
    sc.render.bake.use_pass_emit = True
    bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE', 'EMIT', 'TRANSMISSION'})
    path = os.path.abspath(os.path.join(OUT_DIR, f'{name}_lm.png'))
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return o, path


OUT_DIR = '.'


def bake_vertex(objs, name, samples=48):
    """Join small props and bake their lighting into a vertex colour attribute."""
    o = join(objs, name)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    ca = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'CORNER')
    o.data.color_attributes.active_color = ca
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.render.bake.use_pass_glossy = False
    bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE', 'EMIT', 'TRANSMISSION'}, target='VERTEX_COLORS')
    return o


def export_glb(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(path), export_format='GLB', use_selection=True,
                              export_apply=True, export_texcoords=True, export_normals=False,
                              export_materials='EXPORT', export_image_format='NONE', export_yup=True,
                              export_extras=True, export_vertex_color='ACTIVE')
