"""Pack the human arm (raw/world/human_arm/) into src/assets/human_arm.glb for the game.

    python3 tools/world/arm_pack.py [raw/world/human_arm/human_arm_fixed.glb]

1. Textures over 1024 px are halved (a 300–460 px panel never needs more; saves ~40 MB of GPU memory).
2. The skin's shoulder dissolve, the custom attribute _FADE, is copied into the vertex colour alpha
   (COLOR_0 = white, alpha = fade). gltfpack drops custom attributes, but it keeps colours, and
   three.js applies a vec4 vertex colour as transparency on its own.
3. gltfpack (the project's own, node_modules/.bin) quantises and meshopt-compresses it, keeping
   names (-kn), extras (-ke) and every vertex attribute (-kv: the nerve's UVs drive its pulse, though no texture uses them).
"""
import io, json, os, struct, subprocess, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
from glb_textures import read_glb, write_glb  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'raw/world/human_arm/human_arm_fixed.glb')
TMP = os.path.join(ROOT, 'raw/world/human_arm/human_arm_prepack.glb')
OUT = os.path.join(ROOT, 'src/assets/human_arm.glb')
LIMIT = 1024


def main():
    J, B = read_glb(SRC)
    views = [bytes(B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in J['bufferViews']]

    for im in J.get('images', []):
        data = views[im['bufferView']]
        img = Image.open(io.BytesIO(data))
        if max(img.size) <= LIMIT:
            continue
        k = LIMIT / max(img.size)
        img = img.convert('RGBA' if 'A' in img.mode else 'RGB').resize((round(img.size[0] * k), round(img.size[1] * k)), Image.LANCZOS)
        out = io.BytesIO(); img.save(out, 'WEBP', quality=90, method=6)
        views[im['bufferView']] = out.getvalue(); im['mimeType'] = 'image/webp'
        print('texture', im.get('name'), '→', img.size)

    for mesh in J['meshes']:
        for prim in mesh['primitives']:
            a = prim['attributes']
            if '_FADE' not in a or 'COLOR_0' in a:
                continue
            acc = J['accessors'][a['_FADE']]
            bv = J['bufferViews'][acc['bufferView']]
            assert acc['type'] == 'SCALAR' and acc['componentType'] == 5126 and bv.get('byteStride', 4) == 4
            raw = views[acc['bufferView']][acc.get('byteOffset', 0):acc.get('byteOffset', 0) + 4 * acc['count']]
            fade = struct.unpack(f"<{acc['count']}f", raw)
            col = b''.join(struct.pack('<4f', 1, 1, 1, max(0.0, min(1.0, f))) for f in fade)
            views.append(col)
            J['bufferViews'].append({'buffer': 0, 'byteLength': len(col), 'target': 34962})
            J['accessors'].append({'bufferView': len(J['bufferViews']) - 1, 'componentType': 5126, 'count': acc['count'], 'type': 'VEC4'})
            a['COLOR_0'] = len(J['accessors']) - 1
            print('fade → COLOR_0 alpha on', mesh['name'], f"({acc['count']} vertices, {sum(1 for f in fade if f < 0.999)} below 1)")

    nb = bytearray()
    for v, data in zip(J['bufferViews'], views):
        nb += b'\x00' * (-len(nb) % 4)
        v['byteOffset'] = len(nb); v['byteLength'] = len(data); nb += data
    J['buffers'][0]['byteLength'] = len(nb) + (-len(nb) % 4)
    write_glb(TMP, J, bytes(nb))

    pack = os.path.join(ROOT, 'node_modules/.bin/gltfpack')
    subprocess.run([pack, '-i', TMP, '-o', OUT, '-cc', '-kn', '-ke', '-kv'], check=True)
    print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    main()
