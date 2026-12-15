"""Write the glow positions of a saved district (for halos and wet-road streaks): raw/world/<name>_lights.json"""
import json, os, sys
import bpy
name = sys.argv[1]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, 'raw', 'world', f'{name}.blend'))
out = []
for o in bpy.data.collections['glow'].objects:
    if o.type != 'MESH' or not o.data.materials: continue
    m = o.data.materials[0]
    vs = [o.matrix_world @ v.co for v in o.data.vertices]
    c = sum(vs, vs[0] * 0) / len(vs)
    ext = max((v - c).length for v in vs)
    out.append({'m': m.name, 'c': m.get('glow', '#ffffff'), 's': m.get('glowStrength', 1), 'p': [round(c.x, 1), round(c.z, 1), round(-c.y, 1)], 'r': round(ext, 1)})
json.dump(out, open(os.path.join(ROOT, 'src', 'assets', f'{name}_lights.json'), 'w'))
print('lights', len(out))
