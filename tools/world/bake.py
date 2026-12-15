"""Bake a saved district and export it for the game.

  python3 tools/world/bake.py mandi [area=0.7] [near=2048] [far=1024] [samples=64]

Writes src/assets/<name>.glb (compressed), src/assets/<name>_near_lm.webp, src/assets/<name>_far_lm.webp.
"""
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
import bkit as K

name = sys.argv[1]
kv = dict(a.split('=') for a in sys.argv[2:] if '=' in a)
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'raw', 'world')
K.OUT_DIR = RAW
bpy.ops.wm.open_mainfile(filepath=os.path.join(RAW, f'{name}.blend'))
for o in bpy.data.objects:
    if o.type == 'LIGHT':
        k = {'AREA': 'area', 'POINT': 'point', 'SPOT': 'spot', 'SUN': 'sun'}[o.data.type]
        o.data.energy *= float(kv.get(k, 1))
FAR_Z = float(kv.get('farz', -1500))
# Grade the night before baking: brighter sky ambient (sky=), recoloured materials (mat_<name>=#rrggbb).
if 'sky' in kv and bpy.context.scene.world:
    bg = bpy.context.scene.world.node_tree.nodes.get('Background')
    if bg: bg.inputs['Strength'].default_value *= float(kv['sky'])
for k, v in kv.items():
    if k.startswith('mat_') and k[4:] in bpy.data.materials:
        bsdf = next((n for n in bpy.data.materials[k[4:]].node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf: bsdf.inputs['Base Color'].default_value = (*K.srgb(v), 1)

bake_objs = [o for o in bpy.data.collections['bake'].objects if o.type == 'MESH']
near = [o for o in bake_objs if -o.matrix_world.translation.y > FAR_Z and sum((-v.co.y) for v in o.data.vertices) / max(1, len(o.data.vertices)) > FAR_Z]
far = [o for o in bake_objs if o not in near]
print('near', len(near), 'far', len(far), flush=True)

# Small props (produce, grilles, goods) carry their lighting per vertex; only big surfaces use the atlas.
def area(o):
    o.data.calc_loop_triangles()
    sx, sy, sz = o.scale
    return sum(p.area for p in o.data.polygons) * max(sx, sy, sz) ** 2
AREA_MIN = float(kv.get('amin', 4000))
small = [o for o in bake_objs if area(o) < AREA_MIN]
near = [o for o in near if o not in small]
far = [o for o in far if o not in small]
print('atlas near', len(near), 'atlas far', len(far), 'vertex', len(small), flush=True)

out = []
o_near, p_near = K.bake_atlas(near, 'bake_near', int(kv.get('near', 2048)), int(kv.get('samples', 64)))
print('baked near', flush=True)
out.append(o_near)
if far:
    o_far, p_far = K.bake_atlas(far, 'bake_far', int(kv.get('far', 1024)), max(16, int(kv.get('samples', 64)) // 2))
    out.append(o_far)
    print('baked far', flush=True)
if small:
    out.append(K.bake_vertex(small, 'bake_vc', int(kv.get('samples', 64))))
    print('baked vertex', flush=True)

# glow parts: one mesh per emissive material, so the game can colour each set
glow = [o for o in bpy.data.collections['glow'].objects if o.type == 'MESH']
by_mat = {}
for o in glow:
    by_mat.setdefault(o.data.materials[0].name if o.data.materials else 'glow', []).append(o)
for mname, objs in by_mat.items():
    out.append(K.join(objs, f'glow_{mname}'))
dyn = [o for o in bpy.data.collections['dyn'].objects if o.type == 'MESH'] if 'dyn' in bpy.data.collections else []
if dyn:
    out.append(K.join(dyn, 'dyn_loh'))

raw_glb = os.path.join(RAW, f'{name}_raw.glb')
K.export_glb(raw_glb, out)
print('exported', raw_glb, os.path.getsize(raw_glb), flush=True)

# lightmaps -> denoised WebP; mesh -> meshopt-compressed GLB
import cv2
for part, size_key in (('near', 'near'), ('far', 'far')):
    src = os.path.join(RAW, f'bake_{part}_lm.png')
    if not os.path.exists(src):
        continue
    im = cv2.imread(src)
    im = cv2.fastNlMeansDenoisingColored(im, None, 4, 6, 5, 15)
    cv2.imwrite(os.path.join(ROOT, 'src', 'assets', f'{name}_{part}_lm.webp'), im, [cv2.IMWRITE_WEBP_QUALITY, 86])
subprocess.run(['npx', 'gltfpack', '-i', raw_glb, '-o', os.path.join(ROOT, 'src', 'assets', f'{name}.glb'), '-cc', '-kn', '-km', '-kv', '-vp', '16', '-vt', '16'], cwd=ROOT, check=True)
print('done', flush=True)
