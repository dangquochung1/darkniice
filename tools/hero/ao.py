"""Nướng bóng đổ kẽ (ambient occlusion) vào từng đỉnh bằng Cycles của Blender."""
import numpy as np


def bake(meshes, dist=0.10, samples=48, strength=0.75):
    import bpy
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    if sc.world is None:
        sc.world = bpy.data.worlds.new('W')
    sc.world.light_settings.distance = dist
    sc.render.bake.target = 'VERTEX_COLORS'
    objs = []
    for name, m in meshes:
        me = bpy.data.meshes.new(name)
        P = np.stack([m.P[:, 0], -m.P[:, 2], m.P[:, 1]], 1)  # Y-lên sang Z-lên
        me.from_pydata(P.tolist(), [], m.I.tolist())
        me.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color_index = 0
        me.shade_smooth()
        o = bpy.data.objects.new(name, me)
        sc.collection.objects.link(o)
        mat = bpy.data.materials.new(name)
        me.materials.append(mat)
        objs.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for (name, m), o in zip(meshes, objs):
        if name == 'Eyes':
            o.hide_render = True
            continue
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.bake(type='AO')
        o.select_set(False)
        a = np.empty(len(m.P) * 4, np.float32)
        o.data.color_attributes['AO'].data.foreach_get('color', a)
        ao = np.clip(a.reshape(-1, 4)[:, 0], 0, 1)
        # đỉnh trùng vị trí lấy trung bình để không lộ đường nối
        inv = np.unique(np.round(m.P / 1e-5).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
        ao = (np.bincount(inv, ao) / np.bincount(inv))[inv]
        k = strength * (0.45 if name in ('Face', 'Skin') else 1.0)
        m.D[:, 0] *= 1 - k * (1 - np.clip(ao * 1.25, 0, 1))
    return objs
