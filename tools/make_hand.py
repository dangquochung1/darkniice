"""Tạc bàn tay quái (tay phải, úp xuống, ngón hướng +Z) bằng SDF, gắn xương từng đốt và xuất GLB.
Chạy: python tools/make_hand.py assets/models/hand.glb
"""
import sys, numpy as np
from skimage.measure import marching_cubes
import bpy, bmesh
from mathutils import Vector, Matrix

OUT = sys.argv[-1]
V = lambda *a: np.array(a, float)
# ---- khung xương: tên -> (đầu, đuôi, bán kính đầu, bán kính đuôi, cha)
def chain(name, base, d, lens, rad, up=V(0, 1, 0), curl=(4, 9, 7)):
    out, p, d = [], base.copy(), d / np.linalg.norm(d)
    ax = np.cross(up, d); ax /= np.linalg.norm(ax)
    for i, L in enumerate(lens):
        a = np.radians(curl[i]); d = d * np.cos(a) + np.cross(ax, d) * np.sin(a)
        q = p + d * L; out.append((f'{name}{i+1}', p, q, rad[i], rad[i + 1])); p = q
    return out
F = {
 'index':  chain('index',  V(-.395, .03, 1.00), V(-.20, .02, 1), (.58, .37, .27), (.168, .150, .137, .108)),
 'middle': chain('middle', V(-.120, .07, 1.07), V(-.03, .02, 1), (.66, .42, .29), (.174, .156, .141, .110)),
 'ring':   chain('ring',   V(.150, .05, 1.02),  V(.13, .02, 1),  (.60, .39, .28), (.168, .149, .135, .106)),
 'pinky':  chain('pinky',  V(.395, -.03, .88),  V(.33, .01, 1),  (.46, .29, .24), (.146, .128, .117, .092)),
 'thumb':  chain('thumb',  V(-.270, -.08, .24), V(-.80, -.10, .74), (.46, .43, .32), (.222, .184, .172, .132), curl=(0, 5, 5)),
}
def capsule(P, a, b, ra, rb):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def ellip(P, c, r):
    q = (P - c) / r; k = np.linalg.norm(q, axis=-1); k2 = np.linalg.norm(q / r, axis=-1); return k * (k - 1) / np.maximum(k2, 1e-6)
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)

def nail_frame(seg):
    n, a, b, ra, rb = seg; d = (b - a) / np.linalg.norm(b - a)
    up = V(0, 1, 0) if not n.startswith('thumb') else V(-.42, .86, .28); up = up - d * (up @ d); up /= np.linalg.norm(up); s = np.cross(up, d)
    return b, d, up, s, rb

def sdf(P):
    S = P * V(1, 1.38, 1)                         # lòng bàn tay dẹt
    palm = capsule(S, V(0, 0, -.05), V(-.23, .03, .92), .25, .19)
    for q, r in ((V(-.05, .05, .98), .20), (V(.12, .03, .93), .19), (V(.27, -.02, .80), .17)): palm = smin(palm, capsule(S, V(.03, 0, -.02), q, .25, r), .12)
    palm = smin(palm, ellip(P, V(-.25, -.10, .36), V(.23, .17, .34)), .10)     # mô ngón cái
    palm = smin(palm, ellip(P, V(.27, -.09, .38), V(.15, .14, .36)), .10)
    W = P * V(.86, 1.12, 1); palm = smin(palm, capsule(W, V(0, 0, -1.02), V(0, 0, .02), .215, .200), .16)   # cổ tay, cẳng tay
    d = palm
    for nm, segs in F.items():
        f = None
        for i, (n, a, b, ra, rb) in enumerate(segs):
            c = capsule(P, a, b, ra, rb); f = c if f is None else smin(f, c, .035)
            if i: f = smin(f, ellip(P, a + V(0, .018, 0), V(ra * 1.10, ra * 1.08, ra * 1.25)), .05)   # khớp xương gồ lên
        b, dd, up, s, rb = nail_frame(segs[-1]); f = smin(f, ellip(P, b - dd * .02, V(rb * 1.12, rb, rb * 1.12)), .04)   # đầu ngón tròn
        d = smin(d, f, .085 if nm != 'thumb' else .12)
        k = segs[0][1]; d = smin(d, ellip(P, k + V(0, .055, -.01), V(.125, .10, .15)), .07)          # mu khớp
        # gân trên mu tay
        if nm != 'thumb': d = smin(d, capsule(P, V(k[0] * .35, .135, .12), k + V(0, .085, -.12), .020, .030), .06)
    # nếp nhăn ở các đốt
    for nm, segs in F.items():
        for i in (1, 2):
            n, a, b, ra, rb = segs[i]; ax = (b - a) / np.linalg.norm(b - a)
            for o in (-.045, 0, .045):
                t = (P - a) @ ax - o; r = np.linalg.norm(P - a - t[..., None] * ax, axis=-1); near = np.exp(-(r / (ra * 1.5)) ** 6)
                d = d + .0095 * np.exp(-(t / .011) ** 2) * near * np.clip((P[..., 1] - a[1]) / ra + .25, 0, 1)
    # móng: rãnh viền rồi phiến móng nhô lên
    for nm, segs in F.items():
        b, dd, up, s, rb = nail_frame(segs[-1]); c = b + up * rb * .78 - dd * rb * .10
        q = np.stack([(P - c) @ s, (P - c) @ up, (P - c) @ dd], -1)
        plate = ellip(q, V(0, 0, rb * .30), V(rb * .80, rb * .32, rb * 1.32)); groove = ellip(q, V(0, .01, rb * .12), V(rb * .94, rb * .33, rb * 1.36))
        d = np.maximum(d, -(groove)) ; d = np.minimum(d, plate)
    return d

