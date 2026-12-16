"""Blender: find a folded-thumb pose for the arm's fist and key it at frame 10.

    blender -b raw/world/human_arm/human_arm.blend -P tools/world/arm_fist_search.py -- raw/world/human_arm/human_arm.blend

A random search, then local refinement, over thumb_1 (XYZ) and the thumb_2/3 curls: the thumb tip should rest
1 cm outside the middle phalanges of the index and middle fingers, without passing through any finger.
Then copy the keys into the GLB with tools/world/arm_fist_patch.py.
"""
random.seed(3)
sc = bpy.context.scene; arm = bpy.data.objects['ARM_rig']; vl = bpy.context.view_layer
arm.animation_data.action = bpy.data.actions['fist']; sc.frame_set(10)
P = arm.pose.bones; MW = arm.matrix_world
def seg(b): return (MW @ P[b].head, MW @ P[b].tail)
def pts(b, n=5):
    h, t = seg(b); return [h.lerp(t, i / (n - 1)) for i in range(n)]
def dseg(p, a, b):
    ab = b - a; t = max(0, min(1, (p - a).dot(ab) / ab.length_squared)); return (a + ab * t - p).length
fingers = ['index_1','index_2','index_3','middle_1','middle_2','middle_3','ring_1','ring_2','ring_3','pinky_1','pinky_2','pinky_3']
vl.update()
FS = {b: seg(b) for b in fingers}
mid = lambda b: (FS[b][0] + FS[b][1]) / 2
T0 = (mid('index_2') + mid('middle_2')) / 2
hc = (MW @ P['hand'].head).lerp(MW @ P['hand'].tail, 0.6)
out = (T0 - hc).normalized(); T = T0 + out * 0.011
base = {b: tuple(P[b].rotation_euler) for b in ('thumb_1','thumb_2','thumb_3')}
def apply(v):
    P['thumb_1'].rotation_euler = (v[0], v[1], v[2]); P['thumb_2'].rotation_euler = (v[3], 0, 0); P['thumb_3'].rotation_euler = (v[4], 0, 0); vl.update()
def cost(v):
    apply(v)
    tip = MW @ P['thumb_3'].tail
    c = (tip - T).length * 10
    th = pts('thumb_1', 4) + pts('thumb_2', 4) + pts('thumb_3', 5)
    pen = 0
    for p in th:
        for b in fingers:
            d = dseg(p, *FS[b]); 
            if d < 0.017: pen += (0.017 - d) * 60
    # stay natural: small twist / spread
    c += pen + 0.02 * (abs(v[1]) + abs(v[2]))
    return c
best = list(base['thumb_1']) + [base['thumb_2'][0], base['thumb_3'][0]]; bc = cost(best)
R = [(-1.2, 1.6), (-1.4, 1.4), (-1.4, 1.4), (0, 1.2), (0, 1.4)]
for i in range(2500):
    v = [random.uniform(*r) for r in R]
    c = cost(v)
    if c < bc: best, bc = v, c
step = 0.2
for it in range(1500):
    v = [x + random.gauss(0, step) for x in best]
    v = [min(max(x, r[0]), r[1]) for x, r in zip(v, R)]
    c = cost(v)
    if c < bc: best, bc = v, c
    if it % 300 == 299: step *= 0.6
apply(best)
tip = MW @ P['thumb_3'].tail
print('JSON' + json.dumps({'best': [round(x, 3) for x in best], 'cost': round(bc, 4), 'tip_to_target_cm': round((tip - T).length * 100, 2)}))
for b, v in (('thumb_1', best[:3]), ('thumb_2', (best[3], 0, 0)), ('thumb_3', (best[4], 0, 0))):
    P[b].rotation_euler = v; P[b].keyframe_insert('rotation_euler', frame=10)
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
