"""Shrink the embedded textures of a GLB so none is larger than a given size (default 1024 px).

    python3 tools/world/glb_textures.py in.glb out.glb [max=1024] [quality=90]

The images are WebP or PNG inside the GLB's single binary buffer. Each one over the limit is
resized (Lanczos) and saved again as WebP, and the buffer is laid out again. Nothing else in
the file changes: nodes, skins, morph targets, animations and custom attributes stay as they were.
Needs Pillow (with WebP support).
"""
import io, json, struct, sys
from PIL import Image


def read_glb(path):
    b = open(path, 'rb').read()
    magic, version, _ = struct.unpack_from('<4sII', b, 0)
    assert magic == b'glTF' and version == 2, 'not a glTF 2.0 binary'
    jl = struct.unpack_from('<I', b, 12)[0]
    J = json.loads(b[20:20 + jl])
    off = 20 + jl
    bl, kind = struct.unpack_from('<I4s', b, off)
    assert kind == b'BIN\x00'
    return J, b[off + 8:off + 8 + bl]


def write_glb(path, J, binary):
    js = json.dumps(J, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    binary += b'\x00' * (-len(binary) % 4)
    total = 12 + 8 + len(js) + 8 + len(binary)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(binary), b'BIN\x00')); f.write(binary)


def main():
    src, dst = sys.argv[1], sys.argv[2]
    limit = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
    quality = int(sys.argv[4]) if len(sys.argv) > 4 else 90
    J, B = read_glb(src)
    views = [bytes(B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]) for v in J['bufferViews']]
    for im in J.get('images', []):
        if 'bufferView' not in im:
            continue
        data = views[im['bufferView']]
        img = Image.open(io.BytesIO(data))
        w, h = img.size
        if max(w, h) <= limit:
            continue
        k = limit / max(w, h)
        img = img.convert('RGBA' if img.mode in ('RGBA', 'LA', 'P') else 'RGB').resize((round(w * k), round(h * k)), Image.LANCZOS)
        out = io.BytesIO()
        img.save(out, 'WEBP', quality=quality, method=6)
        views[im['bufferView']] = out.getvalue()
        im['mimeType'] = 'image/webp'
        print(f"{im.get('name', '?')}: {w}x{h} → {img.size[0]}x{img.size[1]}, {len(data) // 1024} → {len(out.getvalue()) // 1024} KB")
    # Lay the buffer out again (4-byte aligned views, in their original order).
    nb = bytearray()
    for v, data in zip(J['bufferViews'], views):
        nb += b'\x00' * (-len(nb) % 4)
        v['byteOffset'] = len(nb)
        v['byteLength'] = len(data)
        nb += data
    J['buffers'][0]['byteLength'] = len(nb) + (-len(nb) % 4)
    write_glb(dst, J, bytes(nb))
    print('wrote', dst)


if __name__ == '__main__':
    main()
