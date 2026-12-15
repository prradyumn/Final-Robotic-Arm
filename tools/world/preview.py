"""Re-render a saved district quickly, scaling light groups:  preview.py mandi [area=1] [point=1] [spot=1] [emit=1] [world=1] [x y z tx ty tz]"""
import os, sys
import bpy
name = sys.argv[1]
kv = dict(a.split('=') for a in sys.argv[2:] if '=' in a)
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, 'raw', 'world', f'{name}.blend'))
sc = bpy.context.scene
for o in bpy.data.objects:
    if o.type == 'LIGHT':
        k = {'AREA': 'area', 'POINT': 'point', 'SPOT': 'spot', 'SUN': 'sun'}[o.data.type]
        o.data.energy *= float(kv.get(k, 1))
for m in bpy.data.materials:
    if m.get('glow') and m.use_nodes:
        p = m.node_tree.nodes.get('Principled BSDF')
        if p: p.inputs['Emission Strength'].default_value *= float(kv.get('emit', 1))
if sc.world: sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value *= float(kv.get('world', 1))
cam = [a for a in sys.argv[2:] if '=' not in a]
if len(cam) == 6:
    from mathutils import Vector
    x, y, z, tx, ty, tz = map(float, cam)
    c = sc.camera; c.location = Vector((x, -z, y)); t = Vector((tx, -tz, ty))
    c.rotation_euler = (t - c.location).to_track_quat('-Z', 'Y').to_euler()
sc.render.resolution_x, sc.render.resolution_y = 640, 360
sc.cycles.samples = int(kv.get('samples', 24)); sc.cycles.use_denoising = True
sc.render.filepath = kv.get('out', f'/tmp/{name}_preview.png')
bpy.ops.render.render(write_still=True)
