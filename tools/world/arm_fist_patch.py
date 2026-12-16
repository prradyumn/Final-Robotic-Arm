"""Copy the fist's new thumb keys from a Blender re-export into the delivered GLB, leaving every other byte alone.

    python3 tools/world/arm_fist_patch.py raw/world/human_arm/human_arm_raw.glb <blender_export.glb> raw/world/human_arm/human_arm_fixed.glb

The delivered GLB stores 10 eased samples per thumb bone; the new end pose is blended in (slerp) with the same easing.
"""
import json, math, struct, sys
def load(p):
    b = open(p, 'rb').read(); jl = struct.unpack_from('<I', b, 12)[0]
    J = json.loads(b[20:20 + jl]); off = 20 + jl; bl = struct.unpack_from('<I', b, off)[0]
    return J, bytearray(b[off + 8: off + 8 + bl]), b
def chans(J, anim):
    A = next(a for a in J['animations'] if a['name'] == anim); out = {}
    for c in A['channels']:
        n = J['nodes'][c['target']['node']]['name']
        if n.startswith('thumb') and c['target']['path'] == 'rotation':
            s = A['samplers'][c['sampler']]; out[n] = (s['input'], s['output'], s.get('interpolation'))
    return out
def floats(J, B, ai):
    a = J['accessors'][ai]; bv = J['bufferViews'][a['bufferView']]; n = {'SCALAR':1,'VEC4':4,'VEC3':3}[a['type']] * a['count']
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); return o, list(struct.unpack_from(f'<{n}f', B, o)), a['componentType']

src, fix, dst = sys.argv[1:4]
J, B, raw = load(src); JF, BF, _ = load(fix)
def q(l, i): return l[i*4:i*4+4]
def dot(a, b): return sum(x*y for x, y in zip(a, b))
def slerp(a, b, t):
    d = dot(a, b)
    if d < 0: b = [-x for x in b]; d = -d
    if d > 0.9995: r = [x + (y - x) * t for x, y in zip(a, b)]
    else:
        th = math.acos(d); s = math.sin(th); r = [(math.sin((1-t)*th)*x + math.sin(t*th)*y)/s for x, y in zip(a, b)]
    n = math.sqrt(dot(r, r)); return [x/n for x in r]
C, CF = chans(J, 'fist'), chans(JF, 'fist')
for n in sorted(C):
    o, vals, _ = floats(J, B, C[n][1]); _, fv, _ = floats(JF, BF, CF[n][1])
    q0, q9 = q(vals, 0), q(vals, 9); new_end = q(fv, 4)   # cubic spline: [in, value, out] per key, so key 2 value = quaternion 4
    full = math.acos(min(1, abs(dot(q0, q9))))
    out = []
    for i in range(10):
        f = (math.acos(min(1, abs(dot(q0, q(vals, i))))) / full) if full > 1e-6 else i / 9
        out += slerp(q0, new_end, f)
    struct.pack_into(f'<{len(out)}f', B, o, *out)
    print(n, 'end', [round(x, 4) for x in out[-4:]])
jl = struct.unpack_from('<I', raw, 12)[0]; head = raw[:20 + jl]; off = 20 + jl
open(dst, 'wb').write(head + raw[off:off + 8] + bytes(B) + raw[off + 8 + len(B):])
print('wrote', dst, len(open(dst, 'rb').read()), 'vs', len(raw))