lo, hi, h = V(-1.45, -.52, -1.12), V(1.05, .52, 2.62), .0165
n = np.ceil((hi - lo) / h).astype(int); xs = [lo[i] + np.arange(n[i]) * h for i in range(3)]
vol = np.empty(n, np.float32)
YZ = np.stack(np.meshgrid(xs[1], xs[2], indexing='ij'), -1)
for i, x in enumerate(xs[0]): vol[i] = sdf(np.concatenate([np.full(YZ.shape[:2] + (1,), x), YZ], -1))
v, f, _, _ = marching_cubes(vol, 0, spacing=(h,) * 3); v += lo; f = f[:, ::-1]
print('marching cubes', len(v), len(f))

bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new('hand'); me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], f.tolist()); me.update()   # glTF Y-up <- Blender Z-up
ob = bpy.data.objects.new('hand', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = 2; bpy.ops.object.modifier_apply(modifier='s')
m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, 11000 / len(f)); bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.shade_smooth()
P = np.array([(q.co.x, q.co.z, -q.co.y) for q in me.vertices])
# ---- màu đỉnh: R = che khuất, G = móng
nail = np.zeros(len(P)); ao = np.ones(len(P))
for nm, segs in F.items():
    b, dd, up, s, rb = nail_frame(segs[-1]); c = b + up * rb * .78 - dd * rb * .10; q = np.stack([(P - c) @ s, (P - c) @ up, (P - c) @ dd], -1)
    nail = np.maximum(nail, np.clip(.5 - (ellip(q, V(0, 0, rb * .30), V(rb * .80, rb * .60, rb * 1.30)) + .004) / .034, 0, 1) * (q[:, 1] > -rb * .12))
N = np.array([(q.normal.x, q.normal.z, -q.normal.y) for q in me.vertices])
for t in (.05, .10, .18): ao -= .30 * np.clip((t - sdf(P + N * t)) / t, 0, 1)
ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.stack([np.clip(ao, 0, 1), nail, np.zeros(len(P)), np.ones(len(P))], -1).ravel().astype(np.float32))
# ---- xương và trọng số
arm = bpy.data.armatures.new('rig'); ao_ = bpy.data.objects.new('rig', arm); bpy.context.collection.objects.link(ao_)
bpy.context.view_layer.objects.active = ao_; bpy.ops.object.mode_set(mode='EDIT'); B = lambda p: Vector((p[0], -p[2], p[1]))
w = arm.edit_bones.new('wrist'); w.head = B(V(0, 0, 0)); w.tail = B(V(0, 0, .6)); fa = arm.edit_bones.new('forearm'); fa.head = B(V(0, 0, -1.0)); fa.tail = B(V(0, 0, 0)); w.parent = fa
for nm, segs in F.items():
    par = w
    for n_, a, b, ra, rb in segs:
        e = arm.edit_bones.new(n_); e.head = B(a); e.tail = B(b); e.parent = par; e.align_roll(Vector((0, 0, 1))); par = e
w.align_roll(Vector((0, 0, 1))); fa.align_roll(Vector((0, 0, 1))); bpy.ops.object.mode_set(mode='OBJECT')
names, W = ['forearm', 'wrist'], []
zf = np.clip((-.02 - P[:, 2]) / .34, 0, 1); zf = zf * zf * (3 - 2 * zf)
dist = {}
for nm, segs in F.items():
    for n_, a, b, ra, rb in segs: dist[n_] = capsule(P, a, b, ra, rb)
palm_d = np.maximum(P[:, 2] - 1.02 - .10 * np.exp(-((P[:, 0] + .1) / .3) ** 2), -1)
fingers = {nm: np.min([dist[s[0]] for s in segs], 0) for nm, segs in F.items()}; order = list(F); own = np.argmin(np.stack([fingers[k] for k in order]), 0)
WT = {k: np.zeros(len(P)) for k in ['forearm', 'wrist'] + list(dist)}
sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
for fi, nm in enumerate(order):
    segs = F[nm]; mask = own == fi; a0, d0 = segs[0][1], segs[0][2] - segs[0][1]; d0 = d0 / np.linalg.norm(d0)
    soft = .13 if nm != 'thumb' else .17; root = sm(((P - a0) @ d0 + soft * (.75 if nm != 'thumb' else .3)) / (2 * soft)); near = sm(1 - (fingers[nm] - .05) / .12); d1 = segs[1][2] - segs[1][1]; d1 = d1 / np.linalg.norm(d1); near = np.maximum(near, sm(((P - segs[1][1]) @ d1) / .10)); inf = root * near * mask
    rest = inf.copy()
    for i, (n_, a, b, ra, rb) in enumerate(segs):
        if i < 2:
            nx = segs[i + 1]; dj = (nx[2] - a); dj = dj / np.linalg.norm(dj); k = sm(((P - nx[1]) @ dj + .075) / .15); WT[n_] += rest * (1 - k); rest = rest * k
        else: WT[n_] += rest
tot = sum(WT[k] for k in dist); WT['forearm'] = (1 - tot) * zf; WT['wrist'] = (1 - tot) * (1 - zf)
for k, wv in WT.items():
    g = ob.vertex_groups.new(name=k)
    for i in np.nonzero(wv > .004)[0]: g.add([int(i)], float(wv[i]), 'REPLACE')
ob.parent = ao_; md = ob.modifiers.new('a', 'ARMATURE'); md.object = ao_
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_skins=True, export_animations=False, export_materials='NONE', export_vertex_color='ACTIVE', export_all_influences=False)
print('done', len(me.vertices), 'verts', len(me.polygons), 'tris')
