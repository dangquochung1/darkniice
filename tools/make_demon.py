"""Tạc thân quái (khối nhiều thùy) và tiểu quỷ một mắt có chân xúc tu, đúng các bộ phận trong tranh 1.
Chạy: python tools/make_demon.py assets/models/demon.glb
"""
import sys, numpy as np
from skimage.measure import marching_cubes
import bpy
OUT = sys.argv[-1]; V = lambda *a: np.array(a, float); rng = np.random.default_rng(5)
def capsule(P, a, b, ra, rb):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(P - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)
def ellip(P, c, r):
    q = (P - c) / r; k = np.linalg.norm(q, axis=-1); k2 = np.linalg.norm(q / r, axis=-1); return k * (k - 1) / np.maximum(k2, 1e-6)
def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
_ph = rng.uniform(0, 6.28, (18, 3)); _fr = rng.normal(0, 1, (18, 3)); _fr /= np.linalg.norm(_fr, axis=1, keepdims=True)
def bumps(P, f0, amp):
    s = 0
    for i in range(18): f = f0 * (1 + i * .22); s = s + np.sin((P @ _fr[i]) * f + _ph[i, 0]) * amp / (1 + i * .28)
    return s * .36
def body(P):
    d = ellip(P, V(0, .05, 0), V(1.22, .92, .84))
    for c, r, k in ((V(-1.02, .50, .06), V(.52, .46, .46), .28), (V(1.00, .56, .04), V(.50, .42, .44), .28), (V(.05, .62, .10), V(.86, .56, .66), .3), (V(-.05, -.52, .06), V(.98, .62, .66), .3),
                    (V(-.98, -.28, .10), V(.46, .52, .46), .25), (V(.98, -.24, .12), V(.48, .52, .48), .25), (V(-1.36, .02, .0), V(.30, .34, .32), .2), (V(1.38, .10, .02), V(.28, .30, .30), .2), (V(.48, 1.02, -.02), V(.34, .26, .32), .2), (V(-.42, 1.00, 0), V(.38, .26, .34), .2)):
        d = smin(d, ellip(P, c, r), k)
    d = smin(d, capsule(P, V(0, -.7, -.1), V(.10, -1.75, -.42), .56, .16), .35)
    return d + bumps(P, 4.2, .085)
def eyehead(P):
    d = ellip(P, V(0, 0, 0), V(.52, .47, .46)); d = smin(d, ellip(P, V(0, .20, -.12), V(.40, .34, .38)), .15)
    d = d + bumps(P, 6, .03)
    legs = [(V(-.26, -.30, .06), V(-.36, -.62, .12), V(-.24, -.86, .08), V(-.42, -1.12, .16)), (V(-.06, -.36, .12), V(-.02, -.70, .20), V(-.14, -.96, .16), V(-.04, -1.22, .22)), (V(.14, -.34, .06), V(.24, -.62, .10), V(.14, -.84, .10), V(.30, -1.04, .16)), (V(.32, -.22, .02), V(.56, -.42, .06), V(.52, -.72, .08), V(.70, -.98, .12))]
    for L in legs:
        for i in range(3): d = smin(d, capsule(P, L[i], L[i + 1], .070 - i * .017, .053 - i * .015), .045)
        d = smin(d, ellip(P, L[1], V(.062, .062, .062)), .03)
        e = L[3]
        for s in (-1, 0, 1): d = smin(d, capsule(P, e, e + V(s * .055, -.085, .03), .017, .008), .012)
    return d
def mesh(fn, lo, hi, h, tris, name):
    n = np.ceil((hi - lo) / h).astype(int); xs = [lo[i] + np.arange(n[i]) * h for i in range(3)]; YZ = np.stack(np.meshgrid(xs[1], xs[2], indexing='ij'), -1); vol = np.empty(n, np.float32)
    for i, x in enumerate(xs[0]): vol[i] = fn(np.concatenate([np.full(YZ.shape[:2] + (1,), x), YZ], -1))
    v, f, _, _ = marching_cubes(vol, 0, spacing=(h,) * 3); v += lo; f = f[:, ::-1]
    me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], f.tolist()); me.update(); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(f)); bpy.ops.object.modifier_apply(modifier='d'); bpy.ops.object.shade_smooth()
    P = np.array([(q.co.x, q.co.z, -q.co.y) for q in me.vertices]); N = np.array([(q.normal.x, q.normal.z, -q.normal.y) for q in me.vertices]); ao = np.ones(len(P))
    for t in (.06, .14, .28): ao -= .30 * np.clip((t - fn(P + N * t)) / t, 0, 1)
    leg = np.clip((-.30 - P[:, 1]) / .8, 0, 1) if name == 'eyehead' else np.clip((-.5 - P[:, 1]) / 1.2, 0, 1)
    ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.stack([np.clip(ao, 0, 1), np.zeros(len(P)), leg, np.ones(len(P))], -1).ravel().astype(np.float32)); print(name, len(me.vertices), len(me.polygons))
bpy.ops.wm.read_factory_settings(use_empty=True)
mesh(body, V(-1.95, -2.1, -1.2), V(1.95, 1.6, 1.2), .032, 9000, 'body'); mesh(eyehead, V(-.75, -1.45, -.65), V(.95, .72, .65), .0135, 4200, 'eyehead')
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_materials='NONE', export_vertex_color='ACTIVE')
